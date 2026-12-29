import { describe, expect, it } from "vitest";
import { addMonths, averageLife, bondSchedule, validateBond, yieldToMaturity, type BondInput } from "./bonds";
import { breakEvenPrice, capitalGainAt, capitalGainScenarios, validateCapitalGain } from "./capital-gain";
import { compoundSchedule, doublingYears, futureValue, monthlyRate } from "./compound";
import { dividendGoal, formatDuration, monthlyNeeded, monthsToTarget, requiredCapital } from "./dividend-goal";
import { evaluateProfile, MAX_SCORE, PROFILE_QUESTIONS, profileFromScore, type Answers } from "./investor-profile";
import { breadthRows, breadthSummary, breadthVerdict } from "./market-breadth";
import { priceLimits, tickFor } from "./price-limits";
import { sharesForIncome, toFieldValue, toToolStocks } from "./real-stock";

// Valeurs de référence calculées indépendamment (Python) — voir l'historique du commit.

describe("intérêts composés", () => {
  it("convertit le taux annuel en taux mensuel équivalent", () => {
    expect(Math.pow(1 + monthlyRate(8), 12)).toBeCloseTo(1.08, 12);
  });

  it("calcule la valeur acquise avec versements mensuels en fin de mois", () => {
    expect(futureValue(1_000_000, 50_000, 8, 120)).toBeCloseTo(11_165_138.66, 1);
    expect(futureValue(1_000_000, 0, 8, 12)).toBeCloseTo(1_080_000, 6);
    expect(futureValue(100_000, 10_000, 0, 24)).toBe(340_000);
  });

  it("produit un tableau annuel cohérent", () => {
    const r = compoundSchedule({ initial: 1_000_000, monthly: 50_000, annualRatePct: 8, years: 10 });
    expect(r.rows).toHaveLength(10);
    expect(r.contributed).toBe(7_000_000);
    expect(r.finalValue).toBeCloseTo(11_165_138.66, 1);
    expect(r.gains).toBeCloseTo(r.finalValue - r.contributed, 6);
    expect(r.rows[0].value).toBeGreaterThan(r.rows[0].contributed);
  });

  it("calcule le temps de doublement exact", () => {
    expect(doublingYears(7.2)).toBeCloseTo(9.9696, 3);
    expect(doublingYears(0)).toBeNull();
  });
});

describe("vivre de ses dividendes", () => {
  it("capital nécessaire = revenu / rendement", () => {
    expect(requiredCapital(6_000_000, 7)).toBeCloseTo(85_714_285.71, 1);
    expect(requiredCapital(6_000_000, 0)).toBeNull();
  });

  it("nombre de mois pour atteindre l'objectif (premier mois où il est atteint)", () => {
    const target = 6_000_000 / 0.07;
    const n = monthsToTarget(target, 5_000_000, 200_000, 7)!;
    expect(n).toBe(195);
    expect(futureValue(5_000_000, 200_000, 7, n)).toBeGreaterThanOrEqual(target);
    expect(futureValue(5_000_000, 200_000, 7, n - 1)).toBeLessThan(target);
    expect(monthsToTarget(target, target, 0, 7)).toBe(0);
    expect(monthsToTarget(target, 0, 0, 7)).toBeNull();
  });

  it("versement mensuel nécessaire pour un horizon donné", () => {
    const target = 6_000_000 / 0.07;
    const c = monthlyNeeded(target, 5_000_000, 7, 180)!;
    expect(c).toBeCloseTo(231_173.35, 1);
    expect(futureValue(5_000_000, c, 7, 180)).toBeCloseTo(target, 2);
    expect(monthlyNeeded(100, 1_000, 7, 12)).toBe(0);
  });

  it("assemble le résultat et formate les durées", () => {
    const r = dividendGoal({ annualIncome: 6_000_000, netYieldPct: 7, initial: 5_000_000, monthly: 200_000, horizonYears: 15 })!;
    expect(r.monthlyIncome).toBe(500_000);
    expect(r.currentIncome).toBeCloseTo(350_000, 6);
    expect(r.monthsToGoal).toBe(195);
    expect(formatDuration(195)).toBe("16 ans et 3 mois");
    expect(formatDuration(12)).toBe("1 an");
    expect(formatDuration(5)).toBe("5 mois");
  });
});

