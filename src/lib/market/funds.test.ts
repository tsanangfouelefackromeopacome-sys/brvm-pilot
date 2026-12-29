import { describe, expect, it } from "vitest";
import {
  oneYearTargetDate,
  performanceSince,
  ytdTargetDate,
  annualisedPct,
  findFundMentions,
  fundCategoryLabel,
  fundFamily,
  fundLegalForm,
  isStaleNav,
  matchManager,
  navChangePct,
  sinceOriginPct,
} from "./funds";

describe("classement des OPCVM", () => {
  it("range chaque code du BOC dans une famille, sans rien déduire du nom", () => {
    expect(["A", "OCT", "OMLT", "D", "C", "M", "OATC", null].map(fundFamily)).toEqual([
      "actions",
      "obligations",
      "obligations",
      "diversifies",
      "contractuels",
      "autres",
      "autres",
      "autres",
    ]);
  });

  it("affiche la légende du BOC, ou le code tel quel s'il n'y figure pas", () => {
    expect(fundCategoryLabel("OMLT")).toBe("Obligations à moyen et long terme");
    expect(fundCategoryLabel("OATC")).toBe("Code « OATC » (absent de la légende du BOC)");
    expect(fundCategoryLabel(null)).toBe("Non indiquée");
  });

  it("reconnaît FCP et SICAV par le nom ou la liste des SICAV agréées", () => {
    expect(fundLegalForm("FCP SOAGA EPARGNE ACTIONS")).toBe("FCP");
    expect(fundLegalForm("FCPE FORCE PAD")).toBe("FCP");
    expect(fundLegalForm("SICAV Abdou DIOUF")).toBe("SICAV");
    expect(fundLegalForm("WAFI CAPITAL", ["Wafi Capital"])).toBe("SICAV");
    expect(fundLegalForm("ATTIJARI ACTIONS")).toBeNull();
  });
});

describe("calculs sur les valeurs liquidatives", () => {
  it("variation entre deux VL et performance depuis l'origine", () => {
    expect(navChangePct(15543.01, 15580.89)).toBeCloseTo(-0.2431, 3);
    expect(sinceOriginPct(15543.01, 5000)).toBeCloseTo(210.86, 2);
    expect(navChangePct(null, 100)).toBeNull();
    expect(sinceOriginPct(100, null)).toBeNull();
  });

  it("performance annuelle moyenne seulement au-delà d'un an d'historique", () => {
    expect(annualisedPct(1210, "2026-12-01", 1000, "2024-12-01")).toBeCloseTo(10, 1);
    expect(annualisedPct(1100, "2026-12-01", 1000, "2026-06-01")).toBeNull();
    expect(annualisedPct(1100, "2026-12-01", 1000, null)).toBeNull();
  });

  it("signale une VL ancienne selon sa périodicité", () => {
    expect(isStaleNav("2026-12-11", "quotidienne", "2026-12-14")).toBe(false);
    expect(isStaleNav("2026-12-01", "quotidienne", "2026-12-14")).toBe(true);
    expect(isStaleNav("2026-11-27", "hebdomadaire", "2026-12-14")).toBe(false);
    expect(isStaleNav("2026-10-31", "mensuelle", "2026-12-14")).toBe(false);
    expect(isStaleNav(null, "quotidienne", "2026-12-14")).toBe(true);
  });
});

describe("sociétés de gestion et actualités", () => {
  const managers = [
    { id: "1", name: "Société Ouest Africaine de Gestion d'Actifs (SOAGA)", country: "Bénin" },
    { id: "2", name: "NSIA Asset Management", country: "Côte d'Ivoire" },
    { id: "3", name: "PhoenixAfrica Asset Management", country: "Côte d'Ivoire" },
    { id: "4", name: "CGF Gestion", country: "Sénégal" },
  ];

  it("retrouve la SGO agréée derrière le nom abrégé du BOC", () => {
    expect(matchManager("SOAGA-SA", managers)?.id).toBe("1");
    expect(matchManager("NSIA AM", managers)?.id).toBe("2");
    expect(matchManager("PHOENIX AFRICA ASSET MANAGEMENT", managers)?.id).toBe("3");
    expect(matchManager("CGF GESTION", managers)?.id).toBe("4");
    expect(matchManager("INCONNUE AM", managers)).toBeNull();
    expect(matchManager(null, managers)).toBeNull();
  });

  it("rattache une actualité qui cite le nom complet d'un fonds, pas un nom trop vague", () => {
    const funds = [
      { id: "a", name: "FCP WALO" },
      { id: "b", name: "EVOLUTIS" },
      { id: "c", name: "AURORE OPPORTUNITES" },
      { id: "d", name: "FCP SOAGA EPARGNE ACTIONS" },
    ];
    expect(findFundMentions("Avis : modification du règlement du FCP Walo", funds).map((f) => f.id)).toEqual(["a"]);
    expect(findFundMentions("Évolutis : nouvelle valeur", funds)).toEqual([]);
    expect(findFundMentions("Le FCP SOAGA Épargne Actions change de dépositaire", funds).map((f) => f.id)).toEqual(["d"]);
    expect(findFundMentions("FCP WALON", funds)).toEqual([]);
  });
});

describe("performances depuis janvier et sur 1 an", () => {
  it("vise le 31 décembre précédent et le même jour un an plus tôt", () => {
    expect(ytdTargetDate("2026-12-23")).toBe("2025-12-31");
    expect(oneYearTargetDate("2026-12-23")).toBe("2025-12-23");
    expect(oneYearTargetDate("2028-02-29")).toBe("2027-02-28");
  });

  it("calcule la performance depuis la dernière VL publiée au plus tard à la date visée", () => {
    expect(performanceSince(11000, { date: "2025-12-30", nav: 10000 }, "2025-12-31", "quotidienne")).toBeCloseTo(10);
    // Fonds hebdomadaire : VL du 26 décembre acceptée pour le 31
    expect(performanceSince(9500, { date: "2025-12-26", nav: 10000 }, "2025-12-31", "hebdomadaire")).toBeCloseTo(-5);
  });

  it("refuse une référence trop ancienne, postérieure à la date visée ou absente", () => {
    expect(performanceSince(11000, { date: "2025-11-10", nav: 10000 }, "2025-12-31", "quotidienne")).toBeNull();
    expect(performanceSince(11000, { date: "2026-01-02", nav: 10000 }, "2025-12-31", "quotidienne")).toBeNull();
    expect(performanceSince(11000, null, "2025-12-31", "quotidienne")).toBeNull();
    expect(performanceSince(null, { date: "2025-12-31", nav: 10000 }, "2025-12-31", "quotidienne")).toBeNull();
  });

  it("refuse de calculer à travers une rupture de l'historique (division de parts, correction du bulletin)", () => {
    const ref = { date: "2025-12-31", nav: 17_000_000 };
    expect(performanceSince(1_800_000, ref, "2025-12-31", "quotidienne", "2026-07-02")).toBeNull();
    // Rupture antérieure à la référence : sans effet
    expect(performanceSince(18_700_000, ref, "2025-12-31", "quotidienne", "2025-06-10")).toBeCloseTo(10);
  });
});
