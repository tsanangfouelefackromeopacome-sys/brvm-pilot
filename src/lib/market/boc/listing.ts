import { parseFrLongDate } from "./parse";

export const BOC_LISTING_URL = "https://www.brvm.org/fr/bulletins-officiels-de-la-cote";

/** Seuls les fichiers BOC du site officiel sont téléchargés (aucune autre adresse n'est suivie). */
export const BOC_FILE_RE = /^https:\/\/www\.brvm\.org\/sites\/default\/files\/boc_(\d{4})(\d{2})(\d{2})(?:_\d{1,2})?\.pdf$/;

/**
 * Numéro de version d'un bulletin d'après son fichier : « boc_20261209.pdf » = 1,
 * « boc_20261209_2.pdf » = 2 (version republiée, corrigée). 0 si le lien n'est pas reconnu.
 */
export function bocVersion(url: string | null | undefined): number {
  const m = url?.trim().match(/\/boc_\d{8}(?:_(\d{1,2}))?\.pdf$/);
  if (!m) return 0;
  return m[1] ? Number(m[1]) : 1;
}

const FR_MONTHS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];

export interface BocListingEntry {
  date: string;
  url: string;
  title: string;
}

/**
 * Lit la page publique « Bulletins Officiels de la Cote » : une ligne par bulletin,
 * avec son titre (« Bulletin Officiel de la Cote du 9 Décembre 2026 ») et son lien PDF.
 * La date retenue est celle du nom du fichier (boc_AAAAMMJJ), qui fait foi : la BRVM se
 * trompe parfois dans le titre (« 21 Novembre » pour le fichier boc_20261221_2.pdf).
 * La date imprimée dans le PDF est de toute façon contrôlée avant tout enregistrement.
 */
export function parseBocListing(html: string): BocListingEntry[] {
  const entries = new Map<string, BocListingEntry>();
  const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/g;
  for (const row of html.matchAll(rowRe)) {
    const cells = row[1];
    const title = cells.match(/Bulletin Officiel de la Cote du\s+([^<]+?)\s*<\/td>/i);
    const href = cells.match(/href="([^"]+\.pdf)"/i);
    if (!title || !href) continue;
    const url = href[1].trim();
    const file = url.match(BOC_FILE_RE);
    if (!file) continue;
    const date = `${file[1]}-${file[2]}-${file[3]}`;
    // Titre de la BRVM s'il concorde avec le fichier, sinon titre refait d'après le fichier
    const label = parseFrLongDate(title[1]) === date ? title[1].trim() : `${Number(file[3])} ${FR_MONTHS[Number(file[2]) - 1]} ${file[1]}`;
    // Plusieurs versions d'une même date : la première listée (la plus récente) l'emporte
    if (!entries.has(date)) entries.set(date, { date, url, title: `Bulletin Officiel de la Cote du ${label}` });
  }
  return [...entries.values()].sort((a, b) => b.date.localeCompare(a.date));
}
