/**
 * « Si j'avais investi… » : ce qu'aurait donné un achat passé, sur l'historique officiel.
 *
 * Achat        : au cours de clôture de la première séance à la date choisie ou après (cotation
 *                non suspendue), en nombre entier d'actions : n = ⌊montant ÷ (cours × (1 + frais))⌋.
 * Fractionnement : le nombre d'actions est multiplié par N/M à chaque opération postérieure à l'achat.
 * Dividendes   : dividende net par action × actions détenues à la veille du détachement, pour
 *                chaque dividende détaché après le jour de l'achat (date de détachement > date
 *                d'achat). Payé à la date de calcul : perçu ; détaché mais pas encore payé : à recevoir.
 *                Un dividende dont le montant net ou la date de détachement est inconnu est écarté
 *                et signalé (rien n'est estimé).
 * Valeur       : actions détenues × dernier cours de clôture, moins les frais de vente si indiqués.
 * Gain         : valeur + dividendes perçus − coût d'achat (frais compris). Impôt sur la
 *                plus-value non compté (il dépend du pays de l'investisseur).
 * Annualisé    : seulement si la durée atteint un an : (1 + gain ÷ coût)^(365 ÷ jours) − 1.
 */
import { perShareAmounts } from "@/lib/finance/dividends";
import {
  perShareFactorSince,
  splitsLabelSince,
  type SplitEvent,
} from "@/lib/finance/splits";

export interface BacktestPrice {
  date: string;
  /** Cours de clôture officiel du jour (non corrigé des fractionnements) */
  close: number;
  volume: number;
  suspended: boolean;
}

export interface BacktestDividend {
  fiscalYear: number;
  exDate: string | null;
  paymentDate: string | null;
  gross: number | null;
  net: number | null;
  ratePct: number | null;
}

export interface BacktestInput {
  amount: number;
  date: string;
  buyFeesPct: number;
  sellFeesPct: number;
  history: BacktestPrice[];
  splits: SplitEvent[];
  dividends: BacktestDividend[];
}

export interface BacktestDividendLine {
  fiscalYear: number;
  exDate: string;
  paymentDate: string | null;
  netPerShare: number;
  shares: number;
  amount: number;
}

export interface BacktestResult {
  buyDate: string;
  buyPrice: number;
  /** Aucun titre échangé ce jour-là : l'achat n'aurait peut-être pas été exécuté à ce cours */
  buyDayNoTrade: boolean;
  sharesBought: number;
  grossCost: number;
  buyFees: number;
  cost: number;
  leftover: number;
  sharesNow: number;
  splitsLabel: string | null;
  lastDate: string;
  lastPrice: number;
  value: number;
  saleFees: number;
  netValue: number;
  received: BacktestDividendLine[];
  receivedTotal: number;
  pending: BacktestDividendLine[];
  excluded: { fiscalYear: number; reason: string }[];
  gain: number;
  returnPct: number;
  /** Variation du cours seul entre l'achat et le dernier cours, en actions d'aujourd'hui */
  priceChangePct: number;
  days: number;
  annualizedPct: number | null;
}

export type BacktestOutcome =
  | { ok: true; result: BacktestResult }
  | { ok: false; error: string };

const round2 = (n: number) => Math.round(n * 100) / 100;
const dayCount = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );
const fmt = (n: number) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(n);

