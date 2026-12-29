/** Types du domaine « marché » indépendants de la source de données. */

export interface Quote {
  securityId: string;
  symbol: string;
  companyId: string;
  companyName: string;
  companySlug: string;
  sector: string;
  country: string;
  referenceVerified: boolean;
  priceDate: string | null;
  close: number | null;
  previousClose: number | null;
  changePct: number | null;
  volume: number | null;
  tradedValue: number | null;
  /** Indicateurs publiés par le Bulletin Officiel de la Cote (null si inconnus) */
  ytdChangePct: number | null;
  per: number | null;
  netYield: number | null;
  lastDividendNet: number | null;
  lastDividendDate: string | null;
  suspended: boolean;
  isDemo: boolean;
}

export interface PricePoint {
  date: string;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number;
  volume: number;
  /** Variation officielle de la séance (BOC), en % */
  changePct?: number | null;
}

export interface IndexSnapshot {
  id: string;
  code: string;
  name: string;
  description: string;
  value: number | null;
  previousValue: number | null;
  changePct: number | null;
  ytdChangePct: number | null;
  valueDate: string | null;
  /** 1 à 3 : indices phares (Composite, 30, Prestige) ; au-delà : autres indices */
  position: number;
  isDemo: boolean;
}

/** Résumé d'une séance publié par le Bulletin Officiel de la Cote (ou cours provisoires de brvm.org) */
export interface MarketSession {
  sessionDate: string;
  bocNumber: number | null;
  sourceUrl: string | null;
  /** Cours provisoires lus sur brvm.org, remplacés par le BOC dès sa publication */
  provisional: boolean;
  capitalisation: number | null;
  capitalisationChangePct: number | null;
  volume: number | null;
  tradedValue: number | null;
  tradedCount: number | null;
  upCount: number | null;
  downCount: number | null;
  flatCount: number | null;
  marketPer: number | null;
  marketNetYield: number | null;
  listedCount: number | null;
}

export interface DataSourceStatus {
  code: string;
  name: string;
  provider: string;
  isDemo: boolean;
  status: "ok" | "erreur" | "inactif" | "non_configure";
  lastSyncAt: string | null;
}

/** Ligne de cotation journalière reçue d'un fournisseur (format normalisé). */
export interface IngestedDailyQuote {
  symbol: string;
  date: string;
  open?: number | null;
  high?: number | null;
  low?: number | null;
  close: number;
  volume?: number | null;
  tradedValue?: number | null;
}
