import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { isProvisionalSource } from "@/lib/market/session-source";
import type { DataSourceStatus, IndexSnapshot, MarketSession, PricePoint, Quote } from "@/lib/market/types";

/** Dernières cotations connues (vue latest_quotes) */
export const getLatestQuotes = cache(async (): Promise<Quote[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("latest_quotes").select("*").order("symbol");
  if (error) throw new Error("Impossible de charger les cotations.");
  return (data ?? []).map((r) => ({
    securityId: r.security_id!,
    symbol: r.symbol!,
    companyId: r.company_id!,
    companyName: r.company_name!,
    companySlug: r.company_slug!,
    sector: r.sector!,
    country: r.country!,
    referenceVerified: Boolean(r.reference_verified),
    priceDate: r.price_date,
    close: r.close,
    previousClose: r.previous_close,
    changePct: r.change_pct,
    volume: r.volume,
    tradedValue: r.traded_value,
    ytdChangePct: r.ytd_change_pct,
    per: r.per,
    netYield: r.net_yield,
    lastDividendNet: r.last_dividend_net,
    lastDividendDate: r.last_dividend_date,
    suspended: Boolean(r.suspended),
    isDemo: Boolean(r.is_demo),
  }));
});

/** Indices avec dernière valeur et variation (officielle si publiée, sinon calculée) */
export const getIndices = cache(async (): Promise<IndexSnapshot[]> => {
  const supabase = await createClient();
  const { data: indices } = await supabase.from("market_indices").select("*").order("position").order("name");
  if (!indices?.length) return [];
  const { data: values } = await supabase
    .from("market_index_values")
    .select("index_id, value_date, value, change_pct, ytd_change_pct, is_demo")
    .order("value_date", { ascending: false })
    .limit(indices.length * 3 + 10);

  return indices.map((idx) => {
    const v = (values ?? []).filter((x) => x.index_id === idx.id);
    const last = v[0];
    const prev = v[1];
    const computed = last && prev && prev.value ? Math.round(((last.value - prev.value) / prev.value) * 10000) / 100 : null;
    return {
      id: idx.id,
      code: idx.code,
      name: idx.name,
      description: idx.description,
      value: last?.value ?? null,
      previousValue: prev?.value ?? null,
      changePct: last?.change_pct ?? computed,
      ytdChangePct: last?.ytd_change_pct ?? null,
      valueDate: last?.value_date ?? null,
      position: idx.position,
      isDemo: Boolean(last?.is_demo),
    };
  });
});

/** Dernière séance importée depuis le Bulletin Officiel de la Cote (null tant qu'aucun BOC n'est importé) */
export const getLatestMarketSession = cache(async (): Promise<MarketSession | null> => {
  const supabase = await createClient();
  const { data: s } = await supabase.from("market_sessions").select("*").order("session_date", { ascending: false }).limit(1).maybeSingle();
  if (!s) return null;
  return {
    sessionDate: s.session_date,
    bocNumber: s.boc_number,
    sourceUrl: s.source_url,
    provisional: isProvisionalSource(s.source_url),
    capitalisation: s.capitalisation,
    capitalisationChangePct: s.capitalisation_change_pct,
    volume: s.volume,
    tradedValue: s.traded_value,
    tradedCount: s.traded_count,
    upCount: s.up_count,
    downCount: s.down_count,
    flatCount: s.flat_count,
    marketPer: s.market_per,
    marketNetYield: s.market_net_yield,
    listedCount: s.listed_count,
  };
});

/**
 * Série d'un indice par son code (ex. BRVM_COMPOSITE) depuis une date, par ordre chronologique.
 * `demo` choisit les valeurs de démonstration ou les valeurs officielles, jamais un mélange des deux.
 * Lecture par pages de 1 000 lignes (limite de l'API).
 */
