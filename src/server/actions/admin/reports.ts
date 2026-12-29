"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { todayISO } from "@/lib/format";
import { monthLabel, previousMonth, type ReportData } from "@/lib/market/reports";
import { redactErrorMessage } from "@/lib/security/redact";
import { createServiceClient } from "@/lib/supabase/admin";
import { getAdminContext, logAdminAction } from "@/server/admin/guard";
import { generateMonthlyReport, notifyReport, refreshDailyReport } from "@/server/jobs/market-reports";
import { zodFieldErrors, type ActionResult } from "../types";

const DENIED: ActionResult = { ok: false, error: "Accès réservé aux administrateurs." };
const idSchema = z.string().uuid();

const textSchema = z.object({
  title: z.string().trim().min(5, "Titre trop court.").max(160, "160 caractères au maximum."),
  summary: z.string().trim().min(20, "Résumé trop court.").max(6000, "6 000 caractères au maximum."),
});

function refresh(slug?: string) {
  revalidatePath("/admin/bilans");
  revalidatePath("/marche/bilans");
  if (slug) {
    revalidatePath(`/marche/bilans/${slug}`);
    revalidatePath(`/partage/bilan/${slug}`);
  }
}

function failure(error: unknown): ActionResult {
  return { ok: false, error: error instanceof Error ? redactErrorMessage(error.message) : "Opération impossible." };
}

/** Correction du titre et du résumé : le texte n'est plus remplacé par les mises à jour automatiques. */
export async function saveReportTextAction(id: string, input: { title: string; summary: string }): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Bilan introuvable." };
  const parsed = textSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez les champs.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const { data, error } = await ctx.supabase
    .from("market_reports")
    .update({ title: parsed.data.title, summary: parsed.data.summary.replace(/\r\n/g, "\n"), edited_by: ctx.userId })
    .eq("id", id)
    .select("slug")
    .single();
  if (error) return { ok: false, error: "Enregistrement impossible." };
  await logAdminAction(ctx, "bilan_modifie", "market_report", id, { bilan: data.slug });
  refresh(data.slug);
  return { ok: true, message: "Texte enregistré." };
}

/** Masquer un bilan (il disparaît des pages et du plan du site) ou le réafficher. */
export async function setReportStatusAction(id: string, published: boolean): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Bilan introuvable." };
  const { data, error } = await ctx.supabase.from("market_reports").update({ status: published ? "publie" : "masque" }).eq("id", id).select("slug").single();
  if (error) return { ok: false, error: "Modification impossible." };
  await logAdminAction(ctx, published ? "bilan_affiche" : "bilan_masque", "market_report", id, { bilan: data.slug });
  refresh(data.slug);
  return { ok: true, message: published ? "Bilan affiché." : "Bilan masqué." };
}

/**
 * Régénère un bilan à partir des données enregistrées : chiffres à jour et texte automatique
 * (la correction manuelle éventuelle est abandonnée). Aucune notification n'est envoyée.
 */
export async function regenerateReportAction(id: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Bilan introuvable." };
  const { data: report } = await ctx.supabase.from("market_reports").select("id, kind, slug, period_end").eq("id", id).maybeSingle();
  if (!report) return { ok: false, error: "Bilan introuvable." };
  try {
    const db = createServiceClient();
    let message = "Bilan régénéré.";
    if (report.kind === "seance") {
      await db.from("market_reports").update({ edited_by: null }).eq("id", id);
      const row = await refreshDailyReport(db, report.period_end, { rewrite: true });
      message = row?.ai_generated ? "Bilan régénéré (texte rédigé par l'IA et contrôlé)." : "Bilan régénéré (texte type).";
    } else {
      const result = await generateMonthlyReport(db, todayISO(), { force: true, month: report.slug.slice(5), notify: false });
      if ("skipped" in result) return { ok: false, error: `Bilan non régénéré : ${result.skipped}.` };
      message = result.ai ? "Bilan régénéré (texte rédigé par l'IA et contrôlé)." : `Bilan régénéré (${result.note ?? "texte type"}).`;
    }
    await logAdminAction(ctx, "bilan_regenere", "market_report", id, { bilan: report.slug });
    refresh(report.slug);
    return { ok: true, message };
  } catch (error) {
    return failure(error);
  }
}

/** Prépare tout de suite le bilan du mois écoulé (sans notification : à envoyer après relecture). */
export async function prepareMonthlyReportAction(): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const today = todayISO();
  const month = previousMonth(today);
  try {
    const result = await generateMonthlyReport(createServiceClient(), today, { force: true, month, notify: false });
    if ("skipped" in result) return { ok: false, error: `Bilan de ${monthLabel(month)} non préparé : ${result.skipped}.` };
    await logAdminAction(ctx, "bilan_mois_prepare", "market_report", null, { mois: month, ia: result.ai });
    refresh(result.slug);
    return { ok: true, message: `Bilan de ${monthLabel(month)} prêt${result.ai ? " (texte rédigé par l'IA et contrôlé)" : ` (${result.note ?? "texte type"})`}. Relisez-le puis envoyez-le aux membres.` };
  } catch (error) {
    return failure(error);
  }
}

/** Envoie aux membres la notification d'un bilan du mois qui ne leur a pas encore été annoncé. */
export async function notifyMonthlyReportAction(id: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Bilan introuvable." };
  const db = createServiceClient();
  const { data: report } = await db.from("market_reports").select("*").eq("id", id).maybeSingle();
  if (!report || report.kind !== "mois") return { ok: false, error: "Bilan du mois introuvable." };
  if (report.status !== "publie") return { ok: false, error: "Affichez d'abord ce bilan." };
  if (report.notified_at) return { ok: false, error: "Ce bilan a déjà été envoyé aux membres." };
  try {
    const result = await notifyReport(db, report, report.data as unknown as ReportData, `Bilan du mois de ${monthLabel(report.slug.slice(5))}`);
    await logAdminAction(ctx, "bilan_notifie", "market_report", id, { bilan: report.slug, destinataires: result.sent });
    refresh(report.slug);
    return { ok: true, message: `Notification envoyée à ${result.sent} membre${result.sent > 1 ? "s" : ""}.` };
  } catch (error) {
    return failure(error);
  }
}
