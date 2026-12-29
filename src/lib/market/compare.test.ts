import { describe, expect, it } from "vitest";
import { base100, liquidity } from "./compare";

describe("comparaison en base 100", () => {
  it("part de la première séance commune et garde le dernier cours connu", () => {
    const { rows, start } = base100(
      [
        {
          symbol: "AAA",
          points: [
            { date: "2026-01-02", close: 1000 },
            { date: "2026-01-05", close: 1100 },
            { date: "2026-01-07", close: 1200 },
          ],
        },
        {
          symbol: "BBB",
          points: [
            { date: "2026-01-05", close: 500 },
            { date: "2026-01-06", close: 450 },
          ],
        },
      ],
      "2026-01-01",
    );
    expect(start).toBe("2026-01-05");
    expect(rows).toEqual([
      { date: "2026-01-05", AAA: 100, BBB: 100 },
      { date: "2026-01-06", AAA: 100, BBB: 90 },
      { date: "2026-01-07", AAA: 109.09, BBB: 90 },
    ]);
  });

  it("reprend le dernier cours d'avant la période comme point de départ", () => {
    const { rows, start } = base100(
      [
        {
          symbol: "AAA",
          points: [
            { date: "2025-12-30", close: 800 },
            { date: "2026-01-06", close: 1000 },
          ],
        },
        { symbol: "BBB", points: [{ date: "2026-01-05", close: 200 }] },
      ],
      "2026-01-01",
    );
    expect(start).toBe("2026-01-05");
    expect(rows[1]).toEqual({ date: "2026-01-06", AAA: 125, BBB: 100 });
  });
});

describe("base 100 : même départ que la variation sur un an", () => {
  it("part de la dernière séance à la date de départ ou avant", () => {
    const { rows, start } = base100(
      [
        {
          symbol: "AAA",
          points: [
            { date: "2025-12-23", close: 90 },
            { date: "2025-12-24", close: 100 },
            { date: "2026-12-24", close: 160 },
          ],
        },
        {
          symbol: "BBB",
          points: [
            { date: "2025-12-22", close: 50 },
            { date: "2026-12-24", close: 40 },
          ],
        },
      ],
      "2025-12-24",
    );
    expect(start).toBe("2025-12-24");
    expect(rows[0]).toEqual({ date: "2025-12-24", AAA: 100, BBB: 100 });
    expect(rows.at(-1)).toEqual({ date: "2026-12-24", AAA: 160, BBB: 80 });
  });
});

describe("liquidité récente", () => {
  it("moyenne de la valeur échangée sur les 20 dernières séances, séances sans échange comprises", () => {
    const rows = Array.from({ length: 25 }, (_, i) => ({
      volume: i % 2 ? 0 : 10,
      tradedValue: i % 2 ? 0 : 1000,
    }));
    expect(liquidity(rows)).toEqual({
      sessions: 20,
      tradedSessions: 10,
      averageValue: 500,
    });
    expect(liquidity([])).toBeNull();
  });
});
