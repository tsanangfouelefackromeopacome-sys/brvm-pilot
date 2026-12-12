"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createServiceClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { ChariowError, findPaidSale, purchaseCodeKey, purchaseCodeSchema } from "@/lib/store/chariow";
import { rateLimit } from "@/lib/rate-limit";
import { subscriptionRequestSchema, type SubscriptionRequestInput } from "@/lib/validation/subscription";
import { trackEventAction } from "./events";
import { zodFieldErrors, type ActionResult } from "./types";

/** Déclaration d'un paiement d'abonnement : reste « en attente » jusqu'à la vérification par un administrateur. */
export async function requestSubscriptionAction(input: SubscriptionRequestInput): Promise<ActionResult> {
  const parsed = subscriptionRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Votre session a expiré. Reconnectez-vous." };
  if (!rateLimit(`abonnement:${user.id}`, 5, 60 * 60 * 1000).ok) return { ok: false, error: "Trop de demandes. Réessayez plus tard." };
  // Numéro de commande de la boutique : vérification automatique d'abord
  if (parsed.data.method === "lien_externe" && purchaseCodeSchema.safeParse(parsed.data.reference).success) return claimStorePurchaseAction(parsed.data.reference, parsed.data.planCode);

  const { error } = await supabase.rpc("request_subscription", {
    p_plan_code: parsed.data.planCode,
    p_method: parsed.data.method,
    p_reference: parsed.data.reference,
  });
  if (error) {
    if (error.code === "BP001") return { ok: false, error: "Cette référence a déjà été utilisée par un autre compte. Contactez le fondateur si c'est une erreur." };
    if (error.code === "BP002") return { ok: false, error: "Cette référence a déjà activé votre accès." };
    if (error.code === "23505") return { ok: false, error: "Une demande est déjà en cours de vérification." };
    if (error.code === "P0002") return { ok: false, error: "Cette offre n'est pas disponible." };
    return { ok: false, error: "Impossible d'enregistrer votre demande. Réessayez." };
  }
  await trackEventAction({ eventType: "clic_abonnement", entityType: "subscription_plan", entityId: parsed.data.planCode });
  revalidatePath("/profil/abonnement");
  return { ok: true, message: "Demande enregistrée. Votre accès sera activé dès la vérification de votre achat." };
}

export async function cancelSubscriptionRequestAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Demande invalide." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_subscription_request", { p_subscription_id: id });
  if (error) return { ok: false, error: "Impossible d'annuler cette demande." };
  revalidatePath("/profil/abonnement");
  return { ok: true, message: "Demande annulée." };
}

const PLAN_CODES = ["premium", "expert"] as const;

/** Message d'erreur des fonctions d'activation (contrôles en base) */
function claimError(code: string | undefined): string | null {
  if (code === "BP001" || code === "23505") return "Ce numéro de commande a déjà servi à activer un autre compte. Chaque achat n'active qu'un seul compte : contactez le fondateur si c'est une erreur.";
  if (code === "BP002") return "Ce numéro de commande a déjà activé votre accès.";
  if (code === "P0002") return "Cette commande ne correspond à aucune offre BRVM PILOT.";
  return null;
}

/**
 * Activation par numéro de commande (reçu par e-mail après l'achat sur la boutique) :
 * 1. la vente est vérifiée auprès de l'API de la boutique, ou retrouvée parmi les ventes
 *    déjà notifiées par la boutique (notification signée) → accès actif 12 mois ;
 * 2. sinon le numéro est enregistré « en attente » : l'accès s'active tout seul dès que la
 *    boutique notifie la vente, et le fondateur peut le valider lui-même entre-temps.
 * Un numéro n'active qu'un seul compte (contrôles en base, quel que soit le chemin).
 */
export async function claimStorePurchaseAction(code: string, planCode: string = "premium"): Promise<ActionResult> {
  const parsed = purchaseCodeSchema.safeParse(code);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Code invalide.", fieldErrors: { code: [parsed.error.issues[0]?.message ?? "Code invalide."] } };
  const plan = (PLAN_CODES as readonly string[]).includes(planCode) ? planCode : "premium";
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Votre session a expiré. Reconnectez-vous." };
  if (!rateLimit(`code-achat:${user.id}`, 8, 60 * 60 * 1000).ok) return { ok: false, error: "Trop d'essais. Réessayez dans une heure ou contactez le fondateur." };

  const service = createServiceClient();
  let sale: { id: string; productId: string; email: string | null; amount: number | null; currency: string | null; soldAt: string | null } | null = null;
  try {
    sale = await findPaidSale(parsed.data);
  } catch (e) {
    if (!(e instanceof ChariowError)) console.error("[boutique] vérification de la commande", e);
  }
  if (!sale) {
    // API indisponible ou vente non trouvée : la boutique l'a-t-elle déjà notifiée (notification signée) ?
    const { data: notified } = await service
      .from("store_purchases")
      .select("sale_id, store_product_id, customer_email, amount, currency, sold_at")
      .eq("code_key", purchaseCodeKey(parsed.data))
      .maybeSingle();
    if (notified)
      sale = { id: notified.sale_id, productId: notified.store_product_id, email: notified.customer_email, amount: notified.amount, currency: notified.currency, soldAt: notified.sold_at };
  }

  if (!sale) {
    // Pas encore confirmée : numéro enregistré, activation automatique à la notification de la boutique
    const { error } = await supabase.rpc("request_subscription", { p_plan_code: plan, p_method: "lien_externe", p_reference: parsed.data });
    if (error) {
      if (error.code === "23505" && /demande/i.test(error.message)) return { ok: false, error: "Une demande est déjà en cours de vérification pour votre compte." };
      return { ok: false, error: claimError(error.code) ?? "Impossible d'enregistrer votre numéro de commande. Réessayez." };
    }
    await trackEventAction({ eventType: "clic_abonnement", entityType: "subscription_plan", entityId: plan });
    revalidatePath("/profil/abonnement");
    return {
      ok: true,
      message:
        "Numéro de commande enregistré. Votre accès s'activera automatiquement dès que la boutique confirmera l'achat (en général quelques minutes) ; sinon le fondateur vérifie votre achat et l'active. Vous recevrez une notification.",
    };
  }

  const { data: subId, error } = await service.rpc("claim_store_sale", {
    p_user_id: user.id,
    p_sale_id: sale.id,
    p_product_id: sale.productId,
    p_email: sale.email ?? "",
    p_amount: sale.amount ?? undefined,
    p_currency: sale.currency ?? undefined,
    p_sold_at: sale.soldAt ?? undefined,
  });
  if (error) return { ok: false, error: claimError(error.code) ?? "Activation impossible. Réessayez ou contactez le fondateur." };
  const { data: sub } = subId ? await service.from("subscriptions").select("ends_at").eq("id", subId).maybeSingle() : { data: null };
  await trackEventAction({ eventType: "clic_abonnement", entityType: "store_purchase", entityId: sale.productId });
  revalidatePath("/profil/abonnement");
  revalidatePath("/", "layout");
  return { ok: true, message: `Achat confirmé par la boutique : votre accès est actif${sub?.ends_at ? ` jusqu'au ${formatDate(sub.ends_at)}` : ""} !` };
}
