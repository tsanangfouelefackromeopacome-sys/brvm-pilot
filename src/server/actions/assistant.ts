"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./types";

export async function deleteConversationAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Conversation invalide." };
  const supabase = await createClient();
  const { error, count } = await supabase.from("ai_conversations").delete({ count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "Suppression impossible." };
  revalidatePath("/assistant");
  return { ok: true, message: "Conversation supprimée." };
}

/** Autorise (ou non) l'assistant à lire le portefeuille de l'utilisateur. Désactivé par défaut. */
export async function setAiPortfolioAccessAction(enabled: boolean): Promise<ActionResult> {
  if (typeof enabled !== "boolean") return { ok: false, error: "Valeur invalide." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Votre session a expiré." };
  const { error } = await supabase.from("profiles").update({ ai_portfolio_access: enabled }).eq("id", user.id);
  if (error) return { ok: false, error: "Mise à jour impossible." };
  revalidatePath("/assistant");
  revalidatePath("/profil");
  return { ok: true, message: enabled ? "L'assistant peut consulter votre portefeuille." : "L'assistant n'a plus accès à votre portefeuille." };
}
