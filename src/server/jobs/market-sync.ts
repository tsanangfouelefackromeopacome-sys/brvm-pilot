import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getMarketDataProvider } from "@/lib/market/adapters";
import { redactErrorMessage } from "@/lib/security/redact";
import type { Database } from "@/lib/supabase/database.types";
import { importLatestBoc } from "./boc-import";

type Service = SupabaseClient<Database>;

/**
 * Synchronisation des cotations depuis le fournisseur configuré.
 * En mode « demo », rien n'est ingéré : aucune cotation n'est fabriquée.
 */
export async function syncMarketData(db: Service) {
  // Bulletin Officiel de la Cote : import dédié (cours, indices, synthèse de séance)
  if (process.env.MARKET_DATA_PROVIDER === "boc") return importLatestBoc(db);
  const provider = getMarketDataProvider();
  if (provider.isDemo) return { skipped: "mode démonstration : aucune ingestion", inserted: 0 };

  const { data: source } = await db.from("data_sources").select("id").eq("code", provider.code).maybeSingle();
  const setStatus = (status: "ok" | "erreur" | "non_configure", last_error: string | null) =>
    source ? db.from("data_sources").update({ status, last_error, ...(status === "ok" ? { last_sync_at: new Date().toISOString() } : {}) }).eq("id", source.id) : null;

  if (!provider.isConfigured()) {
    await setStatus("non_configure", "Identifiants du fournisseur absents.");
    return { skipped: "fournisseur non configuré", inserted: 0 };
  }
  try {
    const quotes = await provider.fetchLatestSession();
    const { data: securities } = await db.from("securities").select("id, symbol");
    const bySymbol = new Map((securities ?? []).map((s) => [s.symbol, s.id]));
    const unknown = quotes.filter((q) => !bySymbol.has(q.symbol)).map((q) => q.symbol);
    const rows = quotes
      .filter((q) => bySymbol.has(q.symbol))
      .map((q) => ({
        security_id: bySymbol.get(q.symbol)!,
        price_date: q.date,
        open: q.open ?? null,
        high: q.high ?? null,
        low: q.low ?? null,
        close: q.close,
        volume: q.volume ?? 0,
        traded_value: q.tradedValue ?? 0,
        source_id: source?.id ?? null,
        is_demo: false,
      }));
    if (rows.length) {
      const { error } = await db.from("market_prices").upsert(rows, { onConflict: "security_id,price_date" });
      if (error) throw new Error(error.message);
    }
    await setStatus("ok", unknown.length ? `Symboles inconnus ignorés : ${unknown.slice(0, 20).join(", ")}` : null);
    return { inserted: rows.length, unknown: unknown.length };
  } catch (error) {
    const message = error instanceof Error ? redactErrorMessage(error.message, 500) : "Erreur inconnue";
    await setStatus("erreur", message);
    throw error;
  }
}
