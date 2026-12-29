import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import * as calendar from "@/lib/market/brvm-calendar";
import { parseBoc } from "@/lib/market/boc/parse";
import type { PdfPage } from "@/lib/market/boc/types";
import { BRVM_PAGES, type BrvmPage } from "@/lib/market/brvm-pages/parse";
import { PROVISIONAL_SOURCE_URL } from "@/lib/market/session-source";
import { importProvisionalSession } from "./provisional-session";

// Séance précédente en base : BOC du 14 décembre 2026 ; pages de brvm.org du 15 décembre 2026
const boc14 = parseBoc(JSON.parse(readFileSync(join(process.cwd(), "tests/fixtures/boc/boc_20261214.pages.json"), "utf8")) as PdfPage[]);
const pageHtml = (name: BrvmPage) => readFileSync(join(process.cwd(), "tests/fixtures/brvm-pages", `${name}_20261215.html`), "utf8");
const byUrl = new Map<string, string>((Object.keys(BRVM_PAGES) as BrvmPage[]).map((k) => [BRVM_PAGES[k], pageHtml(k)]));

function fakeDb(lastSession: string, quotes = boc14.quotes) {
  const rpcCalls: Record<string, unknown>[] = [];
  const prices = quotes.map((q) => ({
    close: q.close ?? q.referencePrice,
    last_dividend_net: q.lastDividendNet,
    last_dividend_date: q.lastDividendDate,
    suspended: q.suspended,
    securities: { symbol: q.symbol },
  }));
  const indexValues = boc14.indices.map((i) => ({ value: i.value, market_indices: { code: i.code } }));
  const db = {
    from(table: string) {
      const builder = {
        select: () => builder,
        order: () => builder,
        limit: () => builder,
        eq: () => builder,
        maybeSingle: async () => ({ data: table === "market_sessions" ? { session_date: lastSession } : null, error: null }),
        then: (resolve: (v: unknown) => void) =>
          resolve({ data: table === "market_prices" ? prices : table === "market_index_values" ? indexValues : [], error: null }),
      };
      return builder;
    },
    rpc: async (_fn: string, args: Record<string, unknown>) => {
      rpcCalls.push(args);
      return { data: { prices: (args.p_quotes as unknown[]).length }, error: null };
    },
  };
  return { db: db as never, rpcCalls };
}

const fetched: string[] = [];
const deps = {
  fetchText: async (url: string) => {
    fetched.push(url);
    return byUrl.get(url)!;
  },
  pause: async () => undefined,
};

describe("cours provisoires lus sur brvm.org", () => {
  it("enregistre la séance du 15 décembre 2026, chiffres identiques au BOC n° 239", async () => {
    const { db, rpcCalls } = fakeDb("2026-12-14");
    const res = await importProvisionalSession(db, { now: new Date("2026-12-15T20:30:00Z"), expected: "2026-12-15", ...deps });
    expect(res.outcome).toBe("importe");
    expect(res.sessionDate).toBe("2026-12-15");
    const args = rpcCalls[0];
    expect(args.p_purge_demo).toBe(false);
    expect(args.p_session).toMatchObject({ session_date: "2026-12-15", boc_number: null, source_url: PROVISIONAL_SOURCE_URL, volume: 445407, traded_value: 985318071, up_count: null });
    const quotes = args.p_quotes as Record<string, unknown>[];
    expect(quotes).toHaveLength(48);
    // Valeurs du BOC du 15/12/2026 : clôture 3 850, précédent 3 925, rendement net 4,52 %, dividende 174
    expect(quotes.find((q) => q.symbol === "SNTS")).toMatchObject({
      close: 3850, previous_close: 3925, change_pct: -1.91, volume: 48826, traded_value: 191258640,
      net_yield: 4.52, last_dividend_net: 174, last_dividend_date: "2026-05-26", per: null, ytd_change_pct: null,
    });
    // Titre suspendu la veille et non échangé : reste suspendu
    expect(quotes.find((q) => q.symbol === "SICC")).toMatchObject({ open: null, close: 8400, suspended: true });
    expect((args.p_indices as Record<string, unknown>[]).find((i) => i.code === "BRVM_COMPOSITE")).toMatchObject({ value: 485.24, change_pct: 0.28, ytd_change_pct: null });
  });

  it("ne lit rien pendant la séance", async () => {
    fetched.length = 0;
    const { db, rpcCalls } = fakeDb("2026-12-14");
    const res = await importProvisionalSession(db, { now: new Date("2026-12-15T11:40:00Z"), expected: "2026-12-14", ...deps });
    expect(res.outcome).toBe("en_attente");
    expect(fetched).toHaveLength(0);
    expect(rpcCalls).toHaveLength(0);
  });

  it("attend le BOC quand un bulletin manque entre les deux (date incertaine)", async () => {
    fetched.length = 0;
    const { db, rpcCalls } = fakeDb("2026-12-11");
    const res = await importProvisionalSession(db, { now: new Date("2026-12-15T20:30:00Z"), expected: "2026-12-15", ...deps });
    expect(res.outcome).toBe("en_attente");
    expect(fetched).toHaveLength(0);
    expect(rpcCalls).toHaveLength(0);
  });

  it("après un jour férié, enchaîne avec la dernière séance enregistrée", async () => {
    // Séance précédente enregistrée « le 11 » et lundi 14 déclaré férié : la séance suivante attendue est le 15
    vi.spyOn(calendar, "nextSessionDay").mockImplementation((d: string) => (d === "2026-12-11" ? "2026-12-15" : d));
    const { db, rpcCalls } = fakeDb("2026-12-11");
    const res = await importProvisionalSession(db, { now: new Date("2026-12-15T20:30:00Z"), expected: "2026-12-15", ...deps });
    vi.restoreAllMocks();
    expect(res.outcome).toBe("importe");
    expect(res.sessionDate).toBe("2026-12-15");
    expect(rpcCalls[0].p_session).toMatchObject({ session_date: "2026-12-15" });
  });

  it("refuse des pages qui ne partent pas des cours enregistrés", async () => {
    // Cours de la veille différents en base : les pages ne montrent pas la séance qui suit
    const shifted = boc14.quotes.map((q) => (q.symbol === "SNTS" ? { ...q, close: 3900 } : q));
    const { db, rpcCalls } = fakeDb("2026-12-14", shifted);
    const res = await importProvisionalSession(db, { now: new Date("2026-12-15T20:30:00Z"), expected: "2026-12-15", ...deps });
    expect(res.outcome).toBe("en_attente");
    expect(res.message).toContain("SNTS");
    expect(rpcCalls).toHaveLength(0);
  });

  it("ne fait rien quand la séance attendue est déjà en base", async () => {
    fetched.length = 0;
    const { db } = fakeDb("2026-12-15");
    const res = await importProvisionalSession(db, { now: new Date("2026-12-15T20:30:00Z"), expected: "2026-12-15", ...deps });
    expect(res.outcome).toBe("a_jour");
    expect(fetched).toHaveLength(0);
  });
});
