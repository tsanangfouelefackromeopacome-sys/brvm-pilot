import { describe, expect, it } from "vitest";
import { financialsSchema, toFcfa } from "./financials";

describe("comptes des sociétés (saisie administrateur)", () => {
  it("convertit l'unité du document en FCFA et accepte un résultat négatif", () => {
    const parsed = financialsSchema.parse({
      companyId: "6f1c7d1e-3b0a-4c8e-9a51-2f7d0c9b1a11",
      fiscalYear: "2025",
      unit: "millions",
      revenue: "1 234 567,5",
      netIncome: "-2 500",
      equity: "",
      sharesOutstanding: "100 000 000",
      sourceLabel: "Rapport annuel 2025, comptes consolidés",
      sourceUrl: "https://www.brvm.org/fr/rapports-societes-cotees",
    });
    expect(parsed.revenue).toBe(1_234_567.5);
    expect(toFcfa(parsed.revenue, parsed.unit)).toBe(1_234_567_500_000);
    expect(toFcfa(parsed.netIncome, parsed.unit)).toBe(-2_500_000_000);
    expect(toFcfa(parsed.equity, parsed.unit)).toBeNull();
    expect(parsed.sharesOutstanding).toBe(100_000_000);
  });

  it("exige au moins un montant et un lien vers le document", () => {
    const base = {
      companyId: "6f1c7d1e-3b0a-4c8e-9a51-2f7d0c9b1a11",
      fiscalYear: 2025,
      unit: "fcfa",
      revenue: "",
      netIncome: "",
      equity: "",
      sharesOutstanding: "",
      sourceLabel: "Rapport annuel",
    };
    expect(
      financialsSchema.safeParse({
        ...base,
        sourceUrl: "https://exemple.org/rapport.pdf",
      }).success,
    ).toBe(false);
    expect(
      financialsSchema.safeParse({ ...base, revenue: "10", sourceUrl: "" })
        .success,
    ).toBe(false);
    expect(
      financialsSchema.safeParse({
        ...base,
        revenue: "10",
        sourceUrl: "https://exemple.org/rapport.pdf",
      }).success,
    ).toBe(true);
  });
});
