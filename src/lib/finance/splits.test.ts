import { describe, expect, it } from "vitest";
import { computePosition, summarizePortfolio, validateTradeSequence, type Trade } from "./portfolio";
import {
  adjustPricesForSplits,
  adjustTradesForSplits,
  perShareFactorSince,
  sharesAsOf,
  splitAdjustedSecurities,
  splitsLabelSince,
  tradeSplitNote,
  validateTradesWithSplits,
  type SplitEvent,
} from "./splits";

const SONATEL: SplitEvent[] = [{ date: "2026-10-26", newShares: 10, oldShares: 1 }];
const trade = (date: string, quantity: number, side: Trade["side"] = "achat", securityId = "snts"): Trade => ({
  id: `${date}-${quantity}`,
  securityId,
  side,
  date,
  quantity,
  unitPrice: 1,
  fees: 0,
  createdAt: `${date}T10:00:00Z`,
});

describe("perShareFactorSince", () => {
  it("exprime un dividende versé avant le fractionnement en actions actuelles", () => {
    expect(1740 * perShareFactorSince(SONATEL, "2026-05-22")).toBeCloseTo(174);
    expect(perShareFactorSince(SONATEL, "2026-10-26")).toBe(1);
    expect(perShareFactorSince(SONATEL, "2027-05-20")).toBe(1);
    expect(perShareFactorSince(SONATEL, null)).toBe(1);
  });

  it("enchaîne plusieurs opérations (et un regroupement)", () => {
    const s: SplitEvent[] = [
      { date: "2017-10-26", newShares: 10, oldShares: 1 },
      { date: "2020-01-10", newShares: 1, oldShares: 2 },
    ];
    expect(perShareFactorSince(s, "2017-06-01")).toBeCloseTo(0.2);
    expect(splitsLabelSince(s, "2017-06-01")).toBe("10 pour 1 le 26/10/2017, puis 1 pour 2 le 10/01/2020");
    expect(splitsLabelSince(s, "2021-01-01")).toBeNull();
  });
});

describe("sharesAsOf", () => {
  const trades = [trade("2025-01-15", 28), trade("2026-11-05", 50), trade("2026-12-01", 30, "vente"), trade("2025-02-01", 5, "achat", "autre")];

  it("convertit les actions achetées avant le fractionnement", () => {
    expect(sharesAsOf(trades, "snts", SONATEL)).toBe(28 * 10 + 50 - 30);
  });

  it("actions détenues la veille d'un détachement, dans les termes de cette date", () => {
    // Détachement du 22/05/2026 (avant le fractionnement) : 28 actions anciennes
    expect(sharesAsOf(trades, "snts", SONATEL, "2026-05-22", "2026-05-22")).toBe(28);
    // Détachement en 2027 : toutes les opérations antérieures, en actions nouvelles
    expect(sharesAsOf(trades, "snts", SONATEL, "2027-05-20", "2027-05-20")).toBe(300);
  });

  it("sans fractionnement, simple somme des achats et ventes", () => {
    expect(sharesAsOf(trades, "autre", [])).toBe(5);
  });
});

describe("adjustTradesForSplits", () => {
  const SNTS: SplitEvent[] = [{ date: "2026-10-26", newShares: 10, oldShares: 1 }];
  const splits = new Map([["snts", SNTS]]);
  const trade = (id: string, side: "achat" | "vente", date: string, quantity: number, unitPrice: number, securityId = "snts"): Trade => ({ id, securityId, side, date, quantity, unitPrice, fees: 100 });

  it("convertit les opérations antérieures au fractionnement, coût inchangé", () => {
    const [a, b, c] = adjustTradesForSplits([trade("a", "achat", "2025-05-02", 28, 17_400), trade("b", "achat", "2026-10-26", 10, 1_700), trade("c", "achat", "2025-01-01", 5, 1000, "orac")], splits, "2026-12-23");
    expect(a).toMatchObject({ quantity: 280, unitPrice: 1_740, fees: 100 });
    expect(a.quantity * a.unitPrice).toBe(28 * 17_400);
    expect(b).toMatchObject({ quantity: 10, unitPrice: 1_700 });
    expect(c).toMatchObject({ quantity: 5, unitPrice: 1000 });
  });

  it("une vente après le fractionnement est acceptée, la position est juste", () => {
    const trades = adjustTradesForSplits([trade("a", "achat", "2025-05-02", 28, 17_400), trade("b", "vente", "2026-11-30", 100, 1_800)], splits, "2026-12-23");
    expect(validateTradeSequence(trades)).toBeNull();
    const p = computePosition("snts", trades);
    expect(p.quantity).toBe(180);
    expect(p.averageCost).toBeCloseTo((28 * 17_400 + 100) / 280, 2);
    expect(validateTradeSequence([trade("a", "achat", "2025-05-02", 28, 17_400), trade("b", "vente", "2026-11-30", 100, 1_800)])).not.toBeNull();
  });

  it("fractionnement futur ignoré tant qu'il n'a pas eu lieu", () => {
    const [a] = adjustTradesForSplits([trade("a", "achat", "2025-05-02", 28, 17_400)], splits, "2026-10-25");
    expect(a.quantity).toBe(28);
  });

  it("cours historiques ramenés en actions d'aujourd'hui", () => {
    const h = adjustPricesForSplits([{ date: "2026-10-23", close: 17_500 }, { date: "2026-10-26", close: 1_760 }], SNTS, "2026-12-23");
    expect(h.map((p) => p.close)).toEqual([1_750, 1_760]);
  });

  it("libellé des titres convertis", () => {
    const m = splitAdjustedSecurities([trade("a", "achat", "2025-05-02", 28, 17_400), trade("b", "achat", "2025-01-01", 5, 1000, "orac")], splits, "2026-12-23");
    expect([...m.entries()]).toEqual([["snts", "10 pour 1 le 26/10/2026"]]);
  });
});

