import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { sliceSafe, wellFormed } from "@/lib/unicode";

/**
 * Boutique Chariow (https://chariow.dev) : vérification des ventes côté serveur.
 * La clé API ne quitte jamais le serveur ; une vente n'est reconnue que si l'API
 * de la boutique la confirme (statut « completed » ou « settled »).
 */
const API_URL = "https://api.chariow.com/v1";

/**
 * Clé de comparaison d'un code d'achat : lettres et chiffres en majuscules (identique à
 * la fonction SQL purchase_code_key). « sal_abc12 », « SALABC12 » et « SAL-ABC12 »
 * désignent la même commande, quelle que soit la façon dont l'e-mail l'affiche.
 */
export function purchaseCodeKey(code: string): string {
  return code.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

/**
 * Numéro de commande saisi par le membre (unique pour chaque achat, reçu par e-mail) :
 * c'est la preuve d'achat. L'API l'écrit « sal_… », l'e-mail de la boutique peut
 * l'afficher en majuscules sans séparateur (« SAL… »). Espaces et tirets sont ignorés.
 */
export const purchaseCodeSchema = z
  .string()
  .trim()
  .min(1, "Indiquez le numéro de commande reçu après l'achat.")
  .max(80, "Numéro trop long.")
  .refine((v) => /^[A-Za-z0-9_\s-]+$/.test(v), "Le numéro de commande ne contient que des lettres et des chiffres. Copiez-le tel qu'il apparaît dans l'e-mail de la boutique.")
  .transform((v) => v.replace(/[\s-]+/g, ""))
  .refine((v) => /^SAL/i.test(purchaseCodeKey(v)) && purchaseCodeKey(v).length >= 6 && purchaseCodeKey(v).length <= 64, "Le numéro de commande commence par « SAL » (ou « sal_ »). Copiez-le tel qu'il apparaît dans l'e-mail de la boutique.")
  .transform((v) => (/^sal_/i.test(v) ? `sal_${v.slice(4)}` : purchaseCodeKey(v)));

/**
 * Identifiant du produit (« prd_… ») contenu dans le lien de la boutique, par exemple
 * https://digitalagency.mychariow.shop/prd_zdl29x → « prd_zdl29x ». Null si absent.
 */
export function chariowProductIdFromUrl(url: string): string | null {
  const match = /\/(prd_[A-Za-z0-9]{2,40})(?:[/?#]|$)/.exec(url);
  return match ? match[1] : null;
}

/** Identifiants possibles d'une commande pour l'API (« sal_… ») à partir du code saisi */
export function saleIdCandidates(code: string): string[] {
  if (/^sal_/i.test(code)) return [`sal_${code.slice(4)}`];
  const rest = purchaseCodeKey(code).slice(3);
  return [...new Set([`sal_${rest.toLowerCase()}`, `sal_${rest}`])];
}

export interface VerifiedSale {
  id: string;
  productId: string;
  email: string | null;
  amount: number | null;
  currency: string | null;
  soldAt: string | null;
}

/** Identifiant d'une vente tel que fourni par la boutique */
const SALE_ID = /^[A-Za-z0-9_-]{4,80}$/;

const money = z.object({ value: z.coerce.number(), currency: z.string() }).partial().nullish();
const saleSchema = z.object({
  id: z.string().regex(SALE_ID),
  status: z.string(),
  amount: money,
  product: z.object({ id: z.string() }).nullish(),
  customer: z.object({ email: z.string().nullish() }).partial().nullish(),
  completed_at: z.string().nullish(),
  created_at: z.string().nullish(),
});
type Sale = z.infer<typeof saleSchema>;

const PAID = new Set(["completed", "settled"]);

export class ChariowError extends Error {
  constructor(
    message: string,
    readonly kind: "non_configure" | "introuvable" | "non_payee" | "indisponible",
    /** Code HTTP renvoyé par la boutique, le cas échéant */
    readonly httpStatus?: number,
    /** Explication renvoyée par la boutique quand elle refuse la clé (aucune donnée secrète) */
    readonly refusal?: KeyRefusal,
  ) {
    super(message);
  }
}

/** Raison d'un refus de la clé, telle que l'indique la boutique (401/403) */
export interface KeyRefusal {
  /** Permissions manquantes (champ errors.scopes de la réponse 403) */
  missingScopes: string[];
  /** Message de la boutique, nettoyé et raccourci */
  message: string | null;
  /** Détail technique quand la réponse n'est pas celle de l'API (pare-feu, page HTML…) */
  detail?: string;
}

const refusalSchema = z
  .object({
    message: z.string().nullish(),
    error: z.string().nullish(),
    errors: z.union([z.object({ scopes: z.array(z.string()).nullish() }).partial(), z.array(z.unknown())]).nullish(),
  })
  .partial();

/** Texte lisible et sans risque : balises HTML retirées, une éventuelle clé masquée, raccourci. */
function cleanText(raw: string, max: number) {
  const text = wellFormed(raw)
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/sk_[A-Za-z0-9_-]+/g, "sk_…")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return sliceSafe(text, max);
}

async function readRefusal(res: Response): Promise<KeyRefusal> {
  const text = await res.text().catch(() => "");
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  const parsed = refusalSchema.safeParse(body);
  const errors = parsed.success ? parsed.data.errors : null;
  const scopes = errors && !Array.isArray(errors) ? (errors.scopes ?? []) : [];
  const said = parsed.success ? (parsed.data.message ?? parsed.data.error) : null;
  const message = said ? cleanText(said, 240) || null : null;
  const refusal: KeyRefusal = { missingScopes: scopes.filter((s) => /^[a-z]+(\.[a-z]+){1,2}$/.test(s)).slice(0, 10), message };
  if (!message && !refusal.missingScopes.length) {
    // Réponse inattendue : souvent un pare-feu devant l'API (Cloudflare) qui bloque la requête
    const parts = [
      `HTTP ${res.status}`,
      res.headers.get("content-type")?.split(";")[0],
      res.headers.get("server") && `serveur ${res.headers.get("server")}`,
      res.headers.get("cf-mitigated") && `blocage ${res.headers.get("cf-mitigated")}`,
      cleanText(text, 160) || "réponse vide",
    ];
    refusal.detail = parts.filter(Boolean).join(" · ");
  }
  return refusal;
}

export function chariowConfigured() {
  return Boolean(process.env.CHARIOW_API_KEY);
}

/** Notifications de vente (Pulses) configurées : activation automatique par adresse e-mail */
export function chariowPulseConfigured() {
  return Boolean(process.env.CHARIOW_PULSE_SECRET);
}

async function call(path: string): Promise<unknown | null> {
  const key = process.env.CHARIOW_API_KEY?.trim();
  if (!key) throw new ChariowError("Vérification automatique non configurée.", "non_configure");
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json", "User-Agent": "BRVM-PILOT/1.0 (verification des achats)" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ChariowError("La boutique ne répond pas pour le moment.", "indisponible");
  }
  if (res.status === 404) return null;
  // Clé refusée (révoquée, ou sans la permission sales.read) : problème de configuration
  if (res.status === 401 || res.status === 403) {
    const refusal = await readRefusal(res);
    console.error(
      `[chariow] Clé API refusée par la boutique (HTTP ${res.status})${refusal.missingScopes.length ? `, permissions manquantes : ${refusal.missingScopes.join(", ")}` : ""}${refusal.message ? ` : ${refusal.message}` : ""}${refusal.detail ? ` [${refusal.detail}]` : ""}`,
    );
    throw new ChariowError("Clé de la boutique refusée.", "non_configure", res.status, refusal);
  }
  if (!res.ok) throw new ChariowError(`La boutique a répondu ${res.status}.`, "indisponible");
  return res.json();
}

/**
 * Vérifie que la clé API est acceptée par la boutique (lecture d'une seule vente).
 * Ne renvoie aucune donnée de vente.
 */
export interface KeyCheck {
  status: "ok" | "absente" | "inconnue" | "sans_permission" | "injoignable";
  refusal?: KeyRefusal;
}

export async function checkChariowKey(): Promise<KeyCheck> {
  if (!chariowConfigured()) return { status: "absente" };
  try {
    await call("/sales?per_page=1");
    return { status: "ok" };
  } catch (e) {
    // 401 : clé inconnue ou supprimée ; 403 : clé reconnue mais refusée (permission manquante, le plus souvent)
    if (e instanceof ChariowError && e.kind === "non_configure")
      return { status: e.httpStatus === 403 ? "sans_permission" : "inconnue", refusal: e.refusal };
    return { status: "injoignable" };
  }
}

function toVerified(sale: Sale): VerifiedSale {
  if (!PAID.has(sale.status)) throw new ChariowError("Cette commande n'est pas encore payée.", "non_payee");
  if (!sale.product?.id) throw new ChariowError("Produit de la commande inconnu.", "introuvable");
  return {
    id: sale.id,
    productId: sale.product.id,
    email: sale.customer?.email?.toLowerCase() ?? null,
    amount: sale.amount?.value ?? null,
    currency: sale.amount?.currency?.toUpperCase() ?? null,
    soldAt: sale.completed_at ?? sale.created_at ?? null,
  };
}

/** Vérifie auprès de la boutique qu'une commande existe et est payée. */
export async function findPaidSale(rawCode: string): Promise<VerifiedSale> {
  const code = purchaseCodeSchema.parse(rawCode);
  for (const id of saleIdCandidates(code)) {
    const body = await call(`/sales/${encodeURIComponent(id)}`);
    if (!body) continue;
    const parsed = z.object({ data: saleSchema }).safeParse(body);
    if (parsed.success && purchaseCodeKey(parsed.data.data.id) === purchaseCodeKey(code)) return toVerified(parsed.data.data);
  }
  throw new ChariowError("Commande introuvable.", "introuvable");
}

const salesPageSchema = z.object({
  data: z.array(z.unknown()),
  meta: z.object({ current_page: z.coerce.number().nullish(), last_page: z.coerce.number().nullish() }).partial().nullish(),
  links: z.object({ next: z.string().nullish() }).partial().nullish(),
});

/** Résultat de la lecture des ventes : ventes payées, et nombre de ventes lues au total */
export interface PaidSalesPage {
  sales: VerifiedSale[];
  read: number;
  /** Lecture arrêtée à la limite de pages ou de durée (il reste peut-être des ventes plus anciennes) */
  truncated: boolean;
}

/**
 * Ventes payées de la boutique, des plus récentes aux plus anciennes (liste paginée de l'API).
 * Sert au rattrapage des ventes que la boutique n'a pas notifiées. Les ventes non payées ou
 * sans produit sont ignorées ; une vente au format inattendu aussi. La lecture s'arrête après
 * `budgetMs` (les tâches planifiées ont une durée limitée).
 */
export async function listPaidSales({ perPage = 50, maxPages = 20, budgetMs = 25_000 }: { perPage?: number; maxPages?: number; budgetMs?: number } = {}): Promise<PaidSalesPage> {
  const sales: VerifiedSale[] = [];
  const startedAt = Date.now();
  let read = 0;
  for (let page = 1; page <= maxPages; page++) {
    if (page > 1 && Date.now() - startedAt > budgetMs) break;
    const body = await call(`/sales?per_page=${perPage}&page=${page}`);
    const parsed = salesPageSchema.safeParse(body);
    if (!parsed.success) {
      if (page === 1) throw new ChariowError("Réponse inattendue de la boutique.", "indisponible");
      break;
    }
    const { data, meta, links } = parsed.data;
    read += data.length;
    for (const item of data) {
      const sale = saleSchema.safeParse(item);
      if (!sale.success || !PAID.has(sale.data.status) || !sale.data.product?.id) continue;
      sales.push(toVerified(sale.data));
    }
    const last = meta?.last_page != null && meta.current_page != null ? meta.current_page >= meta.last_page : null;
    const done = last ?? (links ? !links.next : data.length < perPage);
    if (done || data.length === 0) return { sales, read, truncated: false };
  }
  return { sales, read, truncated: true };
}

/** Signature d'une notification (Pulse) : HMAC-SHA256 du corps brut, comparaison en temps constant. */
export function verifyPulseSignature(rawBody: string, header: string | null, secret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(`sha256=${createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")}`);
  const received = Buffer.from(header);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

/** Vente extraite d'une notification « successful.sale » */
export interface PulseSale {
  id: string;
  productId: string | null;
  email: string | null;
  amount: number | null;
  currency: string | null;
  soldAt: string | null;
  status: string | null;
}

type Obj = Record<string, unknown>;
const asObj = (v: unknown): Obj | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null);
const first = (v: unknown): Obj | null => (Array.isArray(v) ? asObj(v[0]) : asObj(v));
const asText = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null);

