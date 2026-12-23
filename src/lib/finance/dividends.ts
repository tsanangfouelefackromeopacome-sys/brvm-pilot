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

export interface PerShareAmounts {
  /** Dividende brut par action (avant IRVM) */
  gross: number | null;
  /** Dividende net par action (après IRVM) — montant publié par la BRVM */
  net: number | null;
  /** Taux d'IRVM retenu (%) */
  rate: number | null;
  /** true si le brut ou le net est déduit de l'autre montant et du taux d'IRVM */
  derived: boolean;
}

/**
 * Montants par action d'une annonce : brut, net et taux d'IRVM, en déduisant le montant
 * manquant quand le taux est connu (net = brut × (1 − taux)). Rien n'est inventé sans taux.
 */
export function perShareAmounts(gross: number | null, net: number | null, ratePct: number | null): PerShareAmounts {
  const rate = ratePct != null && ratePct >= 0 && ratePct < 100 ? ratePct : null;
  const g = gross != null && gross > 0 ? gross : null;
  const n = net != null && net > 0 ? net : null;
  if (g !== null && n !== null) return { gross: g, net: n, rate: rate ?? round2(((g - n) / g) * 100), derived: false };
  if (g !== null && rate !== null) return { gross: g, net: Math.round(g * (1 - rate / 100) * 10000) / 10000, rate, derived: true };
  if (n !== null && rate !== null) return { gross: Math.round((n / (1 - rate / 100)) * 10000) / 10000, net: n, rate, derived: true };
  return { gross: g, net: n, rate, derived: false };
}

/** Revenu attendu d'une annonce pour un nombre d'actions : brut et net quand ils sont connus. */
export function expectedDividendIncome(shares: number, amounts: PerShareAmounts) {
  const safeShares = Math.max(0, Math.floor(shares));
  return {
    shares: safeShares,
    gross: amounts.gross !== null ? round2(safeShares * amounts.gross) : null,
    net: amounts.net !== null ? round2(safeShares * amounts.net) : null,
  };
}
