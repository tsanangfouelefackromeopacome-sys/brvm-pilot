import { parseFrNumber } from "./parse";
import type { BocFund, FundPdfPage, FundPeriodicity, PdfItem, PdfLine } from "./types";

/**
 * Lecture du tableau « OPCVM : Fonds communs de placement et sociétés d'investissement à
 * capital variable » en fin de Bulletin Officiel de la Cote : valeurs liquidatives des FCP
 * et SICAV de l'UEMOA.
 *
 * Rien n'est deviné : les colonnes et les lignes sont celles dessinées dans le PDF (traits
 * verticaux et horizontaux du tableau). Une société de gestion couvre plusieurs lignes et
 * son nom est placé n'importe où dans son bloc ; seuls les traits de sa colonne disent
 * quelles lignes lui appartiennent. `validateBocFunds` compare ensuite les variations
 * recalculées aux pourcentages publiés dans le bulletin.
 */

export class FundFormatError extends Error {}

const COLUMNS = [
  "manager",
  "depositary",
  "name",
  "category",
  "origin",
  "previousNav",
  "previousDate",
  "nav",
  "navDate",
  "originDate",
  "originPct",
  "changePct",
] as const;
type Column = (typeof COLUMNS)[number];

const SECTIONS: Record<string, FundPeriodicity> = {
  QUOTIDIENNES: "quotidienne",
  HEBDOMADAIRES: "hebdomadaire",
  MENSUELLES: "mensuelle",
};

/** Nom normalisé d'un fonds : « FCP Boa Sécurité » → « FCP BOA SECURITE », « FCP "SDE" » → « FCP SDE ». */
export function fundKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

export const fundSlug = (key: string) => key.toLowerCase().replace(/ /g, "-");

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const center = (i: PdfItem) => i.x + i.w / 2;

/** « 10/12/2026 » ou « 11/03/19 » → date ISO ; sinon null. */
export function parseFundDate(raw: string): string | null {
  const m = raw.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (!m) return null;
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const d = new Date(Date.UTC(year, Number(m[2]) - 1, Number(m[1])));
  if (d.getUTCDate() !== Number(m[1]) || d.getUTCMonth() !== Number(m[2]) - 1) return null;
  return d.toISOString().slice(0, 10);
}

const isEmptyValue = (s: string) => !s || /^(ND|N\/D|-|–)$/i.test(s);

/** Valeur strictement positive, ou null (« ND », vide, texte). */
function positive(raw: string): number | null {
  if (isEmptyValue(raw)) return null;
  const n = parseFrNumber(raw);
  return n !== null && n > 0 ? n : null;
}

function percent(raw: string): number | null {
  if (isEmptyValue(raw)) return null;
  return parseFrNumber(raw);
}

/** Positions regroupées (à `tol` près), triées. */
function cluster(values: number[], tol: number): number[] {
  const out: { sum: number; n: number }[] = [];
  for (const v of [...values].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && v - last.sum / last.n <= tol) {
      last.sum += v;
      last.n++;
    } else {
      out.push({ sum: v, n: 1 });
    }
  }
  return out.map((c) => Math.round((c.sum / c.n) * 10) / 10);
}

interface Layout {
  headerY: number;
  /** 13 bords verticaux → 12 colonnes */
  edges: number[];
}

/** Bords verticaux des colonnes : traits verticaux situés sous la hauteur `belowY`. */
function columnEdges(page: FundPdfPage, belowY: number): number[] {
  const verticals = page.lines.filter((l) => l.x1 - l.x0 <= 1.5 && l.y1 - l.y0 >= 3 && l.y0 < belowY - 5);
  const byX = new Map<number, number>();
  for (const l of verticals) {
    const x = Math.round(((l.x0 + l.x1) / 2) * 10) / 10;
    byX.set(x, (byX.get(x) ?? 0) + (l.y1 - l.y0));
  }
  return cluster(
    [...byX.entries()].filter(([, length]) => length >= 15).map(([x]) => x),
    1.5,
  );
}

class MissingHeadersError extends FundFormatError {}

