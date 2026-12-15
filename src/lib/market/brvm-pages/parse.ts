import { parseFrNumber } from "@/lib/market/boc/parse";
import { cleanText } from "@/lib/news/official/text";

/**
 * Lecture des pages publiques « Journée de cotation » de brvm.org (Actions, Volumes / Valeurs,
 * Capitalisations, Indices). Elles affichent les cours de clôture de la séance dès sa fin,
 * avant la publication du Bulletin Officiel de la Cote (parfois le lendemain).
 * Aucune donnée n'est déduite ou complétée ici : on lit, on contrôle, ou on refuse.
 */

export const BRVM_PAGES = {
  actions: "https://www.brvm.org/fr/cours-actions/0",
  volumes: "https://www.brvm.org/fr/volumes/0",
  capitalisations: "https://www.brvm.org/fr/capitalisations/0",
  indices: "https://www.brvm.org/fr/indices",
} as const;
export type BrvmPage = keyof typeof BRVM_PAGES;

export class PagesFormatError extends Error {}

type Table = string[][];

/** Tableaux du contenu principal (après l'ancre « main-content »), cellule par cellule. */
export function htmlTables(html: string): Table[] {
  const start = html.indexOf('id="main-content"');
  const main = start >= 0 ? html.slice(start) : html;
  return [...main.matchAll(/<table[\s\S]*?<\/table>/gi)].map((t) =>
    [...t[0].matchAll(/<tr[\s\S]*?<\/tr>/gi)].map((r) => [...r[0].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => cleanText(c[1]))),
  );
}

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** En-tête de séance : « Mardi, 15 décembre, 2026 - 20:15 » + « Séance fermée » / « Séance ouverte ». */
export function parseSessionHeader(html: string): { date: string; time: string; closed: boolean } | null {
  const m = html.match(/class="header-seance"[^>]*>\s*[^,<]+,\s*(\d{1,2})\s+([^\s,<]+),?\s+(\d{4})\s*-\s*(\d{1,2}):(\d{2})/i);
  if (!m) return null;
  const month = MONTHS.indexOf(cleanText(m[2]).toLowerCase()) + 1;
  if (!month) return null;
  const pad = (n: number | string) => String(n).padStart(2, "0");
  const date = `${m[3]}-${pad(month)}-${pad(m[1])}`;
  if (Number.isNaN(Date.parse(`${date}T00:00:00Z`))) return null;
  const closed = /class="seance-fermee"/i.test(html) && !/class="seance-ouverte"/i.test(html);
  return { date, time: `${pad(m[4])}:${m[5]}`, closed };
}

function findTable(tables: Table[], header: string[], page: string): Table {
  const t = tables.find((tb) => tb[0]?.length === header.length && tb[0].every((h, i) => h === header[i]));
  if (!t) throw new PagesFormatError(`Page « ${page} » : tableau attendu introuvable (présentation modifiée ?).`);
  return t.slice(1);
}

function num(raw: string, what: string): number {
  const n = parseFrNumber(raw);
  if (n === null) throw new PagesFormatError(`${what} : nombre illisible « ${raw} ».`);
  return n;
}

const SYMBOL_RE = /^[A-Z]{3,6}$/;

function rows(table: Table, page: string, width: number) {
  return table.map((r) => {
    if (r.length !== width || !SYMBOL_RE.test(r[0])) throw new PagesFormatError(`Page « ${page} » : ligne inattendue « ${r.join(" | ").slice(0, 80)} ».`);
    return r;
  });
}

/**
 * La colonne « Cours veille » de la page Actions n'est pas reprise : elle diffère du cours précédent
 * publié dans le BOC pour 27 sociétés sur 48 le 15 décembre 2026 (ouverture, clôture, variation et
 * volume concordent, eux, à 100 %). Le cours précédent vient du dernier BOC enregistré.
 */
export interface PageQuote {
  symbol: string;
  name: string;
  volume: number;
  /** Absent quand le titre n'a pas été échangé (la page affiche 0) */
  open: number | null;
  close: number;
  changePct: number;
}

