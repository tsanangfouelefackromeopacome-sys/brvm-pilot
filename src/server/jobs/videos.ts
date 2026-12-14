import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { serverEnv } from "@/lib/env";
import { FeedFetchError, fetchFeed } from "@/lib/news/fetch-feed";
import { redactErrorMessage } from "@/lib/security/redact";
import type { Database } from "@/lib/supabase/database.types";
import {
  channelFeedUrl,
  classifyVideo,
  isBrvmVideo,
  parseChannel,
  parsePlaylistPage,
  parseSearchIds,
  parseVideoDetails,
  parseYoutubeFeed,
  type YoutubeVideo,
  type YoutubeVideoDetails,
} from "@/lib/videos/youtube";

type Service = SupabaseClient<Database>;

/**
 * Collecte de la vidéothèque BRVM (tâche planifiée chaque heure).
 *
 * 1. Flux RSS publics des chaînes suivies (sans clé) : la chaîne du fondateur et
 *    les chaînes ajoutées par l'administration.
 * 2. Si YOUTUBE_API_KEY est configurée : recherche des vidéos récentes qui parlent
 *    de la BRVM, puis lecture complète de l'historique de la chaîne du fondateur.
 * 3. Vérification des vidéos les plus anciennement vérifiées : une vidéo retirée de
 *    YouTube est supprimée, une vidéo dont l'intégration est interdite est proposée
 *    en lien (les données issues de l'API sont rafraîchies avant 30 jours).
 */

const API = "https://www.googleapis.com/youtube/v3";
const TIME_BUDGET_MS = 45_000;
const CHANNELS_PER_RUN = 12;
const REFRESH_AFTER_DAYS = 25;
/** Deux recherches à tour de rôle : environ 2 400 unités de quota par jour sur 10 000. */
const SEARCH_QUERIES = ["BRVM", '"Bourse Régionale des Valeurs Mobilières"'];

export interface VideoCollectResult {
  channels: number;
  added: number;
  updated: number;
  removed: number;
  apiKey: boolean;
  errors: string[];
}

export function youtubeApiKey() {
  const key = serverEnv().YOUTUBE_API_KEY?.trim();
  return key && /^[A-Za-z0-9_-]{20,60}$/.test(key) ? key : null;
}

class YoutubeApiError extends Error {}

async function api(path: string, params: Record<string, string>, key: string): Promise<unknown> {
  const url = new URL(`${API}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("key", key);
  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(15_000), headers: { accept: "application/json" }, cache: "no-store" });
  } catch (e) {
    throw new YoutubeApiError(e instanceof Error && e.name === "TimeoutError" ? "L'API YouTube n'a pas répondu à temps." : "API YouTube injoignable.");
  }
  if (!res.ok) {
    // Le message de Google peut citer la requête : seul le motif est gardé (jamais la clé)
    const body = (await res.json().catch(() => null)) as { error?: { errors?: { reason?: string }[] } } | null;
    const reason = body?.error?.errors?.[0]?.reason ?? "";
    throw new YoutubeApiError(
      reason === "quotaExceeded"
        ? "Quota quotidien de l'API YouTube atteint (il se renouvelle chaque jour)."
        : reason === "keyInvalid" || res.status === 400
          ? "La clé YOUTUBE_API_KEY est refusée par YouTube."
          : res.status === 403
            ? "L'API YouTube Data v3 n'est pas activée pour cette clé, ou la clé est restreinte."
            : `L'API YouTube a répondu avec le code ${res.status}.`,
    );
  }
  return res.json();
}

async function videoDetails(ids: string[], key: string): Promise<YoutubeVideoDetails[]> {
  const out: YoutubeVideoDetails[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    out.push(...parseVideoDetails(await api("videos", { part: "snippet,status,contentDetails", id: chunk.join(","), maxResults: "50" }, key)));
  }
  return out;
}

function errorText(e: unknown) {
  if (e instanceof YoutubeApiError || e instanceof FeedFetchError) return e.message;
  if (e instanceof Error) return e.name === "TimeoutError" ? "YouTube n'a pas répondu à temps." : redactErrorMessage(e.message).slice(0, 280);
  return "Erreur inconnue";
}

type Row = Database["public"]["Tables"]["brvm_videos"]["Insert"];

function toRow(v: YoutubeVideo | YoutubeVideoDetails, founder: boolean, source: Row["source"]): Row {
  const d = "embeddable" in v ? v : null;
  return {
    youtube_id: v.youtubeId,
    title: v.title,
    description: v.description,
    channel_id: v.channelId,
    channel_title: v.channelTitle,
    published_at: v.publishedAt,
    is_founder: founder,
    theme: classifyVideo(v.title, v.description),
    source,
    embeddable: d ? d.embeddable : true,
    duration_seconds: d?.durationSeconds ?? null,
    checked_at: new Date().toISOString(),
  };
}

