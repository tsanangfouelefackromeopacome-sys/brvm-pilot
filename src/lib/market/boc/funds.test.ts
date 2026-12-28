import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FundFormatError, fundKey, fundSlug, parseBocFunds, parseFundDate, validateBocFunds } from "./funds";
import { thinLines } from "./pdf";
import type { FundPdfPage } from "./types";

// Pages OPCVM (21 et 22) du Bulletin Officiel de la Cote public du 14 décembre 2026 : textes et traits
const pages = () => JSON.parse(readFileSync(join(process.cwd(), "tests/fixtures/boc/boc_20261214.opcvm.json"), "utf8")) as FundPdfPage[];
const read = () => parseBocFunds(pages(), "2026-12-14");
const byName = (name: string) => read().funds.find((f) => f.name === name);

describe("OPCVM du Bulletin Officiel de la Cote", () => {
  it("lit une page de suite sans en-têtes de colonnes (BOC du 10 novembre 2026)", () => {
    const later = JSON.parse(readFileSync(join(process.cwd(), "tests/fixtures/boc/boc_20261110.opcvm.json"), "utf8")) as FundPdfPage[];
    const data = parseBocFunds(later, "2026-11-10");
    expect(data.funds).toHaveLength(133);
    expect(validateBocFunds(data)).toEqual([]);
    expect(data.funds.find((f) => f.name === "FCP BAM TRESOR")).toMatchObject({ manager: "BAOBAB ASSET", nav: 12153.38, navDate: "2026-11-05", previousNav: 12144.9 });
    // Sans page précédente pour donner les colonnes, la page de suite est refusée
    expect(() => parseBocFunds(later.slice(1), "2026-11-10")).toThrow(FundFormatError);
  });

  it("lit les 135 fonds, classés par périodicité, et passe les contrôles", () => {
    const data = read();
    expect(data.funds).toHaveLength(135);
    expect(validateBocFunds(data)).toEqual([]);
    const count = (p: string) => data.funds.filter((f) => f.periodicity === p).length;
    expect([count("quotidienne"), count("hebdomadaire"), count("mensuelle")]).toEqual([76, 56, 3]);
    expect(new Set(data.funds.map((f) => f.manager)).size).toBe(24);
    expect(data.funds.every((f) => f.manager)).toBe(true);
    const categories = Object.fromEntries([...new Set(data.funds.map((f) => f.category))].map((c) => [c, data.funds.filter((f) => f.category === c).length]));
    expect(categories).toEqual({ D: 59, OMLT: 36, A: 18, OCT: 7, O: 7, M: 5, OATC: 2, OPCR: 1 });
  });

  it("lit une ligne complète : valeurs, dates, catégorie, société de gestion et dépositaire", () => {
    expect(byName("FCP SOAGA EPARGNE ACTIONS")).toMatchObject({
      key: "FCP SOAGA EPARGNE ACTIONS",
      manager: "SOAGA-SA",
      depositary: "SGI-BOA CAPITAL SECURITIES",
      category: "A",
      periodicity: "quotidienne",
      originValue: 5000,
      originDate: "2020-03-11",
      previousNav: 15580.89,
      previousNavDate: "2026-12-10",
      nav: 15543.01,
      navDate: "2026-12-11",
    });
  });

  it("sépare les lignes fusionnées sans trait entre elles (fonds SOAGA)", () => {
    const soaga = read().funds.filter((f) => f.manager === "SOAGA-SA");
    expect(soaga.map((f) => f.name)).toEqual(expect.arrayContaining(["FCP SOAGA EPARGNE ACTIVE", "FCP SOAGA EPARGNE SERENITE", "FCP SOAGA TRESORERIE", "SICAV Abdou DIOUF"]));
    expect(soaga).toHaveLength(11);
    expect(new Set(soaga.map((f) => f.nav)).size).toBe(11);
  });

  it("attribue à chaque ligne son propre dépositaire dans un bloc partagé", () => {
    expect(byName("AURORE OPPORTUNITES")?.depositary).toBe("UBA CI");
    expect(byName("NSIA FONDS DIVERSIFIE")?.depositary).toBe("BOA CI");
    expect(byName("FCP UCA DOGUICIMI")?.depositary).toBe("UNITED CAPITAL FOR AFRICA");
    expect(byName("FCP ACTIONS PHARMACIE")).toMatchObject({ manager: "CGF GESTION", depositary: "CGF BOURSE" });
  });

  it("signale les erreurs du bulletin sans inventer de valeur (FCP SDE)", () => {
    const data = read();
    expect(data.warnings).toEqual(
      expect.arrayContaining([expect.stringContaining("FCP SDE : date de la valeur liquidative illisible"), expect.stringContaining("FCP SDE : date d'origine incohérente")]),
    );
    // Valeur gardée sans date : elle n'est pas enregistrée dans l'historique (voir toFundPayload)
    expect(data.funds.find((f) => f.name === "FCP SDE")).toMatchObject({ originDate: null, nav: 2968.25, navDate: null });
  });

  it("ignore une valeur liquidative datée après la séance", () => {
    const data = parseBocFunds(pages(), "2026-12-05");
    expect(data.funds.find((f) => f.name === "FCP SOAGA EPARGNE ACTIONS")).toMatchObject({ nav: 15543.01, navDate: null });
    expect(data.warnings.join(" ")).toContain("datée après la séance");
  });

  it("refuse un tableau dont les colonnes ne sont pas reconnues", () => {
    expect(() => parseBocFunds(pages().map((p) => ({ ...p, lines: [] })), "2026-12-14")).toThrow(FundFormatError);
    expect(() => parseBocFunds([], "2026-12-14")).toThrow(FundFormatError);
  });

  it("refuse des valeurs qui ne concordent plus avec les variations publiées", () => {
    const data = read();
    for (const f of data.funds) if (f.nav) f.nav *= 1.5;
    expect(validateBocFunds(data).join(" ")).toContain("Variations recalculées différentes");
    expect(validateBocFunds({ funds: data.funds.slice(0, 10), warnings: [] }).join(" ")).toContain("Seulement 10 OPCVM");
  });
});

