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

const todayIso = () => new Date().toISOString().slice(0, 10);

/**
 * Opérations exprimées en actions d'aujourd'hui (ou de `asOf`) : pour chaque fractionnement survenu
 * après l'opération, quantité × N/M et prix ÷ N/M. Le montant payé (donc le coût de revient) ne
 * change pas : 28 actions Sonatel achetées 17 400 FCFA en 2025 = 280 actions à 1 740 FCFA.
 * Les opérations saisies ne sont jamais modifiées en base : la conversion se fait au calcul.
 */
export function adjustTradesForSplits<T extends Trade>(trades: T[], splitsBySecurity: Map<string, SplitEvent[]>, asOf: string = todayIso()): T[] {
  return trades.map((t) => {
    const list = splitsBySecurity.get(t.securityId);
    if (!list?.length) return t;
    const ratio = between(list, t.date, asOf).reduce((r, s) => (r * s.newShares) / s.oldShares, 1);
    if (ratio === 1) return t;
    let quantity = Math.round(t.quantity * ratio * 1e6) / 1e6;
    // Parité non entière (rare) : les rompus sont indemnisés en espèces par la SGI
    if (!Number.isInteger(quantity)) quantity = Math.floor(quantity);
    if (quantity < 1) return t;
    return { ...t, quantity, unitPrice: (t.quantity * t.unitPrice) / quantity };
  });
}

/** Cours historiques ramenés en actions d'aujourd'hui (cours antérieurs au fractionnement ÷ N/M). */
export function adjustPricesForSplits<P extends { date: string; close: number }>(history: P[], splits: SplitEvent[], asOf: string = todayIso()): P[] {
  if (!splits.length) return history;
  return history.map((p) => {
    const factor = between(splits, p.date, asOf).reduce((f, s) => (f * s.oldShares) / s.newShares, 1);
    return factor === 1 ? p : { ...p, close: p.close * factor };
  });
}

/** Titres dont au moins une opération a été convertie, avec le libellé des fractionnements. */
export function splitAdjustedSecurities(trades: Trade[], splitsBySecurity: Map<string, SplitEvent[]>, asOf: string = todayIso()) {
  const out = new Map<string, string>();
  for (const t of trades) {
    if (out.has(t.securityId)) continue;
    const list = (splitsBySecurity.get(t.securityId) ?? []).filter((s) => s.date <= asOf);
    const label = splitsLabelSince(list, t.date);
    if (label) out.set(t.securityId, label);
  }
  return out;
}
