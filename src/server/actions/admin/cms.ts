"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { POST_SUGGESTION_SYSTEM_PROMPT, parsePostSuggestion } from "@/lib/ai/prompts";
import { getAiProvider } from "@/lib/ai/provider";
import { AiProviderError } from "@/lib/ai/types";
import { todayISO } from "@/lib/format";
import { rateLimit } from "@/lib/rate-limit";
import { glossarySchema, postSchema, quoteSchema, videoSchema, type GlossaryInput, type PostInput, type QuoteInput, type VideoInput } from "@/lib/validation/cms";
import { getAdminContext, logAdminAction } from "@/server/admin/guard";
import { zodFieldErrors, type ActionResult } from "../types";

const DENIED: ActionResult = { ok: false, error: "Accès réservé aux administrateurs." };
const idSchema = z.uuid();

function revalidateInspiration() {
  revalidatePath("/inspiration", "layout");
  revalidatePath("/admin/inspiration", "layout");
  revalidatePath("/tableau-de-bord");
}

// -----------------------------------------------------------------------------
// Publications
// -----------------------------------------------------------------------------

export async function savePostAction(id: string | null, input: PostInput): Promise<ActionResult<{ id: string }>> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (id !== null && !idSchema.safeParse(id).success) return { ok: false, error: "Publication invalide." };
  const parsed = postSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const v = parsed.data;

  let aiGenerated = false;
  let alreadyValidated = false;
  if (id) {
    const { data: existing } = await ctx.supabase.from("inspiration_posts").select("ai_generated, validated_by").eq("id", id).maybeSingle();
    if (!existing) return { ok: false, error: "Publication introuvable." };
    aiGenerated = existing.ai_generated;
    alreadyValidated = Boolean(existing.validated_by);
  }

  // Une suggestion IA ne peut être publiée qu'après validation humaine explicite
  const publishing = v.status === "publie";
  if (publishing && aiGenerated && !alreadyValidated && !v.humanValidated) {
    return { ok: false, error: "Relisez et validez cette suggestion IA avant de la publier.", fieldErrors: { humanValidated: ["Validation requise."] } };
  }
  const status = publishing && v.publishDate > todayISO() ? "programme" : v.status;
  const validation =
    (v.humanValidated || publishing) && !alreadyValidated ? { validated_by: ctx.userId, validated_at: new Date().toISOString() } : {};

  const row = {
    category_id: v.categoryId,
    title: v.title,
    body: v.body,
    author_name: v.authorName,
    author_verified: v.authorName ? v.authorVerified : false,
    source_label: v.sourceLabel ?? "",
    source_url: v.sourceUrl,
    image_url: v.imageUrl,
    publish_date: v.publishDate,
    status,
    video_id: v.videoId,
    ...validation,
  };

  const { data, error } = id
    ? await ctx.supabase.from("inspiration_posts").update(row).eq("id", id).select("id").single()
    : await ctx.supabase.from("inspiration_posts").insert({ ...row, created_by: ctx.userId }).select("id").single();
  if (error?.code === "23503") return { ok: false, error: "La vidéo choisie n'existe plus.", fieldErrors: { videoId: ["Vidéo introuvable."] } };
  if (error || !data) return { ok: false, error: "Enregistrement impossible. Vérifiez les champs et réessayez." };

  await logAdminAction(ctx, id ? "publication_modifiee" : "publication_creee", "inspiration_post", data.id, { status, title: v.title });
  revalidateInspiration();
  return {
    ok: true,
    message: status === "programme" ? "Publication programmée." : status === "publie" ? "Publication en ligne." : "Publication enregistrée.",
    data: { id: data.id },
  };
}

const statusSchema = z.object({ id: z.uuid(), status: z.enum(["publie", "depublie", "brouillon"]) });

/** Publication / dépublication rapide depuis la liste. */
export async function setPostStatusAction(input: z.input<typeof statusSchema>): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Requête invalide." };
  const { id, status } = parsed.data;
  const { data: post } = await ctx.supabase.from("inspiration_posts").select("ai_generated, validated_by, publish_date").eq("id", id).maybeSingle();
  if (!post) return { ok: false, error: "Publication introuvable." };
  if (status === "publie" && post.ai_generated && !post.validated_by) {
    return { ok: false, error: "Ouvrez cette suggestion IA, relisez-la et cochez la validation avant de la publier." };
  }
  const finalStatus = status === "publie" && post.publish_date > todayISO() ? "programme" : status;
  const { error } = await ctx.supabase.from("inspiration_posts").update({ status: finalStatus }).eq("id", id);
  if (error) return { ok: false, error: "Mise à jour impossible." };
  await logAdminAction(ctx, "publication_statut", "inspiration_post", id, { status: finalStatus });
  revalidateInspiration();
  return { ok: true, message: finalStatus === "depublie" ? "Publication retirée." : finalStatus === "programme" ? "Publication programmée." : "Statut mis à jour." };
}

