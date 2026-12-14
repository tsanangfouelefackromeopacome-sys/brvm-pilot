"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAdminContext, logAdminAction } from "@/server/admin/guard";
import type { ActionResult } from "../types";

const DENIED: ActionResult = { ok: false, error: "Accès réservé aux administrateurs." };
const keySchema = z.object({ actorId: z.uuid(), userId: z.uuid() });
const statusSchema = z.enum(["publie", "rejete", "en_attente"]);

const MESSAGE = { publie: "Avis publié.", rejete: "Avis rejeté : il n'est plus montré ni compté.", en_attente: "Avis remis en relecture." };

/** Modération d'un avis : publier, rejeter ou remettre en relecture (le texte du membre n'est jamais modifié). */
export async function moderateActorReviewAction(actorId: string, userId: string, status: "publie" | "rejete" | "en_attente"): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!keySchema.safeParse({ actorId, userId }).success || !statusSchema.safeParse(status).success) return { ok: false, error: "Requête invalide." };
  const { data, error } = await ctx.supabase
    .from("actor_reviews")
    .update({ status })
    .eq("actor_id", actorId)
    .eq("user_id", userId)
    .select("status")
    .maybeSingle();
  if (error || !data) return { ok: false, error: "Mise à jour impossible." };
  await logAdminAction(ctx, `avis_${status}`, "actor_review", actorId, { user_id: userId });
  revalidatePath("/admin", "layout");
  revalidatePath("/actualites/agrees");
  return { ok: true, message: MESSAGE[status] };
}

export async function deleteActorReviewAdminAction(actorId: string, userId: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!keySchema.safeParse({ actorId, userId }).success) return { ok: false, error: "Requête invalide." };
  const { data, error } = await ctx.supabase.from("actor_reviews").delete().eq("actor_id", actorId).eq("user_id", userId).select("actor_id").maybeSingle();
  if (error || !data) return { ok: false, error: "Suppression impossible." };
  await logAdminAction(ctx, "avis_supprime", "actor_review", actorId, { user_id: userId });
  revalidatePath("/admin", "layout");
  revalidatePath("/actualites/agrees");
  return { ok: true, message: "Avis supprimé." };
}
