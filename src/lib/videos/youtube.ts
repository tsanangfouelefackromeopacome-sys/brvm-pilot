import { XMLParser } from "fast-xml-parser";
import { z } from "zod";
import { sliceSafe, wellFormed } from "@/lib/unicode";

/**
 * Vidéothèque BRVM : lecture des vidéos publiques de YouTube.
 *
 * Deux sources, toutes deux publiques et prévues pour cela par YouTube :
 * - le flux RSS d'une chaîne (youtube.com/feeds/videos.xml), sans clé ;
 * - l'API YouTube Data v3 (recherche « BRVM »), seulement si la clé
 *   YOUTUBE_API_KEY est configurée. Aucune autre page de YouTube n'est lue.
 *
 * Seules des métadonnées sont gardées (titre, chaîne, date, court extrait de la
 * description) ; la vidéo elle-même est lue dans le lecteur officiel de YouTube.
 * Fonctions pures, testées dans youtube.test.ts.
 */

export const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
export const CHANNEL_ID_RE = /^UC[A-Za-z0-9_-]{22}$/;
/** Playlist publique créée par une chaîne (les listes automatiques « RD », « UU »… sont exclues). */
export const PLAYLIST_ID_RE = /^PL[A-Za-z0-9_-]{16,64}$/;
const DESCRIPTION_MAX = 600;

export interface YoutubeVideo {
  youtubeId: string;
  title: string;
  description: string;
  channelId: string | null;
  channelTitle: string;
  publishedAt: string; // ISO
}

export interface YoutubeVideoDetails extends YoutubeVideo {
  embeddable: boolean;
  /** « public », « unlisted » ou « private ». */
  privacy: string;
  durationSeconds: number | null;
  /** « none » pour une vidéo publiée ; « live » ou « upcoming » pour un direct. */
  live: string;
}

// -----------------------------------------------------------------------------
// Thèmes
// -----------------------------------------------------------------------------

export const VIDEO_THEMES = {
  debuter: { label: "Débuter à la BRVM", hint: "Comprendre la bourse, ouvrir un compte, acheter sa première action." },
  analyse: { label: "Analyser une société", hint: "Résultats, PER, bilans : choisir ses actions avec méthode." },
  dividendes: { label: "Dividendes et rendement", hint: "Toucher des dividendes, calculer un rendement, vivre de ses revenus." },
  strategie: { label: "Stratégie et portefeuille", hint: "Construire et suivre un portefeuille sur le long terme." },
  fonds: { label: "OPCVM, SGO et fonds", hint: "Investir par un fonds (FCP, SICAV) géré par une SGO." },
  obligations: { label: "Obligations et emprunts", hint: "Emprunts obligataires, sukuk, appels publics à l'épargne." },
  operations: { label: "Introductions et opérations", hint: "Introductions en bourse, offres publiques, augmentations de capital." },
  marche: { label: "Actualité du marché", hint: "Séances, palmarès, indices et bilans du marché." },
  autres: { label: "Autres sujets", hint: "Les autres vidéos qui parlent de la BRVM." },
} as const;

export type VideoTheme = keyof typeof VIDEO_THEMES;
export const VIDEO_THEME_CODES = Object.keys(VIDEO_THEMES) as VideoTheme[];

/** Mots-clés (texte sans accents, en minuscules) ; l'ordre départage les égalités. */
const THEME_KEYWORDS: [Exclude<VideoTheme, "autres">, RegExp[]][] = [
  ["fonds", [/\bopcvm\b/, /\bsgo\b/, /\bfcp\b/, /\bsicav\b/, /fonds? commun/, /societe de gestion/]],
  ["obligations", [/obligat/, /\bemprunts?\b/, /\bsukuk\b/, /\bape\b/, /appel public a l.epargne/, /taux d.interet/, /\bcoupons?\b/]],
  ["operations", [/introduction en bourse/, /\bipo\b/, /offre publique/, /\bopv\b/, /augmentation de capital/, /fractionnement/, /\bsplit\b/, /nouvelle cotation/, /entree en bourse/]],
  ["dividendes", [/dividende/, /\brendements?\b/, /revenus? passif/, /vivre de/, /detachement/]],
  ["analyse", [/\bper\b/, /analyse/, /\bbilan\b/, /resultats?\b/, /etats? financiers?/, /chiffre d.affaires/, /benefice/, /valorisation/, /\bratios?\b/, /choisir (tes|ses|vos|les|une?) actions?/, /cas reel/, /fondamental/]],
  ["strategie", [/portefeuille/, /strategie/, /diversif/, /long terme/, /interets? composes?/, /patrimoine/, /chaque mois/, /par mois/, /epargn/, /millions?\b/, /\bplan\b/, /erreurs?/]],
  ["debuter", [/debut/, /commencer/, /premiers? pas/, /premiere action/, /comment investir/, /ouvrir (un|son|ton|votre) compte/, /compte.titres?/, /\bsgi\b/, /comment acheter/, /c.est quoi/, /comprendre/, /\bbases?\b/, /initiation/, /\bguide\b/, /pour les nuls/, /schema complet/]],
  ["marche", [/seance/, /semaine/, /hebdo/, /mensuel/, /palmares/, /\btop\b/, /\bflop\b/, /composite/, /\bindices?\b/, /performances?/, /point (du|de) marche/, /actualite/, /\bbilan 20\d\d/, /marches? (financiers?|boursiers?)/, /cac 40|wall street|dax/]],
];