export function parseActionsPage(html: string): PageQuote[] {
  const header = ["Symbole", "Nom", "Volume", "Cours veille (FCFA)", "Cours Ouverture (FCFA)", "Cours Clôture (FCFA)", "Variation (%)"];
  return rows(findTable(htmlTables(html), header, "Actions"), "Actions", header.length).map((r) => {
    const open = num(r[4], `${r[0]} ouverture`);
    return {
      symbol: r[0],
      name: r[1],
      volume: num(r[2], `${r[0]} volume`),
      open: open > 0 ? open : null,
      close: num(r[5], `${r[0]} clôture`),
      changePct: num(r[6], `${r[0]} variation`),
    };
  });
}

export interface PageVolume {
  symbol: string;
  volume: number;
  tradedValue: number;
  per: number | null;
}

export function parseVolumesPage(html: string): PageVolume[] {
  const header = ["Code obligation", "Nom", "Nombre de titres échangés", "Valeur échangée", "PER", "Pourcentage de la valeur globale échangée"];
  return rows(findTable(htmlTables(html), header, "Volumes / Valeurs"), "Volumes / Valeurs", header.length).map((r) => ({
    symbol: r[0],
    volume: num(r[2], `${r[0]} volume`),
    tradedValue: num(r[3], `${r[0]} valeur`),
    per: r[4] === "-" || r[4] === "" ? null : num(r[4], `${r[0]} PER`),
  }));
}

export interface PageCapitalisation {
  symbol: string;
  shares: number;
  price: number;
  globalCap: number;
}

export function parseCapitalisationsPage(html: string): { stocks: PageCapitalisation[]; companies: number; total: number; changePct: number } {
  const tables = htmlTables(html);
  const header = ["Code obligation", "Nom", "Nombre de titres", "Cours du jour", "Capitalisation flottante", "Capitalisation globale", "Capitalisation globale (%)"];
  const stocks = rows(findTable(tables, header, "Capitalisations"), "Capitalisations", header.length).map((r) => ({
    symbol: r[0],
    shares: num(r[2], `${r[0]} nombre de titres`),
    price: num(r[3], `${r[0]} cours du jour`),
    globalCap: num(r[5], `${r[0]} capitalisation`),
  }));
  const totals = findTable(tables, ["Nombre de sociétés", "Capitalisation courante", "Variation veille (%)", "Variation YTD (%)"], "Capitalisations");
  const t = totals[0];
  if (!t || t.length !== 4) throw new PagesFormatError("Page « Capitalisations » : total du marché introuvable.");
  return {
    stocks,
    companies: num(t[0], "nombre de sociétés"),
    total: num(t[1].replace(/\s*FCFA$/i, ""), "capitalisation du marché"),
    changePct: num(t[2], "variation de la capitalisation"),
  };
}

/** Noms affichés sur brvm.org → codes des indices de l'application (les autres sont ignorés). */
const INDEX_CODES: Record<string, string> = {
  "BRVM-30": "BRVM_30",
  "BRVM - COMPOSITE": "BRVM_COMPOSITE",
  "BRVM - PRESTIGE": "BRVM_PRESTIGE",
  "BRVM - PRINCIPAL": "BRVM_PRINCIPAL",
  "BRVM - COMPOSITE TOTAL RETURN": "BRVM_COMPOSITE_TR",
};

export interface PageIndex {
  code: string;
  previous: number;
  value: number;
  changePct: number;
}

/**
 * Indices principaux. La colonne « Variation 31 décembre » n'est pas reprise : elle ne concorde pas
 * avec la variation annuelle publiée dans le Bulletin Officiel de la Cote (1,70 % contre 40,34 % pour
 * le BRVM Composite le 15 décembre 2026).
 */
export function parseIndicesPage(html: string): PageIndex[] {
  const header = ["Nom", "Fermeture précédente", "Fermeture", "Variation (%)", "Variation 31 décembre (%)"];
  const out: PageIndex[] = [];
  for (const table of htmlTables(html)) {
    if (!(table[0]?.length === header.length && table[0].every((h, i) => h === header[i]))) continue;
    for (const r of table.slice(1)) {
      const code = INDEX_CODES[r[0]?.replace(/[–—]/g, "-").replace(/\s+/g, " ").trim().toUpperCase() ?? ""];
      if (!code || r.length !== header.length) continue;
      out.push({ code, previous: num(r[1], `${r[0]} précédent`), value: num(r[2], `${r[0]} fermeture`), changePct: num(r[3], `${r[0]} variation`) });
    }
  }
  return out;
}

