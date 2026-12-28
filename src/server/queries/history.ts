import "server-only";
import { cache } from "react";
import { adjustPricesForSplits } from "@/lib/finance/splits";
import { changeSince, shiftDays, yearStats, type YearStats } from "@/lib/market/history";
import { createClient } from "@/lib/supabase/server";
import { getStockSplits } from "./dividends";
import { getLatestQuotes, pricesSince } from "./market";

export interface YearChanges {
  /** Séance de référence (il y a un an au plus) et dernière séance comparée */
  refDate: string;
  toDate: string;
  bySecurity: Map<string, number>;
}

/**
 * Variation sur un an de chaque action : dernière clôture comparée à celle de la séance officielle
 * d'il y a un an, en actions d'aujourd'hui (fractionnements compris). null tant que l'historique
 * enregistré couvre moins d'un an.
 */
export const getYearChanges = cache(async (): Promise<YearChanges | null> => {
  const quotes = await getLatestQuotes();
  const real = quotes.filter((q) => !q.isDemo && q.priceDate && q.close != null);
  if (!real.length) return null;
  const toDate = real.reduce((max, q) => (q.priceDate! > max ? q.priceDate! : max), real[0].priceDate!);
  const supabase = await createClient();
  const { data: ref } = await supabase
    .from("market_sessions")
    .select("session_date")
    .lte("session_date", shiftDays(toDate, -365))
    .gte("session_date", shiftDays(toDate, -380))
    .order("session_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!ref) return null;
  const [{ data: rows }, splits] = await Promise.all([
    supabase.from("market_prices").select("security_id, close").eq("price_date", ref.session_date).eq("is_demo", false),
    getStockSplits(),
  ]);
  const refClose = new Map((rows ?? []).map((r) => [r.security_id, Number(r.close)]));
  const bySecurity = new Map<string, number>();
  for (const q of real) {
    const change = changeSince(q.close, refClose.get(q.securityId) ?? null, ref.session_date, splits.get(q.securityId));
    if (change !== null) bySecurity.set(q.securityId, change);
  }
  return { refDate: ref.session_date, toDate, bySecurity };
});

/** Plus haut, plus bas et variation sur un an de quelques titres (cours corrigés des fractionnements). */
export async function getYearStats(securityIds: string[], today: string): Promise<Map<string, YearStats>> {
  const out = new Map<string, YearStats>();
  if (!securityIds.length) return out;
  // Une lecture par titre, en parallèle (un an de séances tient dans une seule page)
  const from = shiftDays(today, -380);
  const [histories, splits] = await Promise.all([Promise.all(securityIds.map((id) => pricesSince([id], from))), getStockSplits()]);
  securityIds.forEach((id, k) => {
    const history = histories[k].map((r) => ({ date: r.price_date, close: Number(r.close) }));
    const stats = yearStats(adjustPricesForSplits(history, splits.get(id) ?? [], today));
    if (stats) out.set(id, stats);
  });
  return out;
}
