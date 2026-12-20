import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOC_LISTING_URL } from "@/lib/market/boc/listing";
import type { PdfPage } from "@/lib/market/boc/types";

// Le texte du PDF est remplacé par les pages déjà extraites du BOC du 14 décembre 2026 (fichier de test)
const fixturePages = () => JSON.parse(readFileSync(join(process.cwd(), "tests/fixtures/boc/boc_20261214.pages.json"), "utf8")) as PdfPage[];
// Pages 5 à 10 du même bulletin : marché des obligations et opérations en cours
const withBondPages = () => [...fixturePages(), ...(JSON.parse(readFileSync(join(process.cwd(), "tests/fixtures/boc/boc_20261214.bonds.json"), "utf8")) as PdfPage[]).slice(1)];
// Pages OPCVM (fin du même bulletin) : textes et traits du tableau
const fundPages = () => JSON.parse(readFileSync(join(process.cwd(), "tests/fixtures/boc/boc_20261214.opcvm.json"), "utf8")) as unknown[];
const pdf = vi.hoisted(() => ({ pages: null as unknown, fundPages: [] as unknown[] }));
vi.mock("@/lib/market/boc/pdf", () => ({ extractBocPdf: async () => ({ pages: pdf.pages, fundPages: pdf.fundPages }) }));
vi.mock("@/server/push", () => ({ deliverPush: async () => undefined }));

const { importUploadedBoc } = await import("./boc-import");

/** Faux fichier PDF : en-tête correct, contenu sans importance (le texte vient du fichier de test). */
const PDF_BYTES = new TextEncoder().encode(`%PDF-1.7\n${"0".repeat(2048)}`);

type SessionState = { bond_status: string | null; fund_status: string | null };

/**
 * Client Supabase minimal : séances existantes (date → état de l'import des obligations et des
 * OPCVM), journal des tentatives, mises à jour, appels aux fonctions d'import.
 */
function fakeDb(existingSessions: Record<string, SessionState> = {}) {
  const runs: Record<string, unknown>[] = [];
  const updates: { table: string; values: Record<string, unknown> }[] = [];
  const rpcCalls: { fn: string; args: Record<string, unknown> }[] = [];
  const db = {
    from(table: string) {
      let op = "select";
      let date: unknown = null;
      const builder = {
        select: () => builder,
        eq: (_col: string, value: unknown) => ((date = value), builder),
        in: () => builder,
        order: () => builder,
        range: () => builder,
        limit: () => builder,
        delete: () => ((op = "delete"), builder),
        update: (values: Record<string, unknown>) => ((op = "update"), updates.push({ table, values }), builder),
        insert: (row: Record<string, unknown>) => ((op = "insert"), table === "market_import_runs" && runs.push(row), builder),
        maybeSingle: async () => ({
          data: table === "market_sessions" && String(date) in existingSessions ? { session_date: date, source_url: null, ...existingSessions[String(date)] } : null,
          error: null,
        }),
        then: (resolve: (v: unknown) => void) => resolve({ data: op === "select" ? [] : null, error: null }),
      };
      return builder;
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      if (fn === "import_boc_bonds") {
        return { data: { bonds: (args.p_bonds as unknown[]).length, initial: true, new: [], retired: [], announced: ["TPBF.O28", "TPBF.O29", "TPBF.O30"] }, error: null };
      }
      if (fn === "import_boc_funds") {
        return { data: { funds: (args.p_funds as unknown[]).length, navs: 270, initial: false, latest: true, new: ["FCP NOUVEAU"], retired: [] }, error: null };
      }
      return { data: { prices: 48, created_securities: 0, purged_demo: false }, error: null };
    },
  };
  return { db: db as never, runs, rpcCalls, updates };
}

