import { describe, expect, it } from "vitest";
import type { FeeSchedule } from "./fees";
import { estimateOrder, summarizeTraining, trainingCash, type TrainingOrder } from "./training";

const grid: FeeSchedule = { mode: "detail", buyPct: 1, sellPct: 1, minCommission: null, taxPct: 0, marketFeesIncluded: false };

const order = (o: Partial<TrainingOrder>): TrainingOrder => ({
  id: o.id ?? "o1",
  securityId: o.securityId ?? "snts",
  side: o.side ?? "achat",
  sessionDate: o.sessionDate ?? "2026-12-24",
  quantity: o.quantity ?? 100,
  unitPrice: o.unitPrice ?? 4000,
  fees: o.fees ?? 5200,
  createdAt: o.createdAt ?? "2026-12-28T10:00:00Z",
});

describe("portefeuille d'entraînement", () => {
  it("liquidités : achats frais compris, ventes frais déduits", () => {
    // 100 × 4 000 + 5 200 de frais, puis vente de 40 × 4 000 − 2 080
    expect(trainingCash(1_000_000, [order({}), order({ id: "o2", side: "vente", quantity: 40, fees: 2080 })])).toBe(1_000_000 - 405_200 + 157_920);
  });

  it("valeur totale et résultat depuis le départ, au dernier cours", () => {
    const s = summarizeTraining(1_000_000, [order({})], { snts: 4200 }, new Map());
    expect(s.cash).toBe(594_800);
    expect(s.totalValue).toBe(594_800 + 420_000);
    expect(s.result).toBe(14_800);
    expect(s.resultPct).toBe(1.48);
    expect(s.feesPaid).toBe(5200);
  });

  it("tient compte d'un fractionnement survenu après l'achat", () => {
    const s = summarizeTraining(1_000_000, [order({ sessionDate: "2026-10-20", quantity: 10, unitPrice: 26_000, fees: 3380 })], { snts: 2600 }, new Map([["snts", [{ date: "2026-10-26", newShares: 10, oldShares: 1 }]]]));
    expect(s.portfolio.positions[0].quantity).toBe(100);
    expect(s.totalValue).toBe(1_000_000 - 263_380 + 260_000);
  });

  it("estimation d'un achat : même frais que la grille (courtage 1 % + BRVM 0,2 % + DC/BR 0,1 %)", () => {
    const e = estimateOrder({ side: "achat", quantity: 100, price: 4000, schedule: grid, cash: 1_000_000, held: 0 })!;
    expect(e.gross).toBe(400_000);
    expect(e.fees?.total).toBe(5200);
    expect(e.net).toBe(405_200);
    expect(e.cashAfter).toBe(594_800);
    expect(e.problem).toBeNull();
  });

  it("refuse un achat trop cher ou la vente d'actions non détenues", () => {
    expect(estimateOrder({ side: "achat", quantity: 1000, price: 4000, schedule: grid, cash: 594_800, held: 0 })!.problem).toMatch(/Liquidités fictives insuffisantes/);
    expect(estimateOrder({ side: "vente", quantity: 101, price: 4000, schedule: grid, cash: 0, held: 100 })!.problem).toMatch(/que 100 action/);
    expect(estimateOrder({ side: "vente", quantity: 1, price: 4000, schedule: grid, cash: 0, held: 0 })!.problem).toMatch(/ne détenez pas/);
    expect(estimateOrder({ side: "achat", quantity: 0, price: 4000, schedule: grid, cash: 1, held: 0 })).toBeNull();
  });
});
