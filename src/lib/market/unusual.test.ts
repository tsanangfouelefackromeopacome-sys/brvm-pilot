import { describe, expect, it } from "vitest";
import { unusualMoves, type UnusualRow } from "./unusual";

const dates = Array.from(
  { length: 21 },
  (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`,
);
const day = dates[20];
const series = (
  id: string,
  last: Partial<UnusualRow>,
  base: Partial<UnusualRow> = {},
): UnusualRow[] =>
  dates.map((date, i) => ({
    securityId: id,
    date,
    changePct: i % 2 ? 1 : -1,
    volume: 1000,
    tradedValue: 1_000_000,
    suspended: false,
    ...base,
    ...(i === 20 ? last : {}),
  }));

describe("hors de l'ordinaire", () => {
  it("retient une variation d'au moins 3 fois la moyenne et d'au moins 3 %", () => {
    const moves = unusualMoves(
      [
        ...series("A", { changePct: 7.5 }),
        ...series("B", { changePct: 2.9 }),
        ...series("C", { changePct: -3 }),
      ],
      day,
    );
    expect(moves).toEqual([
      {
        securityId: "A",
        kind: "variation",
        value: 7.5,
        average: 1,
        ratio: 7.5,
        tradedValue: 1_000_000,
      },
      {
        securityId: "C",
        kind: "variation",
        value: -3,
        average: 1,
        ratio: 3,
        tradedValue: 1_000_000,
      },
    ]);
  });

  it("retient un volume d'au moins 5 fois la moyenne et 5 millions de FCFA échangés", () => {
    const moves = unusualMoves(
      [
        ...series("A", { changePct: 0, volume: 6000, tradedValue: 6_000_000 }),
        ...series("B", { changePct: 0, volume: 6000, tradedValue: 4_000_000 }),
        ...series("C", { changePct: 0, volume: 4000, tradedValue: 8_000_000 }),
      ],
      day,
    );
    expect(moves).toEqual([
      {
        securityId: "A",
        kind: "volume",
        value: 6000,
        average: 1000,
        ratio: 6,
        tradedValue: 6_000_000,
      },
    ]);
  });

  it("ramène les volumes d'avant un fractionnement à l'action actuelle", () => {
    const rows = series("A", {
      changePct: 0,
      volume: 30_000,
      tradedValue: 90_000_000,
    }).map((r, i) => (i >= 15 && i < 20 ? { ...r, volume: 10_000 } : r));
    // Fractionnement 10 pour 1 le 16/11 : 1 000 titres avant = 10 000 titres d'aujourd'hui
    expect(
      unusualMoves(
        rows,
        day,
        new Map([["A", [{ date: "2026-11-16", newShares: 10, oldShares: 1 }]]]),
      ),
    ).toEqual([]);
    expect(unusualMoves(rows, day).map((m) => m.kind)).toEqual(["volume"]);
  });

  it("ignore une action suspendue ou sans 20 séances précédentes", () => {
    expect(
      unusualMoves(series("A", { changePct: 7.5, suspended: true }), day),
    ).toEqual([]);
    expect(unusualMoves(series("A", { changePct: 7.5 }).slice(5), day)).toEqual(
      [],
    );
  });
});
