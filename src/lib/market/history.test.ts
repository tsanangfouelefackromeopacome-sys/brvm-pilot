import { describe, expect, it } from "vitest";
import { availablePeriods, changeSince, lastDays, shiftDays, yearStats } from "./history";

/** Une clôture par jour ouvré entre deux dates, avec une valeur calculée. */
function series(from: string, to: string, value: (i: number) => number) {
  const out: { date: string; close: number }[] = [];
  for (let d = from, i = 0; d <= to; d = shiftDays(d, 1)) {
    const day = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (day !== 0 && day !== 6) out.push({ date: d, close: value(i++) });
  }
  return out;
}

describe("périodes des graphiques", () => {
  it("ne propose que les périodes qui montrent une courbe différente", () => {
    expect(availablePeriods([])).toEqual([]);
    expect(availablePeriods(series("2026-11-26", "2026-12-24", () => 100))).toEqual(["1M"]);
    expect(availablePeriods(series("2026-08-01", "2026-12-24", () => 100))).toEqual(["1M", "3M", "6M"]);
    expect(availablePeriods(series("2025-01-02", "2026-12-24", () => 100))).toEqual(["1M", "3M", "6M", "1A", "2A"]);
  });

  it("garde les points des derniers jours", () => {
    const s = series("2026-01-01", "2026-12-24", () => 1);
    expect(lastDays(s, 31)[0].date).toBe("2026-11-23");
    expect(lastDays([], 31)).toEqual([]);
  });
});

describe("chiffres sur un an", () => {
  it("donne le plus haut, le plus bas et la variation sur 12 mois", () => {
    // Cours de 1 000 à 2 000 FCFA sur deux ans, avec un creux à 500 en mars 2026
    const s = series("2025-01-02", "2026-12-24", (i) => 1000 + i * 2).map((p) => (p.date === "2026-03-10" ? { ...p, close: 500 } : p));
    const y = yearStats(s)!;
    expect(y.full).toBe(true);
    expect(y.to).toBe("2026-12-24");
    expect(y.low).toBe(500);
    expect(y.lowDate).toBe("2026-03-10");
    expect(y.highDate).toBe("2026-12-24");
    const ref = s.filter((p) => p.date <= "2025-12-24").pop()!;
    expect(y.changePct).toBeCloseTo((s[s.length - 1].close / ref.close - 1) * 100, 2);
  });

  it("indique la période réellement couverte quand l'historique est plus court", () => {
    const y = yearStats(series("2026-11-26", "2026-12-24", (i) => 100 + i))!;
    expect(y.full).toBe(false);
    expect(y.from).toBe("2026-11-26");
    expect(y.changePct).toBeNull();
    expect(yearStats([])).toBeNull();
  });

  it("compare un cours d'avant fractionnement en actions d'aujourd'hui", () => {
    const sonatel = [{ date: "2026-10-26", newShares: 10, oldShares: 1 }];
    // 25 000 FCFA avant le fractionnement 10 pour 1 = 2 500 FCFA par action actuelle
    expect(changeSince(2750, 25000, "2025-12-24", sonatel)).toBe(10);
    expect(changeSince(2750, 2500, "2026-11-02", sonatel)).toBe(10);
    expect(changeSince(null, 2500, "2026-11-02")).toBeNull();
  });
});