export function normalizeText(s: string) {
  return s
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Thème le plus probable : mots du titre (×3) et de la description (×1). */
export function classifyVideo(title: string, description = ""): VideoTheme {
  const t = normalizeText(title);
  const d = normalizeText(description).slice(0, 1500);
  let best: VideoTheme = "autres";
  let bestScore = 0;
  for (const [theme, patterns] of THEME_KEYWORDS) {
    let score = 0;
    for (const re of patterns) {
      if (re.test(t)) score += 3;
      if (re.test(d)) score += 1;
    }
    if (score > bestScore) {
      best = theme;
      bestScore = score;
    }
  }
  return best;
}

// -----------------------------------------------------------------------------
// Filtre « parle de la BRVM »
// -----------------------------------------------------------------------------

const BRVM_RE = /\bbrvm\b|bourse regionale des valeurs mobilieres/;
/** Sur la chaîne du fondateur, toutes les vidéos d'investissement boursier sont reprises. */
const FOUNDER_TOPIC_RE = /\bbrvm\b|bourse|\bactions?\b|dividende|invest|\bsgi\b|\bsgo\b|opcvm|\bper\b|portefeuille|obligat|epargn|marche financier|fcfa/;

/**
 * Vrai si la vidéo parle de la BRVM : le mot « BRVM » (ou son nom complet) doit figurer
 * dans le titre ou la description. Pour la chaîne du fondateur, une vidéo sur la bourse
 * et l'investissement suffit.
 */
export function isBrvmVideo(title: string, description: string, { founder = false } = {}) {
  if (!founder && isHashtagOnlyTitle(title)) return false;
  const text = normalizeText(`${title} ${description}`);
  return (founder ? FOUNDER_TOPIC_RE : BRVM_RE).test(text);
}

/**
 * Vrai si le titre n'est qu'une suite de hashtags (« #brvm #bourse #trading »), éventuellement
 * avec « shorts », des émojis ou de la ponctuation : il n'apprend rien sur le contenu. Ces vidéos
 * des autres chaînes sont écartées ; celles du fondateur restent (c'est sa chaîne).
 */
export function isHashtagOnlyTitle(title: string) {
  const rest = normalizeText(title)
    .replace(/#[\p{L}\p{N}_]+/gu, " ")
    .replace(/\bshorts?\b/g, " ");
  return !/\p{L}{2,}/u.test(rest);
}

// -----------------------------------------------------------------------------
// Saisie de l'administrateur
// -----------------------------------------------------------------------------

/** Identifiant de vidéo à partir d'un lien YouTube (watch, youtu.be, shorts, live, embed). */
export function parseVideoInput(input: string): string | null {
  const s = input.trim();
  if (VIDEO_ID_RE.test(s)) return s;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.split("/")[1] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = u.searchParams.get("v");
    const m = u.pathname.match(/^\/(shorts|live|embed|v)\/([^/?#]+)/);
    if (!id && m) id = m[2];
  }
  return id && VIDEO_ID_RE.test(id) ? id : null;
}

/** Chaîne : identifiant « UC… », lien /channel/UC…, ou nom « @chaine » (résolu par l'API). */
export function parseChannelInput(input: string): { channelId: string } | { handle: string } | null {
  const s = input.trim();
  if (CHANNEL_ID_RE.test(s)) return { channelId: s };
  if (/^@[\w.-]{3,60}$/.test(s)) return { handle: s.slice(1) };
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m)\./, "");
  if (host !== "youtube.com") return null;
  const channel = u.pathname.match(/^\/channel\/(UC[A-Za-z0-9_-]{22})(\/|$)/);
  if (channel) return { channelId: channel[1] };
  const handle = u.pathname.match(/^\/@([\w.-]{3,60})(\/|$)/);
  if (handle) return { handle: handle[1] };
  return null;
}

// -----------------------------------------------------------------------------
// Flux RSS d'une chaîne
// -----------------------------------------------------------------------------

const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", processEntities: true, htmlEntities: true });

function text(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  if (v && typeof v === "object" && "#text" in v) return text((v as { "#text": unknown })["#text"]);
  return "";
}

function clean(s: string, max: number) {
  const t = wellFormed(s)
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return t.length > max ? `${sliceSafe(t, max - 1).trimEnd()}…` : t;
}

function isoDate(v: string) {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Vidéos d'un flux RSS de chaîne YouTube (Atom). Les entrées incomplètes sont ignorées. */
export function parseYoutubeFeed(source: string): YoutubeVideo[] {
  let doc: Record<string, unknown>;
  try {
    doc = xml.parse(source) as Record<string, unknown>;
  } catch {
    return [];
  }
  const feed = doc.feed as Record<string, unknown> | undefined;
  if (!feed) return [];
  const feedAuthor = clean(text((feed.author as Record<string, unknown> | undefined)?.name), 120);
  const entries = Array.isArray(feed.entry) ? feed.entry : feed.entry ? [feed.entry] : [];
  const out: YoutubeVideo[] = [];
  for (const e of entries as Record<string, unknown>[]) {
    const youtubeId = text(e["yt:videoId"]);
    const channelId = text(e["yt:channelId"]);
    const group = (e["media:group"] ?? {}) as Record<string, unknown>;
    const title = clean(text(e.title) || text(group["media:title"]), 200);
    const publishedAt = isoDate(text(e.published));
    if (!VIDEO_ID_RE.test(youtubeId) || title.length < 3 || !publishedAt) continue;
    out.push({
      youtubeId,
      title,
      description: clean(text(group["media:description"]), DESCRIPTION_MAX),
      channelId: CHANNEL_ID_RE.test(channelId) ? channelId : null,
      channelTitle: clean(text((e.author as Record<string, unknown> | undefined)?.name), 120) || feedAuthor,
      publishedAt,
    });
  }
  return out;
}

export function channelFeedUrl(channelId: string) {
  return `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
}

/** Playlist automatique « vidéos mises en ligne » d'une chaîne (UC… devient UU…). */
export function channelUploadsPlaylist(channelId: string) {
  return `UU${channelId.slice(2)}`;
}

/** Flux RSS d'une playlist : ses 15 premières vidéos, dans l'ordre choisi par son auteur. */
export function playlistFeedUrl(playlistId: string) {
  return `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(playlistId)}`;
}

/** Titre de la playlist et nom de la chaîne, lus dans l'en-tête de son flux RSS. */
export function parseFeedInfo(source: string): { title: string; author: string } | null {
  let doc: Record<string, unknown>;
  try {
    doc = xml.parse(source) as Record<string, unknown>;
  } catch {
    return null;
  }
  const feed = doc.feed as Record<string, unknown> | undefined;
  if (!feed) return null;
  const title = clean(text(feed.title), 150);
  return title ? { title, author: clean(text((feed.author as Record<string, unknown> | undefined)?.name), 120) } : null;
}

/** Identifiant de playlist à partir d'un lien YouTube (…?list=PL…) ou de l'identifiant seul. */
export function parsePlaylistInput(input: string): string | null {
  const s = input.trim();
  if (PLAYLIST_ID_RE.test(s)) return s;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  if (host !== "youtube.com" && host !== "youtu.be") return null;
  const list = u.searchParams.get("list") ?? "";
  return PLAYLIST_ID_RE.test(list) ? list : null;
}

export function playlistUrl(playlistId: string) {
  return `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`;
}

// -----------------------------------------------------------------------------
// Réponses de l'API YouTube Data v3
// -----------------------------------------------------------------------------

const searchSchema = z.object({
  items: z.array(z.object({ id: z.object({ videoId: z.string().optional() }).optional() })).default([]),
});

/** Identifiants des vidéos d'une réponse search.list. */
export function parseSearchIds(json: unknown): string[] {
  const p = searchSchema.safeParse(json);
  if (!p.success) return [];
  return [...new Set(p.data.items.map((i) => i.id?.videoId ?? "").filter((id) => VIDEO_ID_RE.test(id)))];
}

const playlistSchema = z.object({
  nextPageToken: z.string().optional(),
  items: z.array(z.object({ contentDetails: z.object({ videoId: z.string().optional() }).optional() })).default([]),
});

/** Identifiants des vidéos d'une page de playlistItems.list (vidéos mises en ligne par une chaîne). */
export function parsePlaylistPage(json: unknown): { ids: string[]; next: string | null } {
  const p = playlistSchema.safeParse(json);
  if (!p.success) return { ids: [], next: null };
  return {
    ids: p.data.items.map((i) => i.contentDetails?.videoId ?? "").filter((id) => VIDEO_ID_RE.test(id)),
    next: p.data.nextPageToken ?? null,
  };
}

const videosSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        snippet: z
          .object({
            title: z.string().default(""),
            description: z.string().default(""),
            channelId: z.string().default(""),
            channelTitle: z.string().default(""),
            publishedAt: z.string().default(""),
            liveBroadcastContent: z.string().default("none"),
          })
          .optional(),
        status: z.object({ embeddable: z.boolean().optional(), privacyStatus: z.string().optional() }).optional(),
        contentDetails: z.object({ duration: z.string().optional() }).optional(),
      }),
    )
    .default([]),
});

/** Durée ISO 8601 (« PT1H2M3S ») en secondes. */
export function isoDurationSeconds(v: string | undefined | null): number | null {
  const m = (v ?? "").match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m || v === "P" || v === "PT") return null;
  const [, d, h, min, s] = m.map((x) => Number(x ?? 0));
  return d * 86400 + h * 3600 + min * 60 + s;
}

/** Détails d'une réponse videos.list (part=snippet,status,contentDetails). */
export function parseVideoDetails(json: unknown): YoutubeVideoDetails[] {
  const p = videosSchema.safeParse(json);
  if (!p.success) return [];
  const out: YoutubeVideoDetails[] = [];
  for (const v of p.data.items) {
    const publishedAt = v.snippet ? isoDate(v.snippet.publishedAt) : null;
    const title = clean(v.snippet?.title ?? "", 200);
    if (!VIDEO_ID_RE.test(v.id) || !v.snippet || !publishedAt || title.length < 3) continue;
    out.push({
      youtubeId: v.id,
      title,
      description: clean(v.snippet.description, DESCRIPTION_MAX),
      channelId: CHANNEL_ID_RE.test(v.snippet.channelId) ? v.snippet.channelId : null,
      channelTitle: clean(v.snippet.channelTitle, 120),
      publishedAt,
      embeddable: v.status?.embeddable !== false,
      privacy: v.status?.privacyStatus ?? "public",
      durationSeconds: isoDurationSeconds(v.contentDetails?.duration),
      live: v.snippet.liveBroadcastContent,
    });
  }
  return out;
}

const playlistsSchema = z.object({
  items: z.array(z.object({ snippet: z.object({ title: z.string().default(""), channelTitle: z.string().default("") }).optional() })).default([]),
});

/** Titre et chaîne d'une playlist, lus dans une réponse playlists.list (part=snippet). */
export function parsePlaylistInfo(json: unknown): { title: string; author: string } | null {
  const p = playlistsSchema.safeParse(json);
  const s = p.success ? p.data.items[0]?.snippet : undefined;
  const title = clean(s?.title ?? "", 150);
  return s && title ? { title, author: clean(s.channelTitle, 120) } : null;
}

const channelsSchema = z.object({ items: z.array(z.object({ id: z.string(), snippet: z.object({ title: z.string().default("") }).optional() })).default([]) });

/** Chaîne trouvée par channels.list (forHandle ou id). */
export function parseChannel(json: unknown): { channelId: string; title: string } | null {
  const p = channelsSchema.safeParse(json);
  const c = p.success ? p.data.items[0] : undefined;
  return c && CHANNEL_ID_RE.test(c.id) ? { channelId: c.id, title: clean(c.snippet?.title ?? "", 120) } : null;
}

// -----------------------------------------------------------------------------
// Affichage
// -----------------------------------------------------------------------------

export function embedUrl(youtubeId: string) {
  return `https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0&modestbranding=1&playsinline=1`;
}

export function watchUrl(youtubeId: string) {
  return `https://www.youtube.com/watch?v=${youtubeId}`;
}

export function thumbnailUrl(youtubeId: string) {
  return `https://i.ytimg.com/vi/${youtubeId}/mqdefault.jpg`;
}

export function formatDuration(seconds: number | null | undefined) {
  if (!seconds || seconds < 1) return null;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
