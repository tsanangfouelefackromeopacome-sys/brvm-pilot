"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createServiceClient } from "@/lib/supabase/admin";
import {
  classifyVideo,
  parseChannelInput,
  parsePlaylistInput,
  parseVideoInput,
  VIDEO_THEME_CODES,
  type VideoTheme,
} from "@/lib/videos/youtube";
import { getAdminContext, logAdminAction } from "@/server/admin/guard";
import { collectBrvmVideos, lookupPlaylistInfo, lookupVideo, resolveChannelHandle, youtubeApiKey } from "@/server/jobs/videos";
import type { ActionResult } from "../types";

const DENIED: ActionResult = { ok: false, error: "Accès réservé aux administrateurs." };
const idSchema = z.uuid();
const FOUNDER_HANDLE = /youtube\.com\/@mrlopulence\b/i;

function refresh() {
  revalidatePath("/admin/videotheque");
  revalidatePath("/videotheque");
}

/** Lance tout de suite la recherche de nouvelles vidéos (comme la tâche planifiée). */
export async function runVideoCollectionAction(): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const r = await collectBrvmVideos(createServiceClient(), new Date().getUTCHours());
  await logAdminAction(ctx, "videotheque_collecte", "brvm_videos", null, { ajoutees: r.added, erreurs: r.errors.length });
  refresh();
  const summary = `${r.added} nouvelle${r.added > 1 ? "s" : ""} vidéo${r.added > 1 ? "s" : ""}, ${r.channels} chaîne${r.channels > 1 ? "s" : ""} lue${r.channels > 1 ? "s" : ""}${r.playlists ? `, ${r.playlists} parcours relu${r.playlists > 1 ? "s" : ""}` : ""}.`;
  const relay = r.viaApi
    ? ` YouTube ne sert plus les flux RSS pour le moment : ${r.viaApi === 1 ? "la chaîne a été lue" : `${r.viaApi} chaînes ont été lues`} avec la clé YouTube.`
    : "";
  if (r.errors.length && !r.channels && !r.added) return { ok: false, error: r.errors[0] };
  return { ok: true, message: `${summary}${relay}${r.errors.length ? ` Attention : ${r.errors[0]}` : ""}` };
}

/** Ajoute une chaîne YouTube à suivre (identifiant « UC… », lien /channel/…, ou « @nom » avec la clé API). */
export async function addVideoChannelAction(input: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const parsed = parseChannelInput(String(input ?? "").slice(0, 200));
  if (!parsed) return { ok: false, error: "Lien de chaîne non reconnu. Collez l'identifiant de la chaîne (il commence par UC) ou son lien youtube.com/channel/…" };
  let channelId: string;
  let title = "";
  if ("handle" in parsed) {
    if (!youtubeApiKey()) {
      return {
        ok: false,
        error:
          "Sans clé YouTube, le nom « @… » ne peut pas être converti. Sur YouTube : ouvrez la chaîne, « À propos », « Partager la chaîne », « Copier l'ID de la chaîne », puis collez cet identifiant (UC…).",
      };
    }
    const found = await resolveChannelHandle(parsed.handle).catch(() => null);
    if (!found) return { ok: false, error: "Chaîne introuvable sur YouTube." };
    channelId = found.channelId;
    title = found.title;
  } else channelId = parsed.channelId;
  const { error } = await ctx.supabase.from("video_channels").insert({ channel_id: channelId, title });
  if (error) return { ok: false, error: error.code === "23505" ? "Cette chaîne est déjà suivie." : "Ajout impossible." };
  await logAdminAction(ctx, "videotheque_chaine_ajoutee", "video_channel", null, { channel_id: channelId });
  refresh();
  return { ok: true, message: "Chaîne ajoutée : ses vidéos sur la BRVM seront reprises à la prochaine recherche." };
}

export async function setVideoChannelEnabledAction(id: string, enabled: boolean): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Chaîne inconnue." };
  const { data, error } = await ctx.supabase.from("video_channels").update({ is_enabled: Boolean(enabled) }).eq("id", id).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: "Mise à jour impossible." };
  await logAdminAction(ctx, enabled ? "videotheque_chaine_activee" : "videotheque_chaine_suspendue", "video_channel", id);
  refresh();
  return { ok: true, message: enabled ? "La chaîne est de nouveau suivie." : "La chaîne n'est plus suivie (ses vidéos déjà reprises restent visibles)." };
}

export async function deleteVideoChannelAction(id: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Chaîne inconnue." };
  const { data, error } = await ctx.supabase.from("video_channels").delete().eq("id", id).eq("is_founder", false).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: "Suppression impossible (la chaîne du fondateur ne peut pas être retirée)." };
  await logAdminAction(ctx, "videotheque_chaine_supprimee", "video_channel", id);
  refresh();
  return { ok: true, message: "Chaîne retirée de la liste suivie." };
}

const addVideoSchema = z.object({
  url: z.string().trim().min(5).max(300),
  publishedOn: z.iso.date().optional().or(z.literal("")),
  theme: z.enum(VIDEO_THEME_CODES as [VideoTheme, ...VideoTheme[]]).optional().or(z.literal("")),
});

