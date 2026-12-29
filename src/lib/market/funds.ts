/**
 * OPCVM (FCP et SICAV) : libellés, classement par catégorie, calculs à partir des valeurs
 * liquidatives publiées dans le Bulletin Officiel de la Cote, et rattachement aux sociétés
 * de gestion agréées par l'AMF-UMOA.
 */

import { fundKey } from "./boc/funds";

export { fundKey, fundSlug } from "./boc/funds";

/** Légende des catégories imprimée sous le tableau des OPCVM du BOC. */
export const FUND_CATEGORY_LABELS: Record<string, string> = {
  A: "Actions",
  OCT: "Obligations à court terme",
  OMLT: "Obligations à moyen et long terme",
  C: "Contractuels",
  D: "Diversifiés",
};

export type FundFamily = "actions" | "obligations" | "diversifies" | "contractuels" | "autres";

export const FUND_FAMILY_LABELS: Record<FundFamily, string> = {
  actions: "Actions",
  obligations: "Obligations",
  diversifies: "Diversifiés (actions et obligations)",
  contractuels: "Contractuels",
  autres: "Autres codes du BOC",
};

export const FUND_FAMILY_ORDER: FundFamily[] = ["actions", "obligations", "diversifies", "contractuels", "autres"];

/** Famille d'un fonds d'après le code de catégorie du BOC (rien n'est déduit du nom). */
export function fundFamily(code: string | null): FundFamily {
  switch (code) {
    case "A":
      return "actions";
    case "OCT":
    case "OMLT":
      return "obligations";
    case "D":
      return "diversifies";
    case "C":
      return "contractuels";
    default:
      return "autres";
  }
}

/** Libellé de la catégorie : celui de la légende du BOC, ou le code tel quel s'il n'y figure pas. */
export function fundCategoryLabel(code: string | null): string {
  if (!code) return "Non indiquée";
  return FUND_CATEGORY_LABELS[code] ?? `Code « ${code} » (absent de la légende du BOC)`;
}

export const FUND_PERIODICITY_LABELS: Record<string, string> = {
  quotidienne: "Quotidienne",
  hebdomadaire: "Hebdomadaire",
  mensuelle: "Mensuelle",
};

export type FundLegalForm = "FCP" | "SICAV";

/**
 * Forme juridique écrite dans le nom (« FCP… », « FCPE… », « SICAV… ») ou SICAV agréée par
 * l'AMF-UMOA sous ce nom. Sinon : non précisée (le BOC ne l'indique pas).
 */
export function fundLegalForm(name: string, sicavNames: string[] = []): FundLegalForm | null {
  const key = fundKey(name);
  if (/^SICAV\b/.test(key) || sicavNames.some((s) => fundKey(s) === key)) return "SICAV";
  if (/^FCP/.test(key)) return "FCP";
  return null;
}

// ---------------------------------------------------------------------------
// Valeurs liquidatives
// ---------------------------------------------------------------------------

export interface NavPoint {
  date: string;
  nav: number;
}

const DAY = 86_400_000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);

/** Variation entre deux valeurs liquidatives, en %. */
export function navChangePct(nav: number | null, previous: number | null): number | null {
  if (!nav || !previous) return null;
  return (nav / previous - 1) * 100;
}

/** Performance depuis l'origine (valeur liquidative d'origine publiée par le BOC), en %. */
export function sinceOriginPct(nav: number | null, originValue: number | null): number | null {
  if (!nav || !originValue) return null;
  return (nav / originValue - 1) * 100;
}

/**
 * Performance annuelle moyenne depuis l'origine, en % : seulement si la date d'origine est
 * connue et date d'au moins un an (sur moins d'un an, le chiffre annualisé serait trompeur).
 */
export function annualisedPct(nav: number | null, navDate: string | null, originValue: number | null, originDate: string | null): number | null {
  if (!nav || !navDate || !originValue || !originDate) return null;
  const days = daysBetween(originDate, navDate);
  if (days < 365) return null;
  return (Math.pow(nav / originValue, 365.25 / days) - 1) * 100;
}

/** Délai au-delà duquel une valeur liquidative est signalée comme ancienne, selon sa périodicité. */
const STALE_AFTER_DAYS: Record<string, number> = { quotidienne: 10, hebdomadaire: 21, mensuelle: 62 };

export function isStaleNav(navDate: string | null, periodicity: string | null, today: string): boolean {
  if (!navDate) return true;
  return daysBetween(navDate, today) > (STALE_AFTER_DAYS[periodicity ?? ""] ?? 21);
}

/** Date visée pour « depuis janvier » : 31 décembre de l'année précédant la dernière valeur liquidative. */
export function ytdTargetDate(navDate: string): string {
  return `${Number(navDate.slice(0, 4)) - 1}-12-31`;
}

