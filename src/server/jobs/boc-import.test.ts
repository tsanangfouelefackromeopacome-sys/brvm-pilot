import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOC_LISTING_URL } from "@/lib/market/boc/listing";
import type { PdfPage } from "@/lib/market/boc/types";

// Le texte du PDF est remplacé par les pages déjà extraites du BOC du 14 décembre 2026 (fichier de test)
const fixturePages = () => JSON.parse(readFileSync(join(process.cwd(), "tests/fixtures/boc/boc_20261214.pages.json"), "utf8")) as PdfPage[];
const pdf = vi.hoisted(() => ({ pages: null as unknown }));
vi.mock("@/lib/market/boc/pdf", () => ({ extractPdfPages: async () => pdf.pages }));
vi.mock("@/server/push", () => ({ deliverPush: async () => undefined }));

const { importUploadedBoc } = await import("./boc-import");

/** Faux fichier PDF : en-tête correct, contenu sans importance (le texte vient du fichier de test). */
const PDF_BYTES = new TextEncoder().encode(`%PDF-1.7\n${"0".repeat(2048)}`);

/** Client Supabase minimal : séances existantes, journal des tentatives, appels à la fonction d'import. */
function fakeDb(existingSessions: string[] = []) {
  const runs: Record<string, unknown>[] = [];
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
        update: () => ((op = "update"), builder),
        insert: (row: Record<string, unknown>) => ((op = "insert"), table === "market_import_runs" && runs.push(row), builder),
        maybeSingle: async () => ({ data: table === "market_sessions" && existingSessions.includes(String(date)) ? { session_date: date } : null, error: null }),
        then: (resolve: (v: unknown) => void) => resolve({ data: op === "select" ? [] : null, error: null }),
      };
      return builder;
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      return { data: { prices: 48, created_securities: 0, purged_demo: false }, error: null };
    },
  };
  return { db: db as never, runs, rpcCalls };
}

describe("import du BOC envoyé par l'administrateur", () => {
  const now = new Date("2026-12-15T20:00:00Z");
  beforeEach(() => {
    vi.stubEnv("MARKET_DATA_PROVIDER", "boc");
    pdf.pages = fixturePages();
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

  it("ne remplace pas une séance déjà importée", async () => {
    const { db, runs, rpcCalls } = fakeDb(["2026-12-14"]);
    const res = await importUploadedBoc(db, PDF_BYTES, { now });
    expect(res.outcome).toBe("a_jour");
    expect(rpcCalls).toHaveLength(0);
    expect(runs[0]).toMatchObject({ outcome: "a_jour" });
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
