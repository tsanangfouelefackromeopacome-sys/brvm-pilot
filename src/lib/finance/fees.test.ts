import { describe, expect, it } from "vitest";
import { computeFees, deducedRatePct, type FeeSchedule } from "./fees";

const global1: FeeSchedule = { mode: "global", buyPct: 1, sellPct: 1, minCommission: null, taxPct: 0 };

describe("computeFees", () => {
  it("taux global : 733 × 61 FCFA à 1 % = 447,13 FCFA (exemple d'avis d'opéré)", () => {
    const r = computeFees("achat", 733 * 61, global1)!;
    expect(r.total).toBe(447.13);
    expect(r.effectivePct).toBe(1);
  });

  it("détail : courtage SGI 1 % + commissions BRVM 0,2 % et DC/BR 0,1 %", () => {
    const r = computeFees("achat", 100_000, { mode: "detail", buyPct: 1, sellPct: 1, minCommission: null, taxPct: 0 })!;
    expect(r.lines.map((l) => l.amount)).toEqual([1000, 200, 100]);
    expect(r.total).toBe(1300);
    expect(r.effectivePct).toBe(1.3);
  });

  it("détail : minimum de courtage, taxe sur le courtage, taux de vente distinct", () => {
    const s: FeeSchedule = { mode: "detail", buyPct: 0.8, sellPct: 1.2, minCommission: 5000, taxPct: 18 };
    const small = computeFees("achat", 100_000, s)!;
    expect(small.lines[0]).toEqual({ label: "Courtage SGI (minimum)", amount: 5000 });
    expect(small.lines[1].amount).toBe(900);
    expect(small.total).toBe(5000 + 900 + 200 + 100);
    const sale = computeFees("vente", 1_000_000, s)!;
    expect(sale.lines[0].amount).toBe(12_000);
  });

  it("détail : commissions de marché déjà incluses dans le courtage", () => {
    const r = computeFees("vente", 50_000, { mode: "detail", buyPct: 1.3, sellPct: 1.3, minCommission: null, taxPct: 0, marketFeesIncluded: true })!;
    expect(r.lines).toHaveLength(1);
    expect(r.total).toBe(650);
  });

  it("montant nul ou taux invalide : pas d'estimation", () => {
    expect(computeFees("achat", 0, global1)).toBeNull();
    expect(computeFees("achat", 1000, { ...global1, buyPct: Number.NaN })).toBeNull();
  });
});

describe("deducedRatePct", () => {
  it("médiane des dernières opérations avec frais, par sens", () => {
    const t = (date: string, fees: number, side: "achat" | "vente" = "achat") => ({ side, quantity: 100, unitPrice: 1000, fees, date });
    expect(deducedRatePct([t("2026-01-01", 1000), t("2026-02-01", 1200), t("2026-03-01", 1100), t("2026-04-01", 0)], "achat")).toBe(1.1);
    expect(deducedRatePct([t("2026-01-01", 1000), t("2026-02-01", 1300)], "achat")).toBe(1.15);
    expect(deducedRatePct([t("2026-01-01", 1000)], "vente")).toBeNull();
  });
});
