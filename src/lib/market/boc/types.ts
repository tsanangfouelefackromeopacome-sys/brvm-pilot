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
