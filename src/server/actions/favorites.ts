"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./types";

const schema = z.object({
  entityType: z.enum(["inspiration_post", "quote", "glossary_term", "lesson", "news_article"]),
  entityId: z.uuid(),
});

/** Ajoute ou retire un contenu des favoris (RLS : chaque utilisateur ne voit que ses favoris). */
export async function toggleFavoriteAction(input: z.input<typeof schema>): Promise<ActionResult<{ favorite: boolean }>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Contenu invalide." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Connectez-vous pour enregistrer vos favoris." };
  const { entityType, entityId } = parsed.data;

  const { data: existing } = await supabase.from("favorites").select("id").eq("entity_type", entityType).eq("entity_id", entityId).maybeSingle();
  if (existing) {
    const { error } = await supabase.from("favorites").delete().eq("id", existing.id);
    if (error) return { ok: false, error: "Impossible de retirer ce favori." };
  } else {
    const { error } = await supabase.from("favorites").insert({ entity_type: entityType, entity_id: entityId });
    if (error) return { ok: false, error: "Impossible d'ajouter ce favori." };
  }
  revalidatePath("/inspiration", "layout");
  return { ok: true, data: { favorite: !existing } };
}
