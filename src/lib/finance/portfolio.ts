/**
 * Moteur de calcul du portefeuille — BRVM PILOT
 * =============================================
 *
 * MÉTHODE DE COÛT : Prix Moyen Pondéré (PMP), frais d'achat inclus.
 *
 *  - Achat  : coût de revient += quantité × prix unitaire + frais
 *             quantité détenue += quantité
 *             PMP = coût de revient / quantité détenue
 *  - Vente  : produit net = quantité × prix unitaire − frais
 *             coût des titres vendus = PMP × quantité vendue
 *             plus-value RÉALISÉE += produit net − coût des titres vendus
 *             coût de revient −= coût des titres vendus (le PMP ne change pas)
 *  - Valorisation (titres encore détenus) :
 *             valeur actuelle = quantité détenue × dernier cours connu
 *             plus-value LATENTE = valeur actuelle − coût de revient restant
 *
 * Les plus-values réalisées (titres vendus) et latentes (titres détenus)
 * ne sont JAMAIS additionnées sans être distinguées dans l'interface.
 * Les opérations sont traitées par ordre chronologique (date, puis ordre de saisie).
 * Une vente supérieure à la quantité détenue à sa date est refusée.
 */

export type TradeSide = "achat" | "vente";

export interface Trade {
  id: string;
  securityId: string;
  side: TradeSide;
  /** Date de l'opération au format AAAA-MM-JJ */
  date: string;
  quantity: number;
  unitPrice: number;
  fees: number;
  /** Horodatage de saisie, pour départager deux opérations du même jour */
  createdAt?: string;
}

export interface Position {
  securityId: string;
  quantity: number;
  /** Prix moyen pondéré par action, frais d'achat inclus */
  averageCost: number;
  /** Coût de revient des titres encore détenus */
  costBasis: number;
  /** Total des achats (montant + frais) */
  totalBought: number;
  /** Total des ventes, net de frais */
  totalSoldNet: number;
  totalFees: number;
  /** Plus/moins-value réalisée sur les ventes */
  realizedPnl: number;
}

export interface ValuedPosition extends Position {
  lastPrice: number | null;
  /** null si aucun cours n'est disponible */
  marketValue: number | null;
  unrealizedPnl: number | null;
  unrealizedPnlPct: number | null;
}

export interface PortfolioSummary {
  positions: ValuedPosition[];
  /** Coût d'acquisition des titres encore détenus */
  investedAmount: number;
  /** Somme des achats (montant + frais) depuis l'origine */
  totalBought: number;
  totalSoldNet: number;
  totalFees: number;
  /** Valeur actuelle des positions valorisables */
  marketValue: number;
  realizedPnl: number;
  unrealizedPnl: number;
  /** (réalisé + latent) / total des achats × 100 ; null si aucun achat */
  totalReturnPct: number | null;
  /** Nombre de titres différents encore détenus */
  openPositions: number;
  /** Positions détenues sans cours disponible (valorisation incomplète) */
  unpricedPositions: number;
}

export class PortfolioValidationError extends Error {
  constructor(
    message: string,
    public readonly tradeId?: string,
  ) {
    super(message);
    this.name = "PortfolioValidationError";
  }
}

const EPSILON = 1e-9;

