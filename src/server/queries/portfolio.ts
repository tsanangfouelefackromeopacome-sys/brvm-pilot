import "server-only";
import { createClient } from "@/lib/supabase/server";
import { summarizePortfolio, type PortfolioSummary, type Trade } from "@/lib/finance/portfolio";
import type { SplitEvent } from "@/lib/finance/splits";
import { todayISO } from "@/lib/format";
import { getStockSplits } from "./dividends";
import { getLatestQuotes } from "./market";

export interface SecurityMeta {
  symbol: string;
  name: string;
  sector: string;
  slug: string;
}

export interface TransactionRow {
  id: string;
  portfolioId: string;
  securityId: string;
  symbol: string;
  companyName: string;
  side: "achat" | "vente";
  date: string;
  quantity: number;
  unitPrice: number;
  fees: number;
  broker: string | null;
  notes: string | null;
  createdAt: string;
}

export async function getPortfolios() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("portfolios")
    .select("id, name, description, is_default, created_at")
    .order("is_default", { ascending: false })
    .order("created_at");
  return data ?? [];
}

/**
 * Charge les transactions de l'utilisateur (RLS : uniquement les siennes),
 * éventuellement filtrées sur un portefeuille, et calcule la synthèse.
 * Les transactions saisies avant un fractionnement publié par la BRVM sont converties
 * en actions d'aujourd'hui au calcul ; `transactions` reste tel qu'enregistré (avis d'opéré).
 */
export async function getPortfolioOverview(portfolioId?: string | null): Promise<{
  transactions: TransactionRow[];
  summary: PortfolioSummary;
  meta: Record<string, SecurityMeta>;
  lastPriceDate: string | null;
  hasDemoPrices: boolean;
  /** Fractionnements par titre (table stock_splits), pour l'historique et les mentions de conversion */
  splits: Map<string, SplitEvent[]>;
}> {
  const supabase = await createClient();
  let query = supabase
    .from("transactions")
    .select("id, portfolio_id, security_id, side, trade_date, quantity, unit_price, fees, broker, notes, created_at, securities(symbol, companies(name, sector, slug))")
    .order("trade_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(2000);
  if (portfolioId) query = query.eq("portfolio_id", portfolioId);
  const [{ data, error }, quotes, splits] = await Promise.all([query, getLatestQuotes(), getStockSplits()]);
  if (error) throw new Error("Impossible de charger les transactions.");

  const meta: Record<string, SecurityMeta> = {};
  const transactions: TransactionRow[] = (data ?? []).map((t) => {
    const sec = t.securities;
    meta[t.security_id] = {
      symbol: sec?.symbol ?? "?",
      name: sec?.companies?.name ?? "Société inconnue",
      sector: sec?.companies?.sector ?? "Non classé",
      slug: sec?.companies?.slug ?? "",
    };
    return {
      id: t.id,
      portfolioId: t.portfolio_id,
      securityId: t.security_id,
      symbol: sec?.symbol ?? "?",
      companyName: sec?.companies?.name ?? "Société inconnue",
      side: t.side as "achat" | "vente",
      date: t.trade_date,
      quantity: t.quantity,
      unitPrice: t.unit_price,
      fees: t.fees,
      broker: t.broker,
      notes: t.notes,
      createdAt: t.created_at,
    };
  });

  const trades: Trade[] = transactions.map((t) => ({
    id: t.id,
    securityId: t.securityId,
    side: t.side,
    date: t.date,
    quantity: t.quantity,
    unitPrice: t.unitPrice,
    fees: t.fees,
    createdAt: t.createdAt,
  }));

  const relevant = quotes.filter((q) => meta[q.securityId]);
  const lastPrices = Object.fromEntries(relevant.map((q) => [q.securityId, q.close]));
  const priceDates = Object.fromEntries(relevant.map((q) => [q.securityId, q.priceDate]));
  const summary = summarizePortfolio(trades, lastPrices, { splits, asOf: todayISO(), priceDates });
  const lastPriceDate = relevant.reduce<string | null>(
    (acc, q) => (q.priceDate && (!acc || q.priceDate > acc) ? q.priceDate : acc),
    null,
  );

  return { transactions, summary, meta, lastPriceDate, hasDemoPrices: relevant.some((q) => q.isDemo), splits };
}

export function toTrades(rows: TransactionRow[]): Trade[] {
  return rows.map((t) => ({
    id: t.id,
    securityId: t.securityId,
    side: t.side,
    date: t.date,
    quantity: t.quantity,
    unitPrice: t.unitPrice,
    fees: t.fees,
    createdAt: t.createdAt,
  }));
}

export async function getDividendPayments() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("dividend_payments")
    .select("*, securities(symbol, companies(name))")
    .order("payment_date", { ascending: false })
    .limit(500);
  return data ?? [];
}
