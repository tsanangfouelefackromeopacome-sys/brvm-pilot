"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { FeedFetchError, assertPublicHttpsUrl } from "@/lib/news/fetch-feed";
import { rateLimit } from "@/lib/rate-limit";
import { newsSchema, newsSourceSchema, type NewsInput, type NewsSourceInput } from "@/lib/validation/news";
import { getAdminContext, logAdminAction } from "@/server/admin/guard";
import { syncNewsSource } from "@/server/jobs/news-sync";
import { zodFieldErrors, type ActionResult } from "../types";

const DENIED: ActionResult = { ok: false, error: "Accès réservé aux administrateurs." };
const idSchema = z.uuid();

function revalidateNews() {
  revalidatePath("/actualites");
  revalidatePath("/tableau-de-bord");
  revalidatePath("/admin/actualites");
  revalidatePath("/admin/sources");
}

// -----------------------------------------------------------------------------
// Articles
// -----------------------------------------------------------------------------

export async function saveNewsAction(id: string | null, input: NewsInput): Promise<ActionResult<{ id: string }>> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (id !== null && !idSchema.safeParse(id).success) return { ok: false, error: "Actualité invalide." };
  const parsed = newsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const v = parsed.data;

  const row = {
    category: v.category,
    title: v.title,
    source_name: v.sourceName,
    original_url: v.originalUrl,
    summary: v.summary,
    published_at: v.publishedAt,
    status: v.status,
  };
  const { data, error } = id
    ? await ctx.supabase.from("news_articles").update(row).eq("id", id).select("id").single()
    : await ctx.supabase.from("news_articles").insert({ ...row, is_demo: false, created_by: ctx.userId }).select("id").single();
  if (error?.code === "23505") {
    return { ok: false, error: "Cet article est déjà enregistré.", fieldErrors: { originalUrl: ["Lien déjà utilisé par une autre actualité."] } };
  }
  if (error || !data) return { ok: false, error: "Enregistrement impossible. Vérifiez les champs et réessayez." };

  await logAdminAction(ctx, id ? "actualite_modifiee" : "actualite_creee", "news_article", data.id, { status: v.status, title: v.title });
  revalidateNews();
  return { ok: true, message: v.status === "publie" ? "Actualité publiée." : "Actualité enregistrée.", data: { id: data.id } };
}

/** Archiver / remettre en brouillon. La publication passe toujours par l'éditeur (résumé original confirmé). */
export async function setNewsStatusAction(id: string, status: "brouillon" | "archive"): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success || !["brouillon", "archive"].includes(status)) return { ok: false, error: "Requête invalide." };
  const { error } = await ctx.supabase.from("news_articles").update({ status }).eq("id", id);
  if (error) return { ok: false, error: "Mise à jour impossible." };
  await logAdminAction(ctx, status === "archive" ? "actualite_archivee" : "actualite_brouillon", "news_article", id);
  revalidateNews();
  return { ok: true, message: status === "archive" ? "Actualité archivée." : "Actualité remise en brouillon." };
}

export async function deleteNewsAction(id: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Actualité invalide." };
  const { data, error } = await ctx.supabase.from("news_articles").delete().eq("id", id).select("title").maybeSingle();
  if (error || !data) return { ok: false, error: "Suppression impossible." };
  await logAdminAction(ctx, "actualite_supprimee", "news_article", id, { title: data.title });
  revalidateNews();
  return { ok: true, message: "Actualité supprimée." };
}

// -----------------------------------------------------------------------------
// Sources RSS autorisées
// -----------------------------------------------------------------------------

function sourceCode(name: string) {
  const base = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 28);
  return `rss_${base || "source"}_${Math.random().toString(36).slice(2, 6)}`;
}

export async function createNewsSourceAction(input: NewsSourceInput): Promise<ActionResult<{ id: string }>> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const parsed = newsSourceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const v = parsed.data;
  try {
    assertPublicHttpsUrl(v.url);
  } catch (e) {
    return { ok: false, error: e instanceof FeedFetchError ? e.message : "Adresse invalide.", fieldErrors: { url: ["Adresse non autorisée."] } };
  }
  const { data, error } = await ctx.supabase
    .from("data_sources")
    .insert({
      code: sourceCode(v.name),
      name: v.name,
      kind: "actualites",
      provider: "rss_autorise",
      is_demo: false,
      is_enabled: false,
      url: v.url,
      license_note: v.licenseNote,
      news_category: v.newsCategory,
      status: "inactif",
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Enregistrement de la source impossible." };
  await logAdminAction(ctx, "source_creee", "data_source", data.id, { name: v.name, url: v.url });
  revalidateNews();
  return { ok: true, message: "Source enregistrée (désactivée). Testez-la, puis activez-la.", data: { id: data.id } };
}

async function getRssSource(ctx: NonNullable<Awaited<ReturnType<typeof getAdminContext>>>, id: string) {
  if (!idSchema.safeParse(id).success) return null;
  const { data } = await ctx.supabase.from("data_sources").select("id, name, url, news_category, provider").eq("id", id).maybeSingle();
  return data && data.provider === "rss_autorise" ? data : null;
}

export async function setNewsSourceEnabledAction(id: string, enabled: boolean): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const source = await getRssSource(ctx, id);
  if (!source) return { ok: false, error: "Seules les sources RSS déclarées ici peuvent être activées depuis l'administration." };
  const { error } = await ctx.supabase
    .from("data_sources")
    .update({ is_enabled: Boolean(enabled), ...(enabled ? {} : { status: "inactif" as const }) })
    .eq("id", id);
  if (error) return { ok: false, error: "Mise à jour impossible." };
  await logAdminAction(ctx, enabled ? "source_activee" : "source_desactivee", "data_source", id, { name: source.name });
  revalidateNews();
  return { ok: true, message: enabled ? "Source activée : elle sera synchronisée chaque jour de séance." : "Source désactivée." };
}

export async function syncNewsSourceNowAction(id: string): Promise<ActionResult<{ imported: number }>> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const limit = rateLimit(`news-sync:${ctx.userId}`, 6, 10 * 60_000);
  if (!limit.ok) return { ok: false, error: `Trop de synchronisations. Réessayez dans ${Math.ceil(limit.retryAfterSec / 60)} min.` };
  const source = await getRssSource(ctx, id);
  if (!source) return { ok: false, error: "Source introuvable." };
  const result = await syncNewsSource(ctx.supabase, source);
  await logAdminAction(ctx, "source_synchronisee", "data_source", id, { imported: result.imported, status: result.status });
  revalidateNews();
  if (result.status === "erreur") return { ok: false, error: `Synchronisation impossible : ${result.error}` };
  return {
    ok: true,
    message: result.imported ? `${result.imported} article(s) importé(s) en brouillon.` : "Aucun nouvel article.",
    data: { imported: result.imported },
  };
}

export async function deleteNewsSourceAction(id: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const source = await getRssSource(ctx, id);
  if (!source) return { ok: false, error: "Seules les sources RSS déclarées ici peuvent être supprimées." };
  const { error } = await ctx.supabase.from("data_sources").delete().eq("id", id);
  if (error) return { ok: false, error: "Suppression impossible." };
  await logAdminAction(ctx, "source_supprimee", "data_source", id, { name: source.name });
  revalidateNews();
  return { ok: true, message: "Source supprimée. Les articles déjà importés sont conservés." };
}
