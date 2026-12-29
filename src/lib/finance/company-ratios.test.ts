import { describe, expect, it } from "vitest";
import { financialRatios } from "./company-ratios";

describe("ratios des comptes annuels", () => {
  it("évolution sur un an, marge nette, rentabilité des capitaux propres et bénéfice par action", () => {
    const r = financialRatios([
      {
        fiscal_year: 2025,
        revenue: 1_320_000_000_000,
        net_income: 330_000_000_000,
        equity: 1_100_000_000_000,
        shares_outstanding: 1_000_000_000,
      },
      {
        fiscal_year: 2024,
        revenue: 1_200_000_000_000,
        net_income: 300_000_000_000,
        equity: 1_000_000_000_000,
        shares_outstanding: 100_000_000,
      },
      {
        fiscal_year: 2022,
        revenue: 1_000_000_000_000,
        net_income: -20_000_000_000,
        equity: 900_000_000_000,
        shares_outstanding: null,
      },
    ]);
    const y25 = r.get(2025)!;
    expect(y25.revenueChangePct).toBeCloseTo(10, 10);
    expect(y25.netIncomeChangePct).toBeCloseTo(10, 10);
    expect(y25.netMarginPct).toBeCloseTo(25, 10);
    expect(y25.roePct).toBeCloseTo(30, 10);
    expect(y25.eps).toBe(330);
    // 2023 manquant : pas d'évolution pour 2024 ; perte : pas d'évolution calculée sur cette base
    expect(r.get(2024)!.revenueChangePct).toBeNull();
    expect(r.get(2024)!.eps).toBe(3000);
    expect(r.get(2022)).toEqual({
      revenueChangePct: null,
      netIncomeChangePct: null,
      netMarginPct: -2,
      roePct: (-20_000_000_000 / 900_000_000_000) * 100,
      eps: null,
    });
  });
});