function layoutOf(page: FundPdfPage, pageNo: number): Layout {
  const find = (re: RegExp) => page.items.find((i) => re.test(i.s));
  const manager = find(/^Sociétés de gestion$/i);
  const depositary = find(/^Dépositaire$/i);
  const name = page.items.find((i) => i.s === "OPCVM" && manager && Math.abs(i.y - manager.y) <= 2);
  const category = find(/^Catégorie$/i);
  if (!manager || !depositary || !name || !category) {
    throw new MissingHeadersError(`en-têtes du tableau des OPCVM introuvables (page OPCVM ${pageNo}).`);
  }
  const headerY = manager.y;
  // Traits verticaux sous les en-têtes : bords des colonnes
  const edges = columnEdges(page, headerY);
  const col = (i: PdfItem) => edges.findIndex((e, k) => k < edges.length - 1 && center(i) >= e && center(i) < edges[k + 1]);
  if (edges.length !== COLUMNS.length + 1 || col(manager) !== 0 || col(depositary) !== 1 || col(name) !== 2 || col(category) !== 3) {
    throw new FundFormatError(`colonnes du tableau des OPCVM non reconnues (page OPCVM ${pageNo}, ${edges.length} traits verticaux).`);
  }
  return { headerY, edges };
}

/**
 * Page de suite sans en-têtes de colonnes (certains bulletins de 2026) : le tableau commence sous le
 * titre et la date de la page, et ses traits verticaux doivent être ceux de la page précédente.
 */
function continuationLayout(page: FundPdfPage, previous: Layout, pageNo: number): Layout {
  const top = page.items.filter((i) => /^OPCVM ?: ?FONDS COMMUNS DE PLACEMENT/i.test(i.s) || /^(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) \d/i.test(i.s));
  if (!top.length) throw new FundFormatError(`en-têtes du tableau des OPCVM introuvables (page OPCVM ${pageNo}).`);
  const headerY = Math.min(...top.map((i) => i.y)) - 3;
  const edges = columnEdges(page, headerY);
  if (edges.length !== previous.edges.length || edges.some((e, k) => Math.abs(e - previous.edges[k]) > 2)) {
    throw new FundFormatError(`colonnes du tableau des OPCVM non reconnues (page OPCVM ${pageNo}, sans en-têtes).`);
  }
  return { headerY, edges };
}

/** Traits horizontaux couvrant une colonne : limites des lignes (ou des blocs) de cette colonne. */
function rowEdges(lines: PdfLine[], left: number, right: number, below: number): number[] {
  const ys = lines.filter((l) => l.y1 - l.y0 <= 1.5 && l.x1 - l.x0 >= 3 && l.x0 <= left + 2 && l.x1 >= right - 2 && l.y0 < below).map((l) => (l.y0 + l.y1) / 2);
  return cluster(ys, 1).sort((a, b) => b - a);
}

interface Band {
  top: number;
  bottom: number;
}

const bandsOf = (edges: number[]): Band[] => edges.slice(1).map((bottom, k) => ({ top: edges[k], bottom }));
const inBand = (y: number, b: Band) => y > b.bottom - 0.5 && y < b.top + 0.5;

/**
 * Quelques cases du bulletin regroupent plusieurs fonds sans trait entre eux. Une case est
 * découpée quand chaque nom qu'elle contient a ses propres valeurs sur sa ligne ; un nom écrit
 * sur deux lignes (sans valeurs sur la seconde) reste d'un seul tenant.
 */
function splitMergedRows(rows: Band[], items: PdfItem[], name: readonly [number, number], numbersFrom: number): Band[] {
  const out: Band[] = [];
  for (const row of rows) {
    const inside = items.filter((i) => inBand(i.y, row));
    const baselines = cluster(
      inside.filter((i) => center(i) >= name[0] && center(i) < name[1]).map((i) => i.y),
      2.5,
    ).sort((a, b) => b - a);
    const ownValues = (y: number) => inside.some((i) => Math.abs(i.y - y) <= 2.5 && center(i) >= numbersFrom);
    if (baselines.length < 2 || !baselines.every(ownValues)) {
      out.push(row);
      continue;
    }
    const cuts = [row.top, ...baselines.slice(1).map((y, k) => (baselines[k] + y) / 2), row.bottom];
    for (let k = 0; k < baselines.length; k++) out.push({ top: cuts[k], bottom: cuts[k + 1] });
  }
  return out;
}

/** Texte d'une colonne dans une bande (plusieurs lignes : de haut en bas, puis de gauche à droite). */
function textIn(items: PdfItem[], band: Band, left: number, right: number): string {
  return clean(
    items
      .filter((i) => inBand(i.y, band) && center(i) >= left && center(i) < right)
      .sort((a, b) => b.y - a.y || a.x - b.x)
      .map((i) => i.s)
      .join(" "),
  );
}

