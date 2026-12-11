import { describe, expect, it } from "vitest";
import { checkReceivedDividend, dividendYield, estimateDividendIncome, receivedYield, yieldOnCost } from "./dividends";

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
