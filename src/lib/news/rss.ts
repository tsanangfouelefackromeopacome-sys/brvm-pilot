import { XMLParser } from "fast-xml-parser";
import { sliceSafe } from "@/lib/unicode";

/**
 * Lecture de flux RSS 2.0 / Atom provenant de sources AUTORISÉES uniquement.
 * On ne conserve que des métadonnées (titre, lien, date) et un court extrait
 * destiné à l'éditeur : l'article importé reste en brouillon tant qu'un
 * administrateur n'a pas rédigé un résumé original. Aucun texte d'article
 * n'est republié automatiquement.
 */

export interface FeedItem {
  title: string;
  url: string;
  publishedAt: string; // ISO
  excerpt: string;
}

export const MAX_ITEMS_PER_FEED = 20;
const EXCERPT_MAX = 300;

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  laquo: "«",
  raquo: "»",
  rsquo: "’",
  lsquo: "‘",
  hellip: "…",
  eacute: "é",
  egrave: "è",
  agrave: "à",
  ccedil: "ç",
};

function decodeEntities(s: string) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

/** Texte brut : balises HTML retirées, entités décodées, espaces normalisés. */
export function toPlainText(value: unknown): string {
  const full = typeof value === "string" ? value : value && typeof value === "object" && "#text" in value ? String((value as { "#text": unknown })["#text"]) : "";
  // Borne la taille traitée (les champs utiles sont courts) pour garder des regex linéaires
  const raw = full.slice(0, 5000);
  return decodeEntities(
    raw
      .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]*>/g, " "),
  )
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function truncate(s: string, max: number) {
  if (s.length <= max) return s;
  const cut = sliceSafe(s, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** N'accepte que des liens http(s) absolus, sans identifiants intégrés. */
export function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const u = new URL(value.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}

function asArray<T>(v: T | T[] | undefined | null): T[] {
  if (v == null) return [];
  return Array.isArray(v) ? v : [v];
}

function atomLink(link: unknown): string | null {
  const links = asArray(link as Record<string, string> | Record<string, string>[] | string);
  for (const l of links) {
    if (typeof l === "string") return safeHttpUrl(l);
    const rel = l["@_rel"];
    if (!rel || rel === "alternate") {
      const u = safeHttpUrl(l["@_href"]);
      if (u) return u;
    }
  }
  return null;
}

function isoDate(value: unknown, fallback: Date): string {
  const s = toPlainText(value);
  const d = s ? new Date(s) : null;
  if (!d || Number.isNaN(d.getTime())) return fallback.toISOString();
  // Une date future (erreur du flux) est ramenée à maintenant
  return (d > fallback ? fallback : d).toISOString();
}

/** Analyse un document RSS 2.0 ou Atom. Les éléments invalides sont ignorés. */
export function parseFeed(xml: string, now = new Date()): FeedItem[] {
  const parser = new XMLParser({
    ignoreAttributes: false,
    processEntities: true,
    htmlEntities: false,
    // Pas de DTD ni d'entités externes : fast-xml-parser ne les résout pas.
  });
  let doc: Record<string, unknown>;
  try {
    doc = parser.parse(xml) as Record<string, unknown>;
  } catch {
    return [];
  }

  type Node = Record<string, unknown>;
  const rss = doc.rss as Node | undefined;
  const rdf = doc["rdf:RDF"] as Node | undefined;
  const feed = doc.feed as Node | undefined;

  const items: FeedItem[] = [];
  const push = (title: unknown, url: string | null, date: unknown, excerpt: unknown) => {
    const t = truncate(toPlainText(title), 200);
    if (!url || t.length < 5) return;
    items.push({ title: t, url, publishedAt: isoDate(date, now), excerpt: truncate(toPlainText(excerpt), EXCERPT_MAX) });
  };

  if (rss || rdf) {
    const channel = (rss?.channel ?? rdf) as Node | undefined;
    const raw = asArray((channel?.item ?? rdf?.item) as Node | Node[] | undefined);
    for (const it of raw) {
      push(it.title, safeHttpUrl(toPlainText(it.link)) ?? safeHttpUrl(toPlainText(it.guid)), it.pubDate ?? it["dc:date"], it.description);
    }
  } else if (feed) {
    for (const it of asArray(feed.entry as Node | Node[] | undefined)) {
      push(it.title, atomLink(it.link), it.published ?? it.updated, it.summary ?? it.content);
    }
  }

  // Dédoublonnage par lien, plus récents d'abord
  const seen = new Set<string>();
  return items
    .filter((i) => (seen.has(i.url) ? false : (seen.add(i.url), true)))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, MAX_ITEMS_PER_FEED);
}
