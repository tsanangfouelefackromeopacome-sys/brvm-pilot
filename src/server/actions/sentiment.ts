"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./types";

const voteSchema = z.object({
  securityId: z.uuid(),
  opinion: z.enum(["achat", "vente", "conserver"]),
});

/** Enregistre (ou remplace) l'avis du membre sur une action. La date est fixée par la base. */
export async function setSentimentAction(
  input: unknown,
): Promise<ActionResult> {
  const parsed = voteSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, error: "Choisissez Achat, Vente ou Conserver." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return { ok: false, error: "Connectez-vous pour donner votre avis." };
  const { data: security } = await supabase
    .from("securities")
    .select("id")
    .eq("id", parsed.data.securityId)
    .maybeSingle();
  if (!security) return { ok: false, error: "Action introuvable." };
  const { error } = await supabase
    .from("stock_sentiments")
    .upsert(
      {
        user_id: user.id,
        security_id: parsed.data.securityId,
        opinion: parsed.data.opinion,
      },
      { onConflict: "user_id,security_id" },
    );
  if (error)
    return { ok: false, error: "Enregistrement impossible. Réessayez." };
  revalidatePath("/marche/[symbole]", "page");
  return { ok: true, message: "Votre avis est enregistré pour 30 jours." };
}

export async function clearSentimentAction(
  securityId: string,
): Promise<ActionResult> {
  if (!z.uuid().safeParse(securityId).success)
    return { ok: false, error: "Action introuvable." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Session expirée : reconnectez-vous." };
  const { error } = await supabase
    .from("stock_sentiments")
    .delete()
    .eq("security_id", securityId)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: "Suppression impossible." };
  revalidatePath("/marche/[symbole]", "page");
  return { ok: true, message: "Votre avis est retiré." };
}
