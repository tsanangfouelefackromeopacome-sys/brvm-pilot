import type { BondFamily, BondIssuerType } from "@/lib/market/boc/types";

/**
 * Obligations cotées à la BRVM : libellés, lecture du nom officiel et rattachement des
 * avis et communiqués de la BRVM aux obligations qu'ils concernent.
 * Rien n'est inventé : chaque information vient du nom officiel, du BOC ou de brvm.org.
 */

export const BOND_FAMILY_LABELS: Record<BondFamily, string> = {
  classique: "Obligations classiques",
  gss: "Obligations vertes, sociales et durables (GSS)",
  fctc: "Fonds communs de titrisation de créances (FCTC)",
  sukuk: "Sukuk et titres assimilés",
  convertible: "Obligations convertibles en actions",
};

export const BOND_FAMILY_SHORT: Record<BondFamily, string> = {
  classique: "Classique",
  gss: "Verte / sociale (GSS)",
  fctc: "Titrisation (FCTC)",
  sukuk: "Sukuk",
  convertible: "Convertible",
};

export const BOND_ISSUER_LABELS: Record<BondIssuerType, string> = {
  etat: "États et organismes publics",
  institution: "Institutions financières régionales",
  entreprise: "Entreprises",
};

export const BOND_PERIODICITY_LABELS: Record<string, string> = {
  A: "Annuel",
  S: "Semestriel",
  T: "Trimestriel",
  M: "Mensuel",
};

export const BOND_AMORTIZATION_LABELS: Record<string, string> = {
  IF: "In fine : tout le capital est remboursé à l'échéance",
  AC: "Amortissement constant : une part égale du capital est remboursée à chaque échéance",
  AD: "Amortissement dégressif : les remboursements du capital diminuent au fil des échéances",
  ACD: "Amortissement constant différé : remboursements égaux après une période de grâce",
};

export const BOND_SYMBOL_PATTERN = /^[A-Z0-9]{2,8}\.[A-Z]\d{1,3}$/;

/** « TPCI.O77 » → « tpci-o77 » (adresse de la fiche, sans point). */
export function bondSlug(symbol: string): string {
  return symbol.toLowerCase().replace(".", "-");
}

/** « tpci-o77 » → « TPCI.O77 » ; null si l'adresse ne correspond à aucun code possible. */
export function symbolFromSlug(slug: string): string | null {
  const m = slug.match(/^([a-z0-9]{2,8})-([a-z]\d{1,3})$/);
  return m ? `${m[1]}.${m[2]}`.toUpperCase() : null;
}

/** Taux du coupon et années de début et de fin, lus dans le nom officiel (« TPCI 5,85% 2025-2032 »). */
export function parseBondName(name: string): { couponRate: number | null; startYear: number | null; endYear: number | null } {
  const rate = name.match(/(\d{1,2}(?:[.,]\d{1,3})?)\s*%/);
  const years = name.match(/\b((?:19|20)\d{2})\s*-\s*((?:19|20)\d{2})\b/);
  const couponRate = rate ? Number(rate[1].replace(",", ".")) : null;
  const startYear = years ? Number(years[1]) : null;
  const endYear = years ? Number(years[2]) : null;
  return {
    couponRate: couponRate !== null && couponRate > 0 && couponRate < 30 ? couponRate : null,
    startYear: startYear !== null && endYear !== null && endYear >= startYear ? startYear : null,
    endYear: startYear !== null && endYear !== null && endYear >= startYear ? endYear : null,
  };
}

/** Pays des émetteurs souverains, d'après le code (Trésor public, État) ou le nom officiel. */
const SOVEREIGN_PREFIX: Record<string, string> = {
  TPCI: "Côte d'Ivoire",
  SUKCI: "Côte d'Ivoire",
  EOS: "Sénégal",
  SUKSN: "Sénégal",
  EOM: "Mali",
  TPBF: "Burkina Faso",
  TPNE: "Niger",
  TPTG: "Togo",
  SUKTG: "Togo",
  TPBJ: "Bénin",
};

const COUNTRY_IN_NAME: [RegExp, string][] = [
  [/C[OÔ]TE D.IVOIRE/i, "Côte d'Ivoire"],
  [/S[EÉ]N[EÉ]GAL/i, "Sénégal"],
  [/\bMALI\b/i, "Mali"],
  [/BURKINA/i, "Burkina Faso"],
  [/\bNIGER\b/i, "Niger"],
  [/\bTOGO\b/i, "Togo"],
  [/B[EÉ]NIN/i, "Bénin"],
  [/GUIN[EÉ]E.BISSAU/i, "Guinée-Bissau"],
];

export function sovereignCountry(symbol: string, name: string): string | null {
  const prefix = symbol.split(".")[0];
  if (SOVEREIGN_PREFIX[prefix]) return SOVEREIGN_PREFIX[prefix];
  if (/^(ETAT|TRESOR PUBLIC|TR[EÉ]SOR)\b/i.test(name)) return COUNTRY_IN_NAME.find(([re]) => re.test(name))?.[1] ?? null;
  return null;
}

// ---------------------------------------------------------------------------
// Rattachement des actualités aux obligations
// ---------------------------------------------------------------------------

export interface BondRef {
  id: string;
  symbol: string;
  name: string;
}

const STOP = new Set(["DE", "DU", "DES", "LA", "LE", "LES", "ET", "D", "L", "EN", "SA"]);
const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[’']/g, " ");
const words = (s: string) =>
  normalize(s)
    .replace(/\d{4}\s*-\s*\d{4}/g, " ")
    .split(/[^A-Z0-9]+/)
    .filter((w) => w.length >= 2 && !/^\d/.test(w) && !STOP.has(w));
const span = (s: string) => normalize(s).match(/\b((?:19|20)\d{2})\s*-\s*((?:19|20)\d{2})\b/)?.slice(1, 3).join("-") ?? null;

/**
 * Obligations citées dans le titre d'un avis ou d'un communiqué :
 * 1. par leur code (« TPCI 5,75 % 2019-2026 (TPCI.O38) : Radiation de la cote ») ;
 * 2. à défaut, par leur nom et leurs années (« FCTC EPT 2025-2040 : Notation financière »).
 */
export function findBondMentions(title: string, bonds: BondRef[]): BondRef[] {
  const codes = new Set([...title.toUpperCase().matchAll(/(?<![A-Z0-9.])([A-Z0-9]{2,8}\.[A-Z]\d{1,3})(?![0-9])/g)].map((m) => m[1]));
  if (codes.size) return bonds.filter((b) => codes.has(b.symbol));
  const subject = title.split(/\s[:;]\s|\s[:;]|[:;]\s/)[0];
  const years = span(subject);
  const tokens = words(subject);
  if (!years || tokens.length < 2) return [];
  return bonds.filter((b) => {
    if (span(b.name) !== years) return false;
    const have = new Set(words(b.name));
    return tokens.every((t) => have.has(t));
  });
}
