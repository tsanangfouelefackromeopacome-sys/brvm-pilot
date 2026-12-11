import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/**
 * Boutique Chariow (https://chariow.dev) : vérification des ventes côté serveur.
 * La clé API ne quitte jamais le serveur ; une vente n'est reconnue que si l'API
 * de la boutique la confirme (statut « completed » ou « settled »).
 */
const API_URL = "https://api.chariow.com/v1";

/** Code saisi par le membre : identifiant de vente (sal_…) ou identifiant de transaction */
export const purchaseCodeSchema = z
  .string()
  .trim()
  .min(4, "Indiquez le code reçu après l'achat.")
  .max(80, "Code trop long.")
  .regex(/^[A-Za-z0-9_.:#-]+$/, "Ce code contient des caractères inattendus. Copiez-le tel qu'il apparaît dans l'e-mail.");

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
  payment: z.object({ transaction_id: z.string().nullish() }).partial().nullish(),
  completed_at: z.string().nullish(),
  created_at: z.string().nullish(),
});
type Sale = z.infer<typeof saleSchema>;

const PAID = new Set(["completed", "settled"]);

export class ChariowError extends Error {
  constructor(
    message: string,
    readonly kind: "non_configure" | "introuvable" | "non_payee" | "indisponible",
  ) {
    super(message);
  }
}

export function chariowConfigured() {
  return Boolean(process.env.CHARIOW_API_KEY);
}

/** Notifications de vente (Pulses) configurées : activation automatique par adresse e-mail */
export function chariowPulseConfigured() {
  return Boolean(process.env.CHARIOW_PULSE_SECRET);
}

async function call(path: string): Promise<unknown | null> {
  const key = process.env.CHARIOW_API_KEY;
  if (!key) throw new ChariowError("Vérification automatique non configurée.", "non_configure");
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ChariowError("La boutique ne répond pas pour le moment.", "indisponible");
  }
  if (res.status === 404) return null;
  // Clé refusée (révoquée, ou sans la permission sales.read) : problème de configuration
  if (res.status === 401 || res.status === 403) {
    console.error(`[chariow] Clé API refusée par la boutique (HTTP ${res.status}) : vérifiez CHARIOW_API_KEY et la permission sales.read.`);
    throw new ChariowError("Clé de la boutique refusée.", "non_configure");
  }
  if (!res.ok) throw new ChariowError(`La boutique a répondu ${res.status}.`, "indisponible");
  return res.json();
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

/** Retrouve une vente payée à partir du code de commande (identifiant de vente ou de transaction). */
export async function findPaidSale(rawCode: string): Promise<VerifiedSale> {
  const code = purchaseCodeSchema.parse(rawCode);
  if (/^sal_[A-Za-z0-9]{2,60}$/.test(code)) {
    const body = await call(`/sales/${encodeURIComponent(code)}`);
    const parsed = z.object({ data: saleSchema }).safeParse(body);
    if (!body || !parsed.success) throw new ChariowError("Commande introuvable.", "introuvable");
    return toVerified(parsed.data.data);
  }
  const body = await call(`/sales?search=${encodeURIComponent(code)}&per_page=10`);
  const parsed = z.object({ data: z.array(z.unknown()) }).safeParse(body);
  const sales = (parsed.success ? parsed.data.data : []).map((s) => saleSchema.safeParse(s)).filter((r) => r.success).map((r) => r.data);
  // Correspondance exacte uniquement (la recherche de la boutique peut être approximative)
  const match = sales.find((s) => s.id === code || s.payment?.transaction_id === code);
  if (!match) throw new ChariowError("Commande introuvable.", "introuvable");
  return toVerified(match);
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