describe("noms et dates des OPCVM", () => {
  it("normalise les noms (accents, ponctuation, casse) et en tire l'adresse de la fiche", () => {
    expect(fundKey("SICAV Abdou DIOUF")).toBe("SICAV ABDOU DIOUF");
    expect(fundKey("FCP LIQUIDITE-OPTIMUM")).toBe("FCP LIQUIDITE OPTIMUM");
    expect(fundKey(" Fonds  Épargne d'Or ")).toBe("FONDS EPARGNE D OR");
    expect(fundSlug(fundKey("FCP IFC-BOAD"))).toBe("fcp-ifc-boad");
  });

  it("lit les dates du bulletin", () => {
    expect(parseFundDate("11/12/2026")).toBe("2026-12-11");
    expect(parseFundDate("01/07/26")).toBe("2026-07-01");
    expect(parseFundDate("31/02/2026")).toBeNull();
    expect(parseFundDate("46 366,00")).toBeNull();
  });
});

describe("traits du tableau dans le PDF", () => {
  const OPS = { save: 10, restore: 11, transform: 12, constructPath: 91, stroke: 20, fill: 22, eoFill: 23, endPath: 28 };
  const path = (op: number, box: number[]) => [op, null, box];

  it("garde les traits fins dessinés, déplacés par la matrice courante, sans doublon", () => {
    const lines = thinLines(
      {
        fnArray: [91, 91, 91, 10, 12, 91, 11, 91, 91],
        argsArray: [
          path(22, [21, 100, 21.4, 300]), // trait vertical
          path(20, [21, 100, 21.4, 300]), // le même, contour
          path(28, [50, 100, 50.4, 300]), // zone de découpe : ignorée
          null,
          [1, 0, 0, 1, 10, 5],
          path(22, [30, 200, 130, 200.5]), // trait horizontal décalé de (10, 5)
          null,
          path(22, [0, 0, 80, 40]), // rectangle plein : pas un trait
          path(22, [60, 60, 61, 61]), // point : trop court
        ],
      },
      OPS,
    );
    expect(lines).toEqual([
      { x0: 21, y0: 100, x1: 21.4, y1: 300 },
      { x0: 40, y0: 205, x1: 140, y1: 205.5 },
    ]);
  });
});