/**
 * Société de gestion (ou dépositaire) de chaque ligne. Les traits de la colonne délimitent des
 * blocs de plusieurs fonds. Dans un bloc, deux présentations existent :
 * - un seul nom, sur une ou plusieurs lignes, placé n'importe où : il vaut pour tout le bloc ;
 * - un nom par fonds, écrit sur la ligne de chaque fonds (case non séparée par un trait) :
 *   chaque fonds prend le sien. Ce cas n'est retenu que si chaque fonds du bloc a un nom
 *   centré sur sa propre ligne.
 */
function blockTexts(
  page: FundPdfPage,
  rows: { band: Band; baseline: number | null }[],
  [left, right]: readonly [number, number],
  headerY: number,
): Map<number, string> {
  const out = new Map<number, string>();
  for (const block of bandsOf(rowEdges(page.lines, left, right, headerY))) {
    const items = page.items.filter((i) => inBand(i.y, block) && center(i) >= left && center(i) < right);
    if (!items.length) continue;
    const members = rows
      .map((row, index) => ({ ...row, index }))
      .filter((row) => row.baseline !== null && (row.band.top + row.band.bottom) / 2 < block.top && (row.band.top + row.band.bottom) / 2 > block.bottom);
    if (!members.length) continue;
    const whole = clean([...items].sort((a, b) => b.y - a.y || a.x - b.x).map((i) => i.s).join(" "));
    if (members.length > 1) {
      const own = new Map<number, PdfItem[]>();
      for (const item of items) {
        const nearest = members.reduce((best, m) => (Math.abs(item.y - m.baseline!) < Math.abs(item.y - best.baseline!) ? m : best));
        own.set(nearest.index, [...(own.get(nearest.index) ?? []), item]);
      }
      const centred = members.every((m) => {
        const mine = own.get(m.index);
        if (!mine) return false;
        const ys = cluster(mine.map((i) => i.y), 1);
        return Math.abs((Math.max(...ys) + Math.min(...ys)) / 2 - m.baseline!) <= 1.6;
      });
      if (centred) {
        for (const m of members) out.set(m.index, clean(own.get(m.index)!.sort((a, b) => b.y - a.y || a.x - b.x).map((i) => i.s).join(" ")));
        continue;
      }
    }
    for (const m of members) out.set(m.index, whole);
  }
  return out;
}

export interface FundsRead {
  funds: BocFund[];
  /** Lignes écartées ou corrigées (journal) */
  warnings: string[];
}

/**
 * Lit les pages OPCVM d'un bulletin. `sessionDate` : date de la séance du bulletin
 * (aucune valeur liquidative ne peut être postérieure).
 */
