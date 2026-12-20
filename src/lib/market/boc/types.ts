/** Cellule de texte extraite d'une page PDF (coordonnées en points, y croissant vers le haut). */
export interface PdfItem {
  s: string;
  x: number;
  y: number;
  w: number;
}
export type PdfPage = PdfItem[];

/** Trait fin d'un tableau (bordure de cellule), en points : x0 ≤ x1, y0 ≤ y1. */
export interface PdfLine {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Page « OPCVM » du bulletin : texte positionné et traits du tableau. */
export interface FundPdfPage {
  items: PdfPage;
  lines: PdfLine[];
}

export type FundPeriodicity = "quotidienne" | "hebdomadaire" | "mensuelle";

/** Une ligne du tableau des OPCVM (valeurs liquidatives publiées dans le BOC). */
export interface BocFund {
  name: string;
  /** Nom normalisé (majuscules sans accents ni ponctuation) : identifiant d'un bulletin à l'autre */
  key: string;
  manager: string | null;
  depositary: string | null;
  /** Code de catégorie du BOC (A, OCT, OMLT, D, C…), « ACTION » ramené à « A » */
  category: string | null;
  periodicity: FundPeriodicity | null;
  originValue: number | null;
  originDate: string | null;
  /** Date d'origine écrite autrement (« Fev.2010 ») : reprise telle quelle */
  originLabel: string | null;
  previousNav: number | null;
  previousNavDate: string | null;
  nav: number | null;
  navDate: string | null;
  /** Pourcentages publiés par le BOC (contrôle de lecture) */
  publishedOriginPct: number | null;
  publishedChangePct: number | null;
}

export interface BocIndex {
  code: string;
  name: string;
  value: number;
  changePct: number | null;
  ytdChangePct: number | null;
  companies: number | null;
  volume: number | null;
  tradedValue: number | null;
  per: number | null;
}

export interface BocQuote {
  symbol: string;
  name: string;
  sectorCode: string | null;
  compartment: string | null;
  previousClose: number | null;
  open: number | null;
  close: number | null;
  changePct: number | null;
  volume: number;
  tradedValue: number;
  referencePrice: number | null;
  ytdChangePct: number | null;
  lastDividendNet: number | null;
  lastDividendDate: string | null;
  netYield: number | null;
  per: number | null;
  suspended: boolean;
}

export interface BocMarket {
  capitalisation: number | null;
  capitalisationChangePct: number | null;
  volume: number | null;
  tradedValue: number | null;
  tradedCount: number | null;
  upCount: number | null;
  downCount: number | null;
  flatCount: number | null;
  bondCapitalisation: number | null;
  bondVolume: number | null;
  bondTradedValue: number | null;
  /** « Nombre de lignes obligataires » annoncé en page 1 */
  bondLines: number | null;
  per: number | null;
  netYield: number | null;
  listedCount: number | null;
  sgiCount: number | null;
}

export interface BocData {
  sessionDate: string | null;
  number: number | null;
  market: BocMarket;
  indices: BocIndex[];
  quotes: BocQuote[];
  totals: { volume: number | null; tradedValue: number | null };
}

/** Famille d'obligations (rubriques numérotées du BOC). */
export type BondFamily = "classique" | "gss" | "fctc" | "sukuk" | "convertible";
/** Type d'émetteur (sous-rubriques du BOC). */
export type BondIssuerType = "etat" | "institution" | "entreprise";

/** Une ligne du marché des obligations (BOC, pages « Obligations »). */
export interface BocBond {
  symbol: string;
  name: string;
  family: BondFamily;
  issuerType: BondIssuerType;
  /** Valeur nominale restante (après les remboursements déjà effectués), en FCFA */
  nominal: number | null;
  previousPrice: number | null;
  /** Cours du jour ; absent quand le titre n'a pas été coté (« NC ») */
  price: number | null;
  referencePrice: number | null;
  volume: number;
  tradedValue: number;
  accruedCoupon: number | null;
  /** A annuelle, S semestrielle, T trimestrielle */
  periodicity: string | null;
  nextCouponAmount: number | null;
  nextCouponDate: string | null;
  /** IF in fine, AC amortissement constant, AD dégressif, ACD constant différé */
  amortization: string | null;
  exCoupon: boolean;
  suspended: boolean;
}

/** Première cotation annoncée dans « Opérations en cours ». */
export interface BocBondListing {
  symbol: string;
  name: string;
  issuer: string;
  listingDate: string | null;
}

export interface BocBondData {
  bonds: BocBond[];
  /** « TOTAL - MARCHE DES OBLIGATIONS » */
  totals: { volume: number | null; tradedValue: number | null };
  /** Totaux de chaque rubrique (« TOTAL - OBLIGATIONS CLASSIQUES »…), absents quand rien n'a été échangé */
  familyTotals: { family: BondFamily; volume: number | null; tradedValue: number | null }[];
  listings: BocBondListing[];
}
