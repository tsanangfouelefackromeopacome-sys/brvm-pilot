import type { BocData, BocIndex, BocMarket, BocQuote, PdfItem, PdfPage } from "./types";

/**
 * Lecture du Bulletin Officiel de la Cote (BOC) publié chaque jour de séance par la BRVM.
 *
 * Le PDF est lu cellule par cellule avec sa position : les colonnes du tableau des actions
 * sont repérées grâce aux en-têtes (« Précédent », « Ouv. », « Clôt. », « Volume »…), ce qui
 * résiste aux cellules vides (titre suspendu, pas de dividende, pas de PER).
 * Rien n'est deviné : une valeur illisible reste vide et `validateBoc` signale tout écart.
 */

// ---------------------------------------------------------------------------
// Nombres, pourcentages et dates au format français
// ---------------------------------------------------------------------------

/** « 19 052 505 838 283 » → 19052505838283 ; « -0,55 % » → -0.55 ; « ,92 » → 0.92 */
export function parseFrNumber(raw: string): number | null {
  let t = raw.replace(/[\s  ]/g, "").replace(/%$/, "");
  if (!t || t === "-") return null;
  if (t.includes(",")) {
    if (!/^-?\d*,\d+$/.test(t)) return null;
    t = t.replace(",", ".");
  } else if (!/^-?\d+(\.\d+)?$/.test(t)) {
    return null;
  }
  const n = Number(t.startsWith(".") || t.startsWith("-.") ? t.replace(".", "0.") : t);
  return Number.isFinite(n) ? n : null;
}

const isPercent = (s: string) => /%$/.test(s) && parseFrNumber(s) !== null;
const isPlainNumber = (s: string) => !/%$/.test(s) && parseFrNumber(s) !== null;

const MONTHS: Record<string, number> = {
  janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6,
  juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12,
};
const SHORT_MONTHS: Record<string, number> = {
  janv: 1, fevr: 2, mars: 3, avr: 4, mai: 5, juin: 6, juil: 7, aout: 8, sept: 9, oct: 10, nov: 11, dec: 12,
};

const deaccent = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const pad = (n: number) => String(n).padStart(2, "0");