export function parseBocFunds(pages: FundPdfPage[], sessionDate: string): FundsRead {
  if (!pages.length) throw new FundFormatError("pages OPCVM introuvables dans le bulletin.");
  const funds: BocFund[] = [];
  const warnings: string[] = [];
  const seen = new Set<string>();
  let periodicity: FundPeriodicity | null = null;

  let previous: Layout | null = null;
  pages.forEach((page, p) => {
    let layout: Layout;
    try {
      layout = layoutOf(page, p + 1);
    } catch (error) {
      if (!(error instanceof MissingHeadersError) || !previous) throw error;
      layout = continuationLayout(page, previous, p + 1);
    }
    previous = layout;
    const { headerY, edges } = layout;
    const span = (c: Column) => [edges[COLUMNS.indexOf(c)], edges[COLUMNS.indexOf(c) + 1]] as const;
    const [nameL, nameR] = span("name");
    const rows = splitMergedRows(
      bandsOf(rowEdges(page.lines, nameL, nameR, headerY)).filter((b) => b.top < headerY - 2),
      page.items,
      [nameL, nameR],
      span("origin")[0],
    );
    if (!rows.length) throw new FundFormatError(`lignes du tableau des OPCVM introuvables (page OPCVM ${p + 1}).`);
    // Ligne de texte de chaque fonds (hauteur moyenne de son nom)
    const baselineOf = (row: Band) => {
      const ys = page.items.filter((i) => inBand(i.y, row) && center(i) >= nameL && center(i) < nameR).map((i) => i.y);
      return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : null;
    };
    const fundRows = rows.map((band) => ({ band, baseline: baselineOf(band) }));
    const managers = blockTexts(page, fundRows, span("manager"), headerY);
    const depositaries = blockTexts(page, fundRows, span("depositary"), headerY);

    for (const [r, { band: row }] of fundRows.entries()) {
      const cell = (c: Column) => textIn(page.items, row, ...span(c));
      const name = cell("name");
      if (!name) {
        const section = page.items.find((i) => inBand(i.y, row) && SECTIONS[i.s.toUpperCase()]);
        if (section) periodicity = SECTIONS[section.s.toUpperCase()];
        continue;
      }
      const key = fundKey(name);
      if (key.length < 2) continue;
      if (seen.has(key)) {
        warnings.push(`${name} : ligne en double ignorée.`);
        continue;
      }
      seen.add(key);

      let category: string | null = cell("category").toUpperCase().replace(/\s+/g, "");
      if (/^ACTIONS?$/.test(category)) category = "A";
      if (!/^[A-Z]{1,8}$/.test(category)) category = null;

      let navDate = parseFundDate(cell("navDate"));
      let previousNavDate = parseFundDate(cell("previousDate"));
      const nav = positive(cell("nav"));
      const previousNav = positive(cell("previousNav"));
      if (cell("navDate") && !isEmptyValue(cell("navDate")) && !navDate) warnings.push(`${name} : date de la valeur liquidative illisible (« ${cell("navDate")} »).`);
      if (navDate && navDate > sessionDate) {
        warnings.push(`${name} : valeur liquidative datée après la séance (${navDate}), ignorée.`);
        navDate = null;
      }
      if (previousNavDate && previousNavDate > sessionDate) previousNavDate = null;

      const originRaw = cell("originDate");
      let originDate = parseFundDate(originRaw);
      let originLabel = !originDate && !isEmptyValue(originRaw) && originRaw.length <= 40 ? originRaw : null;
      // Une date d'origine postérieure aux valeurs publiées est une erreur de saisie du bulletin
      const firstKnown = [previousNavDate, navDate].filter((d): d is string => Boolean(d)).sort()[0] ?? sessionDate;
      if (originDate && originDate >= firstKnown) {
        warnings.push(`${name} : date d'origine incohérente (${originRaw}), ignorée.`);
        originDate = null;
        originLabel = null;
      }

      funds.push({
        name,
        key,
        manager: managers.get(r) ?? null,
        depositary: depositaries.get(r) ?? null,
        category,
        periodicity,
        originValue: positive(cell("origin")),
        originDate,
        originLabel,
        previousNav,
        previousNavDate,
        nav,
        navDate,
        publishedOriginPct: percent(cell("originPct")),
        publishedChangePct: percent(cell("changePct")),
      });
    }
  });
  return { funds, warnings };
}

/**
 * Contrôles de cohérence d'une lecture : nombre de fonds, sociétés de gestion rattachées,
 * et variations recalculées à partir des valeurs liquidatives lues, comparées aux pourcentages
 * publiés (si les colonnes étaient mal lues, la plupart ne correspondraient plus).
 * Quelques écarts isolés existent dans les bulletins eux-mêmes : seul un écart massif bloque.
 */
export function validateBocFunds(read: FundsRead): string[] {
  const problems: string[] = [];
  const { funds } = read;
  if (funds.length < 30) problems.push(`Seulement ${funds.length} OPCVM lus dans le bulletin (au moins 30 attendus).`);
  const withManager = funds.filter((f) => f.manager).length;
  if (funds.length && withManager < funds.length * 0.8) problems.push(`Société de gestion trouvée pour ${withManager} OPCVM sur ${funds.length} seulement.`);
  const close = (computed: number, published: number) => Math.abs(computed - published) <= Math.max(0.06, Math.abs(published) * 0.02);
  let checked = 0;
  let mismatched = 0;
  for (const f of funds) {
    if (f.nav && f.previousNav && f.publishedChangePct !== null) {
      checked++;
      if (!close((f.nav / f.previousNav - 1) * 100, f.publishedChangePct)) mismatched++;
    }
    const last = f.nav ?? null;
    if (last && f.originValue && f.publishedOriginPct !== null) {
      checked++;
      if (!close((last / f.originValue - 1) * 100, f.publishedOriginPct)) mismatched++;
    }
  }
  if (checked < 20) problems.push(`Trop peu de valeurs liquidatives contrôlables (${checked}).`);
  else if (mismatched > checked * 0.2) problems.push(`Variations recalculées différentes de celles du bulletin pour ${mismatched} contrôles sur ${checked} : colonnes mal lues ?`);
  return problems;
}
