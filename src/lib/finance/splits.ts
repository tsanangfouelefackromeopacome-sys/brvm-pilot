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

/** Opération d'un membre, telle que lue en base (`transactions`), pour retrouver les détenteurs d'un titre. */
export interface HolderTrade extends Pick<Trade, "securityId" | "date" | "quantity"> {
  userId: string;
  side: string;
}

/**
 * Membres qui détiennent aujourd'hui au moins une action de l'un des titres, position tenue titre
 * par titre. Chaque opération saisie avant un fractionnement est convertie en actions actuelles :
 * 28 Sonatel achetées en 2025, 10 pour 1 le 26/10/2026, puis 100 vendues en novembre 2026 = 180
 * actions détenues (et non 28 − 100 = −72). Les opérations enregistrées ne sont pas modifiées.
 */
export function currentHolders(trades: HolderTrade[], splitsBySecurity: ReadonlyMap<string, SplitEvent[]>): Set<string> {
  const held = new Map<string, number>();
  for (const t of trades) {
    const ratio = between(splitsBySecurity.get(t.securityId) ?? [], t.date).reduce((r, s) => (r * s.newShares) / s.oldShares, 1);
    const key = `${t.userId}\u0000${t.securityId}`;
    held.set(key, (held.get(key) ?? 0) + (t.side === "achat" ? 1 : -1) * Number(t.quantity) * ratio);
  }
  const users = new Set<string>();
  for (const [key, q] of held) if (Math.round(q * 1e6) / 1e6 > 0) users.add(key.slice(0, key.indexOf("\u0000")));
  return users;
}
