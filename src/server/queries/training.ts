import "server-only";
import { cache } from "react";
import { officialTariffFromRow, BROKER_TARIFF_COLUMNS, type BrokerTariffRow } from "@/lib/finance/sgi-grid";
import { summarizeTraining, type TrainingOrder, type TrainingSummary } from "@/lib/finance/training";
import { createClient } from "@/lib/supabase/server";
import { getStockSplits } from "./dividends";
import { SGI_TYPE_LABEL } from "./sgi-tariffs";

export interface TrainingPortfolio {
  id: string;
  name: string;
  startingCash: number;
  brokerActorId: string;
  createdAt: string;
}

/** Portefeuilles d'entraînement du membre (RLS : uniquement les siens). */
export const getTrainingPortfolios = cache(async (): Promise<TrainingPortfolio[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("training_portfolios").select("id, name, starting_cash, broker_actor_id, created_at").order("created_at");
  return (data ?? []).map((p) => ({ id: p.id, name: p.name, startingCash: Number(p.starting_cash), brokerActorId: p.broker_actor_id, createdAt: p.created_at }));
});

export interface TrainingSgiOption {
  id: string;
  name: string;
  country: string | null;
  /** Courtage à l'achat (%) et mention de la grille */
  buyPct: number;
  sellPct: number;
  marketFeesIncluded: boolean;
  sourceShort: string;
}

/** SGI en activité dont la grille tarifaire est enregistrée (seules utilisables à l'entraînement). */
export const getTrainingSgiOptions = cache(async (): Promise<TrainingSgiOption[]> => {
  const supabase = await createClient();
  const [{ data: actors }, { data: tariffs }] = await Promise.all([
    supabase.from("market_actors").select("id, name, country").eq("is_active", true).eq("type_label", SGI_TYPE_LABEL).order("name"),
    supabase.from("broker_tariffs").select(BROKER_TARIFF_COLUMNS),
  ]);
  const byActor = new Map((tariffs ?? []).map((t) => [t.market_actor_id, officialTariffFromRow(t as BrokerTariffRow)]));
  return (actors ?? []).flatMap((a) => {
    const t = byActor.get(a.id);
    if (!t) return [];
    return [{ id: a.id, name: a.name, country: a.country, buyPct: t.schedule.buyPct, sellPct: t.schedule.sellPct, marketFeesIncluded: Boolean(t.schedule.marketFeesIncluded), sourceShort: t.sourceShort ?? t.sourceLabel }];
  });
});

export interface OfficialPrice {
  securityId: string;
  symbol: string;
  name: string;
  price: number;
  suspended: boolean;
}

/**
 * Cours de clôture de la dernière séance publiée dans le Bulletin Officiel de la Cote : ceux
 * qu'utilise la base pour exécuter un ordre d'entraînement (jamais les cours provisoires ni fictifs).
 */
export const getOfficialPrices = cache(async (): Promise<{ sessionDate: string | null; prices: OfficialPrice[] }> => {
  const supabase = await createClient();
  const { data: sessions } = await supabase.from("market_sessions").select("session_date").not("boc_number", "is", null).order("session_date", { ascending: false }).limit(5);
  for (const s of sessions ?? []) {
    const { data } = await supabase
      .from("market_prices")
      .select("security_id, close, suspended, securities(symbol, companies(name))")
      .eq("price_date", s.session_date)
      .eq("is_demo", false);
    if (!data?.length) continue;
    const prices = data
      .filter((r) => Number(r.close) > 0)
      .map((r) => ({ securityId: r.security_id, symbol: r.securities?.symbol ?? "?", name: r.securities?.companies?.name ?? "", price: Number(r.close), suspended: Boolean(r.suspended) }))
      .sort((a, b) => a.symbol.localeCompare(b.symbol));
    return { sessionDate: s.session_date, prices };
  }
  return { sessionDate: null, prices: [] };
});

export interface TrainingOrderRow extends TrainingOrder {
  symbol: string;
  companyName: string;
}

export interface TrainingOverview {
  portfolio: TrainingPortfolio;
  broker: { name: string; schedule: ReturnType<typeof officialTariffFromRow>["schedule"]; sourceShort: string; sourceUrl: string | null } | null;
  orders: TrainingOrderRow[];
  summary: TrainingSummary;
  official: { sessionDate: string | null; prices: OfficialPrice[] };
  meta: Record<string, { symbol: string; name: string }>;
}

/** Un portefeuille d'entraînement, ses ordres et sa valeur au dernier cours officiel. */
export async function getTrainingOverview(id: string): Promise<TrainingOverview | null> {
  const portfolio = (await getTrainingPortfolios()).find((p) => p.id === id);
  if (!portfolio) return null;
  const supabase = await createClient();
  const [{ data: rows }, { data: actor }, { data: tariff }, official, splits] = await Promise.all([
    supabase
      .from("training_orders")
      .select("id, security_id, side, session_date, quantity, unit_price, fees, created_at, securities(symbol, companies(name))")
      .eq("portfolio_id", id)
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase.from("market_actors").select("name").eq("id", portfolio.brokerActorId).maybeSingle(),
    supabase.from("broker_tariffs").select(BROKER_TARIFF_COLUMNS).eq("market_actor_id", portfolio.brokerActorId).maybeSingle(),
    getOfficialPrices(),
    getStockSplits(),
  ]);
  const meta: Record<string, { symbol: string; name: string }> = {};
  const orders: TrainingOrderRow[] = (rows ?? []).map((o) => {
    const symbol = o.securities?.symbol ?? "?";
    const companyName = o.securities?.companies?.name ?? "";
    meta[o.security_id] = { symbol, name: companyName };
    return {
      id: o.id,
      securityId: o.security_id,
      side: o.side as TrainingOrder["side"],
      sessionDate: o.session_date,
      quantity: o.quantity,
      unitPrice: Number(o.unit_price),
      fees: Number(o.fees),
      createdAt: o.created_at,
      symbol,
      companyName,
    };
  });
  for (const p of official.prices) meta[p.securityId] ??= { symbol: p.symbol, name: p.name };
  const lastPrices = Object.fromEntries(official.prices.map((p) => [p.securityId, p.price]));
  const t = tariff ? officialTariffFromRow(tariff as BrokerTariffRow) : null;
  return {
    portfolio,
    broker: t ? { name: actor?.name ?? "SGI", schedule: t.schedule, sourceShort: t.sourceShort ?? t.sourceLabel, sourceUrl: t.sourceUrl } : null,
    orders,
    summary: summarizeTraining(portfolio.startingCash, orders, lastPrices, splits),
    official,
    meta,
  };
}
