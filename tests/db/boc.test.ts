/**
 * Import du Bulletin Officiel de la Cote, contre la base Supabase LOCALE.
 * Les données insérées sont des valeurs de TEST (symboles TSTAC/TSTBS, séance de 2020),
 * supprimées à la fin. Ne JAMAIS lancer ces tests contre une base de production.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, describe, expect, it } from "vitest";
import { parseBoc, validateBoc } from "@/lib/market/boc/parse";
import type { PdfPage } from "@/lib/market/boc/types";
import type { Database, Json } from "@/lib/supabase/database.types";
import { toImportPayload } from "@/server/jobs/boc-import";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const isLocal = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url);

const SESSION = "2020-01-06";
const session = { session_date: SESSION, boc_number: 1, source_url: "https://www.brvm.org/sites/default/files/boc_20200106.pdf", capitalisation: 1000, up_count: 1, down_count: 1, flat_count: 0, traded_count: 2 };
const quote = (symbol: string, close: number, changePct: number, extra: Record<string, unknown> = {}) => ({
  symbol, company_name: `Test ${symbol}`, slug: `test-${symbol.toLowerCase()}`, sector: "Services financiers", country: "Côte d'Ivoire",
  open: close, close, previous_close: 100, change_pct: changePct, volume: 10, traded_value: 1000, ytd_change_pct: 3.5,
  reference_price: close, per: 12.3, net_yield: 6.1, last_dividend_net: 50, last_dividend_date: "2019-07-01", suspended: false, ...extra,
});

describe.skipIf(!isLocal || !secretKey)("Import du BOC (base locale)", () => {
  const db: SupabaseClient<Database> = createClient<Database>(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

  afterAll(async () => {
    const { data: secs } = await db.from("securities").select("id, company_id").in("symbol", ["TSTAC", "TSTBS"]);
    await db.from("market_prices").delete().eq("price_date", SESSION);
    await db.from("market_index_values").delete().eq("value_date", SESSION);
    await db.from("market_sessions").delete().eq("session_date", SESSION);
    await db.from("market_indices").delete().eq("code", "TEST_INDICE");
    if (secs?.length) await db.from("companies").delete().in("id", secs.map((s) => s.company_id));
  });

  it("transforme un vrai bulletin en données prêtes à importer", () => {
    const pages = JSON.parse(readFileSync(join(process.cwd(), "tests/fixtures/boc/boc_20261207.pages.json"), "utf8")) as PdfPage[];
    const boc = parseBoc(pages);
    expect(validateBoc(boc, "2026-12-07")).toEqual([]);
    const payload = toImportPayload(boc, "https://www.brvm.org/sites/default/files/boc_20261207.pdf");
    expect(payload.session).toMatchObject({ session_date: "2026-12-07", boc_number: 233, up_count: 16 });
    expect(payload.quotes.find((q) => q.symbol === "SNTS")).toMatchObject({ sector: "Télécommunications", country: "Sénégal", close: 4000, change_pct: -2.44 });
    // Titre suspendu : le cours de référence sert de cours
    expect(payload.quotes.find((q) => q.symbol === "SICC")).toMatchObject({ close: 8400, suspended: true, open: null });
    expect(payload.indices.find((i) => i.code === "BRVM_COMPOSITE")).toMatchObject({ value: 485.85, position: 1 });
  });

  it("importe une séance en une fois, sans doublon au second passage", async () => {
    const args = {
      p_session: session as Json,
      p_quotes: [quote("TSTAC", 110, 10), quote("TSTBS", 95, -5, { suspended: true, open: null })] as Json,
      p_indices: [{ code: "TEST_INDICE", name: "Indice de test", value: 123.45, change_pct: 1.5, ytd_change_pct: 9, position: 99 }] as Json,
      p_purge_demo: false,
    };
    const first = await db.rpc("import_boc_session", args);
    expect(first.error).toBeNull();
    expect(first.data).toMatchObject({ prices: 2, indices: 1, created_securities: 2, purged_demo: false });

    const second = await db.rpc("import_boc_session", args);
    expect(second.data).toMatchObject({ prices: 2, created_securities: 0 });

    const { data: rows } = await db.from("market_prices").select("close, change_pct, per, suspended, is_demo, securities!inner(symbol)").eq("price_date", SESSION).in("securities.symbol", ["TSTAC", "TSTBS"]);
    expect(rows).toHaveLength(2);
    expect(rows!.every((r) => r.is_demo === false)).toBe(true);

    // La vue reprend la variation officielle (aucune séance précédente pour ces titres)
    const { data: lq } = await db.from("latest_quotes").select("symbol, change_pct, per, suspended, country").eq("symbol", "TSTAC").single();
    expect(lq).toMatchObject({ change_pct: 10, per: 12.3, suspended: false, country: "Côte d'Ivoire" });

    const { data: s } = await db.from("market_sessions").select("boc_number, up_count").eq("session_date", SESSION).single();
    expect(s).toMatchObject({ boc_number: 1, up_count: 1 });

    // Les données de démonstration restent en place sans purge demandée
    const { count } = await db.from("market_prices").select("id", { count: "exact", head: true }).eq("is_demo", true);
    expect(count).toBeGreaterThan(0);
  });

  it("refuse l'import aux visiteurs et aux membres", async () => {
    const anon = createClient<Database>(url, publishableKey, { auth: { persistSession: false } });
    const { error } = await anon.rpc("import_boc_session", { p_session: session as Json, p_quotes: [quote("TSTAC", 1, 0)] as Json, p_indices: [] as Json });
    expect(error?.code).toBe("42501");
    const { error: runsError } = await anon.from("market_import_runs").insert({ trigger: "planifie", outcome: "importe" });
    expect(runsError).not.toBeNull();
    const { data: runs } = await anon.from("market_import_runs").select("id");
    expect(runs ?? []).toHaveLength(0);

    const email = `boc-${Date.now()}@exemple.test`;
    const password = `Boc-${Date.now()}-Test`;
    const { data: created } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: "Test BOC" } });
    try {
      const member = createClient<Database>(url, publishableKey, { auth: { persistSession: false } });
      await member.auth.signInWithPassword({ email, password });
      const { error: memberError } = await member.rpc("import_boc_session", { p_session: session as Json, p_quotes: [quote("TSTAC", 1, 0)] as Json, p_indices: [] as Json });
      expect(memberError?.code).toBe("42501");
      const { data: memberRuns } = await member.from("market_import_runs").select("id");
      expect(memberRuns ?? []).toHaveLength(0);
    } finally {
      if (created.user) await db.auth.admin.deleteUser(created.user.id);
    }
  });
});