function isoDate(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** « lundi 7 décembre 2026 » ou « 9 Décembre 2026 » → 2026-12-07 */
export function parseFrLongDate(raw: string): string | null {
  // « 1er décembre 2026 » : le suffixe ordinal du premier jour est accepté
  const m = deaccent(raw).match(/(\d{1,2})(?:er)?\s+([a-z]+)\s+(\d{4})/);
  if (!m) return null;
  const month = MONTHS[m[2]];
  return month ? isoDate(Number(m[3]), month, Number(m[1])) : null;
}

/** « 7-sept.-26 » → 2026-09-07 (années sur deux chiffres : 20xx) */
export function parseFrShortDate(raw: string): string | null {
  const m = deaccent(raw).match(/^(\d{1,2})-([a-z]+)\.?-(\d{2})$/);
  if (!m) return null;
  const month = SHORT_MONTHS[m[2]];
  return month ? isoDate(2000 + Number(m[3]), month, Number(m[1])) : null;
}

// ---------------------------------------------------------------------------
// Outils de mise en page
// ---------------------------------------------------------------------------

/** Les nombres sont alignés à droite : on compare les bords droits des cellules et des en-têtes. */
const rightEdge = (i: PdfItem) => i.x + i.w;
const sameLine = (a: PdfItem, b: PdfItem, tol = 4) => Math.abs(a.y - b.y) <= tol;

/** Cellules situées sur la ligne d'un libellé (tolérance verticale), à sa droite, avant une borne. */
function cellsRightOf(page: PdfPage, label: PdfItem, maxX = Infinity): PdfItem[] {
  return page
    .filter((i) => i !== label && sameLine(i, label) && i.x > label.x && i.x < maxX)
    .sort((a, b) => a.x - b.x);
}

function findLabel(page: PdfPage, re: RegExp, minX = -Infinity, maxX = Infinity) {
  return page.find((i) => re.test(i.s) && i.x >= minX && i.x < maxX);
}

/** Premier nombre (hors %) et premier % d'une ligne de libellé. */
function levelAndChange(page: PdfPage, re: RegExp, minX: number, maxX: number) {
  const label = findLabel(page, re, minX, maxX);
  if (!label) return { level: null, change: null };
  const cells = cellsRightOf(page, label, maxX);
  const level = cells.find((c) => isPlainNumber(c.s));
  const change = cells.find((c) => isPercent(c.s));
  return { level: level ? parseFrNumber(level.s) : null, change: change ? parseFrNumber(change.s) : null };
}

// ---------------------------------------------------------------------------
// Page 1 : synthèse du marché et indices
// ---------------------------------------------------------------------------

const MAIN_INDICES = [
  { code: "BRVM_COMPOSITE", name: "BRVM Composite", re: /^BRVM COMPOSITE$/ },
  { code: "BRVM_30", name: "BRVM 30", re: /^BRVM 30$/ },
  { code: "BRVM_PRESTIGE", name: "BRVM Prestige", re: /^BRVM PRESTIGE$/ },
] as const;

/** Indices des tableaux « par compartiment », « total return » et « sectoriels ». */
const TABLE_INDICES: Record<string, { code: string; name: string }> = {
  BRVMPRESTIGE: { code: "BRVM_PRESTIGE", name: "BRVM Prestige" },
  BRVMPRINCIPAL: { code: "BRVM_PRINCIPAL", name: "BRVM Principal" },
  BRVMCOMPOSITETOTALRETURN: { code: "BRVM_COMPOSITE_TR", name: "BRVM Composite Total Return" },
  BRVMTELECOMMUNICATIONS: { code: "BRVM_TELECOMMUNICATIONS", name: "BRVM Télécommunications" },
  BRVMCONSOMMATIONDISCRETIONNAIRE: { code: "BRVM_CONSO_DISCRETIONNAIRE", name: "BRVM Consommation discrétionnaire" },
  BRVMSERVICESFINANCIERS: { code: "BRVM_SERVICES_FINANCIERS", name: "BRVM Services financiers" },
  BRVMCONSOMMATIONDEBASE: { code: "BRVM_CONSO_DE_BASE", name: "BRVM Consommation de base" },
  BRVMINDUSTRIELS: { code: "BRVM_INDUSTRIELS", name: "BRVM Industriels" },
  BRVMENERGIE: { code: "BRVM_ENERGIE", name: "BRVM Énergie" },
  BRVMSERVICESPUBLICS: { code: "BRVM_SERVICES_PUBLICS", name: "BRVM Services publics" },
};

function parseSummary(page: PdfPage): { sessionDate: string | null; number: number | null; market: BocMarket; indices: BocIndex[] } {
  const dateItem = page.find((i) => /(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s+\d{1,2}\s+\S+\s+\d{4}/i.test(i.s));
  const numberItem = page.find((i) => /^N°\s*\d+$/.test(i.s));

  // Midpoint between the « Actions » and « Obligations » halves of the summary table
  const obligations = findLabel(page, /^Obligations$/);
  const split = obligations ? obligations.x - 5 : 300;

  const cap = levelAndChange(page, /^Capitalisation boursière \(FCFA\)\s*\(Actions/, 0, split);
  const vol = levelAndChange(page, /^Volume échangé \(Actions/, 0, split);
  const val = levelAndChange(page, /^Valeur transigée \(FCFA\)\s*\(Actions/, 0, split);
  const count = (re: RegExp) => levelAndChange(page, re, 0, split).level;
  const bondCap = levelAndChange(page, /^Capitalisation boursière \(FCFA\)$/, split, Infinity);
  const bondVol = levelAndChange(page, /^Volume échangé$/, split, Infinity);
  const bondVal = levelAndChange(page, /^Valeur transigée \(FCFA\)$/, split, Infinity);
  const indicator = (re: RegExp, minX: number, maxX: number) => {
    const label = findLabel(page, re, minX, maxX);
    const cell = label ? cellsRightOf(page, label, maxX).find((c) => isPlainNumber(c.s)) : undefined;
    return cell ? parseFrNumber(cell.s) : null;
  };

  const market: BocMarket = {
    capitalisation: cap.level,
    capitalisationChangePct: cap.change,
    volume: vol.level,
    tradedValue: val.level,
    tradedCount: count(/^Nombre de titres transigés/),
    upCount: count(/^Nombre de titres en hausse/),
    downCount: count(/^Nombre de titres en baisse/),
    flatCount: count(/^Nombre de titres inchangés/),
    bondCapitalisation: bondCap.level,
    bondVolume: bondVol.level,
    bondTradedValue: bondVal.level,
    per: indicator(/^PER moyen du marché/, 0, split),
    netYield: indicator(/^Taux de rendement moyen du marché/, 0, split),
    listedCount: indicator(/^Nombre de sociétés cotées/, 0, split),
    bondLines: indicator(/^Nombre de lignes obligataires/, 0, split),
    sgiCount: indicator(/^Nombre de SGI participantes/, split, Infinity),
  };

  // Indices phares (en tête de page) : colonnes délimitées par la position des libellés
  const indices = new Map<string, BocIndex>();
  const heads = MAIN_INDICES.map((m) => ({ ...m, label: findLabel(page, m.re) })).filter((h) => h.label);
  const bands = heads.map((h, k) => ({ ...h, from: h.label!.x - 2, to: heads[k + 1]?.label!.x ?? Infinity }));
  const inBand = (b: (typeof bands)[number], i: PdfItem) => i.x >= b.from && i.x < b.to;
  const rowValues = (re: RegExp) => {
    const label = findLabel(page, re);
    return label ? page.filter((i) => sameLine(i, label) && isPercent(i.s)) : [];
  };
  const dayRow = rowValues(/^Variation Jour$/);
  const ytdRow = rowValues(/^Variation annuelle$/);
  for (const b of bands) {
    const value = page.find((i) => sameLine(i, b.label!) && inBand(b, i) && isPlainNumber(i.s));
    if (!value) continue;
    const day = dayRow.find((i) => inBand(b, i));
    const ytd = ytdRow.find((i) => inBand(b, i));
    indices.set(b.code, {
      code: b.code,
      name: b.name,
      value: parseFrNumber(value.s)!,
      changePct: day ? parseFrNumber(day.s) : null,
      ytdChangePct: ytd ? parseFrNumber(ytd.s) : null,
      companies: null,
      volume: null,
      tradedValue: null,
      per: null,
    });
  }

  // Tableaux d'indices : une ligne = libellé à gauche puis 6 ou 7 nombres
  const rows = page.filter((i) => /^BRVM\b/.test(i.s) && i.x < 60 && !MAIN_INDICES.some((m) => m.re.test(i.s)));
  for (const first of rows) {
    const line = page.filter((i) => sameLine(i, first, 2)).sort((a, b) => a.x - b.x);
    const labelParts = line.filter((i) => i.x < 140 && parseFrNumber(i.s) === null);
    const key = deaccent(labelParts.map((p) => p.s).join(" ")).replace(/\(\*\*\)|[^a-z]/g, "").toUpperCase();
    const known = TABLE_INDICES[key];
    if (!known) continue;
    const nums = line.filter((i) => i.x >= 140 && parseFrNumber(i.s) !== null);
    if (nums.length < 6 || !isPercent(nums[2].s) || !isPercent(nums[3].s)) continue;
    const [companies, value, day, ytd, volume, traded, per] = nums.map((n) => parseFrNumber(n.s));
    const existing = indices.get(known.code);
    indices.set(known.code, {
      code: known.code,
      name: known.name,
      value: existing?.value ?? value!,
      changePct: existing?.changePct ?? day,
      ytdChangePct: existing?.ytdChangePct ?? ytd,
      companies,
      volume,
      tradedValue: traded,
      per: per ?? null,
    });
  }

  return {
    sessionDate: dateItem ? parseFrLongDate(dateItem.s) : null,
    number: numberItem ? Number(numberItem.s.replace(/\D/g, "")) : null,
    market,
    indices: [...indices.values()],
  };
}

// ---------------------------------------------------------------------------
// Tableau des actions
// ---------------------------------------------------------------------------

type Column =
  | "previous" | "open" | "close" | "change" | "volume" | "value"
  | "reference" | "ytd" | "dividend" | "dividendDate" | "yield" | "per";

const HEADER_TEXT: Record<Column, RegExp> = {
  previous: /^Précédent$/,
  open: /^Ouv\.$/,
  close: /^Clôt\.$/,
  change: /^jour$/,
  volume: /^Volume$/,
  value: /^Valeur$/,
  reference: /^Référence$/,
  ytd: /^(précédente|l'année)$/,
  dividend: /^Montant net$/,
  dividendDate: /^Date$/,
  yield: /^Rdt\. Net$/,
  per: /^PER$/,
};

interface Layout {
  anchors: { col: Column; x: number }[];
  symbolX: number;
  titleX: number;
}

function detectLayout(page: PdfPage): Layout | null {
  const symbol = page.find((i) => i.s === "Symbole");
  const title = page.find((i) => i.s === "Titre" && symbol && sameLine(i, symbol, 3));
  if (!symbol || !title) return null;
  const anchors: Layout["anchors"] = [];
  for (const col of Object.keys(HEADER_TEXT) as Column[]) {
    // En-têtes situés au-dessus de la première ligne, près de « Symbole »
    const h = page.find((i) => HEADER_TEXT[col].test(i.s) && Math.abs(i.y - symbol.y) <= 15 && i.x > title.x);
    if (!h) return null;
    anchors.push({ col, x: rightEdge(h) });
  }
  return { anchors, symbolX: symbol.x, titleX: title.x };
}

function nearestColumn(layout: Layout, item: PdfItem): Column {
  const c = rightEdge(item);
  let best = layout.anchors[0];
  for (const a of layout.anchors) if (Math.abs(a.x - c) < Math.abs(best.x - c)) best = a;
  return best.col;
}

class FormatError extends Error {}

/** Renvoi en marge d'une ligne, par exemple « (d) » ou « (Ex-d) » coupé sur deux lignes : ce n'est pas une valeur. */
const isMarker = (s: string) => /^\([a-z*]{1,3}\)$|^\([a-z]{1,3}-?$/i.test(s);

/**
 * Indicateurs secondaires (PER, rendement, dernier dividende) : si le PDF contient des caractères
 * non décodables, la valeur est laissée vide pour cette ligne plutôt que de rejeter toute la séance.
 * Jamais pour les cours, variations et volumes, qui doivent être lus exactement.
 */
const SECONDARY: Column[] = ["per", "yield", "dividend"];
const undecodable = (v: string) => /[\u0000-\u001f]/.test(v);

/**
 * Morceaux d'une même valeur collés les uns aux autres (« 69 » « , » « 41 » « % », jours de
 * fractionnement) : on les réunit. Un caractère de contrôle isolé entre deux chiffres tient lieu de virgule.
 */
function mergeFragments(items: PdfItem[]): PdfItem[] {
  const out: PdfItem[] = [];
  for (const raw of items) {
    const item = /^[\u0000-\u001f]$/.test(raw.s) ? { ...raw, s: "," } : raw;
    const prev = out.at(-1);
    const gap = prev ? item.x - rightEdge(prev) : Infinity;
    if (prev && gap <= 2.5) out[out.length - 1] = { ...prev, s: prev.s + (gap < 0.8 ? "" : " ") + item.s, w: rightEdge(item) - prev.x };
    else out.push(item);
  }
  return out;
}

function parseQuoteRow(page: PdfPage, layout: Layout, ticker: PdfItem, compartment: string | null): BocQuote {
  // Début de la zone des nombres : un peu avant l'en-tête « Précédent » (bord droit - largeur typique)
  const firstNumberX = Math.min(...layout.anchors.map((a) => a.x)) - 50;
  const row = page.filter((i) => i !== ticker && sameLine(i, ticker, 1.5) && i.x > ticker.x && !isMarker(i.s)).sort((a, b) => a.x - b.x);
  // Ligne secondaire (juste en dessous) : code secteur à gauche, suite du nom
  const below = page.filter((i) => i.y < ticker.y - 1.5 && i.y > ticker.y - 11);
  const sector = below.find((i) => i.x < ticker.x && /^[A-Z]{2,4}$/.test(i.s));
  const nameParts = [
    ...row.filter((i) => i.x < firstNumberX),
    ...below.filter((i) => i.x >= ticker.x + ticker.w && i.x < firstNumberX).sort((a, b) => a.x - b.x),
  ];
  const cells = new Map<Column, string>();
  const rowCells = mergeFragments(row.filter((i) => i.x >= firstNumberX));
  for (const item of rowCells) {
    const col = nearestColumn(layout, item);
    if (cells.has(col)) throw new FormatError(`${ticker.s} : deux valeurs dans la colonne « ${col} ».`);
    cells.set(col, item.s);
  }
  // Montant trop long pour sa cellule : le PDF renvoie la fin à la ligne (« 1 394 374 » puis « 965 » juste dessous).
  // On recolle ce morceau s'il est aligné sur la même cellule « Volume » ou « Valeur ».
  for (const part of below.filter((i) => i.x >= firstNumberX && i.y > ticker.y - 9 && /^\d{3}( \d{3})*$/.test(i.s))) {
    const col = nearestColumn(layout, part);
    if (col !== "volume" && col !== "value") continue;
    const head = rowCells.find((i) => nearestColumn(layout, i) === col);
    if (!head || !isPlainNumber(head.s) || Math.abs(rightEdge(head) - rightEdge(part)) > 6) continue;
    cells.set(col, `${cells.get(col)} ${part.s}`);
  }
  // Décimales renvoyées à la ligne (PER « 1 086, » puis « 88 » juste dessous, même bord droit)
  for (const head of rowCells.filter((i) => i.s.endsWith(","))) {
    const col = nearestColumn(layout, head);
    const part = below.find((i) => i.x >= firstNumberX && i.y > ticker.y - 9 && /^\d{1,2}$/.test(i.s) && Math.abs(rightEdge(head) - rightEdge(i)) <= 3);
    if (part && cells.get(col) === head.s) cells.set(col, head.s + part.s);
  }
  const num = (col: Column) => {
    const v = cells.get(col);
    if (v === undefined || (SECONDARY.includes(col) && undecodable(v))) return null;
    const n = parseFrNumber(v);
    if (n === null && v !== "SP" && v !== "NC" && v !== "-") throw new FormatError(`${ticker.s} : valeur illisible « ${v} » (${col}).`);
    return n;
  };
  const pct = (col: Column) => {
    const v = cells.get(col);
    if (v === undefined || (SECONDARY.includes(col) && undecodable(v))) return null;
    if (!isPercent(v)) throw new FormatError(`${ticker.s} : pourcentage attendu en « ${col} », trouvé « ${v} ».`);
    return parseFrNumber(v);
  };
  const dateCell = cells.get("dividendDate");
  const dividendDate = dateCell ? parseFrShortDate(dateCell) : null;
  if (dateCell && !dividendDate) throw new FormatError(`${ticker.s} : date illisible « ${dateCell} ».`);

  const suspended = cells.get("open") === "SP" || cells.get("close") === "SP";
  return {
    symbol: ticker.s,
    name: nameParts.map((p) => p.s).join(" ").replace(/''/g, "'").replace(/\s+/g, " ").trim(),
    sectorCode: sector?.s ?? null,
    compartment,
    previousClose: num("previous"),
    open: num("open"),
    close: num("close"),
    changePct: pct("change"),
    volume: num("volume") ?? 0,
    tradedValue: num("value") ?? 0,
    referencePrice: num("reference"),
    ytdChangePct: pct("ytd"),
    lastDividendNet: num("dividend"),
    lastDividendDate: dividendDate,
    netYield: pct("yield"),
    per: num("per"),
    suspended,
  };
}

function parseQuotes(pages: PdfPage[]) {
  const quotes: BocQuote[] = [];
  const totals = { volume: null as number | null, tradedValue: null as number | null };
  let layout: Layout | null = null;
  let compartment: string | null = null;
  let started = false;

  for (const page of pages) {
    layout = detectLayout(page) ?? layout;
    // Lecture de haut en bas
    const ordered = [...page].sort((a, b) => b.y - a.y || a.x - b.x);
    for (const item of ordered) {
      const comp = item.s.match(/^COMPARTIMENT (\S+)/);
      if (comp && layout) {
        started = true;
        compartment = comp[1];
        continue;
      }
      if (/^TOTAL - MARCH[EÉ] DES ACTIONS/i.test(item.s)) {
        const nums = cellsRightOf(page, item).filter((c) => isPlainNumber(c.s));
        totals.volume = nums[0] ? parseFrNumber(nums[0].s) : null;
        totals.tradedValue = nums[1] ? parseFrNumber(nums[1].s) : null;
        return { quotes, totals };
      }
      if (!started || !layout) continue;
      // Symbole : colonne « Symbole » uniquement (évite un nom court ou un code secteur)
      const isTicker = /^[A-Z]{3,6}$/.test(item.s) && item.s !== "TOTAL" && Math.abs(item.x - layout.symbolX) <= 12;
      if (isTicker) quotes.push(parseQuoteRow(page, layout, item, compartment));
    }
  }
  return { quotes, totals };
}

// ---------------------------------------------------------------------------
// Point d'entrée et contrôles
// ---------------------------------------------------------------------------

export function parseBoc(pages: PdfPage[]): BocData {
  if (!pages.length) throw new FormatError("Document vide.");
  const summary = parseSummary(pages[0]);
  const { quotes, totals } = parseQuotes(pages);
  return { ...summary, quotes, totals };
}

/**
 * Contrôles de cohérence. Une seule anomalie suffit à refuser l'import :
 * mieux vaut aucune donnée qu'une donnée fausse.
 */
export function validateBoc(data: BocData, expectedDate?: string): string[] {
  const problems: string[] = [];
  if (!data.sessionDate) problems.push("Date de séance introuvable.");
  else if (expectedDate && data.sessionDate !== expectedDate) {
    problems.push(`Date du bulletin (${data.sessionDate}) différente de celle annoncée (${expectedDate}).`);
  }
  for (const code of ["BRVM_COMPOSITE", "BRVM_30", "BRVM_PRESTIGE"]) {
    const idx = data.indices.find((i) => i.code === code);
    if (!idx || !(idx.value > 0)) problems.push(`Indice ${code} introuvable.`);
  }
  if (data.quotes.length < 30) problems.push(`Seulement ${data.quotes.length} actions lues (au moins 30 attendues).`);
  const symbols = new Set(data.quotes.map((q) => q.symbol));
  if (symbols.size !== data.quotes.length) problems.push("Symboles en double dans le tableau des actions.");
  if (data.market.listedCount && Math.abs(data.market.listedCount - data.quotes.length) > 2) {
    problems.push(`${data.quotes.length} actions lues pour ${data.market.listedCount} sociétés cotées annoncées.`);
  }

  const sumVolume = data.quotes.reduce((s, q) => s + q.volume, 0);
  const sumValue = data.quotes.reduce((s, q) => s + q.tradedValue, 0);
  if (data.totals.volume === null || sumVolume !== data.totals.volume) {
    problems.push(`Somme des volumes (${sumVolume}) différente du total du bulletin (${data.totals.volume ?? "absent"}).`);
  }
  if (data.totals.tradedValue === null || sumValue !== data.totals.tradedValue) {
    problems.push(`Somme des valeurs (${sumValue}) différente du total du bulletin (${data.totals.tradedValue ?? "absent"}).`);
  }

  const badRows: string[] = [];
  for (const q of data.quotes) {
    const price = q.close ?? q.referencePrice;
    // Premier jour de cotation (introduction en bourse) : ni cours précédent, ni variation, ni « depuis janvier »
    if (price && price > 0 && q.previousClose === null && q.changePct === null && q.ytdChangePct === null) continue;
    if (!price || price <= 0 || !q.previousClose || q.previousClose <= 0) {
      badRows.push(`${q.symbol} (cours manquant)`);
      continue;
    }
    if (q.changePct === null) {
      badRows.push(`${q.symbol} (variation manquante)`);
      continue;
    }
    if (!q.suspended && q.close) {
      const computed = ((q.close - q.previousClose) / q.previousClose) * 100;
      if (Math.abs(computed - q.changePct) > 0.06) badRows.push(`${q.symbol} (variation ${q.changePct} % au lieu de ${computed.toFixed(2)} %)`);
    }
  }
  if (badRows.length) problems.push(`Lignes incohérentes : ${badRows.slice(0, 8).join(", ")}.`);

  const m = data.market;
  if (!m.capitalisation || m.capitalisation <= 0) problems.push("Capitalisation boursière introuvable.");
  if (m.tradedCount !== null && m.upCount !== null && m.downCount !== null && m.flatCount !== null) {
    if (m.upCount + m.downCount + m.flatCount !== m.tradedCount) problems.push("Hausses + baisses + inchangés ≠ titres transigés.");
  }
  return problems;
}

export { FormatError as BocFormatError };
