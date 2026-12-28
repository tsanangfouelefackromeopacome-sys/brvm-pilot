"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ALERT_KINDS, MAX_ACTIVE_ALERTS } from "@/lib/market/alerts";
import { rateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./types";

const alertSchema = z
  .object({
    securityId: z.uuid({ message: "Titre invalide." }),
    kind: z.enum(ALERT_KINDS, { message: "Choisissez le type d'alerte." }),
    threshold: z.coerce.number({ message: "Indiquez un nombre." }).positive("Indiquez un nombre positif.").max(100_000_000, "Valeur trop élevée."),
  })
  .refine((v) => v.kind !== "variation" || (v.threshold >= 0.5 && v.threshold <= 50), { message: "Indiquez une variation entre 0,5 et 50 %.", path: ["threshold"] });

/**
 * Crée une alerte de cours pour le membre connecté (RLS : propriétaire uniquement) et ajoute le titre
 * à ses favoris s'il ne le suivait pas encore. Un seuil déjà franchi par le dernier cours est refusé :
 * l'alerte ne servirait à rien.
 */
export async function createPriceAlertAction(input: { securityId: string; kind: string; threshold: string | number }): Promise<ActionResult<{ followed: boolean }>> {
  const parsed = alertSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Alerte invalide." };
  const { securityId, kind, threshold } = parsed.data;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Session expirée." };
  if (!rateLimit(`price-alert:${user.id}`, 30, 60 * 60_000).ok) return { ok: false, error: "Trop d'alertes créées en peu de temps : réessayez plus tard." };

  const [{ count }, { data: last }] = await Promise.all([
    supabase.from("price_alerts").select("id", { count: "exact", head: true }).eq("user_id", user.id).is("triggered_at", null),
    supabase.from("market_prices").select("close").eq("security_id", securityId).order("price_date", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if ((count ?? 0) >= MAX_ACTIVE_ALERTS) return { ok: false, error: `Vous avez déjà ${MAX_ACTIVE_ALERTS} alertes actives : supprimez-en une avant d'en créer une autre.` };
  const close = last?.close == null ? null : Number(last.close);
  if (close != null && kind === "au_dessus" && threshold <= close) return { ok: false, error: "Le cours est déjà à ce niveau ou au-dessus : choisissez un seuil plus élevé que le dernier cours." };
  if (close != null && kind === "en_dessous" && threshold >= close) return { ok: false, error: "Le cours est déjà à ce niveau ou en dessous : choisissez un seuil plus bas que le dernier cours." };

  const { error } = await supabase.from("price_alerts").insert({ security_id: securityId, kind, threshold: Math.round(threshold * 100) / 100 });
  if (error) return { ok: false, error: error.code === "P0001" ? error.message : "Impossible de créer l'alerte." };

  // Une alerte porte sur une société suivie : ajout aux favoris si besoin
  let followed = false;
  let { data: list } = await supabase.from("watchlists").select("id").eq("user_id", user.id).order("created_at").limit(1).maybeSingle();
  if (!list) list = (await supabase.from("watchlists").insert({ user_id: user.id, name: "Mes favoris" }).select("id").single()).data;
  if (list) {
    const { data: existing } = await supabase.from("watchlist_items").select("security_id").eq("watchlist_id", list.id).eq("security_id", securityId).maybeSingle();
    if (!existing) followed = !(await supabase.from("watchlist_items").insert({ watchlist_id: list.id, security_id: securityId })).error;
  }
  revalidatePath("/marche", "layout");
  revalidatePath("/ma-selection");
  return { ok: true, data: { followed } };
}

/** Supprime une alerte du membre connecté (RLS : propriétaire uniquement). */
export async function deletePriceAlertAction(alertId: string): Promise<ActionResult> {
  const parsed = z.uuid().safeParse(alertId);
  if (!parsed.success) return { ok: false, error: "Alerte invalide." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Session expirée." };
  const { data, error } = await supabase.from("price_alerts").delete().eq("id", parsed.data).eq("user_id", user.id).select("id");
  if (error || !data?.length) return { ok: false, error: "Impossible de supprimer l'alerte." };
  revalidatePath("/marche", "layout");
  revalidatePath("/ma-selection");
  return { ok: true };
}