/** Montant lisible : nombre, ou texte comme « 5 000 » / « 5000.00 » */
function asAmount(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const text = asText(v);
  if (!text) return null;
  const n = Number(text.replace(/[\s\u00a0\u202f]/g, "").replace(/,(\d{1,2})$/, ".$1").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Date ISO : texte, nombre (secondes ou millisecondes) ou objet { date } */
function asDate(v: unknown): string | null {
  const raw = asObj(v)?.date ?? v;
  const d = typeof raw === "number" ? new Date(raw < 1e12 ? raw * 1000 : raw) : typeof raw === "string" ? new Date(raw.replace(" ", "T")) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
}

/**
 * Lit une notification de vente de façon tolérante : la boutique peut ajouter des champs,
 * imbriquer la vente dans « data » ou fournir les produits sous forme de liste. Seuls
 * l'identifiant de la vente et celui du produit sont indispensables.
 */
export function extractPulseSale(payload: unknown): PulseSale | null {
  const root = asObj(payload);
  if (!root) return null;
  const data = asObj(root.data);
  const sale = asObj(root.sale) ?? asObj(data?.sale) ?? (data && asText(data.id)?.toLowerCase().startsWith("sal") ? data : null);
  if (!sale) return null;
  const id = asText(sale.id) ?? asText(sale.public_id);
  if (!id || !SALE_ID.test(id)) return null;
  const product =
    asObj(root.product) ?? asObj(data?.product) ?? asObj(sale.product) ?? first(root.products) ?? first(sale.products) ?? asObj(first(sale.items)?.product) ?? first(sale.items);
  const productId = asText(product?.id) ?? asText(product?.public_id);
  const customer = asObj(root.customer) ?? asObj(data?.customer) ?? asObj(sale.customer) ?? asObj(root.buyer);
  const email = asText(customer?.email)?.toLowerCase() ?? null;
  const amountObj = asObj(sale.amount);
  const status = asText(sale.status) ?? asText(asObj(sale.status)?.value);
  return {
    id,
    productId: productId && /^[A-Za-z0-9_-]{2,60}$/.test(productId) ? productId : null,
    email: email && email.length <= 254 && email.includes("@") ? email : null,
    amount: asAmount(amountObj ? amountObj.value : sale.amount),
    currency: asText(amountObj?.currency ?? sale.currency)?.toUpperCase().slice(0, 3) ?? null,
    soldAt: asDate(sale.completed_at) ?? asDate(sale.created_at),
    status: status?.toLowerCase() ?? null,
  };
}

/**
 * Description du contenu d'une notification non reconnue, pour le journal : noms des
 * champs et types seulement (« texte », « nombre »…), jamais les valeurs. Seul le
 * préfixe des identifiants est conservé (« sal_… », « prd_… »).
 */
export function payloadShape(payload: unknown, max = 600): string {
  const walk = (v: unknown, depth: number, key = ""): string => {
    if (v === null || v === undefined) return "nul";
    if (Array.isArray(v)) return v.length ? `[${walk(v[0], depth, key)}]×${v.length}` : "[]";
    if (typeof v === "object") {
      if (depth >= 3) return "{…}";
      const entries = Object.entries(v as Obj).slice(0, 20);
      return `{${entries.map(([k, val]) => `${k.slice(0, 30)}:${walk(val, depth + 1, k)}`).join(",")}}`;
    }
    if (typeof v === "string") {
      if (/^(id|public_id)$/.test(key)) {
        const prefix = /^([a-z]{2,6})_/i.exec(v)?.[1];
        return prefix ? `${prefix}_…(${v.length})` : `texte(${v.length})`;
      }
      // Valeurs techniques sans donnée personnelle : affichées pour comprendre le format
      if (/^(event|status|currency|type)$/.test(key) && /^[A-Za-z._ -]{1,30}$/.test(v)) return `"${v}"`;
      return "texte";
    }
    return typeof v === "number" ? "nombre" : typeof v === "boolean" ? "booléen" : typeof v;
  };
  return walk(payload, 0).slice(0, max);
}
