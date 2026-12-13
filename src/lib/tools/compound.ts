/**
 * Intérêts composés et épargne régulière — BRVM PILOT
 *
 * Conventions (affichées dans l'interface) :
 *  - le taux saisi est un rendement ANNUEL effectif r ;
 *  - il est converti en taux mensuel équivalent i = (1 + r)^(1/12) − 1,
 *    de sorte qu'un capital placé un an croît exactement de r ;
 *  - les versements mensuels sont faits en FIN de mois.
 *
 * Valeur acquise après n mois : K0 (1 + i)^n + V × ((1 + i)^n − 1) / i   (V × n si i = 0)
 */

export function monthlyRate(annualRatePct: number): number {
  return Math.pow(1 + annualRatePct / 100, 1 / 12) - 1;
}

/** Valeur acquise après `months` mois (formule fermée). */
export function futureValue(initial: number, monthly: number, annualRatePct: number, months: number): number {
  const i = monthlyRate(annualRatePct);
  if (months <= 0) return initial;
  if (Math.abs(i) < 1e-12) return initial + monthly * months;
  const g = Math.pow(1 + i, months);
  return initial * g + (monthly * (g - 1)) / i;
}

export interface CompoundYearRow {
  year: number;
  /** Capital de départ + versements cumulés */
  contributed: number;
  /** Gains cumulés (valeur − sommes versées) */
  gains: number;
  value: number;
}

export interface CompoundResult {
  finalValue: number;
  contributed: number;
  gains: number;
  rows: CompoundYearRow[];
}

export function compoundSchedule(input: { initial: number; monthly: number; annualRatePct: number; years: number }): CompoundResult {
  const { initial, monthly, annualRatePct } = input;
  const years = Math.max(0, Math.floor(input.years));
  const rows: CompoundYearRow[] = [];
  for (let y = 1; y <= years; y++) {
    const value = futureValue(initial, monthly, annualRatePct, y * 12);
    const contributed = initial + monthly * 12 * y;
    rows.push({ year: y, contributed, gains: value - contributed, value });
  }
  const last = rows.at(-1);
  return {
    finalValue: last?.value ?? initial,
    contributed: last?.contributed ?? initial,
    gains: last?.gains ?? 0,
    rows,
  };
}

/** Nombre d'années pour doubler un capital au taux r (calcul exact, pas la règle de 72). */
export function doublingYears(annualRatePct: number): number | null {
  if (!(annualRatePct > 0)) return null;
  return Math.log(2) / Math.log(1 + annualRatePct / 100);
}
