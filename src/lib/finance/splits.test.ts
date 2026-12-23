import { describe, expect, it } from "vitest";
import type { Trade } from "./portfolio";
import { currentHolders, perShareFactorSince, sharesAsOf, splitsLabelSince, type HolderTrade, type SplitEvent } from "./splits";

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

describe("currentHolders", () => {
  const op = (userId: string, date: string, quantity: number, side = "achat", securityId = "snts"): HolderTrade => ({ userId, securityId, side, quantity, date });
  const splits = new Map([["snts", SONATEL]]);

  it("convertit les achats antérieurs au fractionnement avant de déduire une vente", () => {
    // 28 anciennes actions = 280 actuelles ; 280 − 100 = 180 (la somme brute 28 − 100 donnerait −72)
    const trades = [op("ana", "2025-03-10", 28), op("ana", "2026-11-12", 100, "vente")];
    expect(currentHolders(trades, splits)).toEqual(new Set(["ana"]));
    expect(currentHolders(trades, new Map())).toEqual(new Set());
  });

  it("écarte un membre qui a tout revendu, en actions converties", () => {
    const trades = [op("ana", "2025-03-10", 28), op("ana", "2026-11-12", 280, "vente"), op("ben", "2026-10-26", 5)];
    expect(currentHolders(trades, splits)).toEqual(new Set(["ben"]));
  });

  it("tient la position titre par titre", () => {
    // Le fractionnement de SNTS ne s'applique pas à l'autre titre de la société
    const trades = [op("ana", "2025-03-10", 3, "achat", "autre"), op("ana", "2026-11-12", 30, "vente", "autre"), op("ben", "2025-01-02", 4, "achat", "autre"), op("ben", "2026-12-01", 2, "vente", "autre")];
    expect(currentHolders(trades, splits)).toEqual(new Set(["ben"]));
  });
});