describe("Sonatel, 10 pour 1 le 26/10/2026 : 28 actions achetées à 25 000 FCFA en 2025", () => {
  const SNTS: SplitEvent[] = [{ date: "2026-10-26", newShares: 10, oldShares: 1 }];
  const splits = new Map([["snts", SNTS]]);
  const op = (id: string, side: "achat" | "vente", date: string, quantity: number, unitPrice: number): Trade => ({ id, securityId: "snts", side, date, quantity, unitPrice, fees: 0 });
  const achat = op("a", "achat", "2025-03-10", 28, 25_000);

  it("position de 280 actions, PMP 25 000 → 2 500 FCFA, coût de revient inchangé", () => {
    const p = computePosition("snts", adjustTradesForSplits([achat], splits, "2026-12-23"));
    expect(p.quantity).toBe(280);
    expect(p.averageCost).toBe(2500);
    expect(p.costBasis).toBe(700_000);
  });

  it("valorisée 280 × 3 995 FCFA, sans fausse moins-value", () => {
    const s = summarizePortfolio(adjustTradesForSplits([achat], splits, "2026-12-23"), { snts: 3995 });
    expect(s.marketValue).toBe(1_118_600);
    expect(s.unrealizedPnl).toBe(418_600);
  });

  it("vente de 280 actions après le fractionnement acceptée", () => {
    expect(validateTradesWithSplits([achat, op("v", "vente", "2026-11-05", 280, 4000)], splits, "2026-12-23")).toBeNull();
    expect(validateTradeSequence([achat, op("v", "vente", "2026-11-05", 280, 4000)])).toMatch(/Vente impossible/);
  });

  it("un refus précise que les quantités sont en actions d'aujourd'hui", () => {
    expect(validateTradesWithSplits([achat, op("v", "vente", "2026-11-05", 281, 4000)], splits, "2026-12-23")).toBe(
      "Vente impossible le 05/11/2026 : 281 titre(s) vendu(s) pour 280 détenu(s) à cette date. Quantités exprimées en actions d'aujourd'hui, fractionnement d'actions compris.",
    );
    // Sans opération convertie, message inchangé
    expect(validateTradesWithSplits([op("b", "achat", "2026-11-01", 10, 4000), op("v", "vente", "2026-11-05", 11, 4000)], splits, "2026-12-23")).toBe(
      "Vente impossible le 05/11/2026 : 11 titre(s) vendu(s) pour 10 détenu(s) à cette date.",
    );
  });

  it("mention affichée sur l'opération saisie", () => {
    expect(tradeSplitNote(achat, SNTS, "2026-12-23")).toEqual({
      quantity: 280,
      unitPrice: 2500,
      note: "28 actions saisies = 280 actions depuis le fractionnement 10 pour 1 du 26/10/2026",
    });
    expect(tradeSplitNote({ ...achat, quantity: 1 }, SNTS, "2026-12-23")?.note).toBe("1 action saisie = 10 actions depuis le fractionnement 10 pour 1 du 26/10/2026");
    expect(tradeSplitNote({ ...achat, date: "2026-10-26" }, SNTS, "2026-12-23")).toBeNull();
    expect(tradeSplitNote(achat, SNTS, "2026-10-25")).toBeNull();
    expect(tradeSplitNote(achat, [], "2026-12-23")).toBeNull();
  });

  it("dernier cours publié la veille du fractionnement, ramené à l'action d'aujourd'hui", () => {
    expect(adjustPricesForSplits([{ date: "2026-10-23", close: 25_000 }], SNTS, "2026-10-26")[0].close).toBe(2500);
    expect(adjustPricesForSplits([{ date: "2026-10-26", close: 4000 }], SNTS, "2026-10-26")[0].close).toBe(4000);
  });
});
