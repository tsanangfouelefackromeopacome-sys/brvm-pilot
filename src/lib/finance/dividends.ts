/**
 * Calculs liés aux dividendes — BRVM PILOT
 *
 * Rendement = dividende annuel / prix de référence × 100
 *
 * Trois notions distinctes, jamais confondues dans l'interface :
 *  - rendement HISTORIQUE : dernier dividende versé / cours de référence
 *  - rendement ESTIMÉ     : dividende hypothétique / cours de référence (projection, non garantie)
 *  - rendement PERÇU      : dividendes réellement encaissés (nets) / coût de revient
 */
import { round2 } from "./portfolio";

export function dividendYield(annualDividend: number, referencePrice: number): number | null {
  if (!(referencePrice > 0) || !(annualDividend >= 0)) return null;
  return round2((annualDividend / referencePrice) * 100);
}

/** Rendement sur prix de revient (dividende par action / PMP). */
export function yieldOnCost(dividendPerShare: number, averageCost: number): number | null {
  return dividendYield(dividendPerShare, averageCost);
}

/** Rendement réellement perçu : dividendes nets encaissés / coût de revient investi. */
export function receivedYield(netDividendsReceived: number, costBasis: number): number | null {
  if (!(costBasis > 0) || !(netDividendsReceived >= 0)) return null;
  return round2((netDividendsReceived / costBasis) * 100);
}

export interface DividendIncomeEstimate {
  shares: number;
  dividendPerShare: number;
  gross: number;
  /** Retenue estimée (taux indicatif saisi par l'utilisateur), null si non renseignée */
  estimatedTax: number | null;
  estimatedNet: number | null;
}

/**
 * Estimation du revenu de dividende. Le taux de retenue à la source dépend
 * notamment du pays de l'émetteur : il n'est appliqué que s'il est fourni.
 */
export function estimateDividendIncome(
  shares: number,
  dividendPerShare: number,
  withholdingRatePct?: number | null,
): DividendIncomeEstimate {
  const safeShares = Math.max(0, Math.floor(shares));
  const gross = round2(safeShares * Math.max(0, dividendPerShare));
  if (withholdingRatePct == null || !(withholdingRatePct >= 0) || withholdingRatePct > 100) {
    return { shares: safeShares, dividendPerShare, gross, estimatedTax: null, estimatedNet: null };
  }
  const estimatedTax = round2((gross * withholdingRatePct) / 100);
  return {
    shares: safeShares,
    dividendPerShare,
    gross,
    estimatedTax,
    estimatedNet: round2(gross - estimatedTax),
  };
}

/** Vérifie la cohérence d'une saisie de dividende perçu (brut, retenue, net). */
export function checkReceivedDividend(gross: number, tax: number, net: number): string | null {
  if (gross < 0 || tax < 0 || net < 0) return "Les montants ne peuvent pas être négatifs.";
  if (tax > gross) return "La retenue ne peut pas dépasser le montant brut.";
  if (net > gross) return "Le montant net ne peut pas dépasser le montant brut.";
  if (Math.abs(gross - tax - net) > 1) {
    return "Le montant net doit être égal au montant brut moins la retenue (à 1 FCFA près).";
  }
  return null;
}
