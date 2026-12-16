import "server-only";
import { cache } from "react";
import { BOND_SYMBOL_PATTERN } from "@/lib/market/bonds";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type Bond = Database["public"]["Tables"]["bonds"]["Row"];
export type BondQuote = Database["public"]["Tables"]["bond_quotes"]["Row"];

/** Obligations cotées et premières cotations annoncées (les titres sortis de la cote restent consultables par leur fiche). */
export const getBonds = cache(async (): Promise<Bond[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("bonds").select("*").in("status", ["cotee", "annoncee"]).order("symbol");
  if (error) throw new Error("Impossible de charger les obligations.");
  return data ?? [];
});

export interface BondMarketSummary {
  sessionDate: string;
  bocNumber: number | null;
  sourceUrl: string | null;
  capitalisation: number | null;
  volume: number | null;
  tradedValue: number | null;
  lines: number | null;
  /** Obligations lues pour cette séance (cours par titre disponibles) */
  quotesImported: boolean;
}

/** Chiffres du marché obligataire de la dernière séance publiée dans le BOC (page 1 du bulletin). */
export const getBondMarketSummary = cache(async (): Promise<BondMarketSummary | null> => {
  const supabase = await createClient();
  const { data: s } = await supabase
    .from("market_sessions")
    .select("session_date, boc_number, source_url, bond_capitalisation, bond_volume, bond_traded_value, bond_lines, bond_status")
    .not("bond_capitalisation", "is", null)
    .order("session_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!s) return null;
  return {
    sessionDate: s.session_date,
    bocNumber: s.boc_number,
    sourceUrl: s.source_url,
    capitalisation: s.bond_capitalisation,
    volume: s.bond_volume,
    tradedValue: s.bond_traded_value,
    lines: s.bond_lines,
    quotesImported: s.bond_status === "ok",
  };
});

export type TradedBond = BondQuote & { bond: Pick<Bond, "symbol" | "name" | "family" | "issuer_type"> };

/** Obligations échangées lors d'une séance du BOC, par valeur échangée décroissante. */
export async function getTradedBonds(sessionDate: string): Promise<TradedBond[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("bond_quotes")
    .select("*, bond:bonds!inner(symbol, name, family, issuer_type)")
    .eq("session_date", sessionDate)
    .gt("volume", 0)
    .order("traded_value", { ascending: false })
    .limit(60);
  return (data ?? []) as TradedBond[];
}

const BOND_NEWS_COLUMNS = "id, title, source_name, original_url, document_url, published_at, issuer, doc_type, is_demo";

export interface BondNewsItem {
  id: string;
  title: string;
  sourceName: string;
  url: string | null;
  publishedAt: string;
  isDemo: boolean;
  bonds: { symbol: string; name: string }[];
}

type NewsRow = {
  id: string;
  title: string;
  source_name: string;
  original_url: string | null;
  document_url: string | null;
  published_at: string;
  is_demo: boolean;
  bond_news?: { bonds: { symbol: string; name: string } | null }[];
};

function toNewsItem(n: NewsRow): BondNewsItem {
  return {
    id: n.id,
    title: n.title,
    sourceName: n.source_name,
    url: n.document_url ?? n.original_url,
    publishedAt: n.published_at,
    isDemo: n.is_demo,
    bonds: (n.bond_news ?? []).flatMap((l) => (l.bonds ? [l.bonds] : [])),
  };
}

/** Derniers avis et communiqués rattachés automatiquement à une obligation. */
export async function getRecentBondNews(limit = 8): Promise<BondNewsItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("news_articles")
    .select(`${BOND_NEWS_COLUMNS}, bond_news!inner(bonds(symbol, name))`)
    .eq("status", "publie")
    .order("published_at", { ascending: false })
    .limit(limit);
  return ((data ?? []) as NewsRow[]).map(toNewsItem);
}

/** Fiche d'une obligation : caractéristiques, historique officiel (BOC), actualités liées, autres lignes du même code émetteur. */
export async function getBondBySymbol(symbol: string) {
  if (!BOND_SYMBOL_PATTERN.test(symbol)) return null;
  const supabase = await createClient();
  const { data: bond } = await supabase.from("bonds").select("*").eq("symbol", symbol).maybeSingle();
  if (!bond) return null;
  const prefix = symbol.split(".")[0];
  const [quotes, news, siblings] = await Promise.all([
    supabase.from("bond_quotes").select("*").eq("bond_id", bond.id).order("session_date", { ascending: false }).limit(120),
    supabase
      .from("news_articles")
      .select(`${BOND_NEWS_COLUMNS}, bond_news!inner(bond_id)`)
      .eq("bond_news.bond_id", bond.id)
      .eq("status", "publie")
      .order("published_at", { ascending: false })
      .limit(20),
    supabase
      .from("bonds")
      .select("symbol, name, status, coupon_rate, end_year", { count: "exact" })
      .like("symbol", `${prefix}.%`)
      .neq("id", bond.id)
      .in("status", ["cotee", "annoncee"])
      .order("end_year", { ascending: true, nullsFirst: false })
      .limit(10),
  ]);
  return {
    bond,
    quotes: quotes.data ?? [],
    news: (news.data ?? []).map((n) => toNewsItem({ ...n, bond_news: [] })),
    siblings: siblings.data ?? [],
    siblingCount: siblings.count ?? 0,
  };
}