/** Arrondi monétaire à 2 décimales (évite les artefacts de virgule flottante). */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function sortTrades<T extends Pick<Trade, "date" | "createdAt" | "id">>(trades: T[]): T[] {
  return [...trades].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    const ca = a.createdAt ?? "";
    const cb = b.createdAt ?? "";
    if (ca !== cb) return ca < cb ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

function assertValidTrade(t: Trade) {
  if (!Number.isInteger(t.quantity) || t.quantity <= 0) {
    throw new PortfolioValidationError("La quantité doit être un entier strictement positif.", t.id);
  }
  if (!(t.unitPrice > 0)) {
    throw new PortfolioValidationError("Le prix unitaire doit être strictement positif.", t.id);
  }
  if (!(t.fees >= 0)) {
    throw new PortfolioValidationError("Les frais ne peuvent pas être négatifs.", t.id);
  }
}

/** Calcule la position d'UN titre à partir de ses opérations. */
export function computePosition(securityId: string, trades: Trade[]): Position {
  let quantity = 0;
  let costBasis = 0;
  let totalBought = 0;
  let totalSoldNet = 0;
  let totalFees = 0;
  let realizedPnl = 0;

  for (const t of sortTrades(trades.filter((x) => x.securityId === securityId))) {
    assertValidTrade(t);
    totalFees += t.fees;

    if (t.side === "achat") {
      const cost = t.quantity * t.unitPrice + t.fees;
      quantity += t.quantity;
      costBasis += cost;
      totalBought += cost;
    } else {
      if (t.quantity > quantity + EPSILON) {
        throw new PortfolioValidationError(
          `Vente impossible le ${t.date.split("-").reverse().join("/")} : ${t.quantity} titre(s) vendu(s) pour ${quantity} détenu(s) à cette date.`,
          t.id,
        );
      }
      const averageCost = quantity > 0 ? costBasis / quantity : 0;
      const proceeds = t.quantity * t.unitPrice - t.fees;
      const costOfSold = averageCost * t.quantity;
      realizedPnl += proceeds - costOfSold;
      totalSoldNet += proceeds;
      quantity -= t.quantity;
      costBasis = quantity === 0 ? 0 : costBasis - costOfSold;
    }
  }

  return {
    securityId,
    quantity,
    averageCost: quantity > 0 ? round2(costBasis / quantity) : 0,
    costBasis: round2(costBasis),
    totalBought: round2(totalBought),
    totalSoldNet: round2(totalSoldNet),
    totalFees: round2(totalFees),
    realizedPnl: round2(realizedPnl),
  };
}

/** Valorise une position avec le dernier cours connu (null = cours indisponible). */
export function valuePosition(position: Position, lastPrice: number | null | undefined): ValuedPosition {
  const price = lastPrice != null && lastPrice > 0 ? lastPrice : null;
  if (position.quantity === 0) {
    return { ...position, lastPrice: price, marketValue: 0, unrealizedPnl: 0, unrealizedPnlPct: null };
  }
  if (price == null) {
    return { ...position, lastPrice: null, marketValue: null, unrealizedPnl: null, unrealizedPnlPct: null };
  }
  const marketValue = round2(position.quantity * price);
  const unrealizedPnl = round2(marketValue - position.costBasis);
  return {
    ...position,
    lastPrice: price,
    marketValue,
    unrealizedPnl,
    unrealizedPnlPct: position.costBasis > 0 ? round2((unrealizedPnl / position.costBasis) * 100) : null,
  };
}

/** Synthèse complète d'un portefeuille. */
export function summarizePortfolio(
  trades: Trade[],
  lastPrices: Record<string, number | null | undefined>,
): PortfolioSummary {
  const securityIds = Array.from(new Set(trades.map((t) => t.securityId)));
  const positions = securityIds.map((id) => valuePosition(computePosition(id, trades), lastPrices[id]));

  const open = positions.filter((p) => p.quantity > 0);
  const sum = (values: number[]) => round2(values.reduce((a, b) => a + b, 0));

  const totalBought = sum(positions.map((p) => p.totalBought));
  const realizedPnl = sum(positions.map((p) => p.realizedPnl));
  const unrealizedPnl = sum(open.map((p) => p.unrealizedPnl ?? 0));

  return {
    positions,
    investedAmount: sum(open.map((p) => p.costBasis)),
    totalBought,
    totalSoldNet: sum(positions.map((p) => p.totalSoldNet)),
    totalFees: sum(positions.map((p) => p.totalFees)),
    marketValue: sum(open.map((p) => p.marketValue ?? 0)),
    realizedPnl,
    unrealizedPnl,
    totalReturnPct: totalBought > 0 ? round2(((realizedPnl + unrealizedPnl) / totalBought) * 100) : null,
    openPositions: open.length,
    unpricedPositions: open.filter((p) => p.marketValue == null).length,
  };
}

/**
 * Vérifie qu'une nouvelle opération (ou une modification) reste cohérente :
 * aucune vente ne doit dépasser la quantité détenue à sa date.
 * Retourne un message d'erreur, ou null si tout est valide.
 */
export function validateTradeSequence(trades: Trade[]): string | null {
  const ids = Array.from(new Set(trades.map((t) => t.securityId)));
  try {
    ids.forEach((id) => computePosition(id, trades));
    return null;
  } catch (e) {
    if (e instanceof PortfolioValidationError) return e.message;
    throw e;
  }
}

/** Quantité détenue d'un titre à la clôture de la veille d'une date (ex : date de détachement). */
export function quantityHeldBefore(trades: Trade[], securityId: string, date: string): number {
  return sortTrades(trades)
    .filter((t) => t.securityId === securityId && t.date < date)
    .reduce((q, t) => q + (t.side === "achat" ? t.quantity : -t.quantity), 0);
}

/** Répartition (en %) d'un ensemble de valeurs par clé — pour les graphiques d'allocation. */
export function allocation<K extends string>(items: { key: K; value: number }[]) {
  const grouped = new Map<K, number>();
  for (const { key, value } of items) {
    if (value > 0) grouped.set(key, (grouped.get(key) ?? 0) + value);
  }
  const total = Array.from(grouped.values()).reduce((a, b) => a + b, 0);
  return Array.from(grouped.entries())
    .map(([key, value]) => ({ key, value: round2(value), pct: total > 0 ? round2((value / total) * 100) : 0 }))
    .sort((a, b) => b.value - a.value);
}

/**
 * Évolution de la valeur du portefeuille dans le temps, à partir des cours
 * historiques disponibles. Retourne, pour chaque date, la valeur de marché et
 * le coût de revient des titres détenus.
 */
export function portfolioTimeline(
  trades: Trade[],
  priceHistory: Record<string, { date: string; close: number }[]>,
  dates: string[],
): { date: string; marketValue: number; costBasis: number }[] {
  const sorted = sortTrades(trades);
  const ids = Array.from(new Set(sorted.map((t) => t.securityId)));
  const histories = new Map(
    ids.map((id) => [id, [...(priceHistory[id] ?? [])].sort((a, b) => (a.date < b.date ? -1 : 1))]),
  );

  return dates.map((date) => {
    const tradesUntil = sorted.filter((t) => t.date <= date);
    let marketValue = 0;
    let costBasis = 0;
    for (const id of ids) {
      const position = computePosition(id, tradesUntil);
      if (position.quantity === 0) continue;
      costBasis += position.costBasis;
      const history = histories.get(id) ?? [];
      let price: number | null = null;
      for (const p of history) {
        if (p.date <= date) price = p.close;
        else break;
      }
      marketValue += position.quantity * (price ?? position.averageCost);
    }
    return { date, marketValue: round2(marketValue), costBasis: round2(costBasis) };
  });
}
