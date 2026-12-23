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
import type { SplitEvent } from "./splits";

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

describe("fractionnements d'actions — Sonatel, 10 pour 1 le 26/10/2026", () => {
  const SONATEL: SplitEvent[] = [{ date: "2026-10-26", newShares: 10, oldShares: 1 }];
  const splits = new Map([["SNTS", SONATEL]]);
  const s = (p: Partial<Trade> & Pick<Trade, "id" | "side" | "date" | "quantity" | "unitPrice">): Trade => t({ securityId: "SNTS", ...p });
  // Avis d'opéré de 2025 : 28 actions à 25 000 FCFA (anciennes actions)
  const achat2025 = s({ id: "a", side: "achat", date: "2025-03-10", quantity: 28, unitPrice: 25000 });

  it("convertit 28 actions achetées avant l'opération en 280 actions, PMP 25 000 → 2 500", () => {
    const pos = computePosition("SNTS", [achat2025], SONATEL, "2026-12-23");
    expect(pos.quantity).toBe(280);
    expect(pos.averageCost).toBe(2500);
    // Coût de revient total inchangé
    expect(pos.costBasis).toBe(700000);
    expect(pos.totalBought).toBe(700000);
    expect(pos.splitAdjustments).toEqual([{ date: "2026-10-26", newShares: 10, oldShares: 1, quantityBefore: 28, quantityAfter: 280 }]);
  });

  it("laisse les frais et le coût total inchangés", () => {
    const pos = computePosition("SNTS", [{ ...achat2025, fees: 4200 }], SONATEL, "2026-12-23");
    expect(pos.costBasis).toBe(704200);
    expect(pos.totalFees).toBe(4200);
    expect(pos.averageCost).toBe(2515);
  });

  it("ne convertit rien avant la date d'effet, ni sans fractionnement", () => {
    expect(computePosition("SNTS", [achat2025], SONATEL, "2026-10-25")).toMatchObject({ quantity: 28, averageCost: 25000, splitAdjustments: [] });
    expect(computePosition("SNTS", [achat2025]).quantity).toBe(28);
  });

  it("une opération datée du jour du fractionnement est déjà en actions nouvelles", () => {
    const pos = computePosition("SNTS", [achat2025, s({ id: "b", side: "achat", date: "2026-10-26", quantity: 50, unitPrice: 4000 })], SONATEL, "2026-12-23");
    expect(pos.quantity).toBe(330);
    expect(pos.costBasis).toBe(900000);
  });

  it("valorise 280 × 3 995 FCFA et non 28 × 3 995 (plus de fausse moins-value de 90 %)", () => {
    const before = summarizePortfolio([achat2025], { SNTS: 3995 });
    expect(before.unrealizedPnl).toBe(28 * 3995 - 700000);

    const summary = summarizePortfolio([achat2025], { SNTS: 3995 }, { splits, asOf: "2026-12-23", priceDates: { SNTS: "2026-12-23" } });
    const [pos] = summary.positions;
    expect(pos.quantity).toBe(280);
    expect(pos.marketValue).toBe(1118600);
    expect(pos.unrealizedPnl).toBe(418600);
    expect(pos.unrealizedPnlPct).toBeCloseTo(59.8, 2);
    expect(summary.investedAmount).toBe(700000);
  });

  it("ramène à l'action actuelle un cours publié avant l'opération (jour du fractionnement, avant le BOC)", () => {
    const summary = summarizePortfolio([achat2025], { SNTS: 25000 }, { splits, asOf: "2026-10-26", priceDates: { SNTS: "2026-10-23" } });
    expect(summary.positions[0].quantity).toBe(280);
    expect(summary.positions[0].lastPrice).toBe(2500);
    expect(summary.marketValue).toBe(700000);
    expect(summary.unrealizedPnl).toBe(0);
  });

  it("accepte une vente de 280 actions après le fractionnement et calcule la plus-value réalisée", () => {
    const vente = s({ id: "v", side: "vente", date: "2026-11-05", quantity: 280, unitPrice: 4000, fees: 2000 });
    expect(validateTradeSequence([achat2025, vente], splits)).toBeNull();
    // Sans prise en compte du fractionnement, la vente était refusée
    expect(validateTradeSequence([achat2025, vente])).toMatch(/Vente impossible/);

    const pos = computePosition("SNTS", [achat2025, vente], SONATEL, "2026-12-23");
    expect(pos.quantity).toBe(0);
    expect(pos.costBasis).toBe(0);
    // 280 × 4 000 − 2 000 − 700 000
    expect(pos.realizedPnl).toBe(418000);
  });

  it("vente partielle après le fractionnement : PMP de 2 500 FCFA conservé", () => {
    const vente = s({ id: "v", side: "vente", date: "2026-11-05", quantity: 100, unitPrice: 4000 });
    const pos = computePosition("SNTS", [achat2025, vente], SONATEL, "2026-12-23");
    expect(pos.realizedPnl).toBe(150000);
    expect(pos.quantity).toBe(180);
    expect(pos.averageCost).toBe(2500);
    expect(pos.costBasis).toBe(450000);
  });

  it("refuse une vente supérieure aux actions détenues après conversion, en le précisant", () => {
    const err = validateTradeSequence([achat2025, s({ id: "v", side: "vente", date: "2026-11-05", quantity: 281, unitPrice: 4000 })], splits);
    expect(err).toBe("Vente impossible le 05/11/2026 : 281 titre(s) vendu(s) pour 280 détenu(s) à cette date, le fractionnement 10 pour 1 du 26/10/2026 compris.");
    // Une vente antérieure au fractionnement reste comptée en anciennes actions
    expect(validateTradeSequence([achat2025, s({ id: "v", side: "vente", date: "2026-10-20", quantity: 280, unitPrice: 25000 })], splits)).toMatch(/280 titre\(s\) vendu\(s\) pour 28 détenu\(s\)/);
  });

  it("enchaîne un fractionnement puis un regroupement", () => {
    const pos = computePosition("SNTS", [achat2025], [...SONATEL, { date: "2027-03-01", newShares: 1, oldShares: 2 }], "2027-06-01");
    expect(pos.quantity).toBe(140);
    expect(pos.averageCost).toBe(5000);
    expect(pos.splitAdjustments.map((a) => a.quantityAfter)).toEqual([280, 140]);
  });

  it("portfolioTimeline n'affiche pas de chute de valeur le jour du fractionnement", () => {
    const history = { SNTS: [{ date: "2026-10-23", close: 25000 }, { date: "2026-10-26", close: 4000 }, { date: "2026-10-27", close: 4100 }] };
    const dates = ["2026-10-23", "2026-10-26", "2026-10-27"];
    const tl = portfolioTimeline([achat2025], history, dates, splits);
    expect(tl.map((x) => x.marketValue)).toEqual([700000, 1120000, 1148000]);
    expect(tl.map((x) => x.costBasis)).toEqual([700000, 700000, 700000]);
    // Cours de la veille seulement disponible le jour de l'opération : ramené à l'action nouvelle
    expect(portfolioTimeline([achat2025], { SNTS: history.SNTS.slice(0, 1) }, ["2026-10-26"], splits)[0].marketValue).toBe(700000);
  });
});