export async function deletePostAction(id: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Publication invalide." };
  const { error, count } = await ctx.supabase.from("inspiration_posts").delete({ count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "Suppression impossible." };
  await logAdminAction(ctx, "publication_supprimee", "inspiration_post", id);
  revalidateInspiration();
  return { ok: true, message: "Publication supprimée." };
}

// -----------------------------------------------------------------------------
// Citations
// -----------------------------------------------------------------------------

export async function saveQuoteAction(id: string | null, input: QuoteInput): Promise<ActionResult<{ id: string }>> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (id !== null && !idSchema.safeParse(id).success) return { ok: false, error: "Citation invalide." };
  const parsed = quoteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const v = parsed.data;
  const row = {
    text: v.text,
    author_name: v.authorName,
    author_verified: v.authorName ? v.authorVerified : false,
    source_label: v.sourceLabel ?? "",
    source_url: v.sourceUrl,
    category: v.category,
    scheduled_for: v.scheduledFor,
    is_published: v.isPublished,
    video_id: v.videoId,
    highlights: v.highlights,
  };
  const { data, error } = id
    ? await ctx.supabase.from("quotes").update(row).eq("id", id).select("id").single()
    : await ctx.supabase.from("quotes").insert({ ...row, created_by: ctx.userId }).select("id").single();
  if (error?.code === "23505") {
    return { ok: false, error: "Une autre citation est déjà programmée ce jour-là.", fieldErrors: { scheduledFor: ["Date déjà utilisée."] } };
  }
  if (error?.code === "23503") return { ok: false, error: "La vidéo choisie n'existe plus.", fieldErrors: { videoId: ["Vidéo introuvable."] } };
  if (error || !data) return { ok: false, error: "Enregistrement impossible." };
  await logAdminAction(ctx, id ? "citation_modifiee" : "citation_creee", "quote", data.id);
  revalidateInspiration();
  return { ok: true, message: "Citation enregistrée.", data: { id: data.id } };
}

export async function deleteQuoteAction(id: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Citation invalide." };
  const { error, count } = await ctx.supabase.from("quotes").delete({ count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "Suppression impossible." };
  await logAdminAction(ctx, "citation_supprimee", "quote", id);
  revalidateInspiration();
  return { ok: true, message: "Citation supprimée." };
}

// -----------------------------------------------------------------------------
// Vidéos des réseaux sociaux (liens saisis par l'administrateur)
// -----------------------------------------------------------------------------

function revalidateVideos() {
  revalidateInspiration();
  revalidatePath("/", "layout");
}

export async function saveVideoAction(id: string | null, input: VideoInput): Promise<ActionResult<{ id: string }>> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (id !== null && !idSchema.safeParse(id).success) return { ok: false, error: "Vidéo invalide." };
  const parsed = videoSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const v = parsed.data;
  const row = { platform: v.platform, url: v.url, title: v.title, published_on: v.publishedOn, is_active: v.isActive };
  const { data, error } = id
    ? await ctx.supabase.from("social_videos").update(row).eq("id", id).select("id").single()
    : await ctx.supabase.from("social_videos").insert({ ...row, created_by: ctx.userId }).select("id").single();
  if (error?.code === "23505") return { ok: false, error: "Cette vidéo est déjà enregistrée.", fieldErrors: { url: ["Lien déjà enregistré."] } };
  if (error || !data) return { ok: false, error: "Enregistrement impossible. Vérifiez le lien et réessayez." };
  await logAdminAction(ctx, id ? "video_modifiee" : "video_ajoutee", "social_video", data.id, { platform: v.platform, title: v.title });
  revalidateVideos();
  return { ok: true, message: v.isActive ? "Vidéo enregistrée et proposée aux membres." : "Vidéo enregistrée (masquée).", data: { id: data.id } };
}

export async function setVideoActiveAction(id: string, active: boolean): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success || typeof active !== "boolean") return { ok: false, error: "Vidéo invalide." };
  const { error, count } = await ctx.supabase.from("social_videos").update({ is_active: active }, { count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "Mise à jour impossible." };
  await logAdminAction(ctx, active ? "video_affichee" : "video_masquee", "social_video", id);
  revalidateVideos();
  return { ok: true, message: active ? "Vidéo de nouveau proposée." : "Vidéo masquée." };
}

