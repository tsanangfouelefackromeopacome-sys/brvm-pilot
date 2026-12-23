import { describe, expect, it } from "vitest";
import { checkReceivedDividend, dividendYield, estimateDividendIncome, expectedDividendIncome, perShareAmounts, receivedYield, yieldOnCost } from "./dividends";

describe("rendements de dividende", () => {
  it("rendement = dividende annuel / prix de référence × 100", () => {
    expect(dividendYield(500, 10000)).toBe(5);
    expect(dividendYield(600, 10000)).toBe(6);
  });

  it("rendement sur prix de revient", () => {
    expect(yieldOnCost(500, 8000)).toBe(6.25);
  });

  it("rendement perçu sur coût de revient", () => {
    expect(receivedYield(45000, 900000)).toBe(5);
  });

  it("renvoie null si le prix de référence est invalide", () => {
    expect(dividendYield(500, 0)).toBeNull();
    expect(receivedYield(100, 0)).toBeNull();
  });
});

describe("estimation des revenus", () => {
  it("calcule le brut sans inventer de fiscalité", () => {
    const e = estimateDividendIncome(300, 200);
    expect(e.gross).toBe(60000);
    expect(e.estimatedNet).toBeNull();
  });

  it("applique un taux de retenue fourni par l'utilisateur", () => {
    const e = estimateDividendIncome(300, 200, 10);
    expect(e.estimatedTax).toBe(6000);
    expect(e.estimatedNet).toBe(54000);
  });

  it("contrôle la cohérence brut / retenue / net", () => {
    expect(checkReceivedDividend(1000, 100, 900)).toBeNull();
    expect(checkReceivedDividend(1000, 100, 950)).toMatch(/net/);
    expect(checkReceivedDividend(1000, 1200, 0)).toMatch(/retenue/);
  });
});

describe("montants par action (brut, net, IRVM)", () => {
  it("garde les deux montants publiés et en déduit le taux", () => {
    // Sonatel, exercice 2025 : brut 1 933, net 1 740 (IRVM 10 %)
    expect(perShareAmounts(1933, 1740, null)).toEqual({ gross: 1933, net: 1740, rate: 9.98, derived: false });
  });
  it("déduit le net du brut et du taux d'IRVM (avis SGBC : 1 863 FCFA, IRVM 12 %)", () => {
    expect(perShareAmounts(1863, null, 12)).toEqual({ gross: 1863, net: 1639.44, rate: 12, derived: true });
  });
  it("déduit le brut du net publié par la BRVM et du taux", () => {
    expect(perShareAmounts(null, 92, 8).gross).toBe(100);
  });
  it("n'invente rien sans taux", () => {
    expect(perShareAmounts(null, 92, null)).toEqual({ gross: null, net: 92, rate: null, derived: false });
  });
  it("calcule le revenu attendu sur les actions détenues", () => {
    expect(expectedDividendIncome(733, perShareAmounts(null, 0.9, null))).toEqual({ shares: 733, gross: null, net: 659.7 });
    expect(expectedDividendIncome(10, perShareAmounts(1933, 1740, null))).toEqual({ shares: 10, gross: 19330, net: 17400 });
  });
});
