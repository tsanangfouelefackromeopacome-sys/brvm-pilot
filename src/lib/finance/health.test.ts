import { describe, expect, it } from "vitest";
import { compareWithIndex, healthFacts, type HealthLine } from "./health";
import type { Trade } from "./portfolio";

const line = (symbol: string, sector: string, country: string, value: number): HealthLine => ({ securityId: symbol, symbol, name: symbol, sector, country, value });
const trade = (side: "achat" | "vente", date: string, quantity: number, unitPrice: number, fees = 0): Trade => ({ id: `${side}-${date}`, securityId: "S", side, date, quantity, unitPrice, fees });

describe("healthFacts", () => {
  it("donne le poids de la 1re ligne, du 1er secteur et compte secteurs et pays", () => {
    const f = healthFacts([line("SNTS", "Télécoms", "Sénégal", 620), line("SGBC", "Finance", "Côte d'Ivoire", 280), line("ORAC", "Télécoms", "Côte d'Ivoire", 100), line("X", "Finance", "Côte d'Ivoire", 0)], { sectors: 7, countries: 8 });
    expect(f.lines).toBe(3);
    expect(f.top).toEqual({ symbol: "SNTS", name: "SNTS", pct: 62 });
    expect(f.top3Pct).toBeNull();
    expect(f.sectors).toBe(2);
    expect(f.countries).toBe(2);
    expect(f.topSector).toEqual({ name: "Télécoms", pct: 72 });
  });

  it("calcule le poids des 3 premières lignes à partir de 4 lignes", () => {
    const f = healthFacts([line("A", "s1", "p", 40), line("B", "s2", "p", 30), line("C", "s3", "p", 20), line("D", "s4", "p", 10)], { sectors: 7, countries: 8 });
    expect(f.top3Pct).toBe(90);
  });
});

describe("compareWithIndex", () => {
  const series = [
    { date: "2026-01-02", value: 100 },
    { date: "2026-03-02", value: 110 },
    { date: "2026-06-01", value: 120 },
    { date: "2026-12-24", value: 132 },
  ];

  it("place les mêmes montants dans l'indice aux mêmes dates (jour sans séance : valeur précédente)", () => {
    // Achat de 10 000 (frais compris) le 4 janvier : indice 100 → 100 parts ; vente nette de 5 500 le 2 mars : indice 110 → -50 parts
    const r = compareWithIndex([trade("achat", "2026-01-04", 99, 100, 100), trade("vente", "2026-03-02", 56, 100, 100)], series, 6000, "2026-12-24");
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(r.since).toBe("2026-01-04");
    expect(r.indexChangePct).toBe(32);
    expect(r.bought).toBe(10000);
    expect(r.soldNet).toBe(5500);
    expect(r.indexValue).toBe(6600); // 50 parts × 132
    expect(r.portfolioGain).toBe(1500); // 6 000 + 5 500 − 10 000
    expect(r.indexGain).toBe(2100);
    expect(r.portfolioGainPct).toBe(15);
    expect(r.indexGainPct).toBe(21);
    expect(r.approximate).toBe(false);
  });

  it("refuse de comparer si l'historique de l'indice commence après le premier achat", () => {
    const r = compareWithIndex([trade("achat", "2025-06-10", 10, 100)], series, 1000, "2026-12-24");
    expect(r).toEqual({ status: "history-too-short", since: "2025-06-10", historyStart: "2026-01-02" });
  });

  it("signale une comparaison approchée quand une vente dépasse la valeur de la réplique", () => {
    const r = compareWithIndex([trade("achat", "2026-01-02", 10, 100), trade("vente", "2026-06-01", 10, 200)], series, 0, "2026-12-24");
    expect(r.status === "ok" && r.approximate).toBe(true);
  });

  it("ne compare rien sans opération", () => {
    expect(compareWithIndex([], series, 0, "2026-12-24")).toEqual({ status: "no-trades" });
  });
});