export interface TradingDay {
  header: { date: string; time: string; closed: boolean };
  quotes: (PageQuote & { tradedValue: number; per: number | null })[];
  indices: PageIndex[];
  market: { companies: number; capitalisation: number; capitalisationChangePct: number; volume: number; tradedValue: number };
}

/** Assemble les quatre pages et vérifie qu'elles décrivent la même séance, sans écart. */
export function readTradingDay(pages: Record<BrvmPage, string>): { day: TradingDay | null; problems: string[] } {
  const problems: string[] = [];
  const header = parseSessionHeader(pages.actions);
  if (!header) return { day: null, problems: ["En-tête de séance illisible sur la page Actions."] };
  for (const p of ["volumes", "capitalisations", "indices"] as const) {
    const h = parseSessionHeader(pages[p]);
    if (!h || h.date !== header.date) problems.push(`La page « ${p} » ne correspond pas au même jour que la page Actions.`);
  }
  if (!header.closed) problems.push("Séance en cours : les cours ne sont pas encore des cours de clôture.");

  const actions = parseActionsPage(pages.actions);
  const volumes = new Map(parseVolumesPage(pages.volumes).map((v) => [v.symbol, v]));
  const caps = parseCapitalisationsPage(pages.capitalisations);
  const capBySymbol = new Map(caps.stocks.map((c) => [c.symbol, c]));
  const indices = parseIndicesPage(pages.indices);

  const symbols = actions.map((a) => a.symbol);
  if (actions.length < 30) problems.push(`Seulement ${actions.length} sociétés sur la page Actions.`);
  if (new Set(symbols).size !== symbols.length) problems.push("Symbole en double sur la page Actions.");
  if (volumes.size !== actions.length || caps.stocks.length !== actions.length || caps.companies !== actions.length) {
    problems.push(`Nombre de sociétés différent selon les pages (${actions.length} / ${volumes.size} / ${caps.stocks.length} / ${caps.companies}).`);
  }
  for (const code of ["BRVM_COMPOSITE", "BRVM_30", "BRVM_PRESTIGE"]) if (!indices.some((i) => i.code === code)) problems.push(`Indice ${code} absent.`);

  const bad: string[] = [];
  const quotes: TradingDay["quotes"] = [];
  for (const a of actions) {
    const v = volumes.get(a.symbol);
    const c = capBySymbol.get(a.symbol);
    if (!v || !c) {
      bad.push(`${a.symbol} absent d'une page`);
      continue;
    }
    if (v.volume !== a.volume) bad.push(`${a.symbol} (volume ${a.volume} / ${v.volume})`);
    if (c.price !== a.close) bad.push(`${a.symbol} (cours ${a.close} / ${c.price})`);
    if (c.globalCap !== c.shares * c.price) bad.push(`${a.symbol} (capitalisation)`);
    if (a.volume === 0 && (v.tradedValue !== 0 || a.changePct !== 0)) bad.push(`${a.symbol} (non échangé mais variation ou valeur non nulles)`);
    if (a.volume > 0 && (v.tradedValue <= 0 || a.open === null)) bad.push(`${a.symbol} (échangé sans valeur ou sans ouverture)`);
    quotes.push({ ...a, tradedValue: v.tradedValue, per: v.per });
  }
  if (bad.length) problems.push(`Lignes incohérentes : ${bad.slice(0, 8).join(", ")}${bad.length > 8 ? "…" : ""}.`);
  const capSum = caps.stocks.reduce((s, c) => s + c.globalCap, 0);
  if (capSum !== caps.total) problems.push(`Somme des capitalisations (${capSum}) différente du total affiché (${caps.total}).`);
  for (const i of indices) {
    const computed = ((i.value - i.previous) / i.previous) * 100;
    if (Math.abs(computed - i.changePct) > 0.06) problems.push(`Indice ${i.code} : variation ${i.changePct} % au lieu de ${computed.toFixed(2)} %.`);
  }

  if (problems.length) return { day: null, problems };
  return {
    day: {
      header,
      quotes,
      indices,
      market: {
        companies: caps.companies,
        capitalisation: caps.total,
        capitalisationChangePct: caps.changePct,
        volume: quotes.reduce((s, q) => s + q.volume, 0),
        tradedValue: quotes.reduce((s, q) => s + q.tradedValue, 0),
      },
    },
    problems: [],
  };
}
