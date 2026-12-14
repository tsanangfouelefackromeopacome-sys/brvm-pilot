"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./types";

/** Ajoute ou retire un titre de la liste « Mes favoris » de l'utilisateur (RLS : propriétaire uniquement). */
export async function toggleWatchlistAction(securityId: string): Promise<ActionResult<{ followed: boolean }>> {
  const parsed = z.uuid().safeParse(securityId);
  if (!parsed.success) return { ok: false, error: "Titre invalide." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Session expirée." };

  let { data: list } = await supabase.from("watchlists").select("id").eq("user_id", user.id).order("created_at").limit(1).maybeSingle();
  if (!list) {
    const created = await supabase.from("watchlists").insert({ user_id: user.id, name: "Mes favoris" }).select("id").single();
    if (created.error) return { ok: false, error: "Impossible de créer la liste de suivi." };
    list = created.data;
  }
  const { data: existing } = await supabase
    .from("watchlist_items")
    .select("security_id")
    .eq("watchlist_id", list.id)
    .eq("security_id", parsed.data)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase.from("watchlist_items").delete().eq("watchlist_id", list.id).eq("security_id", parsed.data);
    if (error) return { ok: false, error: "Impossible de retirer le titre." };
  } else {
    const { error } = await supabase.from("watchlist_items").insert({ watchlist_id: list.id, security_id: parsed.data });
    if (error) return { ok: false, error: "Impossible d'ajouter le titre." };
  }
  revalidatePath("/marche", "layout");
  revalidatePath("/ma-selection");
  return { ok: true, data: { followed: !existing } };
}

/** Ajoute ou retire un secteur de « Ma sélection » (RLS : propriétaire uniquement, secteur existant). */
export async function toggleWatchedSectorAction(sector: string): Promise<ActionResult<{ followed: boolean }>> {
  const parsed = z.string().trim().min(1).max(80).safeParse(sector);
  if (!parsed.success) return { ok: false, error: "Secteur invalide." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Session expirée." };

  const { data: known } = await supabase.from("companies").select("id").eq("sector", parsed.data).limit(1).maybeSingle();
  if (!known) return { ok: false, error: "Secteur inconnu." };

  const { data: existing } = await supabase
    .from("watched_sectors")
    .select("sector")
    .eq("user_id", user.id)
    .eq("sector", parsed.data)
    .maybeSingle();
  if (existing) {
    const { error } = await supabase.from("watched_sectors").delete().eq("user_id", user.id).eq("sector", parsed.data);
    if (error) return { ok: false, error: "Impossible de retirer le secteur." };
  } else {
    const { error } = await supabase.from("watched_sectors").insert({ user_id: user.id, sector: parsed.data });
    if (error) return { ok: false, error: "Impossible d'ajouter le secteur." };
  }
  revalidatePath("/ma-selection");
  return { ok: true, data: { followed: !existing } };
}
