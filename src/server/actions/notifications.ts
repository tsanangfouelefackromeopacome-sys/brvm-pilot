"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./types";

const idSchema = z.uuid();

/** Marque une notification (ou toutes) comme lue. RLS : uniquement les siennes, seule la colonne read_at est modifiable. */
export async function markNotificationReadAction(id: string | "toutes"): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Session expirée." };
  let query = supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null).eq("user_id", user.id);
  if (id !== "toutes") {
    const parsed = idSchema.safeParse(id);
    if (!parsed.success) return { ok: false, error: "Identifiant invalide." };
    query = query.eq("id", parsed.data);
  }
  const { error } = await query;
  if (error) return { ok: false, error: "Impossible de mettre à jour la notification." };
  revalidatePath("/", "layout");
  return { ok: true };
}