export function backtest(input: BacktestInput): BacktestOutcome {
  const { amount, date, buyFeesPct, sellFeesPct, history, splits, dividends } =
    input;
  if (!(amount > 0))
    return { ok: false, error: "Indiquez un montant positif." };
  for (const [v, label] of [
    [buyFeesPct, "Les frais d'achat"],
    [sellFeesPct, "Les frais de vente"],
  ] as const) {
    if (!(v >= 0) || v >= 20)
      return {
        ok: false,
        error: `${label} doivent être compris entre 0 et 20 %.`,
      };
  }
  const prices = history.filter((p) => p.close > 0);
  if (!prices.length)
    return { ok: false, error: "Aucun cours enregistré pour cette action." };
  if (date < prices[0].date)
    return {
      ok: false,
      error: `L'historique enregistré commence le ${prices[0].date.split("-").reverse().join("/")}.`,
    };
  const buy = prices.find((p) => p.date >= date && !p.suspended);
  const last = prices[prices.length - 1];
  if (!buy || buy.date >= last.date)
    return {
      ok: false,
      error: "Choisissez une date antérieure à la dernière séance.",
    };

  const unitCost = buy.close * (1 + buyFeesPct / 100);
  const sharesBought = Math.floor(amount / unitCost + 1e-9);
  if (sharesBought < 1)
    return {
      ok: false,
      error: `Montant insuffisant : une action coûtait ${fmt(Math.ceil(unitCost))} FCFA ce jour-là, frais compris.`,
    };
  const grossCost = round2(sharesBought * buy.close);
  const buyFees = round2((grossCost * buyFeesPct) / 100);
  const cost = round2(grossCost + buyFees);
  // Nombre d'actions détenues à une date donnée (fractionnements entre l'achat et cette date)
  const sharesAt = (on: string) =>
    Math.round(
      (sharesBought /
        perShareFactorSince(
          splits.filter((s) => s.date <= on),
          buy.date,
        )) *
        1e6,
    ) / 1e6;
  const sharesNow = sharesAt(last.date);

  const received: BacktestDividendLine[] = [];
  const pending: BacktestDividendLine[] = [];
  const excluded: { fiscalYear: number; reason: string }[] = [];
  for (const d of [...dividends].sort((a, b) =>
    (a.exDate ?? a.paymentDate ?? "").localeCompare(
      b.exDate ?? b.paymentDate ?? "",
    ),
  )) {
    if (!d.exDate) {
      if (
        d.paymentDate &&
        d.paymentDate > buy.date &&
        d.paymentDate <= last.date
      )
        excluded.push({
          fiscalYear: d.fiscalYear,
          reason: "date de détachement inconnue",
        });
      continue;
    }
    if (d.exDate <= buy.date || d.exDate > last.date) continue;
    const net = perShareAmounts(d.gross, d.net, d.ratePct).net;
    if (net === null) {
      excluded.push({
        fiscalYear: d.fiscalYear,
        reason: "montant net non publié",
      });
      continue;
    }
    // Actions détenues à la veille du détachement : un fractionnement du jour même ne compte pas
    const shares = Math.floor(sharesAt(prevDay(d.exDate)));
    const line = {
      fiscalYear: d.fiscalYear,
      exDate: d.exDate,
      paymentDate: d.paymentDate,
      netPerShare: net,
      shares,
      amount: round2(shares * net),
    };
    if (d.paymentDate && d.paymentDate <= last.date) received.push(line);
    else pending.push(line);
  }
  const receivedTotal = round2(received.reduce((sum, l) => sum + l.amount, 0));
  const value = round2(sharesNow * last.close);
  const saleFees = round2((value * sellFeesPct) / 100);
  const netValue = round2(value - saleFees);
  const gain = round2(netValue + receivedTotal - cost);
  const returnPct = round2((gain / cost) * 100);
  const days = dayCount(buy.date, last.date);
  const annualizedPct =
    days >= 365
      ? round2((Math.pow(1 + gain / cost, 365 / days) - 1) * 100)
      : null;
  // Cours d'achat ramené à l'action d'aujourd'hui (÷ 10 après un fractionnement 10 pour 1)
  const factor = perShareFactorSince(
    splits.filter((s) => s.date <= last.date),
    buy.date,
  );
  const priceChangePct = round2((last.close / (buy.close * factor) - 1) * 100);

  return {
    ok: true,
    result: {
      buyDate: buy.date,
      buyPrice: buy.close,
      buyDayNoTrade: !(buy.volume > 0),
      sharesBought,
      grossCost,
      buyFees,
      cost,
      leftover: round2(amount - cost),
      sharesNow,
      splitsLabel: splitsLabelSince(
        splits.filter((s) => s.date <= last.date),
        buy.date,
      ),
      lastDate: last.date,
      lastPrice: last.close,
      value,
      saleFees,
      netValue,
      received,
      receivedTotal,
      pending,
      excluded,
      gain,
      returnPct,
      priceChangePct,
      days,
      annualizedPct,
    },
  };
}

function prevDay(iso: string) {
  return new Date(Date.parse(`${iso}T00:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 10);
}
