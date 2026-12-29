import { describe, expect, it } from "vitest";
import { bollinger, ema, macd, rsi, sma } from "./indicators";

// Exemple de référence du RSI de Wilder (StockCharts, « Relative Strength Index ») : 33 clôtures
const CLOSES = [
  44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89,
  46.03, 45.61, 46.28, 46.28, 46.0, 46.03, 46.41, 46.22, 45.64, 46.21, 46.25,
  45.71, 46.45, 45.78, 45.35, 44.03, 44.18, 44.22, 44.57, 43.42, 42.66, 43.13,
];
const RSI_REF = [
  70.53, 66.32, 66.55, 69.41, 66.36, 57.97, 62.93, 63.26, 56.06, 62.38, 54.71,
  50.42, 39.99, 41.46, 41.87, 45.46, 37.3, 33.08, 37.77,
];

describe("indicateurs techniques", () => {
  it("RSI 14 conforme à l'exemple de référence de Wilder", () => {
    const r = rsi(CLOSES, 14);
    expect(r.slice(0, 14).every((v) => v === null)).toBe(true);
    // Première valeur calculée à la main : hausses 3,34 ÷ 14, baisses 1,40 ÷ 14 → RSI = 100 − 100 / (1 + 3,34 / 1,40)
    expect(r[14]).toBe(Math.round((100 - 100 / (1 + 3.34 / 1.4)) * 100) / 100);
    // La table publiée arrondit ses moyennes intermédiaires : écart inférieur à 0,1 point, qui s'amenuise
    r.slice(14).forEach((v, i) =>
      expect(Math.abs((v as number) - RSI_REF[i])).toBeLessThan(0.1),
    );
    expect(Math.abs((r[32] as number) - RSI_REF[18])).toBeLessThan(0.03);
  });

  it("moyenne mobile simple", () => {
    expect(sma([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
  });

  it("moyenne exponentielle : départ sur la moyenne simple, retard exact de (n − 1) / 2 sur une droite", () => {
    const line = Array.from({ length: 40 }, (_, i) => i);
    const e = ema(line, 12);
    expect(e[10]).toBeNull();
    expect(e[11]).toBe(5.5);
    expect(e[39]).toBeCloseTo(39 - 5.5, 6);
  });

  it("MACD 12-26-9 : 7 points d'écart sur une droite, signal égal, histogramme nul", () => {
    const line = Array.from({ length: 60 }, (_, i) => 100 + i);
    const m = macd(line);
    expect(m.macd[24]).toBeNull();
    expect(m.macd[25]).toBeCloseTo(7, 6);
    expect(m.signal[32]).toBeNull();
    expect(m.signal[33]).toBeCloseTo(7, 6);
    expect(m.histogram[59]).toBeCloseTo(0, 6);
  });

  it("bandes de Bollinger 20 séances, 2 écarts-types (population)", () => {
    const b = bollinger(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(b.middle[19]).toBe(10.5);
    expect(b.upper[19]).toBeCloseTo(10.5 + 2 * Math.sqrt(399 / 12), 3);
    expect(b.lower[19]).toBeCloseTo(10.5 - 2 * Math.sqrt(399 / 12), 3);
    expect(b.upper[18]).toBeNull();
  });

  it("cours sans variation : RSI neutre à 50, bandes confondues", () => {
    const flat = new Array(30).fill(1000);
    expect(rsi(flat)[29]).toBe(50);
    expect(bollinger(flat).upper[29]).toBe(1000);
  });
});