export async function getIndexSeries(code: string, from: string, demo = false): Promise<{ date: string; value: number }[]> {
  const supabase = await createClient();
  const { data: index } = await supabase.from("market_indices").select("id").eq("code", code).maybeSingle();
  if (!index) return [];
  const out: { date: string; value: number }[] = [];
  for (let page = 0; page < 5; page++) {
    const { data } = await supabase
      .from("market_index_values")
      .select("value_date, value")
      .eq("index_id", index.id)
      .eq("is_demo", demo)
      .gte("value_date", from)
      .order("value_date")
      .range(page * 1000, page * 1000 + 999);
    out.push(...(data ?? []).map((d) => ({ date: d.value_date, value: Number(d.value) })));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function getIndexHistory(indexId: string, days = 120) {
  const supabase = await createClient();
  const from = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const { data } = await supabase
    .from("market_index_values")
    .select("value_date, value")
    .eq("index_id", indexId)
    .gte("value_date", from)
    .order("value_date");
  return (data ?? []).map((d) => ({ date: d.value_date, value: d.value }));
}

/**
 * Source de données de marché active et date de dernière actualisation.
 * Passe par une fonction publique qui n'expose ni message d'erreur ni configuration
 * (la table data_sources est réservée aux administrateurs).
 */
export const getMarketSourceStatus = cache(async (): Promise<DataSourceStatus | null> => {
  const supabase = await createClient();
  const env = process.env.MARKET_DATA_PROVIDER;
  const provider = env === "boc" ? "boc_brvm" : env === "brvm_officiel" ? "brvm_officiel" : "demo_marche";
  const { data } = await supabase.rpc("market_source_status", { p_code: provider });
  const row = data?.[0];
  if (!row) return null;
  return {
    code: row.code,
    name: row.name,
    provider: row.provider,
    isDemo: row.is_demo,
    status: row.status as DataSourceStatus["status"],
    lastSyncAt: row.last_sync_at,
  };
});

export async function getPriceHistory(securityId: string, days = 180): Promise<PricePoint[]> {
  const supabase = await createClient();
  const from = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const { data } = await supabase
    .from("market_prices")
    .select("price_date, open, high, low, close, volume, change_pct")
    .eq("security_id", securityId)
    .gte("price_date", from)
    .order("price_date");
  return (data ?? []).map((p) => ({
    date: p.price_date,
    open: p.open,
    high: p.high,
    low: p.low,
    close: p.close,
    volume: p.volume,
    changePct: p.change_pct,
  }));
}

/**
 * Cours de clôture de plusieurs titres depuis une date, lus par pages de 1 000 lignes (limite de
 * l'API de la base) : avec deux ans d'historique, une seule lecture serait tronquée sans prévenir.
 */
export async function pricesSince(securityIds: string[], from: string) {
  const supabase = await createClient();
  const rows: { security_id: string; price_date: string; close: number }[] = [];
  for (let offset = 0; offset < 100_000; offset += 1000) {
    const { data, error } = await supabase
      .from("market_prices")
      .select("security_id, price_date, close")
      .in("security_id", securityIds)
      .gte("price_date", from)
      .order("price_date")
      .order("security_id")
      .range(offset, offset + 999);
    if (error || !data) break;
    rows.push(...data);
    if (data.length < 1000) break;
  }
  return rows;
}

/** Historique des cours de plusieurs titres (graphiques de portefeuille) : sur `since` jours, ou depuis une date AAAA-MM-JJ */
export async function getPriceHistories(securityIds: string[], since: number | string = 120) {
  if (securityIds.length === 0) return {} as Record<string, { date: string; close: number }[]>;
  const from = typeof since === "string" ? since : new Date(Date.now() - since * 86_400_000).toISOString().slice(0, 10);
  const out: Record<string, { date: string; close: number }[]> = {};
  for (const row of await pricesSince(securityIds, from)) {
    (out[row.security_id] ??= []).push({ date: row.price_date, close: row.close });
  }
  return out;
}

export async function getCompanyBySymbol(symbol: string) {
  const supabase = await createClient();
  const { data: security } = await supabase
    .from("securities")
    .select("*, companies(*)")
    .eq("symbol", symbol.toUpperCase())
    .maybeSingle();
  if (!security || !security.companies) return null;
  const company = security.companies;

  const [quote, dividends, financials, publications, news] = await Promise.all([
    supabase.from("latest_quotes").select("*").eq("security_id", security.id).maybeSingle(),
    supabase.from("dividends").select("*").eq("security_id", security.id).order("fiscal_year", { ascending: false }),
    supabase.from("company_financials").select("*").eq("company_id", company.id).order("fiscal_year", { ascending: false }),
    supabase
      .from("company_publications")
      .select("*")
      .eq("company_id", company.id)
      .order("published_on", { ascending: false })
      .limit(10),
    supabase
      .from("news_articles")
      .select("id, title, source_name, published_at, summary, original_url, is_demo")
      .eq("status", "publie")
      .or(`company_id.eq.${company.id},title.ilike.*${company.name.replace(/[%_*,()"\\]/g, "")}*`)
      .order("published_at", { ascending: false })
      .limit(5),
  ]);

  return {
    security,
    company,
    quote: quote.data,
    dividends: dividends.data ?? [],
    financials: financials.data ?? [],
    publications: publications.data ?? [],
    news: news.data ?? [],
  };
}

/** Identifiants des titres suivis par l'utilisateur (liste « Mes favoris ») */
export async function getWatchlist() {
  const supabase = await createClient();
  const { data } = await supabase.from("watchlists").select("id, name, watchlist_items(security_id)").order("created_at").limit(1).maybeSingle();
  return {
    id: data?.id ?? null,
    securityIds: new Set((data?.watchlist_items ?? []).map((i) => i.security_id)),
  };
}

/** Secteurs suivis par l'utilisateur (« Ma sélection ») */
export async function getWatchedSectors() {
  const supabase = await createClient();
  const { data } = await supabase.from("watched_sectors").select("sector").order("sector");
  return (data ?? []).map((r) => r.sector);
}

/** Volumes et valeurs échangées des `sessions` dernières séances officielles de quelques titres (du plus ancien au plus récent). */
export async function getRecentTrading(securityIds: string[], sessions = 20) {
  const supabase = await createClient();
  const results = await Promise.all(
    securityIds.map((id) =>
      supabase.from("market_prices").select("price_date, volume, traded_value").eq("security_id", id).order("price_date", { ascending: false }).limit(sessions),
    ),
  );
  const out = new Map<string, { date: string; volume: number; tradedValue: number }[]>();
  securityIds.forEach((id, k) =>
    out.set(
      id,
      (results[k].data ?? []).map((r) => ({ date: r.price_date, volume: Number(r.volume), tradedValue: Number(r.traded_value) })).reverse(),
    ),
  );
  return out;
}

/** Tout l'historique officiel d'un titre (clôture non corrigée, volume, suspension), lu par pages de 1 000 lignes. */
export async function getFullPriceHistory(securityId: string) {
  const supabase = await createClient();
  const rows: { date: string; close: number; volume: number; suspended: boolean }[] = [];
  for (let offset = 0; offset < 50_000; offset += 1000) {
    const { data, error } = await supabase
      .from("market_prices")
      .select("price_date, close, volume, suspended")
      .eq("security_id", securityId)
      .order("price_date")
      .range(offset, offset + 999);
    if (error || !data) break;
    rows.push(...data.map((r) => ({ date: r.price_date, close: Number(r.close), volume: Number(r.volume), suspended: Boolean(r.suspended) })));
    if (data.length < 1000) break;
  }
  return rows;
}

/** Valeur d'un indice à la dernière séance à `date` ou avant (null si inconnue). */
export async function getIndexValueOn(code: string, date: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("market_index_values")
    .select("value_date, value, market_indices!inner(code)")
    .eq("market_indices.code", code)
    .lte("value_date", date)
    .order("value_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? { date: data.value_date, value: Number(data.value) } : null;
}

/**
 * Cours de toutes les actions sur la séance `date` et les `previous` séances officielles qui la
 * précèdent (variation, volume, valeur, suspension), lus par pages de 1 000 lignes.
 */
export async function getSessionWindow(date: string, previous = 20) {
  const supabase = await createClient();
  const { data: sessions } = await supabase
    .from("market_sessions")
    .select("session_date")
    .lte("session_date", date)
    .order("session_date", { ascending: false })
    .limit(previous + 1);
  const dates = (sessions ?? []).map((s) => s.session_date);
  const rows: { securityId: string; date: string; changePct: number | null; volume: number; tradedValue: number; suspended: boolean }[] = [];
  if (!dates.includes(date)) return rows;
  for (let offset = 0; offset < 20_000; offset += 1000) {
    const { data, error } = await supabase
      .from("market_prices")
      .select("security_id, price_date, change_pct, volume, traded_value, suspended")
      .in("price_date", dates)
      .order("price_date")
      .order("security_id")
      .range(offset, offset + 999);
    if (error || !data) break;
    rows.push(
      ...data.map((r) => ({
        securityId: r.security_id,
        date: r.price_date,
        changePct: r.change_pct != null ? Number(r.change_pct) : null,
        volume: Number(r.volume),
        tradedValue: Number(r.traded_value),
        suspended: Boolean(r.suspended),
      })),
    );
    if (data.length < 1000) break;
  }
  return rows;
}
