/**
 * Rendement net par secteur, à partir du rendement net publié pour chaque action dans le Bulletin
 * Officiel de la Cote (dernier dividende net ÷ cours). Ne sont comptées que les actions avec un
 * rendement publié et un dernier dividende versé il y a 18 mois au plus : sinon le rendement est
 * peut-être dépassé. Médiane plutôt que moyenne : une valeur isolée (une distribution très élevée,
 * par exemple) ne la fausse pas. Les rendements publiés de plus de 20 % sont signalés à part.
 */
import { OLD_DIVIDEND_DAYS } from "@/lib/tools/real-stock";

export const HIGH_YIELD_PCT = 20;

export interface SectorYieldInput {
  symbol: string;
  sector: string;
  netYield: number | null;
  lastDividendDate: string | null;
}

export interface SectorYield {
  sector: string;
  /** Actions du secteur */
  listed: number;
  /** Actions comptées (rendement publié et dividende récent) */
  counted: number;
  median: number | null;
  min: number | null;
  max: number | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const days = (from: string, to: string) =>
  (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
  86_400_000;

/** Rendement publié et dernier dividende versé il y a 18 mois au plus */
const counts = (r: SectorYieldInput, asOf: string) =>
  r.netYield != null &&
  r.netYield > 0 &&
  Boolean(r.lastDividendDate) &&
  days(r.lastDividendDate!, asOf) <= OLD_DIVIDEND_DAYS;

function summarize(
  sector: string,
  rows: SectorYieldInput[],
  asOf: string,
): SectorYield {
  const kept = rows.filter((r) => counts(r, asOf));
  const values = kept.map((r) => Number(r.netYield)).sort((a, b) => a - b);
  const n = values.length;
  const median = n
    ? n % 2
      ? values[(n - 1) / 2]
      : (values[n / 2 - 1] + values[n / 2]) / 2
    : null;
  return {
    sector,
    listed: rows.length,
    counted: n,
    median: median === null ? null : round2(median),
    min: n ? values[0] : null,
    max: n ? values[n - 1] : null,
  };
}

/**
 * Une ligne par secteur (ordre alphabétique), une ligne pour l'ensemble du marché et les actions
 * comptées dont le rendement publié dépasse 20 %.
 */
export function sectorYields(
  rows: SectorYieldInput[],
  asOf: string,
): {
  sectors: SectorYield[];
  market: SectorYield;
  high: { symbol: string; netYield: number }[];
} {
  const bySector = new Map<string, SectorYieldInput[]>();
  for (const r of rows)
    bySector.set(r.sector, [...(bySector.get(r.sector) ?? []), r]);
  const sectors = [...bySector.entries()]
    .map(([sector, list]) => summarize(sector, list, asOf))
    .sort((a, b) => a.sector.localeCompare(b.sector, "fr"));
  const high = rows
    .filter((r) => (r.netYield ?? 0) > HIGH_YIELD_PCT && counts(r, asOf))
    .map((r) => ({ symbol: r.symbol, netYield: Number(r.netYield) }))
    .sort((a, b) => b.netYield - a.netYield);
  return { sectors, market: summarize("Ensemble du marché", rows, asOf), high };
}
