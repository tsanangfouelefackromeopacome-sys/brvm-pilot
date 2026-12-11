"use server";

import { rateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { pushSubscriptionSchema } from "@/lib/validation/push";
import { deliverPush } from "@/server/push";
import type { ActionResult } from "./types";

async function currentUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

/** Rattache l'appareil (abonnement du navigateur) au membre connecté. */
export async function savePushSubscriptionAction(input: unknown): Promise<ActionResult> {
  const { supabase, user } = await currentUser();
  if (!user) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  if (!rateLimit(`push-enregistrement:${user.id}`, 10, 60_000).ok) return { ok: false, error: "Trop de tentatives. Réessayez dans une minute." };
  const parsed = pushSubscriptionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Ce navigateur n'est pas pris en charge pour les notifications." };
  const { endpoint, keys } = parsed.data;
  const { error } = await supabase.rpc("register_push_subscription", { p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth });
  if (error) {
    return {
      ok: false,
      error: error.code === "P0001" ? "Vous avez déjà 10 appareils enregistrés. Désactivez les notifications sur l'un d'eux." : "Impossible d'enregistrer cet appareil.",
    };
  }
  return { ok: true };
}

/** Retire l'appareil (RLS : uniquement les siens). */
export async function deletePushSubscriptionAction(endpoint: unknown): Promise<ActionResult> {
  const { supabase, user } = await currentUser();
  if (!user) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  if (typeof endpoint !== "string" || endpoint.length > 1000) return { ok: false, error: "Appareil inconnu." };
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  if (error) return { ok: false, error: "Impossible de désactiver cet appareil." };
  return { ok: true };
}

/** Notification d'essai envoyée aux appareils du membre connecté. */
export async function sendTestPushAction(): Promise<ActionResult> {
  const { supabase, user } = await currentUser();
  if (!user) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  if (!rateLimit(`push-essai:${user.id}`, 3, 10 * 60_000).ok) return { ok: false, error: "Trois essais maximum toutes les 10 minutes." };
  const { data: targets } = await supabase.from("push_subscriptions").select("id, endpoint, p256dh, auth");
  if (!targets?.length) return { ok: false, error: "Aucun appareil activé. Activez d'abord les notifications." };
  try {
    const res = await deliverPush(targets, {
      title: "BRVM PILOT",
      body: "Essai réussi : le bilan du soir arrivera ainsi après chaque séance de bourse.",
      url: "/tableau-de-bord#bilan",
      tag: "essai",
    });
    if (res.gone.length) await supabase.from("push_subscriptions").delete().in("id", res.gone);
    if (!res.configured) return { ok: false, error: "Les notifications ne sont pas encore configurées sur le serveur." };
    if (res.sent === 0) return { ok: false, error: "L'envoi a échoué. Désactivez puis réactivez les notifications sur cet appareil." };
    return { ok: true, message: "Notification envoyée : elle doit apparaître dans quelques secondes." };
  } catch {
    return { ok: false, error: "L'envoi a échoué. Réessayez plus tard." };
  }
}
