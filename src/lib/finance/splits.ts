/**
 * Fractionnements (et regroupements) d'actions
 * ============================================
 * Un fractionnement « N actions nouvelles pour M anciennes » multiplie le nombre d'actions par N/M
 * et divise d'autant le cours et le dividende par action. Pour comparer un dividende versé avant
 * l'opération au cours d'aujourd'hui, on l'exprime « par action actuelle » :
 *   Sonatel, 10 pour 1 le 26/10/2026 : 1 740 FCFA versés en mai 2026 = 174 FCFA par action actuelle.
 * Le montant officiel publié n'est jamais modifié en base : l'ajustement se fait au calcul.
 */

import type { Trade } from "./portfolio";

export interface SplitEvent {
  /** Date d'effet (AAAA-MM-JJ) */
  date: string;
  newShares: number;
  oldShares: number;
}

/** Opérations postérieures à `from` (exclu) et au plus tard à `to` (inclus, aujourd'hui si absent). */
function between(splits: SplitEvent[], from: string, to?: string | null) {
  return splits.filter((s) => s.date > from && (!to || s.date <= to) && s.newShares > 0 && s.oldShares > 0);
}

/**
 * Coefficient à appliquer à un montant par action fixé à `date` (date de détachement, à défaut de
 * paiement) pour l'exprimer en actions d'aujourd'hui. 1 s'il n'y a eu aucune opération depuis.
 */
export function perShareFactorSince(splits: SplitEvent[], date: string | null): number {
  if (!date) return 1;
  return between(splits, date).reduce((f, s) => (f * s.oldShares) / s.newShares, 1);
}

/** Libellé court des opérations survenues depuis `date` : « 10 pour 1 le 26/10/2026 ». */
export function splitsLabelSince(splits: SplitEvent[], date: string | null): string | null {
  if (!date) return null;
  const list = between(splits, date).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!list.length) return null;
  return list.map((s) => `${s.newShares} pour ${s.oldShares} le ${s.date.split("-").reverse().join("/")}`).join(", puis ");
}

/**
 * Nombre d'actions d'un titre exprimé à la date `asOf` (aujourd'hui si absent) : chaque opération
 * saisie avant un fractionnement est convertie (28 actions achetées en 2025 = 280 actions Sonatel
 * après le 26/10/2026). Avec `before`, seules les opérations antérieures à cette date comptent
 * (actions détenues la veille du détachement).
 */
export function sharesAsOf(trades: Trade[], securityId: string, splits: SplitEvent[], asOf?: string | null, before?: string): number {
  let total = 0;
  for (const t of trades) {
    if (t.securityId !== securityId || (before && t.date >= before)) continue;
    const ratio = between(splits, t.date, asOf).reduce((r, s) => (r * s.newShares) / s.oldShares, 1);
    total += (t.side === "achat" ? 1 : -1) * t.quantity * ratio;
  }
  // Les conversions tombent juste en pratique ; on évite les 279,99999 dus aux arrondis binaires
  return Math.round(total * 1e6) / 1e6;
}
