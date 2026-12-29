import { describe, expect, it } from "vitest";
import { buildCandles } from "./candles";

const rows = [
  // Semaine du lundi 14 décembre 2026
  { date: "2026-12-14", open: 50, close: 51, volume: 1000 },
  { date: "2026-12-15", open: 51, close: 49, volume: 800 },
  { date: "2026-12-16", open: null, close: 49, volume: 0 },
  { date: "2026-12-17", open: 48, close: 48, volume: 500 },
  // Semaine du lundi 21 décembre
  { date: "2026-12-21", open: 47, close: 49, volume: 300 },
  { date: "2026-12-22", open: null, close: 49, volume: 0 },
  { date: "2027-01-04", open: 50, close: 52, volume: 100 },
];

describe("chandeliers à partir des cours d'ouverture et de clôture", () => {
  it("jour : corps ouverture → clôture, sans mèche ; séance sans échange = trait au cours inchangé", () => {
    const days = buildCandles(rows, "jour");
    expect(days[1]).toMatchObject({
      date: "2026-12-15",
      open: 51,
      close: 49,
      high: 51,
      low: 49,
      traded: 1,
    });
    expect(days[2]).toMatchObject({
      date: "2026-12-16",
      open: 49,
      close: 49,
      high: 49,
      low: 49,
      traded: 0,
    });
  });

  it("semaine : ouverture de la 1re séance échangée, dernière clôture, extrêmes des ouvertures et clôtures", () => {
    const weeks = buildCandles(rows, "semaine");
    expect(weeks).toHaveLength(3);
    expect(weeks[0]).toEqual({
      date: "2026-12-14",
      end: "2026-12-17",
      open: 50,
      close: 48,
      high: 51,
      low: 48,
      volume: 2300,
      traded: 3,
      sessions: 4,
    });
    expect(weeks[1]).toMatchObject({
      date: "2026-12-21",
      open: 47,
      close: 49,
      high: 49,
      low: 47,
    });
  });

  it("mois et trimestre", () => {
    expect(
      buildCandles(rows, "mois").map((c) => [
        c.date,
        c.open,
        c.close,
        c.high,
        c.low,
      ]),
    ).toEqual([
      ["2026-12-14", 50, 49, 51, 47],
      ["2027-01-04", 50, 52, 52, 50],
    ]);
    expect(buildCandles(rows, "trimestre")).toHaveLength(2);
  });
});