/**
 * Enregistre les nouvelles vidéos et met à jour celles déjà connues (titre, extrait),
 * sans toucher au statut (une vidéo masquée le reste) ni au thème choisi par l'administration.
 */
async function saveVideos(db: Service, rows: Row[]) {
  if (!rows.length) return { added: 0, updated: 0 };
  const ids = rows.map((r) => r.youtube_id);
  const { data: known } = await db.from("brvm_videos").select("youtube_id, theme_locked, is_founder").in("youtube_id", ids);
  const byId = new Map((known ?? []).map((k) => [k.youtube_id, k]));
  const fresh = rows.filter((r) => !byId.has(r.youtube_id));
  let added = 0;
  if (fresh.length) {
    const { data, error } = await db.from("brvm_videos").upsert(fresh, { onConflict: "youtube_id", ignoreDuplicates: true }).select("id");
    if (error) throw new Error(`vidéothèque : ${error.message}`);
    added = data?.length ?? 0;
  }
  let updated = 0;
  for (const r of rows) {
    const k = byId.get(r.youtube_id);
    if (!k) continue;
    const { error } = await db
      .from("brvm_videos")
      .update({
        title: r.title,
        description: r.description,
        channel_title: r.channel_title,
        is_founder: k.is_founder || Boolean(r.is_founder),
        checked_at: r.checked_at,
        ...(k.theme_locked ? {} : { theme: r.theme }),
        ...(r.duration_seconds != null ? { duration_seconds: r.duration_seconds, embeddable: r.embeddable } : {}),
      })
      .eq("youtube_id", r.youtube_id);
    if (!error) updated++;
  }
  return { added, updated };
}

export async function collectBrvmVideos(db: Service, passage = 0): Promise<VideoCollectResult> {
  const started = Date.now();
  const key = youtubeApiKey();
  const result: VideoCollectResult = { channels: 0, added: 0, updated: 0, removed: 0, apiKey: Boolean(key), errors: [] };
  const keep = (n: { added: number; updated: number }) => {
    result.added += n.added;
    result.updated += n.updated;
  };

  const { data: channels } = await db
    .from("video_channels")
    .select("id, channel_id, title, is_founder, backfilled_at")
    .eq("is_enabled", true)
    .order("is_founder", { ascending: false })
    .order("last_checked_at", { ascending: true, nullsFirst: true })
    .limit(CHANNELS_PER_RUN);
  const founderChannel = (channels ?? []).find((c) => c.is_founder)?.channel_id ?? null;

  // 1. Flux RSS des chaînes suivies
  for (const c of channels ?? []) {
    if (Date.now() - started > TIME_BUDGET_MS) break;
    try {
      const videos = parseYoutubeFeed(await fetchFeed(channelFeedUrl(c.channel_id)));
      const rows = videos.filter((v) => isBrvmVideo(v.title, v.description, { founder: c.is_founder })).map((v) => toRow(v, c.is_founder, "chaine"));
      keep(await saveVideos(db, rows));
      const title = videos[0]?.channelTitle;
      await db
        .from("video_channels")
        .update({ last_checked_at: new Date().toISOString(), last_error: null, ...(title && !c.title ? { title: title.slice(0, 120) } : {}) })
        .eq("id", c.id);
      result.channels++;
    } catch (e) {
      const msg = errorText(e);
      result.errors.push(`${c.title || c.channel_id} : ${msg}`);
      await db.from("video_channels").update({ last_checked_at: new Date().toISOString(), last_error: msg.slice(0, 300) }).eq("id", c.id);
    }
  }

  if (key) {
    try {
      // 2a. Recherche des vidéos récentes (7 derniers jours) qui parlent de la BRVM
      const q = SEARCH_QUERIES[Math.max(0, passage) % SEARCH_QUERIES.length];
      const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
      const ids = parseSearchIds(
        await api("search", { part: "id", type: "video", q, order: "date", maxResults: "50", publishedAfter: since, relevanceLanguage: "fr", safeSearch: "strict" }, key),
      );
      const { data: known } = ids.length ? await db.from("brvm_videos").select("youtube_id").in("youtube_id", ids) : { data: [] };
      const unknown = ids.filter((id) => !(known ?? []).some((k) => k.youtube_id === id));
      const details = await videoDetails(unknown, key);
      const rows = details
        .filter((v) => v.privacy === "public" && v.live === "none")
        .filter((v) => (v.channelId === founderChannel ? isBrvmVideo(v.title, v.description, { founder: true }) : isBrvmVideo(v.title, v.description)))
        .map((v) => toRow(v, v.channelId === founderChannel, "recherche"));
      keep(await saveVideos(db, rows));

      // 2b. Historique complet de la chaîne du fondateur (une seule fois)
      const founder = (channels ?? []).find((c) => c.is_founder && !c.backfilled_at);
      if (founder && Date.now() - started < TIME_BUDGET_MS) {
        const uploads = `UU${founder.channel_id.slice(2)}`;
        let page: string | null = null;
        const all: string[] = [];
        for (let i = 0; i < 10; i++) {
          const params: Record<string, string> = { part: "contentDetails", playlistId: uploads, maxResults: "50" };
          if (page) params.pageToken = page;
          const res = parsePlaylistPage(await api("playlistItems", params, key));
          all.push(...res.ids);
          page = res.next;
          if (!page) break;
        }
        const history = (await videoDetails(all, key)).filter((v) => v.privacy === "public" && v.live === "none" && isBrvmVideo(v.title, v.description, { founder: true }));
        keep(await saveVideos(db, history.map((v) => toRow(v, true, "chaine"))));
        await db.from("video_channels").update({ backfilled_at: new Date().toISOString() }).eq("id", founder.id);
      }

      // 3. Vérification des vidéos les plus anciennement vérifiées
      if (Date.now() - started < TIME_BUDGET_MS) {
        const before = new Date(Date.now() - REFRESH_AFTER_DAYS * 86_400_000).toISOString();
        const { data: stale } = await db.from("brvm_videos").select("youtube_id, theme_locked").lt("checked_at", before).order("checked_at").limit(50);
        if (stale?.length) {
          const fresh = await videoDetails(stale.map((s) => s.youtube_id), key);
          const alive = new Set(fresh.filter((v) => v.privacy !== "private").map((v) => v.youtubeId));
          const gone = stale.filter((s) => !alive.has(s.youtube_id)).map((s) => s.youtube_id);
          if (gone.length) {
            const { data } = await db.from("brvm_videos").delete().in("youtube_id", gone).select("id");
            result.removed += data?.length ?? 0;
          }
          for (const v of fresh.filter((f) => alive.has(f.youtubeId))) {
            const locked = stale.find((s) => s.youtube_id === v.youtubeId)?.theme_locked;
            await db
              .from("brvm_videos")
              .update({
                title: v.title,
                description: v.description,
                channel_title: v.channelTitle,
                embeddable: v.embeddable,
                duration_seconds: v.durationSeconds,
                checked_at: new Date().toISOString(),
                ...(locked ? {} : { theme: classifyVideo(v.title, v.description) }),
              })
              .eq("youtube_id", v.youtubeId);
            result.updated++;
          }
        }
      }
    } catch (e) {
      result.errors.push(`API YouTube : ${errorText(e)}`);
    }
  } else if (Date.now() - started < TIME_BUDGET_MS) {
    // Sans clé : vérification légère par la page oEmbed publique de YouTube
    const before = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const { data: stale } = await db.from("brvm_videos").select("youtube_id").lt("checked_at", before).order("checked_at").limit(10);
    for (const s of stale ?? []) {
      const status = await oembedStatus(s.youtube_id);
      if (status === 404) {
        const { data } = await db.from("brvm_videos").delete().eq("youtube_id", s.youtube_id).select("id");
        result.removed += data?.length ?? 0;
      } else if (status === 200 || status === 401 || status === 403) {
        await db.from("brvm_videos").update({ checked_at: new Date().toISOString(), embeddable: status === 200 }).eq("youtube_id", s.youtube_id);
        result.updated++;
      }
    }
  }
  return result;
}

