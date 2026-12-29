/**
 * Portefeuille d'entraînement (argent fictif)
 * ===========================================
 * Les ordres sont exécutés par la base (place_training_order) au cours de clôture officiel de la
 * dernière séance, avec les frais de la grille de la SGI choisie. Ce module calcule ce qui
 * s'affiche : liquidités restantes, valeur totale, résultat depuis le départ, et l'estimation
 * d'un ordre avant son envoi (même formule de frais que la base : computeFees).
 */
import { adjustTradesForSplits, type SplitEvent } from "./splits";
import { computeFees, type FeeEstimate, type FeeSchedule } from "./fees";
import { round2, summarizePortfolio, type PortfolioSummary, type Trade } from "./portfolio";

export const TRAINING_LIMITS = {
  maxPortfolios: 3,
  minCash: 50_000,
  maxCash: 50_000_000,
  defaultCash: 1_000_000,
  cashPresets: [500_000, 1_000_000, 5_000_000],
  maxQuantity: 10_000_000,
} as const;

export interface TrainingOrder {
  id: string;
  securityId: string;
  side: "achat" | "vente";
  sessionDate: string;
  quantity: number;
  unitPrice: number;
  fees: number;
  createdAt: string;
}

/** Liquidités fictives restantes : capital de départ − achats (frais compris) + ventes (frais déduits). */
export function trainingCash(startingCash: number, orders: Pick<TrainingOrder, "side" | "quantity" | "unitPrice" | "fees">[]): number {
  const spent = orders.reduce((s, o) => s + (o.side === "achat" ? o.quantity * o.unitPrice + o.fees : -(o.quantity * o.unitPrice - o.fees)), 0);
  return round2(startingCash - spent);
}

export function trainingTrades(orders: TrainingOrder[]): Trade[] {
  return orders.map((o) => ({ id: o.id, securityId: o.securityId, side: o.side, date: o.sessionDate, quantity: o.quantity, unitPrice: o.unitPrice, fees: o.fees, createdAt: o.createdAt }));
}

export interface TrainingSummary {
  portfolio: PortfolioSummary;
  cash: number;
  /** Titres au dernier cours + liquidités */
  totalValue: number;
  /** Valeur totale − capital de départ */
  result: number;
  resultPct: number;
  feesPaid: number;
}

export function summarizeTraining(
  startingCash: number,
  orders: TrainingOrder[],
  lastPrices: Record<string, number | null | undefined>,
  splits: Map<string, SplitEvent[]>,
): TrainingSummary {
  const portfolio = summarizePortfolio(adjustTradesForSplits(trainingTrades(orders), splits), lastPrices);
  const cash = trainingCash(startingCash, orders);
  const holdings = portfolio.positions.filter((p) => p.quantity > 0).reduce((s, p) => s + (p.marketValue ?? p.costBasis), 0);
  const totalValue = round2(holdings + cash);
  const result = round2(totalValue - startingCash);
  return {
    portfolio,
    cash,
    totalValue,
    result,
    resultPct: startingCash > 0 ? Math.round((result / startingCash) * 10_000) / 100 : 0,
    feesPaid: round2(orders.reduce((s, o) => s + o.fees, 0)),
  };
}

export interface OrderEstimate {
  gross: number;
  fees: FeeEstimate | null;
  /** Montant débité (achat) ou crédité (vente) */
  net: number;
  cashAfter: number;
  /** Raison pour laquelle l'ordre serait refusé */
  problem: string | null;
}

const fcfa = (n: number) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Math.round(n))} FCFA`;

/** Estimation affichée avant l'envoi d'un ordre ; la base refait le calcul et fait foi. */
export function estimateOrder(input: {
  side: "achat" | "vente";
  quantity: number;
  price: number | null;
  schedule: FeeSchedule | null;
  cash: number;
  held: number;
}): OrderEstimate | null {
  const { side, quantity, price, schedule, cash, held } = input;
  if (!price || price <= 0 || !Number.isInteger(quantity) || quantity < 1 || !schedule) return null;
  const gross = round2(quantity * price);
  const fees = computeFees(side, gross, schedule);
  const feeTotal = fees?.total ?? 0;
  const net = round2(side === "achat" ? gross + feeTotal : gross - feeTotal);
  const cashAfter = round2(side === "achat" ? cash - net : cash + net);
  let problem: string | null = null;
  if (quantity > TRAINING_LIMITS.maxQuantity) problem = "Quantité trop élevée.";
  else if (side === "achat" && net > cash) problem = `Liquidités fictives insuffisantes : il reste ${fcfa(cash)}.`;
  else if (side === "vente" && quantity > held) problem = held > 0 ? `Vous ne détenez que ${held} action(s) de ce titre.` : "Vous ne détenez pas ce titre dans ce portefeuille.";
  else if (cashAfter < 0) problem = "Les frais de cette vente dépassent vos liquidités fictives.";
  return { gross, fees, net, cashAfter, problem };
}
