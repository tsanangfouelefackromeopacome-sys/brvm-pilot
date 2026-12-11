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
  isDemo: boolean;
}

export interface PricePoint {
  date: string;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number;
  volume: number;
}

export interface IndexSnapshot {
  id: string;
  code: string;
  name: string;
  description: string;
  value: number | null;
  previousValue: number | null;
  changePct: number | null;
  valueDate: string | null;
  isDemo: boolean;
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
