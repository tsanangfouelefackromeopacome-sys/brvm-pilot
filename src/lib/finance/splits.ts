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
function between(splits: readonly SplitEvent[], from: string, to?: string | null) {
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

/* ------------------------------------------------------------------------------------------------
 * Conversion des transactions du portefeuille
 * Une transaction saisie avant un fractionnement reste enregistrée telle que sur l'avis d'opéré de
 * la SGI (28 Sonatel à 25 000 FCFA). Au calcul, elle compte en actions d'aujourd'hui : quantité ×
 * nouvelles/anciennes, prix unitaire × anciennes/nouvelles ; frais et montant total inchangés.
 * ---------------------------------------------------------------------------------------------- */

/** Fractionnement appliqué à des titres détenus : quantité juste avant et juste après l'opération. */
export interface AppliedSplit extends SplitEvent {
  quantityBefore: number;
  quantityAfter: number;
}

/** Évite les 279,99999 dus aux arrondis binaires (même précision que `sharesAsOf`). */
export function roundShares(quantity: number): number {
  return Math.round(quantity * 1e6) / 1e6;
}

/** Opérations valides, de la plus ancienne à la plus récente. */
export function sortedSplits(splits: readonly SplitEvent[]): SplitEvent[] {
  return splits.filter((s) => s.newShares > 0 && s.oldShares > 0).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/**
 * Nombre d'actions à `asOf` (toutes les opérations connues si absent) pour UNE action détenue à
 * `date` : 10 pour une action Sonatel achetée en 2025, 1 pour une action achetée le 26/10/2026 ou après.
 */
export function sharesRatioSince(splits: readonly SplitEvent[], date: string, asOf?: string | null): number {
  return between(splits, date, asOf).reduce((r, s) => (r * s.newShares) / s.oldShares, 1);
}

const shareFmt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 6 });
const shares = (n: number, singular: string, plural: string) => `${shareFmt.format(n)} ${Math.abs(n) < 2 ? singular : plural}`;

/** « fractionnement 10 pour 1 du 26/10/2026 » (« regroupement » quand le nombre d'actions diminue). */
export function splitOperationLabel(s: SplitEvent): string {
  return `${s.newShares < s.oldShares ? "regroupement" : "fractionnement"} ${s.newShares} pour ${s.oldShares} du ${s.date.split("-").reverse().join("/")}`;
}

/** « le fractionnement 10 pour 1 du 26/10/2017 et le regroupement 1 pour 2 du 10/01/2020 » */
export function splitOperationsLabel(splits: readonly SplitEvent[]): string {
  const labels = splits.map((s) => `le ${splitOperationLabel(s)}`);
  return labels.length > 1 ? `${labels.slice(0, -1).join(", ")} et ${labels[labels.length - 1]}` : (labels[0] ?? "");
}

export interface TradeSplitConversion {
  /** Quantité en actions d'aujourd'hui (280) */
  quantity: number;
  /** Prix unitaire équivalent par action d'aujourd'hui (2 500), frais non répartis */
  unitPrice: number;
  /** Actions d'aujourd'hui par action saisie (10) */
  ratio: number;
  /** Opérations survenues depuis la transaction, de la plus ancienne à la plus récente */
  splits: SplitEvent[];
  /** « 28 actions saisies = 280 actions depuis le fractionnement 10 pour 1 du 26/10/2026 » */
  note: string;
}

/**
 * Équivalent en actions d'aujourd'hui (ou de `asOf`) d'une transaction saisie avant un ou plusieurs
 * fractionnements ; null si aucune opération n'est survenue depuis sa date. La transaction elle-même
 * n'est pas modifiée.
 */
export function convertTradeForSplits(
  trade: { date: string; quantity: number; unitPrice: number },
  splits: readonly SplitEvent[],
  asOf?: string | null,
): TradeSplitConversion | null {
  const list = sortedSplits(between(splits, trade.date, asOf));
  const ratio = list.reduce((r, s) => (r * s.newShares) / s.oldShares, 1);
  if (!list.length || ratio === 1) return null;
  const quantity = roundShares(trade.quantity * ratio);
  return {
    quantity,
    unitPrice: Math.round((trade.unitPrice / ratio) * 10_000) / 10_000,
    ratio,
    splits: list,
    note: `${shares(trade.quantity, "action saisie", "actions saisies")} = ${shares(quantity, "action", "actions")} depuis ${splitOperationsLabel(list)}`,
  };
}

/** « 28 actions détenues avant le fractionnement 10 pour 1 du 26/10/2026 = 280 actions » */
export function heldSplitNote(a: AppliedSplit): string {
  return `${shares(a.quantityBefore, "action détenue", "actions détenues")} avant le ${splitOperationLabel(a)} = ${shares(a.quantityAfter, "action", "actions")}`;
}
