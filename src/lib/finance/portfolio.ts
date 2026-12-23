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
 *
 * FRACTIONNEMENTS (et regroupements) publiés par la BRVM :
 *  une transaction saisie avant l'opération est en « anciennes actions ». Lorsque la date d'effet
 *  est franchie, la quantité détenue est multipliée par nouvelles/anciennes ; le coût de revient
 *  ne change pas (le PMP est donc divisé d'autant). C'est équivalent à convertir chaque transaction
 *  antérieure (quantité × nouvelles/anciennes, prix unitaire × anciennes/nouvelles, frais inchangés).
 *  Sonatel, 10 pour 1 le 26/10/2026 : 28 actions à 25 000 FCFA = 280 actions à 2 500 FCFA.
 *  Une vente est comparée à la quantité détenue en actions de sa date. Les transactions
 *  enregistrées ne sont jamais modifiées : la conversion se fait au calcul.
 */

import { roundShares, sharesRatioSince, sortedSplits, splitOperationsLabel, type AppliedSplit, type SplitEvent } from "./splits";

/** Fractionnements par titre (identifiant du titre → opérations), tels que `getStockSplits()` les renvoie. */
export type SplitsBySecurity = ReadonlyMap<string, readonly SplitEvent[]>;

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
  /**
   * Fractionnements survenus pendant la détention (quantité avant/après), du plus ancien au plus
   * récent : la quantité et le PMP sont exprimés en actions d'aujourd'hui. Vide le plus souvent.
   */
  splitAdjustments: AppliedSplit[];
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

const frDate = (iso: string) => iso.split("-").reverse().join("/");
const frQty = (q: number) => String(q).replace(".", ",");

/**
 * Calcule la position d'UN titre à partir de ses opérations.
 * `splits` : fractionnements du titre ; `asOf` : date à laquelle la quantité est exprimée
 * (toutes les opérations connues si absent). Les opérations postérieures à la dernière
 * transaction sont appliquées jusqu'à `asOf`.
 */
export function computePosition(securityId: string, trades: Trade[], splits: readonly SplitEvent[] = [], asOf?: string | null): Position {
  let quantity = 0;
  let costBasis = 0;
  let totalBought = 0;
  let totalSoldNet = 0;
  let totalFees = 0;
  let realizedPnl = 0;

  const pending = sortedSplits(splits);
  const splitAdjustments: AppliedSplit[] = [];
  let next = 0;
  /** Applique les opérations effectives au plus tard à `date` (toutes si null) : seule la quantité change. */
  const applySplitsUntil = (date: string | null | undefined) => {
    for (; next < pending.length && (date == null || pending[next].date <= date); next++) {
      const s = pending[next];
      if (quantity <= EPSILON) continue;
      const quantityBefore = quantity;
      quantity = roundShares((quantity * s.newShares) / s.oldShares);
      splitAdjustments.push({ date: s.date, newShares: s.newShares, oldShares: s.oldShares, quantityBefore, quantityAfter: quantity });
    }
  };

  for (const t of sortTrades(trades.filter((x) => x.securityId === securityId))) {
    assertValidTrade(t);
    // Une opération datée du jour du fractionnement ou après est en actions nouvelles
    applySplitsUntil(t.date);
    totalFees += t.fees;

    if (t.side === "achat") {
      const cost = t.quantity * t.unitPrice + t.fees;
      quantity += t.quantity;
      costBasis += cost;
      totalBought += cost;
    } else {
      if (t.quantity > quantity + EPSILON) {
        const afterSplits = splitAdjustments.length ? `, ${splitOperationsLabel(splitAdjustments)} compris` : "";
        throw new PortfolioValidationError(
          `Vente impossible le ${frDate(t.date)} : ${t.quantity} titre(s) vendu(s) pour ${frQty(quantity)} détenu(s) à cette date${afterSplits}.`,
          t.id,
        );
      }
      const averageCost = quantity > 0 ? costBasis / quantity : 0;
      const proceeds = t.quantity * t.unitPrice - t.fees;
      const costOfSold = averageCost * t.quantity;
      realizedPnl += proceeds - costOfSold;
      totalSoldNet += proceeds;
      quantity = roundShares(quantity - t.quantity);
      costBasis = quantity === 0 ? 0 : costBasis - costOfSold;
    }
  }
  applySplitsUntil(asOf);

  return {
    securityId,
    quantity,
    averageCost: quantity > 0 ? round2(costBasis / quantity) : 0,
    costBasis: round2(costBasis),
    totalBought: round2(totalBought),
    totalSoldNet: round2(totalSoldNet),
    totalFees: round2(totalFees),
    realizedPnl: round2(realizedPnl),
    splitAdjustments,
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

export interface PortfolioOptions {
  /** Fractionnements par titre : les transactions antérieures sont converties en actions d'aujourd'hui */
  splits?: SplitsBySecurity;
  /** Date d'évaluation (aujourd'hui) ; toutes les opérations connues si absente */
  asOf?: string | null;
  /**
   * Date du dernier cours de chaque titre. Un cours publié avant un fractionnement (le jour de
   * l'opération, avant la publication du Bulletin Officiel de la Cote) est ramené à l'action actuelle.
   */
  priceDates?: Record<string, string | null | undefined>;
}

/** Cours exprimé par action à `asOf` : un cours antérieur à un fractionnement est divisé d'autant. */
function priceAsOf(price: number | null | undefined, priceDate: string | null | undefined, splits: readonly SplitEvent[], asOf?: string | null) {
  if (price == null || !priceDate || !splits.length) return price;
  return price / sharesRatioSince(splits, priceDate, asOf);
}

/** Synthèse complète d'un portefeuille. */
export function summarizePortfolio(
  trades: Trade[],
  lastPrices: Record<string, number | null | undefined>,
  options: PortfolioOptions = {},
): PortfolioSummary {
  const { splits, asOf, priceDates } = options;
  const securityIds = Array.from(new Set(trades.map((t) => t.securityId)));
  const positions = securityIds.map((id) => {
    const list = splits?.get(id) ?? [];
    return valuePosition(computePosition(id, trades, list, asOf), priceAsOf(lastPrices[id], priceDates?.[id], list, asOf));
  });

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
 * aucune vente ne doit dépasser la quantité détenue à sa date (fractionnements compris :
 * 28 Sonatel achetées en 2025 permettent de vendre 280 actions après le 26/10/2026).
 * Retourne un message d'erreur, ou null si tout est valide.
 */
export function validateTradeSequence(trades: Trade[], splits?: SplitsBySecurity): string | null {
  const ids = Array.from(new Set(trades.map((t) => t.securityId)));
  try {
    ids.forEach((id) => computePosition(id, trades, splits?.get(id) ?? []));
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
 * le coût de revient des titres détenus. Les cours historiques sont ceux publiés
 * (non ajustés) : à chaque date, la quantité est exprimée en actions de cette date.
 */
export function portfolioTimeline(
  trades: Trade[],
  priceHistory: Record<string, { date: string; close: number }[]>,
  dates: string[],
  splits?: SplitsBySecurity,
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
      const list = splits?.get(id) ?? [];
      const position = computePosition(id, tradesUntil, list, date);
      if (position.quantity === 0) continue;
      costBasis += position.costBasis;
      const history = histories.get(id) ?? [];
      let price: number | null = null;
      let priceDate: string | null = null;
      for (const p of history) {
        if (p.date <= date) {
          price = p.close;
          priceDate = p.date;
        } else break;
      }
      marketValue += position.quantity * (priceAsOf(price, priceDate, list, date) ?? position.averageCost);
    }
    return { date, marketValue: round2(marketValue), costBasis: round2(costBasis) };
  });
}