/** Ajoute une vidéo précise (par exemple une vidéo du fondateur sans le mot « BRVM »). */
export async function addVideoAction(input: { url: string; publishedOn?: string; theme?: string }): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const parsed = addVideoSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez le lien, la date et le thème." };
  const youtubeId = parseVideoInput(parsed.data.url);
  if (!youtubeId) return { ok: false, error: "Lien YouTube non reconnu (youtube.com/watch?v=…, youtu.be/…, ou /shorts/…)." };
  const { data: founder } = await ctx.supabase.from("video_channels").select("channel_id").eq("is_founder", true).maybeSingle();
  const found = await lookupVideo(youtubeId).catch(() => ({ details: null, oembed: null }));
  if (!found.details && !found.oembed) return { ok: false, error: "Vidéo introuvable, privée ou retirée de YouTube." };
  const title = found.details?.title ?? found.oembed!.title;
  const description = found.details?.description ?? "";
  const theme = (parsed.data.theme || classifyVideo(title, description)) as VideoTheme;
  const publishedAt = found.details?.publishedAt ?? (parsed.data.publishedOn ? new Date(`${parsed.data.publishedOn}T12:00:00Z`).toISOString() : new Date().toISOString());
  const isFounder = found.details ? found.details.channelId === founder?.channel_id : FOUNDER_HANDLE.test(found.oembed?.authorUrl ?? "");
  const { error } = await ctx.supabase.from("brvm_videos").insert({
    youtube_id: youtubeId,
    title,
    description,
    channel_id: found.details?.channelId ?? (isFounder ? (founder?.channel_id ?? null) : null),
    channel_title: (found.details?.channelTitle ?? found.oembed?.author ?? "").slice(0, 120),
    published_at: publishedAt,
    is_founder: isFounder,
    theme,
    theme_locked: Boolean(parsed.data.theme),
    source: "manuel",
    embeddable: found.details?.embeddable ?? true,
    duration_seconds: found.details?.durationSeconds ?? null,
  });
  if (error) return { ok: false, error: error.code === "23505" ? "Cette vidéo est déjà dans la vidéothèque." : "Ajout impossible." };
  await logAdminAction(ctx, "videotheque_video_ajoutee", "brvm_video", null, { youtube_id: youtubeId });
  refresh();
  return { ok: true, message: isFounder ? "Vidéo ajoutée aux vidéos du fondateur." : "Vidéo ajoutée." };
}

export async function setVideoThemeAction(id: string, theme: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success || !VIDEO_THEME_CODES.includes(theme as VideoTheme)) return { ok: false, error: "Requête invalide." };
  const { data, error } = await ctx.supabase.from("brvm_videos").update({ theme, theme_locked: true }).eq("id", id).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: "Mise à jour impossible." };
  refresh();
  return { ok: true, message: "Thème enregistré." };
}

export async function setVideoStatusAction(id: string, status: "visible" | "masquee"): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success || !["visible", "masquee"].includes(status)) return { ok: false, error: "Requête invalide." };
  const { data, error } = await ctx.supabase.from("brvm_videos").update({ status }).eq("id", id).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: "Mise à jour impossible." };
  await logAdminAction(ctx, status === "masquee" ? "videotheque_video_masquee" : "videotheque_video_affichee", "brvm_video", id);
  refresh();
  return { ok: true, message: status === "masquee" ? "Vidéo masquée : elle ne sera plus proposée, même si la recherche la retrouve." : "Vidéo de nouveau visible." };
}

// -----------------------------------------------------------------------------
// Parcours pour débuter (playlists YouTube)
// -----------------------------------------------------------------------------

const playlistSchema = z.object({
  url: z.string().trim().min(1, "Collez le lien de la playlist.").max(300),
  description: z
    .string()
    .trim()
    .max(300, "Présentation trop longue (300 caractères au plus).")
    .optional()
    .transform((v) => v || null),
});

/** Ajoute un parcours à partir du lien d'une playlist YouTube (…?list=PL…). */
export async function addVideoPlaylistAction(input: { url: string; description?: string }): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const parsed = playlistSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Saisie invalide." };
  const playlistId = parsePlaylistInput(parsed.data.url);
  if (!playlistId) return { ok: false, error: "Lien non reconnu : collez le lien d'une playlist YouTube (il contient « list=PL… »)." };
  const info = await lookupPlaylistInfo(playlistId);
  if (!info || info.title.length < 3) return { ok: false, error: "Playlist introuvable sur YouTube (elle doit être publique)." };
  const { data: last } = await ctx.supabase.from("video_playlists").select("position").order("position", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await ctx.supabase
    .from("video_playlists")
    .insert({
      playlist_id: playlistId,
      title: info.title.slice(0, 150),
      channel_title: info.author.slice(0, 120),
      description: parsed.data.description,
      position: Math.min(999, (last?.position ?? 0) + 10),
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.code === "23505" ? "Ce parcours est déjà dans la liste." : "Ajout impossible." };
  await logAdminAction(ctx, "videotheque_parcours_ajoute", "video_playlist", data.id, { playlist_id: playlistId });
  refresh();
  return { ok: true, message: `Parcours « ${info.title} » ajouté : ses vidéos apparaîtront à la prochaine recherche.` };
}

export async function setVideoPlaylistEnabledAction(id: string, enabled: boolean): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Parcours inconnu." };
  const { data, error } = await ctx.supabase.from("video_playlists").update({ is_enabled: Boolean(enabled) }).eq("id", id).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: "Mise à jour impossible." };
  await logAdminAction(ctx, enabled ? "videotheque_parcours_active" : "videotheque_parcours_suspendu", "video_playlist", id);
  refresh();
  return { ok: true, message: enabled ? "Le parcours est de nouveau affiché." : "Le parcours n'est plus affiché." };
}

export async function deleteVideoPlaylistAction(id: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Parcours inconnu." };
  const { data, error } = await ctx.supabase.from("video_playlists").delete().eq("id", id).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: "Suppression impossible." };
  await logAdminAction(ctx, "videotheque_parcours_supprime", "video_playlist", id);
  refresh();
  return { ok: true, message: "Parcours retiré (ses vidéos restent dans la vidéothèque)." };
}
