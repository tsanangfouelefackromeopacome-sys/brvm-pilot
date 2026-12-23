import { describe, expect, it } from "vitest";
import type { Trade } from "./portfolio";
import {
  convertTradeForSplits,
  heldSplitNote,
  perShareFactorSince,
  sharesAsOf,
  sharesRatioSince,
  splitOperationsLabel,
  splitsLabelSince,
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

describe("convertTradeForSplits — mention affichée sur la transaction", () => {
  const achat = { date: "2025-03-10", quantity: 28, unitPrice: 25000 };

  it("28 actions à 25 000 FCFA = 280 actions à 2 500 FCFA", () => {
    expect(convertTradeForSplits(achat, SONATEL, "2026-12-23")).toEqual({
      quantity: 280,
      unitPrice: 2500,
      ratio: 10,
      splits: SONATEL,
      note: "28 actions saisies = 280 actions depuis le fractionnement 10 pour 1 du 26/10/2026",
    });
    expect(convertTradeForSplits({ ...achat, quantity: 1 }, SONATEL)?.note).toBe("1 action saisie = 10 actions depuis le fractionnement 10 pour 1 du 26/10/2026");
  });

  it("rien à signaler pour une transaction du jour de l'opération ou postérieure, ou avant la date d'effet", () => {
    expect(convertTradeForSplits({ ...achat, date: "2026-10-26" }, SONATEL)).toBeNull();
    expect(convertTradeForSplits(achat, SONATEL, "2026-10-25")).toBeNull();
    expect(convertTradeForSplits(achat, [])).toBeNull();
  });

  it("enchaîne les opérations dans l'ordre chronologique", () => {
    const s: SplitEvent[] = [
      { date: "2020-01-10", newShares: 1, oldShares: 2 },
      { date: "2017-10-26", newShares: 10, oldShares: 1 },
    ];
    const c = convertTradeForSplits({ date: "2017-06-01", quantity: 28, unitPrice: 25000 }, s);
    expect(c?.quantity).toBe(140);
    expect(c?.unitPrice).toBe(5000);
    expect(c?.note).toBe("28 actions saisies = 140 actions depuis le fractionnement 10 pour 1 du 26/10/2017 et le regroupement 1 pour 2 du 10/01/2020");
    expect(sharesRatioSince(s, "2017-06-01")).toBe(5);
    expect(sharesRatioSince(s, "2017-06-01", "2019-12-31")).toBe(10);
    expect(splitOperationsLabel([])).toBe("");
  });

  it("résume la conversion d'une position", () => {
    expect(heldSplitNote({ ...SONATEL[0], quantityBefore: 28, quantityAfter: 280 })).toBe("28 actions détenues avant le fractionnement 10 pour 1 du 26/10/2026 = 280 actions");
  });
});
