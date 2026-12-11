import { describe, expect, it } from "vitest";
import {
  allocation,
  computePosition,
  PortfolioValidationError,
  portfolioTimeline,
  quantityHeldBefore,
  summarizePortfolio,
  validateTradeSequence,
  valuePosition,
  type Trade,
} from "./portfolio";

const t = (p: Partial<Trade> & Pick<Trade, "id" | "side" | "date" | "quantity" | "unitPrice">): Trade => ({
  securityId: "A",
  fees: 0,
  ...p,
});

describe("computePosition — méthode du prix moyen pondéré (PMP)", () => {
  it("inclut les frais d'achat dans le coût de revient", () => {
    const pos = computePosition("A", [t({ id: "1", side: "achat", date: "2026-01-10", quantity: 100, unitPrice: 5000, fees: 2500 })]);
    expect(pos.quantity).toBe(100);
    expect(pos.costBasis).toBe(502500);
    expect(pos.averageCost).toBe(5025);
    expect(pos.totalBought).toBe(502500);
    expect(pos.realizedPnl).toBe(0);
  });

  it("calcule un PMP pondéré sur plusieurs achats", () => {
    const pos = computePosition("A", [
      t({ id: "1", side: "achat", date: "2026-01-10", quantity: 100, unitPrice: 1000, fees: 0 }),
      t({ id: "2", side: "achat", date: "2026-02-10", quantity: 300, unitPrice: 2000, fees: 0 }),
    ]);
    // (100×1000 + 300×2000) / 400 = 1750
    expect(pos.averageCost).toBe(1750);
    expect(pos.costBasis).toBe(700000);
  });

  it("calcule la plus-value réalisée nette de frais sans modifier le PMP", () => {
    const pos = computePosition("A", [
      t({ id: "1", side: "achat", date: "2026-01-10", quantity: 100, unitPrice: 5000, fees: 2500 }),
      t({ id: "2", side: "vente", date: "2026-03-10", quantity: 100, unitPrice: 6000, fees: 3000 }),
    ]);
    // 600 000 − 3 000 − 502 500 = 94 500 (exemple du lexique)
    expect(pos.realizedPnl).toBe(94500);
    expect(pos.quantity).toBe(0);
    expect(pos.costBasis).toBe(0);
    expect(pos.totalSoldNet).toBe(597000);
    expect(pos.totalFees).toBe(5500);
  });

  it("gère une vente partielle : le PMP des titres restants est inchangé", () => {
    const pos = computePosition("A", [
      t({ id: "1", side: "achat", date: "2026-01-10", quantity: 100, unitPrice: 1000 }),
      t({ id: "2", side: "achat", date: "2026-01-20", quantity: 100, unitPrice: 2000 }),
      t({ id: "3", side: "vente", date: "2026-02-01", quantity: 50, unitPrice: 1800, fees: 900 }),
    ]);
    // PMP = 1500 ; produit net = 90 000 − 900 = 89 100 ; coût vendu = 75 000 ; PV = 14 100
    expect(pos.realizedPnl).toBe(14100);
    expect(pos.quantity).toBe(150);
    expect(pos.averageCost).toBe(1500);
    expect(pos.costBasis).toBe(225000);
  });

  it("enregistre une moins-value réalisée négative", () => {
    const pos = computePosition("A", [
      t({ id: "1", side: "achat", date: "2026-01-10", quantity: 10, unitPrice: 1000 }),
      t({ id: "2", side: "vente", date: "2026-02-10", quantity: 10, unitPrice: 800 }),
    ]);
    expect(pos.realizedPnl).toBe(-2000);
  });

  it("traite les opérations par ordre chronologique, quel que soit l'ordre de saisie", () => {
    const pos = computePosition("A", [
      t({ id: "2", side: "vente", date: "2026-02-10", quantity: 10, unitPrice: 1200 }),
      t({ id: "1", side: "achat", date: "2026-01-10", quantity: 10, unitPrice: 1000 }),
    ]);
    expect(pos.realizedPnl).toBe(2000);
  });

  it("refuse une vente supérieure à la quantité détenue", () => {
    expect(() =>
      computePosition("A", [
        t({ id: "1", side: "achat", date: "2026-01-10", quantity: 10, unitPrice: 1000 }),
        t({ id: "2", side: "vente", date: "2026-01-11", quantity: 11, unitPrice: 1000 }),
      ]),
    ).toThrow(PortfolioValidationError);
  });

  it("refuse une vente antérieure à l'achat", () => {
    const err = validateTradeSequence([
      t({ id: "1", side: "achat", date: "2026-01-10", quantity: 10, unitPrice: 1000 }),
      t({ id: "2", side: "vente", date: "2026-01-09", quantity: 5, unitPrice: 1000 }),
    ]);
    expect(err).toMatch(/Vente impossible/);
  });

  it("refuse les quantités non entières ou les prix nuls", () => {
    expect(() => computePosition("A", [t({ id: "1", side: "achat", date: "2026-01-10", quantity: 1.5, unitPrice: 10 })])).toThrow();
    expect(() => computePosition("A", [t({ id: "1", side: "achat", date: "2026-01-10", quantity: 1, unitPrice: 0 })])).toThrow();
  });
});

