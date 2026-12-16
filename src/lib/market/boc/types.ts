/** Cellule de texte extraite d'une page PDF (coordonnées en points, y croissant vers le haut). */
export interface PdfItem {
  s: string;
  x: number;
  y: number;
  w: number;
}
export type PdfPage = PdfItem[];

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
