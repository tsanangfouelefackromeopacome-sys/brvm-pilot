import { createServiceClient } from "@/lib/supabase/admin";
import { redactErrorMessage } from "@/lib/security/redact";
import { ChariowError, chariowConfigured, findPaidSale, pulseSaleSchema, verifyPulseSignature } from "@/lib/store/chariow";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY = 256 * 1024;

type Verification = "api_boutique" | "signature_seule";

/**
 * Notifications (Pulses) de la boutique Chariow : événement « successful.sale ».
 * - La signature HMAC du corps brut est vérifiée avant toute lecture du contenu.
 * - Si la clé API est configurée, la vente est en plus revérifiée auprès de l'API.
 * - L'accès est activé pour le compte de même adresse e-mail s'il existait avant
 *   l'achat ; sinon l'acheteur saisit son numéro de commande (sal_…).
 * Chaque notification signée est notée (Admin > Paiements). Les nouvelles tentatives
 * de la boutique sont sans effet : une vente n'est enregistrée qu'une fois.
 */
export async function POST(request: Request) {
  const secret = process.env.CHARIOW_PULSE_SECRET;
  if (!secret) return Response.json({ error: "Notifications de la boutique non configurées." }, { status: 503 });

  const raw = await request.text();
  if (raw.length > MAX_BODY) return Response.json({ error: "Corps trop volumineux." }, { status: 413 });
  if (!verifyPulseSignature(raw, request.headers.get("x-chariow-signature"), secret)) {
    return Response.json({ error: "Signature invalide." }, { status: 401 });
  }

  const db = createServiceClient();
  const deliveryId = request.headers.get("x-pulse-delivery-id")?.slice(0, 120) ?? null;
  let payload: unknown = null;
  try {
    payload = JSON.parse(raw);
  } catch {
    // Contenu illisible : noté plus bas
  }
  const event = String((payload as { event?: unknown } | null)?.event ?? request.headers.get("x-pulse-event") ?? "inconnu").slice(0, 60);
  const parsed = pulseSaleSchema.safeParse(payload);
  const saleId = parsed.success ? parsed.data.sale.id : null;
  const productId = parsed.success ? parsed.data.product.id : null;

  /** Réponse + trace dans le journal (Admin > Paiements). */
  const done = async (result: string, verification: Verification | null, status = 200) => {
    await db.from("store_pulse_deliveries").insert({ delivery_id: deliveryId, event, sale_id: saleId?.slice(0, 80) ?? null, product_id: productId?.slice(0, 80) ?? null, result, verification });
    const body = status === 200 ? { ok: true, resultat: result, verification } : { error: result };
    return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  };

  // Les autres événements (vente abandonnée, licences…) ne concernent pas l'application
  if (event !== "successful.sale") return done("evenement_ignore", null);
  // Essai envoyé depuis le tableau de bord Chariow (identifiants « test_… », champ « note ») :
  // signature valide, rien à activer
  const rawSaleId = (payload as { sale?: { id?: unknown } } | null)?.sale?.id;
  if (typeof rawSaleId === "string" && rawSaleId.startsWith("test_")) return done("vente_test", null);
  // Contenu signé mais inattendu : rien n'est activé, inutile de réessayer
  if (!parsed.success) return done("vente_illisible", null);

  let sale = {
    id: parsed.data.sale.id,
    productId: parsed.data.product.id,
    email: parsed.data.customer?.email ?? null,
    amount: parsed.data.sale.amount?.value ?? null,
    currency: parsed.data.sale.amount?.currency ?? null,
    soldAt: parsed.data.sale.completed_at ?? parsed.data.sale.created_at ?? null,
  };

  const signedStatusPaid = !parsed.data.sale.status || parsed.data.sale.status === "completed" || parsed.data.sale.status === "settled";
  let verification: Verification = "signature_seule";
  if (chariowConfigured()) {
    try {
      sale = await findPaidSale(sale.id);
      verification = "api_boutique";
    } catch (e) {
      // Boutique momentanément injoignable : réponse en erreur pour que la boutique réessaie
      if (e instanceof ChariowError && e.kind === "indisponible") return done("boutique_injoignable", null, 503);
      // Vente inconnue ou non payée selon l'API (ex. vente de test) : rien n'est activé
      if (e instanceof ChariowError && (e.kind === "introuvable" || e.kind === "non_payee")) return done(`vente_${e.kind}`, "api_boutique");
      // Clé refusée : la notification signée fait foi (signature déjà vérifiée)
    }
  }
  if (verification === "signature_seule" && !signedStatusPaid) return done("vente_non_payee", verification);

  const { data, error } = await db.rpc("record_store_sale", {
    p_sale_id: sale.id,
    p_product_id: sale.productId,
    p_email: sale.email ?? "",
    p_amount: sale.amount ?? undefined,
    p_currency: sale.currency ?? undefined,
    p_sold_at: sale.soldAt ?? undefined,
  });
  if (error) return done(`erreur : ${redactErrorMessage(error.message, 40)}`, verification, 500);
  return done(data ?? "inconnu", verification);
}
