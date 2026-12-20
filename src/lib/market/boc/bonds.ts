import { parseFrLongDate, parseFrNumber, parseFrShortDate } from "./parse";
import type { BocBond, BocBondData, BocBondListing, BocMarket, BondFamily, BondIssuerType, PdfItem, PdfPage } from "./types";

/**
 * Lecture du marché des obligations dans le Bulletin Officiel de la Cote (pages qui suivent
 * « TOTAL - MARCHE DES ACTIONS ») et des premières cotations annoncées (« Opérations en cours »).
 *
 * Même principe que pour les actions : chaque nombre est rattaché à sa colonne d'après la
 * position des en-têtes (« nominale », « Précédent », « jour »…). Rien n'est deviné ;
 * `validateBocBonds` compare les lignes lues aux totaux publiés dans le bulletin.
 */

export class BondFormatError extends Error {}

/** « TPCI.O104 », « SUKCI.S1 », « FDFINBF.O3 » */
export const BOND_SYMBOL_RE = /^[A-Z0-9]{2,8}\.[A-Z]\d{1,3}$/;
const BOND_SYMBOL_IN_TEXT = /\(([A-Z0-9]{2,8}\.[A-Z]\d{1,3})\)/g;

const rightEdge = (i: PdfItem) => i.x + i.w;
const near = (a: PdfItem, b: PdfItem, tol: number) => Math.abs(a.y - b.y) <= tol;

type Column = "nominal" | "previous" | "price" | "reference" | "volume" | "value" | "accrued" | "coupon";

const HEADERS: Record<Column, RegExp> = {
  nominal: /^nominale$/,
  previous: /^Précédent$/,
  price: /^jour$/,
  reference: /^Référence$/,
  volume: /^Volume$/,
  value: /^Valeur$/,
  accrued: /^couru$/,
  coupon: /^Montant net$/,
};

interface Layout {
  y: number;
  anchors: { col: Column; x: number }[];
  /** Début de la zone des nombres (avant : titre et renvois « (*) ») */
  numbersFrom: number;
}

/** Une ligne d'en-têtes par rubrique : repérée par « Précédent ». */
function layoutsOf(page: PdfPage): Layout[] {
  const out: Layout[] = [];
  for (const prev of page.filter((i) => i.s === "Précédent")) {
    const line = page.filter((i) => near(i, prev, 1.5));
    const anchors: Layout["anchors"] = [];
    for (const col of Object.keys(HEADERS) as Column[]) {
      const h = line.find((i) => HEADERS[col].test(i.s));
      if (h) anchors.push({ col, x: rightEdge(h) });
    }
    const nominal = line.find((i) => HEADERS.nominal.test(i.s));
    if (anchors.length !== 8 || !nominal) continue;
    out.push({ y: prev.y, anchors, numbersFrom: nominal.x - 8 });
  }
  return out;
}

function nearestColumn(layout: Layout, item: PdfItem): { col: Column; distance: number } {
  const c = rightEdge(item);
  let best = layout.anchors[0];
  for (const a of layout.anchors) if (Math.abs(a.x - c) < Math.abs(best.x - c)) best = a;
  return { col: best.col, distance: Math.abs(best.x - c) };
}

/**
 * Le BOC écrit parfois les chiffres d'un titre avec une police décalée
 * (« FCTC EPT 7 % \x15\x13\x15\x16²\x15\x13\x16\x13 » pour « 2023-2030 ») : on rétablit ces chiffres.
 */
export function repairBondTitle(raw: string): string {
  if (!/[\u0010-\u0019]/.test(raw)) return raw;
  return raw.replace(/[\u0010-\u0019]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x1d)).replace(/²/g, "-");
}

