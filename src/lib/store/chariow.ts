import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/**
 * Boutique Chariow (https://chariow.dev) : vérification des ventes côté serveur.
 * La clé API ne quitte jamais le serveur ; une vente n'est reconnue que si l'API
 * de la boutique la confirme (statut « completed » ou « settled »).
 */
const API_URL = "https://api.chariow.com/v1";

/**
 * Numéro de commande saisi par le membre (sal_…, unique pour chaque achat, reçu
 * par e-mail) : c'est la preuve d'achat. Le préfixe est normalisé (« SAL_ » → « sal_ »).
 */
export const purchaseCodeSchema = z
  .string()
  .trim()
  .min(1, "Indiquez le numéro de commande reçu après l'achat.")
  .max(80, "Numéro trop long.")
  .transform((v) => v.replace(/\s+/g, "").replace(/^sal_/i, "sal_"))
  .pipe(z.string().regex(/^sal_[A-Za-z0-9]{2,60}$/, "Le numéro de commande commence par « sal_ ». Copiez-le tel qu'il apparaît dans l'e-mail de la boutique."));

export interface VerifiedSale {
  id: string;
  productId: string;
  email: string | null;
  amount: number | null;
  currency: string | null;
  soldAt: string | null;
}

const money = z.object({ value: z.coerce.number(), currency: z.string() }).partial().nullish();
const saleSchema = z.object({
  id: z.string().regex(/^sal_[A-Za-z0-9]{2,60}$/),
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
  return raw
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/sk_[A-Za-z0-9_-]+/g, "sk_…")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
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

/** Vérifie auprès de la boutique qu'une commande (sal_…) existe et est payée. */
export async function findPaidSale(rawCode: string): Promise<VerifiedSale> {
  const code = purchaseCodeSchema.parse(rawCode);
  const body = await call(`/sales/${encodeURIComponent(code)}`);
  const parsed = z.object({ data: saleSchema }).safeParse(body);
  if (!body || !parsed.success || parsed.data.data.id !== code) throw new ChariowError("Commande introuvable.", "introuvable");
  return toVerified(parsed.data.data);
}

/** Signature d'une notification (Pulse) : HMAC-SHA256 du corps brut, comparaison en temps constant. */
export function verifyPulseSignature(rawBody: string, header: string | null, secret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(`sha256=${createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")}`);
  const received = Buffer.from(header);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

/** Vente extraite d'une notification « successful.sale » */
export const pulseSaleSchema = z.object({
  event: z.string(),
  sale: z.object({ id: z.string().regex(/^sal_[A-Za-z0-9]{2,60}$/), status: z.string().nullish(), amount: money, completed_at: z.string().nullish(), created_at: z.string().nullish() }),
  product: z.object({ id: z.string() }),
  customer: z.object({ email: z.string().nullish() }).partial().nullish(),
});