describe("obligations", () => {
  const base: BondInput = { quantity: 1, nominal: 10_000, ratePct: 6.4, years: 4, amortization: "constant", deferralYears: 0, periodsPerYear: 1, taxPct: 0, startDate: null };

  it("amortissement constant annuel : 1 600 FCFA d'intérêts pour 6,4 % sur 4 ans", () => {
    const s = bondSchedule(base);
    expect(s.rows.map((r) => r.interestGross)).toEqual([640, 480, 320, 160].map((v) => expect.closeTo(v, 9)));
    expect(s.totalInterestGross).toBeCloseTo(1_600, 9);
    expect(s.totalPrincipal).toBeCloseTo(10_000, 9);
    expect(s.totalReceived).toBeCloseTo(11_600, 9);
    expect(s.rows.at(-1)!.outstandingEnd).toBe(0);
    expect(averageLife(s, 1)).toBeCloseTo(2.5, 9);
  });

  it("in fine semestriel avec impôt et quantité", () => {
    const s = bondSchedule({ ...base, quantity: 10, ratePct: 6, years: 3, amortization: "in_fine", periodsPerYear: 2, taxPct: 10 });
    expect(s.rows).toHaveLength(6);
    expect(s.totalInterestGross).toBeCloseTo(18_000, 6);
    expect(s.totalInterestNet).toBeCloseTo(16_200, 6);
    expect(s.rows.slice(0, 5).every((r) => r.principal === 0)).toBe(true);
    expect(s.rows[5].principal).toBe(100_000);
  });

  it("amortissement constant avec différé", () => {
    const s = bondSchedule({ ...base, ratePct: 6, years: 5, amortization: "constant_differe", deferralYears: 2 });
    expect(s.rows.map((r) => r.principal)).toEqual([0, 0, 10_000 / 3, 10_000 / 3, expect.closeTo(10_000 / 3, 9)]);
    expect(s.totalInterestGross).toBeCloseTo(2_400, 9);
  });

  it("dates d'échéance à partir de la date de jouissance", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-08-15", 6)).toBe("2027-02-15");
    const s = bondSchedule({ ...base, periodsPerYear: 2, startDate: "2026-03-10" });
    expect(s.rows[0].date).toBe("2026-09-10");
    expect(s.rows.at(-1)!.date).toBe("2030-03-10");
  });

  it("taux de rendement actuariel", () => {
    const atPar = bondSchedule({ ...base, ratePct: 6, years: 3, amortization: "in_fine", periodsPerYear: 2 });
    expect(yieldToMaturity(atPar, 1, 10_000, 2)).toBeCloseTo(6.09, 6);
    const annual = bondSchedule({ ...base, ratePct: 6, years: 3, amortization: "in_fine" });
    expect(yieldToMaturity(annual, 1, 9_500, 1)).toBeCloseTo(7.938, 3);
    expect(yieldToMaturity(annual, 1, 0, 1)).toBeNull();
  });

  it("refuse les saisies incohérentes", () => {
    expect(validateBond(base).ok).toBe(true);
    expect(validateBond({ ...base, amortization: "constant_differe", deferralYears: 4 }).ok).toBe(false);
    expect(validateBond({ ...base, quantity: 1.5 }).ok).toBe(false);
    expect(validateBond({ ...base, periodsPerYear: 3 }).ok).toBe(false);
  });
});

