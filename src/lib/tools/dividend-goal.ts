/**
 * « Combien pour vivre de ses dividendes ? » — BRVM PILOT
 *
 * Capital nécessaire = revenu annuel visé ÷ rendement net.
 * Hypothèses (affichées) : dividendes réinvestis au même rendement net, cours stables
 * (aucune plus-value comptée : hypothèse prudente), versements en fin de mois,
 * taux mensuel équivalent i = (1 + r)^(1/12) − 1.
 */
import { futureValue, monthlyRate } from "./compound";

/** Au-delà, le résultat est affiché comme « plus de 100 ans » */
export const MAX_MONTHS = 1200;

export function requiredCapital(annualIncome: number, netYieldPct: number): number | null {
  if (!(annualIncome > 0) || !(netYieldPct > 0)) return null;
  return annualIncome / (netYieldPct / 100);
}

/**
 * Nombre de mois pour atteindre `target` avec un capital de départ et un versement mensuel.
 * 0 si déjà atteint ; null si impossible (rien à placer) ou au-delà de MAX_MONTHS.
 */
export function monthsToTarget(target: number, initial: number, monthly: number, annualRatePct: number): number | null {
  if (initial >= target) return 0;
  const i = monthlyRate(annualRatePct);
  if (Math.abs(i) < 1e-12) {
    if (!(monthly > 0)) return null;
    const n = Math.ceil((target - initial) / monthly);
    return n <= MAX_MONTHS ? n : null;
  }
  const num = target * i + monthly;
  const den = initial * i + monthly;
  if (!(den > 0) || !(num > 0)) return null;
  const n = Math.ceil(Math.log(num / den) / Math.log(1 + i) - 1e-9);
  if (!Number.isFinite(n) || n > MAX_MONTHS) return null;
  return Math.max(n, 0);
}

/** Versement mensuel nécessaire pour atteindre `target` en `months` mois (0 si le capital de départ suffit). */
export function monthlyNeeded(target: number, initial: number, annualRatePct: number, months: number): number | null {
  if (!(months > 0)) return null;
  const i = monthlyRate(annualRatePct);
  const g = Math.pow(1 + i, months);
  const gap = target - initial * g;
  if (gap <= 0) return 0;
  if (Math.abs(i) < 1e-12) return gap / months;
  return (gap * i) / (g - 1);
}

export interface DividendGoalResult {
  capitalNeeded: number;
  monthlyIncome: number;
  monthsToGoal: number | null;
  /** Revenu annuel que le capital de départ produit déjà */
  currentIncome: number;
  /** Versement mensuel nécessaire pour l'horizon souhaité (null si pas d'horizon) */
  monthlyForHorizon: number | null;
  /** Capital atteint à l'horizon avec le versement actuel */
  valueAtHorizon: number | null;
}

export function dividendGoal(input: {
  annualIncome: number;
  netYieldPct: number;
  initial: number;
  monthly: number;
  horizonYears?: number | null;
}): DividendGoalResult | null {
  const capitalNeeded = requiredCapital(input.annualIncome, input.netYieldPct);
  if (capitalNeeded == null) return null;
  const horizonMonths = input.horizonYears && input.horizonYears > 0 ? Math.round(input.horizonYears * 12) : null;
  return {
    capitalNeeded,
    monthlyIncome: input.annualIncome / 12,
    monthsToGoal: monthsToTarget(capitalNeeded, input.initial, input.monthly, input.netYieldPct),
    currentIncome: input.initial * (input.netYieldPct / 100),
    monthlyForHorizon: horizonMonths ? monthlyNeeded(capitalNeeded, input.initial, input.netYieldPct, horizonMonths) : null,
    valueAtHorizon: horizonMonths ? futureValue(input.initial, input.monthly, input.netYieldPct, horizonMonths) : null,
  };
}

/** « 7 ans et 3 mois » */
export function formatDuration(months: number): string {
  const y = Math.floor(months / 12);
  const m = months % 12;
  const ys = y > 0 ? `${y} an${y > 1 ? "s" : ""}` : "";
  const ms = m > 0 ? `${m} mois` : "";
  if (ys && ms) return `${ys} et ${ms}`;
  return ys || ms || "0 mois";
}
