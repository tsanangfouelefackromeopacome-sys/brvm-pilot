/**
 * Chiffres officiels d'une action cotée, pour pré-remplir les calculateurs : dernier cours,
 * dernier dividende net et rendement net tels que publiés dans le Bulletin Officiel de la Cote.
 * Rien n'est estimé ici : un chiffre absent du BOC reste absent.
 */

export interface ToolStock {
  symbol: string;
  companyName: string;
  close: number | null;
  priceDate: string | null;
  lastDividendNet: number | null;
  lastDividendDate: string | null;
  netYield: number | null;
  /** Dernier dividende versé il y a plus de 18 mois : le rendement affiché est peut-être dépassé. */
  dividendIsOld: boolean;
  isDemo: boolean;
}

export const OLD_DIVIDEND_DAYS = 548;

const days = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export function toToolStocks(
  quotes: {
    symbol: string;
    companyName: string;
    close: number | null;
    priceDate: string | null;
    lastDividendNet: number | null;
    lastDividendDate: string | null;
    netYield: number | null;
    isDemo: boolean;
  }[],
  today: string,
): ToolStock[] {
  return quotes
    .map((q) => ({
      symbol: q.symbol,
      companyName: q.companyName,
      close: q.close,
      priceDate: q.priceDate,
      lastDividendNet: q.lastDividendNet != null && q.lastDividendNet > 0 ? q.lastDividendNet : null,
      lastDividendDate: q.lastDividendNet != null && q.lastDividendNet > 0 ? q.lastDividendDate : null,
      netYield: q.netYield != null && q.netYield > 0 ? q.netYield : null,
      dividendIsOld: Boolean(q.lastDividendDate && days(q.lastDividendDate, today) > OLD_DIVIDEND_DAYS),
      isDemo: q.isDemo,
    }))
    .sort((a, b) => a.companyName.localeCompare(b.companyName, "fr"));
}

/** Nombre d'actions dont le dernier dividende net couvrirait un revenu annuel donné (arrondi au-dessus). */
export function sharesForIncome(annualIncome: number, dividendNet: number | null): number | null {
  if (!(annualIncome > 0) || !dividendNet || !(dividendNet > 0)) return null;
  return Math.ceil(annualIncome / dividendNet - 1e-9);
}

/** Valeur à écrire dans un champ de saisie : virgule décimale, au plus 2 décimales, sans zéros inutiles. */
export function toFieldValue(n: number): string {
  return String(Math.round(n * 100) / 100).replace(".", ",");
}
