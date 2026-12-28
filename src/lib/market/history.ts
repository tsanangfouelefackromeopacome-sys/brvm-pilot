/**
 * Historique des cours : périodes des graphiques et chiffres sur un an.
 * Les cours reçus ici sont déjà corrigés des fractionnements (voir lib/finance/splits) : un cours
 * d'avant un fractionnement « 10 pour 1 » est divisé par 10 pour rester comparable à celui d'aujourd'hui.
 */
import { perShareFactorSince, type SplitEvent } from "@/lib/finance/splits";

const DAY = 86_400_000;
const time = (date: string) => Date.parse(`${date}T00:00:00Z`);

export function shiftDays(iso: string, days: number) {
  return new Date(time(iso) + days * DAY).toISOString().slice(0, 10);
}

export const CHART_PERIODS = [
  { key: "1M", days: 31, label: "1 mois" },
  { key: "3M", days: 92, label: "3 mois" },
  { key: "6M", days: 183, label: "6 mois" },
  { key: "1A", days: 366, label: "1 an" },
  { key: "2A", days: 731, label: "2 ans" },
] as const;
export type ChartPeriodKey = (typeof CHART_PERIODS)[number]["key"];

/**
 * Périodes utiles pour un historique trié : une période n'est proposée que si les données vont
 * au-delà de la précédente (sinon deux boutons montreraient la même courbe).
 */
export function availablePeriods(data: { date: string }[]): ChartPeriodKey[] {
  if (!data.length) return [];
  const span = (time(data[data.length - 1].date) - time(data[0].date)) / DAY;
  return CHART_PERIODS.filter((p, k) => k === 0 || span > CHART_PERIODS[k - 1].days + 3).map((p) => p.key);
}

/** Points d'un historique trié compris dans les `days` derniers jours (à partir du dernier point). */
export function lastDays<P extends { date: string }>(data: P[], days: number): P[] {
  if (!data.length) return [];
  const from = time(data[data.length - 1].date) - days * DAY;
  return data.filter((d) => time(d.date) >= from);
}

export interface YearStats {
  /** true : l'historique couvre au moins un an ; sinon les chiffres portent sur la période `from` → `to` */
  full: boolean;
  from: string;
  to: string;
  high: number;
  highDate: string;
  low: number;
  lowDate: string;
  /** Variation du cours de clôture sur un an (null si l'historique couvre moins d'un an) */
  changePct: number | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Plus haut, plus bas et variation sur les 12 derniers mois, d'après les cours de clôture.
 * La variation compare la dernière clôture à la dernière clôture connue il y a un an au plus tard.
 */
export function yearStats(history: { date: string; close: number }[]): YearStats | null {
  const points = history.filter((p) => Number.isFinite(p.close) && p.close > 0);
  if (!points.length) return null;
  const last = points[points.length - 1];
  const start = shiftDays(last.date, -365);
  let ref: { date: string; close: number } | null = null;
  for (const p of points) {
    if (p.date <= start) ref = p;
    else break;
  }
  const window = points.filter((p) => p.date > start);
  let high = window[0];
  let low = window[0];
  for (const p of window) {
    if (p.close > high.close) high = p;
    if (p.close < low.close) low = p;
  }
  return {
    full: ref !== null,
    from: ref ? shiftDays(last.date, -365) : points[0].date,
    to: last.date,
    high: high.close,
    highDate: high.date,
    low: low.close,
    lowDate: low.date,
    changePct: ref ? round2((last.close / ref.close - 1) * 100) : null,
  };
}

/**
 * Variation d'un cours depuis une clôture ancienne, en actions d'aujourd'hui : la clôture de
 * référence est ramenée au nombre d'actions actuel si un fractionnement a eu lieu depuis.
 */
export function changeSince(close: number | null, refClose: number | null, refDate: string, splits: SplitEvent[] = []): number | null {
  if (close == null || refClose == null || refClose <= 0 || close <= 0) return null;
  const adjusted = refClose * perShareFactorSince(splits, refDate);
  return round2((close / adjusted - 1) * 100);
}
