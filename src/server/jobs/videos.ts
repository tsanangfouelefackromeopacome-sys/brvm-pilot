import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { serverEnv } from "@/lib/env";
import { FeedFetchError, fetchFeed } from "@/lib/news/fetch-feed";
import { redactErrorMessage } from "@/lib/security/redact";
import type { Database } from "@/lib/supabase/database.types";
import {
  channelFeedUrl,
  channelUploadsPlaylist,
  classifyVideo,
  isBrvmVideo,
  parseChannel,
  parseFeedInfo,
  parsePlaylistInfo,
  parsePlaylistPage,
  parseSearchIds,
  parseVideoDetails,
  parseYoutubeFeed,
  playlistFeedUrl,
  type YoutubeVideo,
  type YoutubeVideoDetails,
} from "@/lib/videos/youtube";
import { sliceSafe, wellFormed } from "@/lib/unicode";

type Service = SupabaseClient<Database>;

/**
 * Collecte de la vidéothèque BRVM (tâche planifiée chaque heure).
 *
 * 1. Flux RSS publics des chaînes suivies (sans clé) : la chaîne du fondateur et
 *    les chaînes ajoutées par l'administration. Si YouTube ne sert pas le flux (panne
 *    de son côté) et que la clé existe, les 15 dernières vidéos de la chaîne sont lues
 *    par l'API à la place (2 unités de quota par chaîne).
 *    Puis les parcours (playlists choisies par l'administration), relus une fois par jour,
 *    dans l'ordre fixé par leur auteur.
 * 2. Si YOUTUBE_API_KEY est configurée : recherche des vidéos récentes qui parlent
 *    de la BRVM, puis lecture de l'historique de chaque chaîne suivie (une par passage).
 * 3. Vérification des vidéos les plus anciennement vérifiées : une vidéo retirée de
 *    YouTube est supprimée, une vidéo dont l'intégration est interdite est proposée
 *    en lien (les données issues de l'API sont rafraîchies avant 30 jours).
 */

const API = "https://www.googleapis.com/youtube/v3";
const TIME_BUDGET_MS = 45_000;
const CHANNELS_PER_RUN = 12;
const REFRESH_AFTER_DAYS = 25;
const PLAYLISTS_PER_RUN = 3;
const PLAYLIST_REFRESH_HOURS = 20;
const PLAYLIST_MAX_PAGES = 4; // 200 vidéos par parcours au plus
/** Autant de vidéos que le flux RSS d'une chaîne quand l'API le remplace. */
const RSS_FALLBACK_COUNT = 15;
/** Deux recherches à tour de rôle : environ 2 400 unités de quota par jour sur 10 000. */
const SEARCH_QUERIES = ["BRVM", '"Bourse Régionale des Valeurs Mobilières"'];

export interface VideoCollectResult {
  channels: number;
  playlists: number;
  added: number;
  updated: number;
  removed: number;
  apiKey: boolean;
  /** Chaînes lues par l'API parce que leur flux RSS ne répondait pas. */
  viaApi: number;
  errors: string[];
}

export function youtubeApiKey() {
  const key = serverEnv().YOUTUBE_API_KEY?.trim();
  return key && /^[A-Za-z0-9_-]{20,60}$/.test(key) ? key : null;
}

class YoutubeApiError extends Error {}
/** Chaîne illisible : message déjà rédigé pour l'administration. */
export class ChannelReadError extends Error {}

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

/** Message d'un flux RSS refusé : une panne de YouTube est dite comme telle. */
function feedErrorText(e: unknown) {
  if (e instanceof FeedFetchError && e.status && e.status >= 500) {
    return `YouTube ne sert pas le flux RSS de la chaîne pour le moment (erreur ${e.status} de son côté).`;
  }
  if (e instanceof FeedFetchError && e.status === 404) return "Flux RSS introuvable : chaîne supprimée ou identifiant erroné.";
  return errorText(e);
}

/**
 * Dernières vidéos d'une chaîne : son flux RSS public, ou, si YouTube ne le sert pas et que la
 * clé existe, ses 15 dernières vidéos publiques lues par l'API. Lève une ChannelReadError
 * (message pour l'administration) si aucune des deux voies ne répond.
 */