/** Date visée pour « sur 1 an » : même jour un an plus tôt (29 février → 28 février). */
export function oneYearTargetDate(navDate: string): string {
  const [y, m, d] = navDate.split("-").map(Number);
  const day = m === 2 && d === 29 ? 28 : d;
  return `${y - 1}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Performance entre une valeur de référence (dernière VL publiée au plus tard à la date visée) et la dernière VL, en %.
 * Refusée (null) si la référence est plus ancienne que la date visée d'un délai supérieur à la périodicité
 * de publication (un fonds sans VL fin décembre n'a pas de « depuis janvier » fiable), ou si l'historique
 * présente une rupture après la référence (division de parts, changement d'unité ou correction du bulletin).
 */
export function performanceSince(
  nav: number | null,
  ref: { date: string; nav: number } | null,
  targetDate: string,
  periodicity: string | null,
  lastBreakDate: string | null = null,
): number | null {
  if (!nav || !ref || !(ref.nav > 0) || ref.date > targetDate) return null;
  if (lastBreakDate && lastBreakDate > ref.date) return null;
  if (daysBetween(ref.date, targetDate) > (STALE_AFTER_DAYS[periodicity ?? ""] ?? 21)) return null;
  return (nav / ref.nav - 1) * 100;
}

// ---------------------------------------------------------------------------
// Sociétés de gestion (SGO) agréées par l'AMF-UMOA
// ---------------------------------------------------------------------------

/**
 * Noms abrégés du BOC → nom de la SGO dans la liste de l'AMF-UMOA. Correspondances vérifiées
 * sur la page « Sociétés de gestion d'OPCVM » de brvm.org (nom, logo, site) et les fonds gérés.
 */
const MANAGER_ALIASES: Record<string, string> = {
  "AFRICAM SA": "AFRICA ASSET MANAGEMENT",
  "BOA ASSET MANAGEMENT": "BOA CAPITAL ASSET MANAGEMENT",
  "EDC ASSET MANAGEMENT": "ECOBANK ASSET MANAGEMENT",
  "IMPAXIS ASSET MANAGEMENT": "IMPAXIS ASSET MANAGEMENT WEST AFRICA EX BRM ASSET MANAGEMENT",
  "NSIA AM": "NSIA ASSET MANAGEMENT",
  "OAM S A": "OPTI ASSET MANAGEMENT S A",
  "PHOENIX AFRICA ASSET MANAGEMENT": "PHOENIXAFRICA ASSET MANAGEMENT",
  "SGCAMWA": "SOCIETE GENERALE CAM WA EX SOGESPAR",
  "SGO MALI FINANCES": "SGO MALI FINANCE SMF",
  "SOAGA SA": "SOCIETE OUEST AFRICAINE DE GESTION D ACTIFS SOAGA",
  "UCAMWAL": "UNITED CAPITAL ASSET MANAGEMENT WEST AFRICA LIMITED UCAWAL",
};

export interface ManagerRef {
  id: string;
  name: string;
  country: string | null;
}

/** SGO agréée correspondant au nom imprimé dans le BOC (ou null si aucune correspondance sûre). */
export function matchManager<T extends ManagerRef>(name: string | null, managers: T[]): T | null {
  if (!name) return null;
  const key = fundKey(name);
  const target = MANAGER_ALIASES[key] ?? key;
  const compact = (s: string) => s.replace(/ /g, "");
  return managers.find((m) => fundKey(m.name) === target) ?? managers.find((m) => compact(fundKey(m.name)) === compact(target)) ?? null;
}

// ---------------------------------------------------------------------------
// Rattachement des actualités aux OPCVM
// ---------------------------------------------------------------------------

export interface FundRef {
  id: string;
  name: string;
}

/** Préfixes qui suffisent à rendre un nom distinctif (« FCP WALO ») ; sinon trois mots au moins. */
const PREFIXED = /^(FCP|FCPE|FCPR|FCPCR|SICAV)\b/;

/**
 * OPCVM cités dans le titre (ou le résumé) d'une actualité : nom complet, mots entiers.
 * Les noms trop génériques (un ou deux mots sans « FCP » ni « SICAV ») ne sont pas recherchés.
 */
export function findFundMentions(text: string, funds: FundRef[]): FundRef[] {
  const hay = ` ${fundKey(text)} `;
  return funds.filter((f) => {
    const key = fundKey(f.name);
    const words = key.split(" ");
    if (PREFIXED.test(key) ? words.length < 2 : words.length < 3) return false;
    return hay.includes(` ${key} `);
  });
}
