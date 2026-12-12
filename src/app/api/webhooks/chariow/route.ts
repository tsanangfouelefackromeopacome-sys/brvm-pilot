import { createServiceClient } from "@/lib/supabase/admin";
import { redactErrorMessage } from "@/lib/security/redact";
import { ChariowError, chariowConfigured, findPaidSale, pulseSaleSchema, verifyPulseSignature } from "@/lib/store/chariow";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY = 256 * 1024;

/**
 * Notifications (Pulses) de la boutique Chariow : événement « successful.sale ».
 * - La signature HMAC du corps brut est vérifiée avant toute lecture du contenu.
 * - Si la clé API est configurée, la vente est en plus revérifiée auprès de l'API.
 * - L'accès est activé pour le compte de même adresse e-mail s'il existait avant
 *   l'achat ; sinon l'acheteur saisit son numéro de commande (sal_…).
 * Les nouvelles tentatives de la boutique sont sans effet : une vente n'est
 * enregistrée qu'une fois (identifiant de vente unique).
 */
export async function POST(request: Request) {
  const secret = process.env.CHARIOW_PULSE_SECRET;
  if (!secret) return Response.json({ error: "Notifications de la boutique non configurées." }, { status: 503 });

  const raw = await request.text();
  if (raw.length > MAX_BODY) return Response.json({ error: "Corps trop volumineux." }, { status: 413 });
  if (!verifyPulseSignature(raw, request.headers.get("x-chariow-signature"), secret)) {
    return Response.json({ error: "Signature invalide." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Contenu illisible." }, { status: 400 });
  }
  const event = (payload as { event?: unknown } | null)?.event;
  // Les autres événements (vente abandonnée, licences…) ne concernent pas l'application
  if (event !== "successful.sale") return Response.json({ ok: true, ignore: true });

  const parsed = pulseSaleSchema.safeParse(payload);
  if (!parsed.success) return Response.json({ error: "Vente illisible." }, { status: 400 });
  let sale = {
    id: parsed.data.sale.id,
    productId: parsed.data.product.id,
    email: parsed.data.customer?.email ?? null,
    amount: parsed.data.sale.amount?.value ?? null,
    currency: parsed.data.sale.amount?.currency ?? null,
    soldAt: parsed.data.sale.completed_at ?? parsed.data.sale.created_at ?? null,
  };

  const signedStatusPaid = !parsed.data.sale.status || parsed.data.sale.status === "completed" || parsed.data.sale.status === "settled";
  let verified = false;
  if (chariowConfigured()) {
    try {
      sale = await findPaidSale(sale.id);
      verified = true;
    } catch (e) {
      // Boutique momentanément injoignable : réponse en erreur pour que la boutique réessaie
      if (e instanceof ChariowError && e.kind === "indisponible") return Response.json({ error: "Vérification impossible, réessayez." }, { status: 503 });
      // Vente inconnue ou non payée selon l'API : rien n'est activé
      if (!(e instanceof ChariowError && e.kind === "non_configure")) return Response.json({ ok: true, ignore: true, raison: e instanceof ChariowError ? e.kind : "verification" });
      // Clé refusée : la notification signée fait foi (signature déjà vérifiée)
    }
  }
  if (!verified && !signedStatusPaid) return Response.json({ ok: true, ignore: true, raison: "non_payee" });

  const { data, error } = await createServiceClient().rpc("record_store_sale", {
    p_sale_id: sale.id,
    p_product_id: sale.productId,
    p_email: sale.email ?? "",
    p_amount: sale.amount ?? undefined,
    p_currency: sale.currency ?? undefined,
    p_sold_at: sale.soldAt ?? undefined,
  });
  if (error) return Response.json({ error: redactErrorMessage(error.message) }, { status: 500 });
  // « verification » s'affiche dans l'onglet Deliveries du Pulse : utile pour vérifier la clé API
  return Response.json({ ok: true, resultat: data, verification: verified ? "api_boutique" : "signature_seule" }, { headers: { "Cache-Control": "no-store" } });
}
