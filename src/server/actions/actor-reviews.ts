"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { actorReviewSchema } from "@/lib/news/actors";
import { createClient } from "@/lib/supabase/server";
import { zodFieldErrors, type ActionResult } from "./types";

export interface ActorReviewsData {
  /** Commentaires relus et publiés (anonymes). */
  reviews: { rating: number; comment: string; updatedAt: string }[];
  /** Avis du membre connecté, s'il en a donné un. */
  mine: { rating: number; comment: string | null; status: string } | null;
}

const idSchema = z.uuid();

/** Commentaires publiés d'un acteur et avis du membre connecté (lecture à l'ouverture de la fiche). */
export async function loadActorReviewsAction(actorId: string): Promise<ActionResult<ActorReviewsData>> {
  if (!idSchema.safeParse(actorId).success) return { ok: false, error: "Acteur inconnu." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  const [published, mine] = await Promise.all([
    supabase.rpc("actor_public_reviews", { p_actor: actorId, p_limit: 30 }),
    supabase.from("actor_reviews").select("rating, comment, status").eq("actor_id", actorId).eq("user_id", user.id).maybeSingle(),
  ]);
  if (published.error) return { ok: false, error: "Les avis ne peuvent pas être chargés pour le moment." };
  return {
    ok: true,
    data: {
      reviews: (published.data ?? []).map((r) => ({ rating: r.rating, comment: r.comment, updatedAt: r.updated_at })),
      mine: mine.data ?? null,
    },
  };
}

/** Enregistre (ou modifie) la note du membre ; le commentaire repasse en relecture s'il change. */
export async function saveActorReviewAction(input: { actorId: string; rating: number; comment: string }): Promise<ActionResult<{ status: string }>> {
  const parsed = actorReviewSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Avis invalide.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  const { actorId, rating, comment } = parsed.data;
  const { data, error } = await supabase
    .from("actor_reviews")
    .upsert({ actor_id: actorId, user_id: user.id, rating, comment: comment || null }, { onConflict: "actor_id,user_id" })
    .select("status, comment")
    .single();
  if (error || !data) return { ok: false, error: "Votre avis n'a pas pu être enregistré." };
  revalidatePath("/actualites/agrees");
  revalidatePath("/admin/avis");
  const waiting = data.comment && data.status === "en_attente";
  return {
    ok: true,
    data: { status: data.status },
    message: waiting
      ? "Merci ! Votre note compte dès maintenant ; votre commentaire sera visible après relecture."
      : "Merci ! Votre note est enregistrée.",
  };
}

/** Retire l'avis du membre connecté. */
export async function deleteActorReviewAction(actorId: string): Promise<ActionResult> {
  if (!idSchema.safeParse(actorId).success) return { ok: false, error: "Acteur inconnu." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  const { error } = await supabase.from("actor_reviews").delete().eq("actor_id", actorId).eq("user_id", user.id);
  if (error) return { ok: false, error: "Votre avis n'a pas pu être retiré." };
  revalidatePath("/actualites/agrees");
  revalidatePath("/admin/avis");
  return { ok: true, message: "Votre avis a été retiré." };
}
