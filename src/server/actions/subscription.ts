"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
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
  return { ok: true, message: "Demande enregistrée. Votre accès sera activé dès la vérification du paiement." };
}

export async function cancelSubscriptionRequestAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Demande invalide." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_subscription_request", { p_subscription_id: id });
  if (error) return { ok: false, error: "Impossible d'annuler cette demande." };
  revalidatePath("/profil/abonnement");
  return { ok: true, message: "Demande annulée." };
}