/** Titre sur une ligne : renvois retirés, années recollées (« 2023- 2030 » → « 2023-2030 »). */
const cleanName = (s: string) =>
  repairBondTitle(s)
    .replace(/\s*\((\*|#{1,2})\)\s*/g, " ")
    .replace(/\s+/g, " ")
    .replace(/(\d{4})\s*-\s*(\d)/g, "$1-$2")
    .trim();

function headingFamily(s: string): BondFamily | null {
  if (/^1\.\s*OBLIGATIONS CLASSIQUES/.test(s)) return "classique";
  if (/^2\.\s*OBLIGATIONS VERTES/.test(s)) return "gss";
  if (/^3\.\s*FONDS COMMUNS DE TITRISATION/.test(s)) return "fctc";
  if (/^4\.\s*SUKUK/.test(s)) return "sukuk";
  if (/^5\.\s*OBLIGATIONS CONVERTIBLES/.test(s)) return "convertible";
  return null;
}

function headingIssuer(s: string): BondIssuerType | null {
  if (!/^(OBLIGATIONS|FCTC|SUKUK)\b/.test(s)) return null;
  if (/SOUVERAIN|D.\s*[ÉE]TAT/.test(s)) return "etat";
  if (/INSTITUTIONS FINANCI/.test(s)) return "institution";
  if (/ENTREPRISES/.test(s)) return "entreprise";
  return null;
}

const FAMILY_TOTAL: [RegExp, BondFamily][] = [
  [/^TOTAL - OBLIGATIONS CLASSIQUES/, "classique"],
  [/^TOTAL - OBLIGATIONS VERTES/, "gss"],
  [/^TOTAL - FONDS COMMUNS/, "fctc"],
  [/^TOTAL - SUKUK/, "sukuk"],
  [/^TOTAL - OBLIGATIONS CONVERTIBLES/, "convertible"],
];

function lineNumbers(page: PdfPage, label: PdfItem) {
  const nums = page
    .filter((i) => i !== label && near(i, label, 2) && i.x > label.x + label.w && parseFrNumber(i.s) !== null)
    .sort((a, b) => a.x - b.x);
  if (nums.length === 0) return { volume: null, tradedValue: null };
  if (nums.length !== 2) throw new BondFormatError(`« ${label.s} » : ${nums.length} nombre(s) au lieu de 2.`);
  return { volume: parseFrNumber(nums[0].s), tradedValue: parseFrNumber(nums[1].s) };
}

function parseRow(page: PdfPage, layout: Layout, sym: PdfItem, family: BondFamily, issuerType: BondIssuerType): BocBond {
  const line = page.filter((i) => i !== sym && near(i, sym, 2.5) && i.x > sym.x + sym.w).sort((a, b) => a.x - b.x);
  const titleZone = line.filter((i) => i.x < layout.numbersFrom);
  const markers = titleZone.filter((i) => /^\((\*|#{1,2})\)$/.test(i.s));
  const parts = titleZone.filter((i) => !markers.includes(i));
  // Colonne du titre : juste après le symbole (le libellé « Titre » de l'en-tête est centré)
  const titleX = parts[0]?.x ?? sym.x + sym.w + 4;

  // Suite du titre sur les lignes du dessous, jusqu'à la ligne suivante du tableau
  const below = page.filter((i) => i.y < sym.y - 3 && i.y > sym.y - 30);
  const boundary = Math.max(-Infinity, ...below.filter((i) => i.x < titleX - 5).map((i) => i.y));
  const continuation = below
    .filter((i) => i.y > boundary + 1 && i.x >= titleX - 3 && i.x < layout.numbersFrom)
    .sort((a, b) => b.y - a.y || a.x - b.x);

  const cells = new Map<Column, string>();
  let periodicity: string | null = null;
  let nextCouponDate: string | null = null;
  let amortization: string | null = null;
  let suspended = false;
  let exCoupon = markers.some((m) => m.s === "(*)") || parts.some((p) => /\(\*\)/.test(p.s));
  for (const item of line.filter((i) => i.x >= layout.numbersFrom)) {
    const s = item.s;
    if (/^[ASTM]$/.test(s)) {
      periodicity = s;
      continue;
    }
    const date = parseFrShortDate(s);
    if (date) {
      nextCouponDate = date;
      continue;
    }
    if (/^(IF|AC|AD|ACD|ADD|AMD)$/.test(s)) {
      amortization = s;
      continue;
    }
    if (/^ex-?c\.?$/i.test(s)) {
      exCoupon = true;
      continue;
    }
    const { col, distance } = nearestColumn(layout, item);
    if (distance > 16) throw new BondFormatError(`${sym.s} : valeur « ${s} » hors des colonnes.`);
    if (cells.has(col)) throw new BondFormatError(`${sym.s} : deux valeurs dans la colonne « ${col} ».`);
    cells.set(col, s);
  }
  // Montant trop long pour sa cellule : la fin passe à la ligne (« 100 000 » puis « 000 » juste dessous).
  // On recolle ce morceau s'il est aligné à droite sur la même cellule « Volume » ou « Valeur ».
  const heads = line.filter((i) => i.x >= layout.numbersFrom);
  for (const part of page.filter((i) => i.y < sym.y - 1.5 && i.y > sym.y - 9 && i.x >= layout.numbersFrom && /^\d{3}( \d{3})*$/.test(i.s))) {
    const { col } = nearestColumn(layout, part);
    if (col !== "volume" && col !== "value") continue;
    const head = heads.find((i) => nearestColumn(layout, i).col === col);
    if (!head || parseFrNumber(head.s) === null || Math.abs(rightEdge(head) - rightEdge(part)) > 6) continue;
    cells.set(col, `${cells.get(col)} ${part.s}`);
  }
  const num = (col: Column) => {
    const v = cells.get(col);
    if (v === undefined || v === "NC" || v === "-") return null;
    if (v === "SP") {
      suspended = true;
      return null;
    }
    const n = parseFrNumber(v);
    if (n === null) throw new BondFormatError(`${sym.s} : valeur illisible « ${v} » (${col}).`);
    return n;
  };
  const bond: BocBond = {
    symbol: sym.s,
    name: cleanName([...parts, ...continuation].map((p) => p.s).join(" ")),
    family,
    issuerType,
    nominal: num("nominal"),
    previousPrice: num("previous"),
    price: num("price"),
    referencePrice: num("reference"),
    volume: num("volume") ?? 0,
    tradedValue: num("value") ?? 0,
    accruedCoupon: num("accrued"),
    periodicity,
    nextCouponAmount: num("coupon"),
    nextCouponDate,
    amortization,
    exCoupon,
    suspended,
  };
  if (bond.name.length < 3) throw new BondFormatError(`${sym.s} : titre illisible.`);
  return bond;
}

function parseOperations(pages: PdfPage[]): BocBondListing[] {
  const out: BocBondListing[] = [];
  for (const page of pages) {
    const head = page.find((i) => i.s === "OPERATIONS EN COURS");
    if (!head) continue;
    const textHead = page.find((i) => i.s === "Opération" && i.y < head.y);
    if (!textHead) throw new BondFormatError("« Opérations en cours » : colonne « Opération » introuvable.");
    const end = Math.max(-Infinity, ...page.filter((i) => i.s === "AVIS" && i.y < textHead.y).map((i) => i.y));
    const zone = page.filter((i) => i.y < textHead.y - 3 && i.y > end + 1);
    const issuers = zone.filter((i) => i.x < textHead.x - 5).sort((a, b) => b.y - a.y);
    issuers.forEach((issuer, k) => {
      const floor = issuers[k + 1]?.y ?? end;
      const text = zone
        .filter((i) => i.x >= textHead.x - 3 && i.y <= issuer.y + 1 && i.y > floor + 1)
        .sort((a, b) => b.y - a.y || a.x - b.x)
        .map((i) => i.s)
        .join(" ");
      out.push(...listingsFromOperation(issuer.s, text));
    });
  }
  return out;
}

/** « Première cotation - TPBF 6,60 % 2026-2031 (TPBF.O28), … - Première cotation le 15 décembre 2026 » */
export function listingsFromOperation(issuer: string, text: string): BocBondListing[] {
  if (!/premi[èe]re cotation/i.test(text)) return [];
  const when = text.match(/premi[èe]re cotation le (\d{1,2}(?:er)?\s+\S+\s+\d{4})/i);
  const listingDate = when ? parseFrLongDate(when[1]) : null;
  const out: BocBondListing[] = [];
  let rest = text;
  for (const m of text.matchAll(BOND_SYMBOL_IN_TEXT)) {
    const before = rest.slice(0, rest.indexOf(m[0]));
    rest = rest.slice(rest.indexOf(m[0]) + m[0].length);
    const name = before
      .replace(/^.*premi[èe]re cotation\s*-\s*/i, "")
      .replace(/^[\s,;-]*(?:et\s+)?/i, "")
      .replace(/\s+/g, " ")
      .trim();
    if (name.length >= 3 && !out.some((l) => l.symbol === m[1])) out.push({ symbol: m[1], name, issuer: issuer.trim(), listingDate });
  }
  return out;
}

/** Lit le marché des obligations ; `pages` = toutes les pages extraites du bulletin. */
export function parseBocBonds(pages: PdfPage[]): BocBondData {
  const bonds: BocBond[] = [];
  const familyTotals: BocBondData["familyTotals"] = [];
  let totals: BocBondData["totals"] | null = null;
  let family: BondFamily | null = null;
  let issuerType: BondIssuerType = "entreprise";
  let lastLayout: Layout | null = null;

  for (const page of pages) {
    if (totals) break;
    const layouts = layoutsOf(page);
    const ordered = [...page].sort((a, b) => b.y - a.y || a.x - b.x);
    for (const item of ordered) {
      const fam = item.x < 40 ? headingFamily(item.s) : null;
      if (fam) {
        family = fam;
        issuerType = "entreprise";
        continue;
      }
      if (!family) continue;
      if (/^TOTAL - MARCHE DES OBLIGATIONS/.test(item.s)) {
        totals = lineNumbers(page, item);
        break;
      }
      const famTotal = FAMILY_TOTAL.find(([re]) => re.test(item.s));
      if (famTotal) {
        familyTotals.push({ family: famTotal[1], ...lineNumbers(page, item) });
        continue;
      }
      const iss = item.x < 40 && !BOND_SYMBOL_RE.test(item.s) ? headingIssuer(item.s) : null;
      if (iss) {
        issuerType = iss;
        continue;
      }
      if (item.x < 40 && BOND_SYMBOL_RE.test(item.s)) {
        const layout = layouts.filter((l) => l.y > item.y).sort((a, b) => a.y - b.y)[0] ?? lastLayout;
        if (!layout) throw new BondFormatError(`${item.s} : en-têtes du tableau des obligations introuvables.`);
        bonds.push(parseRow(page, layout, item, family, issuerType));
      }
    }
    if (layouts.length) lastLayout = layouts.sort((a, b) => a.y - b.y)[0];
  }
  if (!family) throw new BondFormatError("Rubrique « 1. OBLIGATIONS CLASSIQUES » introuvable.");
  if (!totals) throw new BondFormatError("Ligne « TOTAL - MARCHE DES OBLIGATIONS » introuvable.");
  return { bonds, totals, familyTotals, listings: parseOperations(pages) };
}

/** Contrôles : une seule anomalie suffit à refuser l'import des obligations. */
export function validateBocBonds(data: BocBondData, market?: Pick<BocMarket, "bondLines" | "bondVolume" | "bondTradedValue">): string[] {
  const problems: string[] = [];
  const n = data.bonds.length;
  if (n < 50) problems.push(`Seulement ${n} obligations lues (au moins 50 attendues).`);
  if (new Set(data.bonds.map((b) => b.symbol)).size !== n) problems.push("Symboles en double dans le marché des obligations.");
  if (market?.bondLines != null && market.bondLines !== n) {
    problems.push(`${n} obligations lues pour ${market.bondLines} lignes obligataires annoncées.`);
  }
  const sum = (list: BocBond[]) => ({
    volume: list.reduce((s, b) => s + b.volume, 0),
    tradedValue: list.reduce((s, b) => s + b.tradedValue, 0),
    traded: list.filter((b) => b.volume > 0).length,
  });
  // Valeurs arrondies au franc ligne par ligne dans le bulletin : 1 FCFA d'écart par ligne échangée au plus
  const sameValue = (s: ReturnType<typeof sum>, total: number | null) => Math.abs(s.tradedValue - (total ?? 0)) <= Math.max(1, s.traded);
  const all = sum(data.bonds);
  if (all.volume !== (data.totals.volume ?? 0) || !sameValue(all, data.totals.tradedValue)) {
    problems.push(
      `Somme des obligations (${all.volume} titres, ${all.tradedValue} FCFA) différente du total du bulletin (${data.totals.volume ?? 0} titres, ${data.totals.tradedValue ?? 0} FCFA).`,
    );
  }
  for (const t of data.familyTotals) {
    const s = sum(data.bonds.filter((b) => b.family === t.family));
    if (s.volume !== (t.volume ?? 0) || !sameValue(s, t.tradedValue)) problems.push(`Total de la rubrique « ${t.family} » incohérent.`);
  }
  if (market?.bondVolume != null && (data.totals.volume ?? 0) !== market.bondVolume) {
    problems.push(`Volume des obligations (${data.totals.volume ?? 0}) différent de la synthèse en page 1 (${market.bondVolume}).`);
  }
  if (market?.bondTradedValue != null && (data.totals.tradedValue ?? 0) !== market.bondTradedValue) {
    problems.push(`Valeur échangée des obligations (${data.totals.tradedValue ?? 0}) différente de la synthèse en page 1 (${market.bondTradedValue}).`);
  }
  const bad = data.bonds.filter(
    (b) =>
      (b.volume > 0 && (b.price === null || b.tradedValue <= 0)) ||
      [b.nominal, b.previousPrice, b.price, b.referencePrice].some((v) => v !== null && v <= 0) ||
      (b.accruedCoupon !== null && b.accruedCoupon < 0),
  );
  if (bad.length) problems.push(`Lignes incohérentes : ${bad.slice(0, 8).map((b) => b.symbol).join(", ")}.`);
  return problems;
}
