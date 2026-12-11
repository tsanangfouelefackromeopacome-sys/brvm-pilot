import { describe, expect, it } from "vitest";
import { buildSessionRecap, recapNotificationBody, type RecapQuote } from "./session-recap";

const q = (symbol: string, priceDate: string | null, previousClose: number | null, close: number | null, tradedValue = 0, isDemo = false): RecapQuote => ({
  securityId: `id-${symbol}`,
  symbol,
  companyName: `Société ${symbol}`,
  priceDate,
  close,
  previousClose,
  changePct: close != null && previousClose ? Math.round(((close - previousClose) / previousClose) * 10000) / 100 : null,
  tradedValue,
  isDemo,
});

const quotes = [
  q("AAA", "2026-12-10", 1000, 1100, 5_000_000),
  q("BBB", "2026-12-10", 2000, 1900, 3_000_000),
  q("CCC", "2026-12-10", 500, 500, 1_000_000),
  q("DDD", "2026-12-10", 400, 404, 0),
  // Titre non coté à la dernière séance : ignoré
  q("OLD", "2026-12-08", 100, 150, 9_000_000),
];

describe("buildSessionRecap", () => {
  it("résume la dernière séance uniquement", () => {
    const r = buildSessionRecap(quotes);
    expect(r.sessionDate).toBe("2026-12-10");
    expect(r.listed).toBe(4);
    expect([r.up, r.flat, r.down]).toEqual([2, 1, 1]);
    expect(r.tradedValue).toBe(9_000_000);
    expect(r.topGainer?.symbol).toBe("AAA");
    expect(r.topLoser?.symbol).toBe("BBB");
    expect(r.portfolio).toBeNull();
    expect(r.isDemo).toBe(false);
  });

  it("calcule l'effet de la séance sur les titres détenus", () => {
    const r = buildSessionRecap(quotes, [
      { securityId: "id-AAA", quantity: 10 },
      { securityId: "id-BBB", quantity: 5 },
      { securityId: "id-OLD", quantity: 100 },
      { securityId: "id-CCC", quantity: 0 },
    ]);
    // +10 × 100 − 5 × 100 = +500 sur une valeur de veille de 10 × 1000 + 5 × 2000 = 20 000
    expect(r.portfolio?.change).toBe(500);
    expect(r.portfolio?.changePct).toBe(2.5);
    expect(r.portfolio?.moves.map((m) => m.symbol)).toEqual(["AAA", "BBB"]);
    expect(r.portfolio?.moves[1].change).toBe(-500);
  });

  it("liste les favoris non détenus qui ont bougé", () => {
    const r = buildSessionRecap(quotes, [{ securityId: "id-AAA", quantity: 1 }], ["id-AAA", "id-DDD", "id-CCC"]);
    expect(r.watchlist.map((m) => m.symbol)).toEqual(["DDD"]);
  });

  it("signale les données de démonstration et gère l'absence de cotations", () => {
    expect(buildSessionRecap([q("AAA", "2026-12-10", 10, 11, 0, true)]).isDemo).toBe(true);
    const empty = buildSessionRecap([]);
    expect(empty.sessionDate).toBeNull();
    expect(empty.topGainer).toBeNull();
    expect(empty.listed).toBe(0);
  });
});

describe("recapNotificationBody", () => {
  it("reste court et générique", () => {
    const body = recapNotificationBody(buildSessionRecap(quotes), { name: "BRVM Composite", changePct: 0.62 });
    expect(body).toBe("BRVM Composite +0,62 %. 2 hausses, 1 baisse. En tête : AAA +10,00 %. Touchez pour voir le bilan et votre portefeuille.");
    expect(body.length).toBeLessThan(300);
  });
});