/** Code de réponse de la page oEmbed : 200 lisible, 401/403 intégration interdite, 404 vidéo retirée. */
async function oembedStatus(youtubeId: string): Promise<number | null> {
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${youtubeId}`)}`, {
    signal: AbortSignal.timeout(8_000),
    cache: "no-store",
  }).catch(() => null);
  return res ? res.status : null;
}

/** Chaîne indiquée par l'administration : identifiant direct, ou nom « @chaine » résolu par l'API. */
export async function resolveChannelHandle(handle: string): Promise<{ channelId: string; title: string } | null> {
  const key = youtubeApiKey();
  if (!key) return null;
  return parseChannel(await api("channels", { part: "snippet", forHandle: `@${handle}` }, key));
}

/** Détails d'une vidéo ajoutée à la main (API si la clé existe, sinon page oEmbed publique). */
export async function lookupVideo(youtubeId: string): Promise<{ details: YoutubeVideoDetails | null; oembed: { title: string; author: string; authorUrl: string } | null }> {
  const key = youtubeApiKey();
  if (key) {
    const [details] = await videoDetails([youtubeId], key);
    return { details: details ?? null, oembed: null };
  }
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${youtubeId}`)}`, {
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  }).catch(() => null);
  if (!res?.ok) return { details: null, oembed: null };
  const json = (await res.json().catch(() => null)) as { title?: unknown; author_name?: unknown; author_url?: unknown } | null;
  const title = typeof json?.title === "string" ? json.title.trim().slice(0, 200) : "";
  if (title.length < 3) return { details: null, oembed: null };
  return {
    details: null,
    oembed: {
      title,
      author: typeof json?.author_name === "string" ? json.author_name.slice(0, 120) : "",
      authorUrl: typeof json?.author_url === "string" ? json.author_url : "",
    },
  };
}
