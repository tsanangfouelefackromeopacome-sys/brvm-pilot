import { parseFrNumber } from "@/lib/market/boc/parse";
import { PagesFormatError } from "./parse";

/**
 * Page publique « Paiement de dividendes » de brvm.org (Annonces émetteurs > Évènements sur
 * valeurs). Chaque ligne reprend l'avis officiel de la BRVM : émetteur, exercice, date de
 * paiement, date ex-dividende (détachement), montant NET par action et lien vers l'avis (PDF).
 * La page est classée par date de paiement, 10 lignes par page ; `?page=N` donne les suivantes.
 * robots.txt de brvm.org : Crawl-delay 10 — respecté par la tâche de collecte.
 */

export const BRVM_DIVIDENDS_PATH = "/fr/esv/paiement-de-dividendes";

export interface PageDividend {
  /** Nom de l'émetteur tel qu'écrit sur brvm.org (« SONATEL », « BOLLORE TRANSPORT & LOGISTICS »…) */
  issuer: string;
  fiscalYear: number;
  paymentDate: string;
  exDate: string | null;
  /** Montant net par action en FCFA ; null si la BRVM l'annonce dans une autre monnaie */
  netAmount: number | null;
  /** Montant tel qu'affiché (« 158,8270 FCFA », « 0,16 cents de dollars ») */
  amountLabel: string;
  /** Avis officiel (PDF sur brvm.org) ; null si la ligne n'en a pas */
  noticeUrl: string | null;
  /** Date de l'avis lue dans le nom du fichier (AAAAMMJJ), si présente */
  noticeDate: string | null;
  /** Numéro de l'avis BRVM (« n°297 »), si présent dans le nom du fichier */
  noticeNumber: number | null;
  /** Avis rectificatif ou modificatif (il remplace l'avis précédent) */
  corrective: boolean;
}

export interface DividendsPage {
  rows: PageDividend[];
  /** Numéro de la dernière page (0 = page d'accueil de la liste), d'après la pagination */
  lastPage: number;
}

const COLUMNS = [
  "field-emetteur-esv",
  "field-exercice-comptable-esv",
  "field-date-de-paiement-esv",
  "field-date-ex-dividende",
  "field-montant-du-dividende-net",
] as const;
/** Colonne de l'avis (absente sur les plus anciennes pages, vers 2015) */
const NOTICE_COLUMN = "field-avis-dividende-esv";

