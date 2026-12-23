import { PagesFormatError } from "./parse";

/**
 * Pages « Fractionnement » et « Consolidation » de brvm.org (Évènements sur valeurs).
 * Un fractionnement « dix (10) actions nouvelles pour une (1) action ancienne » divise par 10 le
 * dividende par action : pour comparer un dividende passé au cours actuel, il faut l'ajuster.
 * Exemple : Sonatel, 26 octobre 2026, 10 pour 1 → le dividende de 1 740 FCFA (exercice 2025)
 * vaut 174 FCFA par action actuelle (montant repris par le Bulletin Officiel de la Cote).
 */

export const BRVM_SPLITS_PATH = "/fr/esv/fractionnement";
export const BRVM_CONSOLIDATIONS_PATH = "/fr/esv/consolidation";

export interface PageSplit {
  issuer: string;
  /** Date d'effet */
  date: string;
  /** Actions nouvelles reçues… */
  newShares: number;
  /** …pour ce nombre d'actions anciennes */
  oldShares: number;
  parity: string;
  noticeUrl: string | null;
}

const WORDS: Record<string, number> = {
  une: 1, un: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10,
  vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, cent: 100,
};

/** « dix (10) actions nouvelles pour une (1) action ancienne » → { new: 10, old: 1 } */
export function parseParity(text: string): { newShares: number; oldShares: number } | null {
  const t = text.toLowerCase().replace(/\s+/g, " ").trim();
  const parts = t.split(/\bpour\b/);
  if (parts.length !== 2) return null;
  const count = (s: string) => {
    const d = s.match(/\(?\s*(\d{1,4})\s*\)?/);
    if (d) return Number(d[1]);
    const w = s.match(/\b(une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|vingt|trente|quarante|cinquante|soixante|cent)\b/);
    return w ? WORDS[w[1]] : null;
  };
  const a = count(parts[0]);
  const b = count(parts[1]) ?? (/\bune?\b/.test(parts[1]) ? 1 : null);
  if (!a || !b) return null;
  // « nouvelles … pour … anciennes » (cas général) ; l'ordre inverse est rare mais possible
  const newFirst = !/ancienne/.test(parts[0]) || /nouvelle/.test(parts[0]);
  return newFirst ? { newShares: a, oldShares: b } : { newShares: b, oldShares: a };
}

function text(html: string) {
  return html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ").trim();
}

export function parseSplitsPage(html: string): { rows: PageSplit[]; lastPage: number } {
  const start = html.indexOf("views-field-field-emetteur-esv");
  if (start < 0) throw new PagesFormatError("Page « Fractionnement » : tableau introuvable (présentation modifiée ?).");
  const bodyStart = html.indexOf("<tbody", start);
  const bodyEnd = html.indexOf("</tbody>", bodyStart);
  const rows: PageSplit[] = [];
  if (bodyStart >= 0 && bodyEnd > bodyStart) {
    for (const tr of html.slice(bodyStart, bodyEnd).matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
      const cells = new Map<string, string>();
      for (const td of tr[1].matchAll(/<td class="views-field views-field-([a-z0-9-]+)"[^>]*>([\s\S]*?)<\/td>/g)) cells.set(td[1], td[2]);
      const dateCell = [...cells.entries()].find(([k]) => k.startsWith("field-date-"))?.[1] ?? "";
      const date = dateCell.match(/content="(\d{4}-\d{2}-\d{2})T/)?.[1] ?? null;
      const parity = text(cells.get("field-parite-esv") ?? "");
      const issuer = text(cells.get("field-emetteur-esv") ?? "");
      const p = parseParity(parity);
      if (!issuer || !date || !p || p.newShares === p.oldShares) continue;
      const href = (cells.get("field-avis-dividende-esv") ?? cells.get("field-communique-esv") ?? "").match(/href="([^"]+)"/)?.[1] ?? null;
      let noticeUrl: string | null = null;
      try {
        const u = href ? new URL(href, "https://www.brvm.org") : null;
        if (u && u.protocol === "https:" && /(^|\.)brvm\.org$/.test(u.hostname)) noticeUrl = u.toString();
      } catch {
        noticeUrl = null;
      }
      rows.push({ issuer, date, ...p, parity: parity.slice(0, 160), noticeUrl });
    }
  }
  const last = html.match(/pager-last[^>]*>\s*<a[^>]*href="[^"]*\?page=(\d+)"/);
  return { rows, lastPage: last ? Number(last[1]) : 0 };
}

/**
 * Un seul évènement par société et par parité à quelques jours près (brvm.org publie parfois
 * l'avis de valeur théorique et l'avis de fractionnement à un jour d'écart) : la date la plus tardive.
 */
export function dedupeSplits(rows: PageSplit[]): PageSplit[] {
  const kept: PageSplit[] = [];
  for (const r of [...rows].sort((a, b) => (a.date < b.date ? 1 : -1))) {
    const dup = kept.find(
      (k) => k.issuer === r.issuer && k.newShares === r.newShares && k.oldShares === r.oldShares && Math.abs(Date.parse(k.date) - Date.parse(r.date)) <= 60 * 86_400_000,
    );
    if (!dup) kept.push(r);
  }
  return kept;
}