export async function deleteVideoAction(id: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Vidéo invalide." };
  const { error, count } = await ctx.supabase.from("social_videos").delete({ count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "Suppression impossible." };
  await logAdminAction(ctx, "video_supprimee", "social_video", id);
  revalidateVideos();
  return { ok: true, message: "Vidéo supprimée. Les citations et publications liées proposeront la vidéo la plus récente." };
}

// -----------------------------------------------------------------------------
// Lexique
// -----------------------------------------------------------------------------

export async function saveGlossaryTermAction(id: string | null, input: GlossaryInput): Promise<ActionResult<{ id: string }>> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (id !== null && !idSchema.safeParse(id).success) return { ok: false, error: "Terme invalide." };
  const parsed = glossarySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const v = parsed.data;
  const row = {
    term: v.term,
    slug: v.slug,
    simple_definition: v.simpleDefinition,
    detailed_explanation: v.detailedExplanation,
    example: v.example,
    brvm_application: v.brvmApplication,
    related_terms: v.relatedTerms,
    show_ebook_promo: v.showEbookPromo,
    is_published: v.isPublished,
  };
  const { data, error } = id
    ? await ctx.supabase.from("glossary_terms").update(row).eq("id", id).select("id").single()
    : await ctx.supabase.from("glossary_terms").insert(row).select("id").single();
  if (error?.code === "23505") {
    return { ok: false, error: "Ce terme ou cette adresse existe déjà.", fieldErrors: { slug: ["Déjà utilisé."] } };
  }
  if (error || !data) return { ok: false, error: "Enregistrement impossible." };
  await logAdminAction(ctx, id ? "terme_modifie" : "terme_cree", "glossary_term", data.id, { term: v.term });
  revalidateInspiration();
  revalidatePath(`/lexique/${v.slug}`);
  return { ok: true, message: "Terme enregistré.", data: { id: data.id } };
}

export async function deleteGlossaryTermAction(id: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Terme invalide." };
  const { error, count } = await ctx.supabase.from("glossary_terms").delete({ count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "Suppression impossible." };
  await logAdminAction(ctx, "terme_supprime", "glossary_term", id);
  revalidateInspiration();
  return { ok: true, message: "Terme supprimé." };
}

// -----------------------------------------------------------------------------
// Suggestions IA (toujours en brouillon, validation humaine obligatoire)
// -----------------------------------------------------------------------------

export async function suggestPostWithAiAction(categoryId: string): Promise<ActionResult<{ id: string }>> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(categoryId).success) return { ok: false, error: "Choisissez une catégorie." };
  const provider = getAiProvider();
  if (!provider) return { ok: false, error: "Aucun fournisseur d'IA n'est configuré." };
  if (!rateLimit(`ia-cms:${ctx.userId}`, 10, 60 * 60 * 1000).ok) return { ok: false, error: "Trop de suggestions demandées. Réessayez plus tard." };

  const { data: category } = await ctx.supabase.from("inspiration_categories").select("name, description").eq("id", categoryId).maybeSingle();
  if (!category) return { ok: false, error: "Catégorie introuvable." };
  const { data: recent } = await ctx.supabase.from("inspiration_posts").select("title").eq("category_id", categoryId).order("created_at", { ascending: false }).limit(10);

  try {
    const result = await provider.complete({
      system: POST_SUGGESTION_SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: `Rubrique : ${category.name}${category.description ? ` — ${category.description}` : ""}.\nÉvite de répéter ces titres récents : ${(recent ?? []).map((r) => `« ${r.title} »`).join(", ") || "aucun"}.\nPropose un nouveau contenu.`,
        },
      ],
      maxTokens: 4000,
    });
    if (result.refused) return { ok: false, error: "Le modèle n'a pas proposé de contenu pour cette demande." };
    const parsed = parsePostSuggestion(result.text);
    if (!parsed) return { ok: false, error: "La proposition reçue est inexploitable. Réessayez." };
    const { data, error } = await ctx.supabase
      .from("inspiration_posts")
      .insert({
        category_id: categoryId,
        title: parsed.title,
        body: parsed.body,
        status: "brouillon",
        ai_generated: true,
        publish_date: todayISO(),
        source_label: "",
        created_by: ctx.userId,
      })
      .select("id")
      .single();
    if (error || !data) return { ok: false, error: "Enregistrement de la suggestion impossible." };
    await logAdminAction(ctx, "suggestion_ia_creee", "inspiration_post", data.id, { model: result.model });
    revalidateInspiration();
    return { ok: true, message: "Suggestion créée en brouillon : relisez-la avant de la publier.", data: { id: data.id } };
  } catch (e) {
    return { ok: false, error: e instanceof AiProviderError ? e.message : "Le service d'IA n'a pas répondu." };
  }
}
