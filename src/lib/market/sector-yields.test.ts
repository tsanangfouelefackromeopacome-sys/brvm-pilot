import { describe, expect, it } from "vitest";
import { sectorYields } from "./sector-yields";

const row = (
  symbol: string,
  sector: string,
  netYield: number | null,
  lastDividendDate: string | null,
) => ({ symbol, sector, netYield, lastDividendDate });

describe("rendement net par secteur", () => {
  it("médiane et écart des rendements publiés, dividendes de plus de 18 mois écartés, rendements de plus de 20 % signalés", () => {
    const { sectors, market, high } = sectorYields(
      [
        row("S1", "Banques", 6, "2026-06-01"),
        row("S2", "Banques", 8, "2026-07-01"),
        row("S3", "Banques", 10, "2026-08-01"),
        row("S4", "Banques", 12, "2024-01-15"),
        row("S5", "Agriculture", null, null),
        row("S6", "Agriculture", 5, "2026-05-01"),
        row("S7", "Agriculture", 7, "2026-05-02"),
        row("S8", "Industriels", 125.11, "2025-09-30"),
      ],
      "2026-12-24",
    );
    expect(sectors).toEqual([
      {
        sector: "Agriculture",
        listed: 3,
        counted: 2,
        median: 6,
        min: 5,
        max: 7,
      },
      { sector: "Banques", listed: 4, counted: 3, median: 8, min: 6, max: 10 },
      {
        sector: "Industriels",
        listed: 1,
        counted: 1,
        median: 125.11,
        min: 125.11,
        max: 125.11,
      },
    ]);
    expect(market).toMatchObject({ listed: 8, counted: 6, median: 7.5 });
    expect(high).toEqual([{ symbol: "S8", netYield: 125.11 }]);
  });
});
