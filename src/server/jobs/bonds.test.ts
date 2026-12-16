import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BRVM_BONDS_PAGE } from "@/lib/market/brvm-pages/bonds";
import { syncBondsPage } from "./bonds";

const html = readFileSync(join(process.cwd(), "tests/fixtures/brvm-pages/obligations_20261216.html"), "utf8");

/** Client Supabase minimal : appels aux fonctions et mises à jour. */
function fakeDb(result: Record<string, unknown> = { updated: 212, new: [] }) {
  const rpcCalls: { fn: string; args: Record<string, unknown> }[] = [];
  const updates: { table: string; values: Record<string, unknown> }[] = [];
  const db = {
    from(table: string) {
      const builder = {
        select: () => builder,
        update: (values: Record<string, unknown>) => (updates.push({ table, values }), builder),
        eq: () => builder,
        then: (resolve: (v: unknown) => void) => resolve({ data: [], error: null }),
      };
      return builder;
    },
    rpc: async (fn: string, args: Record<string, unknown>) => (rpcCalls.push({ fn, args }), { data: result, error: null }),
  };
  return { db: db as never, rpcCalls, updates };
}

describe("page « Cours obligations » : mise à jour des fiches", () => {
  it("envoie les 284 lignes de la séance clôturée", async () => {
    const { db, rpcCalls } = fakeDb({ updated: 212, new: ["TPBF.O28"] });
    const urls: string[] = [];
    const res = await syncBondsPage(db, async (url) => (urls.push(url), html));
    expect(urls).toEqual([BRVM_BONDS_PAGE]);
    expect(res).toMatchObject({ outcome: "importe", newSymbols: ["TPBF.O28"] });
    expect(res.message).toContain("212 mises à jour ; nouvelle(s) cotation(s) : TPBF.O28");
    expect(rpcCalls[0].fn).toBe("sync_bonds_page");
    expect(rpcCalls[0].args.p_date).toBe("2026-12-16");
    const rows = rpcCalls[0].args.p_rows as Record<string, unknown>[];
    expect(rows).toHaveLength(284);
    expect(rows.find((r) => r.symbol === "TPCI.O77")).toMatchObject({ price: 10000, accrued_coupon: 54.59, last_coupon_amount: 143.5, coupon_rate: null, end_year: 2029 });
  });

  it("attend la clôture de la séance", async () => {
    const { db, rpcCalls } = fakeDb();
    const res = await syncBondsPage(db, async () => html.replace('class="seance-fermee"', 'class="seance-ouverte"'));
    expect(res.outcome).toBe("en_attente");
    expect(rpcCalls).toHaveLength(0);
  });

  it("note l'erreur sur la source quand la page change de présentation", async () => {
    const { db, rpcCalls, updates } = fakeDb();
    const res = await syncBondsPage(db, async () => html.replace("Code obligation", "Code"));
    expect(res.outcome).toBe("erreur");
    expect(rpcCalls).toHaveLength(0);
    expect(updates[0]).toMatchObject({ table: "data_sources", values: { status: "erreur" } });
  });
});
