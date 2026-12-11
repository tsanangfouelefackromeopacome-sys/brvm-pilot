"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createServiceClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { ChariowError, findPaidSale, purchaseCodeSchema } from "@/lib/store/chariow";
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

  const { error } = await supabase.rpc("request_subscription", {
    p_plan_code: parsed.data.planCode,
    p_method: parsed.data.method,
    p_reference: parsed.data.reference,
  });
  if (error) {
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

/**
 * Activation automatique : le membre saisit le code de sa commande, le serveur vérifie la
 * vente auprès de l'API de la boutique (payée, produit reconnu), puis active l'offre.
 * Une vente n'active qu'un seul compte (contrôle en base).
 */
export async function claimStorePurchaseAction(code: string): Promise<ActionResult> {
  const parsed = purchaseCodeSchema.safeParse(code);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Code invalide.", fieldErrors: { code: [parsed.error.issues[0]?.message ?? "Code invalide."] } };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Votre session a expiré. Reconnectez-vous." };
  if (!rateLimit(`code-achat:${user.id}`, 8, 60 * 60 * 1000).ok) return { ok: false, error: "Trop d'essais. Réessayez dans une heure ou contactez le fondateur." };

  let sale;
  try {
    sale = await findPaidSale(parsed.data);
  } catch (e) {
    if (e instanceof ChariowError) {
      if (e.kind === "introuvable") return { ok: false, error: "Commande introuvable. Vérifiez le code dans l'e-mail de confirmation de la boutique (numéro de commande ou de transaction)." };
      if (e.kind === "non_payee") return { ok: false, error: "Cette commande n'est pas encore confirmée comme payée par la boutique. Réessayez dans quelques minutes." };
      if (e.kind === "non_configure") return { ok: false, error: "La vérification automatique est momentanément indisponible. Utilisez « Autre moyen : demande vérifiée par l'équipe » ci-dessous, ou contactez le fondateur." };
      return { ok: false, error: "La boutique ne répond pas pour le moment. Réessayez dans quelques minutes." };
    }
    return { ok: false, error: "Vérification impossible pour le moment." };
  }

  const { error } = await createServiceClient().rpc("claim_store_sale", {
    p_user_id: user.id,
    p_sale_id: sale.id,
    p_product_id: sale.productId,
    p_email: sale.email ?? "",
    p_amount: sale.amount ?? undefined,
    p_currency: sale.currency ?? undefined,
    p_sold_at: sale.soldAt ?? undefined,
  });
  if (error) {
    if (error.code === "23505") return { ok: false, error: "Cette commande a déjà servi à activer un autre compte. Contactez le fondateur si c'est une erreur." };
    if (error.code === "P0002") return { ok: false, error: "Cette commande ne correspond à aucune offre BRVM PILOT." };
    return { ok: false, error: "Activation impossible. Réessayez ou contactez le fondateur." };
  }
  await trackEventAction({ eventType: "clic_abonnement", entityType: "store_purchase", entityId: sale.productId });
  revalidatePath("/profil/abonnement");
  revalidatePath("/", "layout");
  return { ok: true, message: "Achat confirmé par la boutique : votre accès est actif !" };
}
