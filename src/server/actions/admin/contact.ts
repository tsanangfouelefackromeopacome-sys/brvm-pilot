"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAdminContext, logAdminAction } from "@/server/admin/guard";
import type { ActionResult } from "../types";

const DENIED: ActionResult = { ok: false, error: "Accès réservé aux administrateurs." };
const idSchema = z.uuid();
const statusSchema = z.enum(["nouveau", "traite", "archive"]);

export async function setContactStatusAction(id: string, status: "nouveau" | "traite" | "archive"): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success || !statusSchema.safeParse(status).success) return { ok: false, error: "Requête invalide." };
  const handled = status === "nouveau" ? { handled_by: null, handled_at: null } : { handled_by: ctx.userId, handled_at: new Date().toISOString() };
  const { error } = await ctx.supabase.from("contact_messages").update({ status, ...handled }).eq("id", id);
  if (error) return { ok: false, error: "Mise à jour impossible." };
  await logAdminAction(ctx, `contact_${status}`, "contact_message", id);
  revalidatePath("/admin", "layout");
  return { ok: true, message: status === "traite" ? "Message marqué comme traité." : status === "archive" ? "Message archivé." : "Message remis à traiter." };
}

export async function deleteContactMessageAction(id: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Message invalide." };
  const { data, error } = await ctx.supabase.from("contact_messages").delete().eq("id", id).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: "Suppression impossible." };
  await logAdminAction(ctx, "contact_supprime", "contact_message", id);
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Message supprimé." };
}