describe("valuePosition — plus-value latente", () => {
  it("calcule la valeur actuelle et la plus-value latente", () => {
    const pos = computePosition("A", [t({ id: "1", side: "achat", date: "2026-01-10", quantity: 100, unitPrice: 1000, fees: 1000 })]);
    const valued = valuePosition(pos, 1200);
    expect(valued.marketValue).toBe(120000);
    expect(valued.unrealizedPnl).toBe(19000);
    expect(valued.unrealizedPnlPct).toBeCloseTo(18.81, 2);
  });

  it("ne fabrique aucune valeur si le cours est indisponible", () => {
    const pos = computePosition("A", [t({ id: "1", side: "achat", date: "2026-01-10", quantity: 100, unitPrice: 1000 })]);
    const valued = valuePosition(pos, null);
    expect(valued.marketValue).toBeNull();
    expect(valued.unrealizedPnl).toBeNull();
  });
});

describe("summarizePortfolio", () => {
  const trades: Trade[] = [
    { id: "1", securityId: "A", side: "achat", date: "2026-01-10", quantity: 100, unitPrice: 1000, fees: 1000 },
    { id: "2", securityId: "B", side: "achat", date: "2026-01-12", quantity: 50, unitPrice: 4000, fees: 2000 },
    { id: "3", securityId: "B", side: "vente", date: "2026-02-12", quantity: 50, unitPrice: 5000, fees: 2500 },
    { id: "4", securityId: "C", side: "achat", date: "2026-02-15", quantity: 10, unitPrice: 3000, fees: 0 },
  ];

  it("distingue plus-values réalisées et latentes", () => {
    const s = summarizePortfolio(trades, { A: 1100, B: 5200, C: null });
    // A : coût 101 000, valeur 110 000 → latent +9 000
    // B : coût 202 000, vente nette 247 500 → réalisé +45 500
    expect(s.realizedPnl).toBe(45500);
    expect(s.unrealizedPnl).toBe(9000);
    expect(s.openPositions).toBe(2);
    expect(s.unpricedPositions).toBe(1);
    expect(s.investedAmount).toBe(131000);
    expect(s.totalBought).toBe(333000);
    expect(s.totalFees).toBe(5500);
    expect(s.marketValue).toBe(110000);
    // (45 500 + 9 000) / 333 000
    expect(s.totalReturnPct).toBeCloseTo(16.37, 2);
  });

  it("renvoie un rendement nul (null) pour un portefeuille vide", () => {
    const s = summarizePortfolio([], {});
    expect(s.totalReturnPct).toBeNull();
    expect(s.marketValue).toBe(0);
  });
});

describe("outils complémentaires", () => {
  it("quantityHeldBefore compte les titres détenus avant une date de détachement", () => {
    const trades: Trade[] = [
      { id: "1", securityId: "A", side: "achat", date: "2026-01-10", quantity: 100, unitPrice: 10, fees: 0 },
      { id: "2", securityId: "A", side: "vente", date: "2026-03-01", quantity: 40, unitPrice: 10, fees: 0 },
      { id: "3", securityId: "A", side: "achat", date: "2026-05-01", quantity: 10, unitPrice: 10, fees: 0 },
    ];
    expect(quantityHeldBefore(trades, "A", "2026-04-01")).toBe(60);
    expect(quantityHeldBefore(trades, "A", "2026-05-01")).toBe(60);
    expect(quantityHeldBefore(trades, "A", "2026-05-02")).toBe(70);
  });

  it("allocation calcule des pourcentages qui totalisent 100", () => {
    const a = allocation([
      { key: "Télécoms", value: 300 },
      { key: "Banques", value: 100 },
      { key: "Télécoms", value: 100 },
    ]);
    expect(a[0]).toEqual({ key: "Télécoms", value: 400, pct: 80 });
    expect(a.reduce((s, x) => s + x.pct, 0)).toBe(100);
  });

  it("portfolioTimeline valorise le portefeuille à chaque date", () => {
    const trades: Trade[] = [{ id: "1", securityId: "A", side: "achat", date: "2026-01-02", quantity: 10, unitPrice: 100, fees: 0 }];
    const tl = portfolioTimeline(trades, { A: [{ date: "2026-01-02", close: 100 }, { date: "2026-01-03", close: 120 }] }, ["2026-01-01", "2026-01-02", "2026-01-03"]);
    expect(tl.map((x) => x.marketValue)).toEqual([0, 1000, 1200]);
  });
});