describe("plus ou moins-value", () => {
  const input = { buyPrice: 10_000, quantity: 100, buyFeesPct: 1.2, sellFeesPct: 1.2, taxPct: 10, dividendsPerShare: 500 };

  it("calcule coût, produit, impôt et gain total", () => {
    const r = capitalGainAt(input, 12_000);
    expect(r.cost).toBeCloseTo(1_012_000, 6);
    expect(r.proceeds).toBeCloseTo(1_185_600, 6);
    expect(r.grossGain).toBeCloseTo(173_600, 6);
    expect(r.tax).toBeCloseTo(17_360, 6);
    expect(r.totalGain).toBeCloseTo(206_240, 6);
    expect(r.returnPct).toBeCloseTo(20.3794, 3);
  });

  it("n'impose pas une moins-value", () => {
    const r = capitalGainAt(input, 9_000);
    expect(r.grossGain).toBeLessThan(0);
    expect(r.tax).toBe(0);
  });

  it("cours d'équilibre : aucune perte ni gain hors dividendes", () => {
    const be = breakEvenPrice(input);
    expect(be).toBeCloseTo(10_242.915, 3);
    expect(capitalGainAt({ ...input, dividendsPerShare: 0 }, be).grossGain).toBeCloseTo(0, 6);
  });

  it("scénarios et validation", () => {
    expect(capitalGainScenarios(input).find((s) => s.changePct === 0)!.sellPrice).toBe(10_000);
    expect(validateCapitalGain(input)).toBeNull();
    expect(validateCapitalGain({ ...input, quantity: 0 })).not.toBeNull();
    expect(validateCapitalGain({ ...input, sellFeesPct: 100 })).not.toBeNull();
  });
});

describe("fourchette de fluctuation (±7,5 %)", () => {
  it("retrouve les cours limites observés dans les bulletins officiels", () => {
    // Cas réels du BOC : 15 000 → 16 125 ; 42 000 → 38 850 ; 25 800 → 27 735 ; 27 735 → 29 815
    expect(priceLimits(15_000)!.high).toBe(16_125);
    expect(priceLimits(42_000)!.low).toBe(38_850);
    expect(priceLimits(25_800)!.high).toBe(27_735);
    expect(priceLimits(27_735)!.high).toBe(29_815);
  });

  it("arrondit vers l'intérieur de la fourchette selon le pas", () => {
    const l = priceLimits(4_500)!;
    expect(l.lowExact).toBe(4_162.5);
    expect(l.low).toBe(4_165);
    expect(l.high).toBe(4_835);
    const small = priceLimits(50)!;
    expect(small.tick).toBe(1);
    expect([small.low, small.high]).toEqual([47, 53]);
  });

  it("n'invente pas de pas quand il n'est pas vérifié", () => {
    expect(tickFor(500)).toBeNull();
    const l = priceLimits(500)!;
    expect(l.low).toBeNull();
    expect(l.lowExact).toBe(462.5);
    expect(priceLimits(0)).toBeNull();
  });
});

describe("profil d'investisseur", () => {
  const pick = (index: (n: number) => number): Answers =>
    Object.fromEntries(PROFILE_QUESTIONS.map((q) => [q.id, q.options[index(q.options.length)].value]));

  it("est incomplet tant qu'une réponse manque", () => {
    expect(evaluateProfile({})).toBeNull();
  });

  it("classe les profils selon le score", () => {
    expect(profileFromScore(0)).toBe("prudent");
    expect(profileFromScore(MAX_SCORE)).toBe("dynamique");
    expect(evaluateProfile(pick((n) => n - 1))!.profile).toBe("dynamique");
    expect(evaluateProfile(pick(() => 0))!.profile).toBe("prudent");
  });

  it("applique les garde-fous : sans épargne de précaution, profil prudent et priorité affichée", () => {
    const answers = { ...pick((n) => n - 1), reserve: "none" };
    const r = evaluateProfile(answers)!;
    expect(r.profile).toBe("prudent");
    expect(r.priorities.length).toBe(1);
  });

  it("ne donne jamais de consigne d'achat ou de vente d'une valeur", () => {
    const r = evaluateProfile({ ...pick(() => 1), goal: "quick" })!;
    const text = JSON.stringify(r);
    expect(text).not.toMatch(/achetez|vendez|à acheter|à vendre/i);
    expect(r.courses.length).toBeGreaterThan(0);
  });
});