export async function readChannelVideos(channelId: string, key: string | null): Promise<{ videos: (YoutubeVideo | YoutubeVideoDetails)[]; viaApi: boolean }> {
  try {
    return { videos: parseYoutubeFeed(await fetchFeed(channelFeedUrl(channelId))), viaApi: false };
  } catch (feedError) {
    if (!key) throw new ChannelReadError(feedErrorText(feedError));
    try {
      const { ids } = parsePlaylistPage(
        await api("playlistItems", { part: "contentDetails", playlistId: channelUploadsPlaylist(channelId), maxResults: String(RSS_FALLBACK_COUNT) }, key),
      );
      const videos = (await videoDetails(ids, key)).filter((v) => v.privacy === "public" && v.live === "none");
      return { videos, viaApi: true };
    } catch (apiError) {
      throw new ChannelReadError(`${feedErrorText(feedError)} Secours par la clé YouTube impossible : ${errorText(apiError)}`);
    }
  }
}

function errorText(e: unknown) {
  if (e instanceof YoutubeApiError || e instanceof FeedFetchError || e instanceof ChannelReadError) return e.message;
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

/**
 * Relit une playlist et remplace la liste ordonnée de ses vidéos. Sans clé : les 15 premières
 * vidéos de son flux RSS ; avec la clé : toute la playlist (200 vidéos au plus). Les vidéos
 * privées, supprimées ou en direct sont ignorées. Une playlist vide ne remplace rien.
 */
async function collectPlaylist(db: Service, p: { id: string; playlist_id: string }, key: string | null, founderChannel: string | null) {
  let videos: (YoutubeVideo | YoutubeVideoDetails)[];
  if (key) {
    const ids: string[] = [];
    let page: string | null = null;
    for (let i = 0; i < PLAYLIST_MAX_PAGES; i++) {
      const params: Record<string, string> = { part: "contentDetails", playlistId: p.playlist_id, maxResults: "50" };
      if (page) params.pageToken = page;
      const res = parsePlaylistPage(await api("playlistItems", params, key));
      ids.push(...res.ids);
      page = res.next;
      if (!page) break;
    }
    const details = new Map((await videoDetails([...new Set(ids)], key)).map((v) => [v.youtubeId, v]));
    videos = ids.map((id) => details.get(id)).filter((v): v is YoutubeVideoDetails => Boolean(v && v.privacy === "public" && v.live === "none"));
  } else {
    videos = parseYoutubeFeed(await fetchFeed(playlistFeedUrl(p.playlist_id)));
  }
  const order = [...new Set(videos.map((v) => v.youtubeId))];
  if (!order.length) throw new Error("Playlist vide, privée ou introuvable sur YouTube.");
  const unique = order.map((id) => videos.find((v) => v.youtubeId === id)!);
  const saved = await saveVideos(db, unique.map((v) => toRow(v, v.channelId !== null && v.channelId === founderChannel, "parcours")));

  const { data: known } = await db.from("brvm_videos").select("id, youtube_id").in("youtube_id", order);
  const idOf = new Map((known ?? []).map((k) => [k.youtube_id, k.id]));
  const items = order.flatMap((y, position) => (idOf.has(y) ? [{ playlist_id: p.id, video_id: idOf.get(y)!, position }] : []));
  const { error: delError } = await db.from("video_playlist_items").delete().eq("playlist_id", p.id);
  if (delError) throw new Error(`parcours : ${delError.message}`);
  const { error } = await db.from("video_playlist_items").insert(items);
  if (error) throw new Error(`parcours : ${error.message}`);
  return saved;
}

export async function collectBrvmVideos(db: Service, passage = 0): Promise<VideoCollectResult> {
  const started = Date.now();
  const key = youtubeApiKey();
  const result: VideoCollectResult = { channels: 0, playlists: 0, added: 0, updated: 0, removed: 0, apiKey: Boolean(key), viaApi: 0, errors: [] };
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

  // 1. Flux RSS des chaînes suivies (l'API prend le relais si YouTube ne sert pas le flux)
  for (const c of channels ?? []) {
    if (Date.now() - started > TIME_BUDGET_MS) break;
    try {
      const { videos, viaApi } = await readChannelVideos(c.channel_id, key);
      if (viaApi) result.viaApi++;
      const rows = videos.filter((v) => isBrvmVideo(v.title, v.description, { founder: c.is_founder })).map((v) => toRow(v, c.is_founder, "chaine"));
      keep(await saveVideos(db, rows));
      const title = videos[0]?.channelTitle;
      await db
        .from("video_channels")
        .update({ last_checked_at: new Date().toISOString(), last_error: null, ...(title && !c.title ? { title: sliceSafe(title, 120) } : {}) })
        .eq("id", c.id);
      result.channels++;
    } catch (e) {
      const msg = errorText(e);
      result.errors.push(`${c.title || c.channel_id} : ${msg}`);
      await db.from("video_channels").update({ last_checked_at: new Date().toISOString(), last_error: msg.slice(0, 300) }).eq("id", c.id);
    }
  }

  // 1b. Parcours (playlists) dont la dernière lecture date de plus de 20 heures
  const due = new Date(Date.now() - PLAYLIST_REFRESH_HOURS * 3_600_000).toISOString();
  const { data: playlists } = await db
    .from("video_playlists")
    .select("id, playlist_id, title")
    .eq("is_enabled", true)
    .or(`last_checked_at.is.null,last_checked_at.lt.${due}`)
    .order("last_checked_at", { ascending: true, nullsFirst: true })
    .limit(PLAYLISTS_PER_RUN);
  for (const p of playlists ?? []) {
    if (Date.now() - started > TIME_BUDGET_MS) break;
    try {
      const n = await collectPlaylist(db, p, key, founderChannel);
      keep(n);
      result.playlists++;
      await db.from("video_playlists").update({ last_checked_at: new Date().toISOString(), last_error: null }).eq("id", p.id);
    } catch (e) {
      const msg = errorText(e);
      result.errors.push(`Parcours « ${p.title} » : ${msg}`);
      await db.from("video_playlists").update({ last_checked_at: new Date().toISOString(), last_error: msg.slice(0, 300) }).eq("id", p.id);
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

      // 2b. Historique d'une chaîne suivie (une seule fois par chaîne, la chaîne du fondateur
      // d'abord, puis une autre à chaque passage) : les 500 dernières vidéos, avec le même filtre.
      const backfill = (channels ?? []).find((c) => !c.backfilled_at);
      if (backfill && Date.now() - started < TIME_BUDGET_MS) {
        const uploads = channelUploadsPlaylist(backfill.channel_id);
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
        const history = (await videoDetails(all, key)).filter(
          (v) => v.privacy === "public" && v.live === "none" && isBrvmVideo(v.title, v.description, { founder: backfill.is_founder }),
        );
        keep(await saveVideos(db, history.map((v) => toRow(v, backfill.is_founder, "chaine"))));
        await db.from("video_channels").update({ backfilled_at: new Date().toISOString() }).eq("id", backfill.id);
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

/**
 * Titre et chaîne d'une playlist ajoutée par l'administration : par l'API si la clé existe,
 * sinon (ou si l'API échoue) par son flux RSS public.
 */
export async function lookupPlaylistInfo(playlistId: string): Promise<{ title: string; author: string } | null> {
  const key = youtubeApiKey();
  if (key) {
    const info = await api("playlists", { part: "snippet", id: playlistId, maxResults: "1" }, key)
      .then(parsePlaylistInfo)
      .catch(() => null);
    if (info) return info;
  }
  return parseFeedInfo(await fetchFeed(playlistFeedUrl(playlistId)).catch(() => ""));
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
  const title = typeof json?.title === "string" ? sliceSafe(wellFormed(json.title).trim(), 200) : "";
  if (title.length < 3) return { details: null, oembed: null };
  return {
    details: null,
    oembed: {
      title,
      author: typeof json?.author_name === "string" ? sliceSafe(wellFormed(json.author_name), 120) : "",
      authorUrl: typeof json?.author_url === "string" ? json.author_url : "",
    },
  };
}