function decode(s: string) {
  return s
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isoDate(cell: string): string | null {
  const m = cell.match(/content="(\d{4}-\d{2}-\d{2})T/);
  if (!m) return null;
  const d = new Date(`${m[1]}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== m[1] ? null : m[1];
}

/**
 * « 92 FCFA », « 425 F CFA », « 79,58 FCA », « XOF 8 », « 759,2612 » → montant en FCFA.
 * « 0,16 cents de dollars » → null (monnaie étrangère : la contre-valeur en FCFA suit dans un autre avis).
 */
export function parseNetAmount(label: string): number | null {
  const t = label.replace(/\s+/g, " ").trim();
  if (/dollar|usd|\$|euro|eur\b|€/i.test(t)) return null;
  // Monnaie avant le nombre (« XOF 8 »), puis le nombre, puis uniquement des lettres
  // (« FCFA », « F CFA », « FCF A », « FCFÀ », « CFA », « FCA net par action »…)
  const m = t.match(/^(?:XOF|FCFA|F\s?CFA)?\s*(\d[\d\s]*(?:[,.]\d+)?)\s*([A-Za-zÀ-ÿ.\s]*)$/i);
  if (!m) return null;
  const unit = m[2].trim().toLowerCase();
  if (unit && !/^(f\s?c\s?f\s?[aà]|f\s?cfa|cfa|fca|xof|f)\.?(\s+net(\s+par\s+action)?)?$/.test(unit) && !/^net(\s+par\s+action)?$/.test(unit)) return null;
  const n = parseFrNumber(m[1].replace(/\.(\d{1,4})$/, ",$1"));
  return n !== null && n > 0 ? n : null;
}

/** Nom du fichier de l'avis : « 20261009_-_avis_ndeg297_brvmdg_-_paiement_de_dividendes_exo_2025… » */
function noticeInfo(url: string | null) {
  if (!url) return { noticeDate: null, noticeNumber: null, corrective: false, fileYear: null };
  let file = url.split("/").pop() ?? "";
  try {
    file = decodeURIComponent(file);
  } catch {
    // nom de fichier mal encodé : lu tel quel
  }
  file = file.toLowerCase();
  const date = file.match(/^(20\d{2})(\d{2})(\d{2})/);
  const iso = date ? `${date[1]}-${date[2]}-${date[3]}` : null;
  const validDate = iso && !Number.isNaN(Date.parse(`${iso}T00:00:00Z`)) ? iso : null;
  const num = file.match(/avis_?n(?:deg|°|o)?_?(\d{1,4})/);
  return {
    noticeDate: validDate,
    noticeNumber: num ? Number(num[1]) : null,
    corrective: /rectifi|modifi|erratum|correct/.test(file),
    /** Exercice écrit dans le nom du fichier (« exo_2025 », « exercice_2018 ») */
    fileYear: Number(file.match(/(?:exo|exercice)_?(\d{4})/)?.[1]) || null,
  };
}

export function parseDividendsPage(html: string): DividendsPage {
  const start = html.indexOf("views-field-field-emetteur-esv");
  if (start < 0) throw new PagesFormatError("Page « Paiement de dividendes » : tableau introuvable (présentation modifiée ?).");
  const bodyStart = html.indexOf("<tbody", start);
  const bodyEnd = html.indexOf("</tbody>", bodyStart);
  if (bodyStart < 0 || bodyEnd < 0) throw new PagesFormatError("Page « Paiement de dividendes » : lignes introuvables.");
  const rows: PageDividend[] = [];
  for (const tr of html.slice(bodyStart, bodyEnd).matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const cells = new Map<string, string>();
    for (const td of tr[1].matchAll(/<td class="views-field views-field-([a-z0-9-]+)"[^>]*>([\s\S]*?)<\/td>/g)) cells.set(td[1], td[2]);
    if (!COLUMNS.every((c) => cells.has(c))) {
      throw new PagesFormatError("Page « Paiement de dividendes » : colonnes inattendues (présentation modifiée ?).");
    }
    const issuer = decode(cells.get("field-emetteur-esv")!);
    const year = Number(decode(cells.get("field-exercice-comptable-esv")!).match(/\b(19|20)\d{2}\b/)?.[0]);
    const paymentDate = isoDate(cells.get("field-date-de-paiement-esv")!);
    const exDate = isoDate(cells.get("field-date-ex-dividende")!);
    const amountLabel = decode(cells.get("field-montant-du-dividende-net")!);
    const href = cells.get(NOTICE_COLUMN)?.match(/href="([^"]+)"/)?.[1] ?? "";
    let noticeUrl: string | null = null;
    try {
      const u = href ? new URL(href.replace(/&amp;/g, "&"), "https://www.brvm.org") : null;
      if (u && u.protocol === "https:" && /(^|\.)brvm\.org$/.test(u.hostname)) noticeUrl = u.toString();
    } catch {
      noticeUrl = null;
    }
    const { fileYear, ...notice } = noticeInfo(noticeUrl);
    const fiscalYear = year || fileYear;
    // Ligne incomplète (émetteur, exercice, date ou montant manquant) : ignorée, elle sera relue plus tard
    if (issuer.length < 2 || !fiscalYear || !paymentDate || !amountLabel) continue;
    // Date d'avis incohérente (coquille dans le nom du fichier) : non reprise
    const noticeDate =
      notice.noticeDate && notice.noticeDate <= paymentDate && Date.parse(paymentDate) - Date.parse(notice.noticeDate) <= 240 * 86_400_000 ? notice.noticeDate : null;
    rows.push({
      issuer,
      fiscalYear,
      paymentDate,
      exDate: exDate && exDate <= paymentDate ? exDate : null,
      netAmount: parseNetAmount(amountLabel),
      amountLabel: amountLabel.slice(0, 60),
      noticeUrl,
      ...notice,
      noticeDate,
    });
  }
  const last = html.match(/pager-last[^>]*>\s*<a[^>]*href="[^"]*paiement-de-dividendes\?page=(\d+)"/);
  const pages = [...html.matchAll(/paiement-de-dividendes\?page=(\d+)/g)].map((m) => Number(m[1]));
  return { rows, lastPage: last ? Number(last[1]) : pages.length ? Math.max(...pages) : 0 };
}

/**
 * Une seule annonce par émetteur et par exercice : un avis rectificatif remplace l'avis
 * d'origine, un montant en FCFA remplace un montant en devise, puis l'avis le plus récent l'emporte.
 */
export function latestPerIssuerYear(rows: PageDividend[]): PageDividend[] {
  const rank = (r: PageDividend) =>
    [r.netAmount !== null ? 1 : 0, r.corrective ? 1 : 0, r.noticeDate ?? "", r.noticeNumber ?? 0, r.paymentDate] as const;
  const better = (a: PageDividend, b: PageDividend) => {
    const ra = rank(a);
    const rb = rank(b);
    for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] > rb[i];
    return false;
  };
  const best = new Map<string, PageDividend>();
  for (const r of rows) {
    const key = `${r.issuer.toLowerCase()}|${r.fiscalYear}`;
    const cur = best.get(key);
    if (!cur || better(r, cur)) best.set(key, r);
  }
  return [...best.values()];
}