describe("largeur du marché", () => {
  it("distingue hausse large et hausse étroite", () => {
    expect(breadthVerdict({ date: "2026-12-01", up: 35, down: 6, flat: 5, indexChangePct: 1.2 })).toBe("hausse_large");
    expect(breadthVerdict({ date: "2026-12-02", up: 15, down: 19, flat: 12, indexChangePct: 0.4 })).toBe("hausse_etroite");
    expect(breadthVerdict({ date: "2026-12-03", up: 9, down: 29, flat: 8, indexChangePct: -0.8 })).toBe("baisse_large");
    expect(breadthVerdict({ date: "2026-12-04", up: 20, down: 10, flat: 8, indexChangePct: -0.1 })).toBe("baisse_etroite");
    expect(breadthVerdict({ date: "2026-12-05", up: 1, down: 1, flat: 1, indexChangePct: null })).toBe("inconnu");
  });

  it("calcule la ligne avance-déclin cumulée dans l'ordre chronologique", () => {
    const rows = breadthRows([
      { date: "2026-11-27", up: 21, down: 20, flat: 5, indexChangePct: 0.1 },
      { date: "2026-11-26", up: 9, down: 29, flat: 8, indexChangePct: -1 },
    ]);
    expect(rows.map((r) => r.adLine)).toEqual([-20, -19]);
    expect(rows[0].advanceShare).toBeCloseTo((9 / 38) * 100, 9);
    const s = breadthSummary(rows);
    expect([s.totalUp, s.totalDown, s.broadFalls, s.broadRises]).toEqual([30, 49, 1, 1]);
  });
});

describe("chiffres réels d'une action", () => {
  const quote = { symbol: "SNTS", companyName: "Sonatel", close: 4000, priceDate: "2026-12-24", lastDividendNet: 174, lastDividendDate: "2026-05-26", netYield: 4.35, isDemo: false };

  it("reprend les chiffres publiés sans en inventer, et signale un dividende ancien", () => {
    const [snts, old] = toToolStocks([quote, { ...quote, symbol: "ABJC", companyName: "Abc", lastDividendDate: "2024-06-01" }], "2026-12-29").sort((a, b) => a.symbol.localeCompare(b.symbol)).reverse();
    expect(snts).toMatchObject({ symbol: "SNTS", lastDividendNet: 174, netYield: 4.35, dividendIsOld: false });
    expect(old.dividendIsOld).toBe(true);
    const [none] = toToolStocks([{ ...quote, lastDividendNet: 0, netYield: null }], "2026-12-29");
    expect(none).toMatchObject({ lastDividendNet: null, lastDividendDate: null, netYield: null });
  });

  it("compte les actions nécessaires pour un revenu et formate la saisie", () => {
    expect(sharesForIncome(3_600_000, 174)).toBe(20_690);
    expect(sharesForIncome(1740, 174)).toBe(10);
    expect(sharesForIncome(1000, null)).toBeNull();
    expect(toFieldValue(4.35)).toBe("4,35");
    expect(toFieldValue(6.5)).toBe("6,5");
    expect(toFieldValue(174)).toBe("174");
  });
});

describe("fourchette : opérations qui changent le cours de référence", () => {
  it("signale un détachement à la séance suivante (après un jour férié) ou dans la semaine", async () => {
    const { referenceAdjustment } = await import("./price-limits");
    const events = [
      { date: "2026-12-28", kind: "dividende" as const },
      { date: "2027-03-01", kind: "fractionnement" as const },
    ];
    expect(referenceAdjustment("2026-12-24", "2026-12-28", events)).toEqual({ date: "2026-12-28", kind: "dividende", nextSession: true });
    expect(referenceAdjustment("2026-12-22", "2026-12-23", events)).toEqual({ date: "2026-12-28", kind: "dividende", nextSession: false });
    expect(referenceAdjustment("2026-12-28", "2026-12-29", events)).toBeNull();
  });
});
