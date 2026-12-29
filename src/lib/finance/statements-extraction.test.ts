import { describe, expect, it } from "vitest";
import {
  checkStatements,
  type StatementsReading,
} from "./statements-extraction";

const reading = (o: Partial<StatementsReading> = {}): StatementsReading => ({
  contient_etats_financiers_annuels: true,
  exercice: 2025,
  perimetre: "consolides",
  unite: "millions",
  libelle_revenus: "Chiffre d'affaires",
  revenus: 1_650_000,
  resultat_net: 380_000,
  capitaux_propres: 1_200_000,
  nombre_actions: 1_000_000_000,
  revenus_exercice_precedent: 1_550_000,
  resultat_net_exercice_precedent: 340_000,
  pages: "12, 14",
  ...o,
});

describe("états financiers lus par l'IA : contrôles avant proposition", () => {
  it("convertit dans l'unité du document et ne signale rien quand tout concorde", () => {
    const c = checkStatements(reading(), {
      expectedYear: 2025,
      prior: { revenue: 1_550_000_000_000, netIncome: 340_000_000_000 },
      bocEps: 380,
    });
    expect(c.ok).toBe(true);
    expect(c.warnings).toEqual([]);
    expect(c.values).toMatchObject({
      fiscalYear: 2025,
      revenue: 1_650_000_000_000,
      netIncome: 380_000_000_000,
      equity: 1_200_000_000_000,
      shares: 1_000_000_000,
      unitLabel: "millions de FCFA",
    });
  });

  it("refuse un document sans états financiers, un exercice inattendu ou une unité inconnue", () => {
    expect(
      checkStatements(reading({ contient_etats_financiers_annuels: false }), {
        expectedYear: 2025,
      }),
    ).toMatchObject({ ok: false });
    expect(
      checkStatements(reading({ exercice: 2024 }), { expectedYear: 2025 })
        .reason,
    ).toBe("Exercice lu (2024) différent de celui du titre (2025).");
    expect(
      checkStatements(reading({ unite: null }), { expectedYear: 2025 }).reason,
    ).toMatch(/Unité/);
  });

  it("signale une erreur d'unité probable, un N-1 différent et un bénéfice par action éloigné du BOC", () => {
    // Montants lus en milliers alors qu'ils étaient en millions : tout est 1 000 fois trop petit
    const c = checkStatements(reading({ unite: "milliers" }), {
      expectedYear: 2025,
      prior: { revenue: 1_550_000_000_000, netIncome: 340_000_000_000 },
      bocEps: 380,
    });
    expect(c.ok).toBe(true);
    expect(c.warnings).toEqual([
      "Revenus de l'exercice précédent différents de ceux déjà enregistrés.",
      "Résultat de l'exercice précédent différent de celui déjà enregistré.",
      "Bénéfice par action éloigné de celui du BOC (cours ÷ PER) : vérifiez l'unité, le nombre d'actions ou l'exercice.",
    ]);
    expect(
      checkStatements(reading({ resultat_net: 2_000_000 }), {
        expectedYear: 2025,
      }).warnings,
    ).toContain(
      "Résultat net supérieur aux revenus : vérifiez les lignes lues.",
    );
  });
});