describe("import du BOC envoyé par l'administrateur", () => {
  const now = new Date("2026-12-15T20:00:00Z");
  beforeEach(() => {
    vi.stubEnv("MARKET_DATA_PROVIDER", "boc");
    pdf.pages = fixturePages();
    pdf.fundPages = [];
  });
  afterEach(() => vi.unstubAllEnvs());

  it("importe le bulletin : date lue dans le PDF, source = page officielle des bulletins", async () => {
    const { db, runs, rpcCalls } = fakeDb();
    const res = await importUploadedBoc(db, PDF_BYTES, { now, fileName: "boc_20261214.pdf" });
    expect(res).toMatchObject({ outcome: "importe", imported: ["2026-12-14"] });
    expect(rpcCalls).toHaveLength(1);
    const session = rpcCalls[0].args.p_session as Record<string, unknown>;
    expect(session).toMatchObject({ session_date: "2026-12-14", boc_number: 238, source_url: BOC_LISTING_URL, traded_value: 1945647488 });
    expect(runs[0]).toMatchObject({ trigger: "administrateur", outcome: "importe", session_date: "2026-12-14" });
    expect(String(runs[0].message)).toContain("Fichier envoyé (boc_20261214.pdf)");
  });

  it("importe aussi les obligations du bulletin, contrôlées contre la page 1", async () => {
    pdf.pages = withBondPages();
    const { db, rpcCalls, runs } = fakeDb();
    const res = await importUploadedBoc(db, PDF_BYTES, { now });
    expect(res.outcome).toBe("importe");
    expect(rpcCalls.map((c) => c.fn)).toEqual(["import_boc_session", "import_boc_bonds"]);
    const args = rpcCalls[1].args;
    expect(args).toMatchObject({ p_session: "2026-12-14", p_complete: true });
    expect(args.p_bonds as unknown[]).toHaveLength(209);
    expect((args.p_bonds as Record<string, unknown>[]).find((b) => b.symbol === "TPCI.O80")).toMatchObject({ coupon_rate: 6, start_year: 2023, end_year: 2030, reference_price: 10000, volume: 12 });
    expect(args.p_listings).toEqual([
      { symbol: "TPBF.O28", name: "TPBF 6,60 % 2026-2031", coupon_rate: 6.6, start_year: 2026, end_year: 2031, listing_date: "2026-12-15" },
      { symbol: "TPBF.O29", name: "TPBF 6,75 % 2026-2033", coupon_rate: 6.75, start_year: 2026, end_year: 2033, listing_date: "2026-12-15" },
      { symbol: "TPBF.O30", name: "TPBF 7,00 % 2026-2036", coupon_rate: 7, start_year: 2026, end_year: 2036, listing_date: "2026-12-15" },
    ]);
    expect(String(runs[0].message)).toContain("209 obligations ; première(s) cotation(s) annoncée(s) : TPBF.O28, TPBF.O29, TPBF.O30.");
  });

  it("importe les actions même si les obligations sont illisibles, et le note", async () => {
    const { db, rpcCalls, runs, updates } = fakeDb();
    const res = await importUploadedBoc(db, PDF_BYTES, { now });
    expect(res.outcome).toBe("importe");
    expect(rpcCalls.map((c) => c.fn)).toEqual(["import_boc_session"]);
    expect(String(runs[0].message)).toContain("Obligations non importées");
    expect(updates).toContainEqual({ table: "market_sessions", values: { bond_status: "erreur" } });
  });

  it("ne remplace pas une séance déjà importée", async () => {
    const { db, runs, rpcCalls } = fakeDb({ "2026-12-14": { bond_status: "ok", fund_status: "ok" } });
    const res = await importUploadedBoc(db, PDF_BYTES, { now });
    expect(res.outcome).toBe("a_jour");
    expect(rpcCalls).toHaveLength(0);
    expect(runs[0]).toMatchObject({ outcome: "a_jour" });
  });

  it("complète seulement les obligations d'une séance importée avant leur prise en charge", async () => {
    pdf.pages = withBondPages();
    const { db, runs, rpcCalls } = fakeDb({ "2026-12-14": { bond_status: null, fund_status: "ok" } });
    const res = await importUploadedBoc(db, PDF_BYTES, { now });
    expect(res).toMatchObject({ outcome: "importe", imported: ["2026-12-14"] });
    expect(rpcCalls.map((c) => c.fn)).toEqual(["import_boc_bonds"]);
    expect(res.message).toContain("données ajoutées : 209 obligations");
    expect(runs[0]).toMatchObject({ outcome: "importe" });
  });

  it("importe les valeurs liquidatives des OPCVM publiées en fin de bulletin", async () => {
    pdf.fundPages = fundPages();
    const { db, rpcCalls, runs } = fakeDb();
    const res = await importUploadedBoc(db, PDF_BYTES, { now });
    expect(res.outcome).toBe("importe");
    const call = rpcCalls.find((c) => c.fn === "import_boc_funds");
    expect(call?.args.p_session).toBe("2026-12-14");
    const funds = call?.args.p_funds as Record<string, unknown>[];
    expect(funds).toHaveLength(135);
    const soaga = funds.find((f) => f.name_key === "FCP SOAGA EPARGNE ACTIONS");
    expect(soaga).toMatchObject({ slug: "fcp-soaga-epargne-actions", category: "A", periodicity: "quotidienne" });
    expect(soaga?.navs).toHaveLength(2);
    expect(String(runs[0].message)).toContain("135 OPCVM ; nouveau(x) fonds : FCP NOUVEAU");
  });

  it("importe les actions même si les OPCVM sont illisibles, et le note", async () => {
    const pages = fundPages() as { items: unknown[]; lines: unknown[] }[];
    pdf.fundPages = pages.map((p) => ({ ...p, lines: [] }));
    const { db, rpcCalls, runs, updates } = fakeDb();
    const res = await importUploadedBoc(db, PDF_BYTES, { now });
    expect(res.outcome).toBe("importe");
    expect(rpcCalls.map((c) => c.fn)).not.toContain("import_boc_funds");
    expect(String(runs[0].message)).toContain("OPCVM non importés");
    expect(updates).toContainEqual({ table: "market_sessions", values: { fund_status: "erreur" } });
  });

  it("complète les OPCVM d'une séance importée avant leur prise en charge", async () => {
    pdf.fundPages = fundPages();
    const { db, rpcCalls, runs } = fakeDb({ "2026-12-14": { bond_status: "ok", fund_status: null } });
    const res = await importUploadedBoc(db, PDF_BYTES, { now });
    expect(res).toMatchObject({ outcome: "importe", imported: ["2026-12-14"] });
    expect(rpcCalls.map((c) => c.fn)).toEqual(["import_boc_funds"]);
    expect(res.message).toContain("données ajoutées : 135 OPCVM");
    expect(runs[0]).toMatchObject({ outcome: "importe" });
  });

  it("refuse un fichier qui n'est pas un PDF, sans rien modifier", async () => {
    const { db, runs, rpcCalls } = fakeDb();
    const res = await importUploadedBoc(db, new TextEncoder().encode("x".repeat(4096)), { now });
    expect(res.outcome).toBe("format_inconnu");
    expect(res.message).toContain("pas un PDF");
    expect(rpcCalls).toHaveLength(0);
    expect(runs[0]).toMatchObject({ trigger: "administrateur", outcome: "format_inconnu" });
  });

  it("refuse un bulletin daté après aujourd'hui", async () => {
    const { db, rpcCalls } = fakeDb();
    const res = await importUploadedBoc(db, PDF_BYTES, { now: new Date("2026-12-10T12:00:00Z") });
    expect(res.outcome).toBe("format_inconnu");
    expect(rpcCalls).toHaveLength(0);
  });

  it("refuse un bulletin incohérent (contrôles identiques à l'import automatique)", async () => {
    pdf.pages = fixturePages().map((p) => p.map((i) => (i.s === "357 562" ? { ...i, s: "357 563" } : i)));
    const { db, rpcCalls } = fakeDb();
    const res = await importUploadedBoc(db, PDF_BYTES, { now });
    expect(res.outcome).toBe("format_inconnu");
    expect(res.message).toContain("aucune donnée modifiée");
    expect(rpcCalls).toHaveLength(0);
  });

  it("ne fait rien quand l'import du BOC est désactivé", async () => {
    vi.stubEnv("MARKET_DATA_PROVIDER", "demo");
    const { db, runs, rpcCalls } = fakeDb();
    const res = await importUploadedBoc(db, PDF_BYTES, { now });
    expect(res.outcome).toBe("desactive");
    expect(rpcCalls).toHaveLength(0);
    expect(runs).toHaveLength(0);
  });
});
