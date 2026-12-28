import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bocVersion, parseBocListing } from "./listing";
import { parseBoc, parseFrLongDate, parseFrNumber, parseFrShortDate, validateBoc } from "./parse";
import { countryFromSymbol, displayNameFromBoc, sectorFromCode, slugify } from "./reference";
import type { PdfPage } from "./types";

const fixture = (name: string) => readFileSync(join(process.cwd(), "tests/fixtures/boc", name), "utf8");
const pages = (name: string) => JSON.parse(fixture(name)) as PdfPage[];

describe("nombres et dates au format français", () => {
  it("lit les montants, pourcentages et décimales sans zéro", () => {
    expect(parseFrNumber("19 052 505 838 283")).toBe(19052505838283);
    expect(parseFrNumber("-0,55 %")).toBe(-0.55);
    expect(parseFrNumber(",92")).toBe(0.92);
    expect(parseFrNumber("8255.63")).toBe(8255.63);
    expect(parseFrNumber("SP")).toBeNull();
    expect(parseFrNumber("1,2,3")).toBeNull();
  });
  it("lit les dates abrégées du BOC", () => {
    expect(parseFrShortDate("7-sept.-26")).toBe("2026-09-07");
    expect(parseFrShortDate("28-déc.-21")).toBe("2021-12-28");
    expect(parseFrShortDate("31-févr.-26")).toBeNull();
    expect(parseFrLongDate("9 Décembre 2026")).toBe("2026-12-09");
    expect(parseFrLongDate("1er Décembre 2026")).toBe("2026-12-01");
    expect(parseFrLongDate("31 février 2026")).toBeNull();
  });
});

describe("Bulletin Officiel de la Cote", () => {
  it("lit le BOC du 7 décembre 2026 (format Reporting Services)", () => {
    const boc = parseBoc(pages("boc_20261207.pages.json"));
    expect(validateBoc(boc, "2026-12-07")).toEqual([]);
    expect(boc.sessionDate).toBe("2026-12-07");
    expect(boc.number).toBe(233);
    expect(boc.quotes).toHaveLength(48);
    expect(boc.market).toMatchObject({ capitalisation: 19052505838283, volume: 731519, tradedValue: 1081089066, upCount: 16, downCount: 25, flatCount: 5, per: 15.53 });
    expect(boc.indices.find((i) => i.code === "BRVM_COMPOSITE")).toMatchObject({ value: 485.85, changePct: -0.55, ytdChangePct: 40.52 });
    expect(boc.indices.find((i) => i.code === "BRVM_SERVICES_FINANCIERS")).toMatchObject({ value: 216.96, companies: 17, per: 14.63 });

    const snts = boc.quotes.find((q) => q.symbol === "SNTS")!;
    expect(snts).toMatchObject({ name: "SONATEL SN", sectorCode: "TEL", compartment: "PRESTIGE", previousClose: 4100, close: 4000, changePct: -2.44, volume: 73053, tradedValue: 297507365, lastDividendNet: 174, lastDividendDate: "2026-05-26", netYield: 4.35, per: 9.67 });
    // Titre suspendu : pas de cours du jour, cours de référence conservé
    expect(boc.quotes.find((q) => q.symbol === "SICC")).toMatchObject({ suspended: true, close: null, referencePrice: 8400, volume: 0 });
    // Cellules vides (nouvelle cotation : ni variation annuelle ni dividende)
    expect(boc.quotes.find((q) => q.symbol === "BBGC")).toMatchObject({ ytdChangePct: null, lastDividendNet: null, per: 15.24 });
    // Nom sur deux lignes
    expect(boc.quotes.find((q) => q.symbol === "SGBC")!.name).toBe("SOCIETE GENERALE COTE D'IVOIRE");
  });

  it("lit un bulletin de 2025 (total en minuscules, PER renvoyé à la ligne)", () => {
    const boc = parseBoc(pages("boc_20250630_2.pages.json"));
    expect(validateBoc(boc, "2025-06-30")).toEqual([]);
    expect(boc.number).toBe(121);
    expect(boc.quotes).toHaveLength(47);
    expect(boc.totals).toEqual({ volume: 837586, tradedValue: 907528777 });
    expect(boc.indices.find((i) => i.code === "BRVM_COMPOSITE")).toMatchObject({ value: 312.04 });
    // « 1 086, » sur la ligne du titre et « 88 » juste dessous : une seule valeur
    expect(boc.quotes.find((q) => q.symbol === "BNBC")).toMatchObject({ close: 1200, netYield: 12.5, per: 1086.88 });
  });

  it("lit un jour de fractionnement : valeurs en morceaux, virgule non décodée, renvoi « (d) » (BOC du 26 octobre 2026)", () => {
    const boc = parseBoc(pages("boc_20261026.pages.json"));
    expect(validateBoc(boc, "2026-10-26")).toEqual([]);
    expect(boc.quotes).toHaveLength(48);
    // « 3 », caractère de contrôle, « 7 % » : rendement de 3,7 % ; cours précédent déjà divisé par 10
    expect(boc.quotes.find((q) => q.symbol === "SNTS")).toMatchObject({ previousClose: 4385, close: 4700, changePct: 7.18, ytdChangePct: 79.94, netYield: 3.7, per: 11.36 });
    expect(boc.quotes.find((q) => q.symbol === "SDSC")).toMatchObject({ name: "AFRICA GLOBAL LOGISTICS CI", previousClose: 2910, close: 3000 });
  });

  it("accepte le premier jour de cotation d'une société (BOC du 24 septembre 2026)", () => {
    const boc = parseBoc(pages("boc_20260924.pages.json"));
    expect(validateBoc(boc, "2026-09-24")).toEqual([]);
    expect(boc.quotes.find((q) => q.symbol === "BBGC")).toMatchObject({ previousClose: null, close: 7255, changePct: null, ytdChangePct: null });
    // Un cours précédent manquant reste refusé pour une société déjà cotée
    const altered = { ...boc, quotes: boc.quotes.map((q) => (q.symbol === "SNTS" ? { ...q, previousClose: null } : q)) };
    expect(validateBoc(altered, "2026-09-24").join(" ")).toMatch(/SNTS \(cours manquant\)/);
  });

  it("laisse vide un PER non décodable au lieu de rejeter la séance (BOC du 2 janvier 2026)", () => {
    const boc = parseBoc(pages("boc_20260102.pages.json"));
    expect(validateBoc(boc, "2026-01-02")).toEqual([]);
    // « 1 » suivi d'un caractère non décodable : PER inconnu, cours et rendement lus normalement
    expect(boc.quotes.find((q) => q.symbol === "BNBC")).toMatchObject({ previousClose: 1410, close: 1365, changePct: -3.19, netYield: 10.99, per: null });
  });

  it("ignore le renvoi « (Ex-d) » coupé sur deux lignes (BOC du 23 avril 2026)", () => {
    const boc = parseBoc(pages("boc_20260423.pages.json"));
    expect(validateBoc(boc, "2026-04-23")).toEqual([]);
    expect(boc.quotes.find((q) => q.symbol === "SAFC")).toMatchObject({ name: "SAFCA CI", previousClose: 5750, close: 5505, lastDividendNet: 23.04, per: 63.76 });
  });

  it("lit le BOC du 9 décembre 2026 (version réimprimée)", () => {
    const boc = parseBoc(pages("boc_20261209_2.pages.json"));
    expect(validateBoc(boc, "2026-12-09")).toEqual([]);
    expect(boc.quotes).toHaveLength(48);
    expect(boc.quotes.find((q) => q.symbol === "NTLC")).toMatchObject({ previousClose: 12005, close: 12700, changePct: 5.79 });
  });

  it("recolle un montant renvoyé à la ligne dans sa cellule (BOC du 14 décembre 2026)", () => {
    const boc = parseBoc(pages("boc_20261214.pages.json"));
    expect(validateBoc(boc, "2026-12-14")).toEqual([]);
    expect(boc.number).toBe(238);
    expect(boc.totals).toEqual({ volume: 716237, tradedValue: 1945647488 });
    // « 1 394 374 » sur la ligne de SONATEL, « 965 » juste en dessous
    expect(boc.quotes.find((q) => q.symbol === "SNTS")).toMatchObject({ volume: 357562, tradedValue: 1394374965, close: 3925 });
  });

  it("refuse un bulletin altéré plutôt que d'importer une donnée fausse", () => {
    const altered = pages("boc_20261207.pages.json").map((p) => p.map((i) => (i.s === "73 053" ? { ...i, s: "73 054" } : i)));
    const problems = validateBoc(parseBoc(altered), "2026-12-07");
    expect(problems.join(" ")).toMatch(/Somme des volumes/);
    expect(validateBoc(parseBoc(pages("boc_20261207.pages.json")), "2026-12-08").join(" ")).toMatch(/Date du bulletin/);
    // Une page sans tableau des actions
    expect(validateBoc(parseBoc([pages("boc_20261207.pages.json")[0]])).length).toBeGreaterThan(0);
  });
});

describe("liste publique des bulletins", () => {
  it("reconnaît la version d'un bulletin republié (fichier « _2 »)", () => {
    expect(bocVersion("https://www.brvm.org/sites/default/files/boc_20261207.pdf")).toBe(1);
    expect(bocVersion("https://www.brvm.org/sites/default/files/boc_20261209_2.pdf")).toBe(2);
    expect(bocVersion("https://www.brvm.org/sites/default/files/boc_20261209_3.pdf")).toBeGreaterThan(bocVersion("https://www.brvm.org/sites/default/files/boc_20261209_2.pdf"));
    expect(bocVersion(null)).toBe(0);
    expect(bocVersion("https://exemple.test/autre.pdf")).toBe(0);
  });

  it("retient la date du titre, vérifiée avec le nom du fichier", () => {
    const entries = parseBocListing(fixture("liste.html"));
    expect(entries[0]).toEqual({
      date: "2026-12-09",
      url: "https://www.brvm.org/sites/default/files/boc_20261209_2.pdf",
      title: "Bulletin Officiel de la Cote du 9 Décembre 2026",
    });
    expect(entries.map((e) => e.date)).toContain("2026-12-07");
    expect(entries.map((e) => e.date)).toContain("2026-12-01");
    expect(entries.every((e) => e.url.startsWith("https://www.brvm.org/sites/default/files/boc_"))).toBe(true);
  });
  it("se fie au nom du fichier quand le titre de la BRVM porte une autre date", () => {
    // Cas réel du 22/12/2026 : titre « 21 Novembre 2026 » pour le fichier du 21 décembre
    const html = `<table><tr class="odd views-row-first"><td class="views-field views-field-title">
            Bulletin Officiel de la Cote du 21 Novembre 2026          </td><td><a href="https://www.brvm.org/sites/default/files/boc_20261221_2.pdf" class="btn-download">Télécharger</a></td></tr>
      <tr><td>Bulletin Officiel de la Cote du 18 Décembre 2026 </td><td><a href="https://www.brvm.org/sites/default/files/boc_20261218.pdf">x</a></td></tr></table>`;
    expect(parseBocListing(html)).toEqual([
      { date: "2026-12-21", url: "https://www.brvm.org/sites/default/files/boc_20261221_2.pdf", title: "Bulletin Officiel de la Cote du 21 Décembre 2026" },
      { date: "2026-12-18", url: "https://www.brvm.org/sites/default/files/boc_20261218.pdf", title: "Bulletin Officiel de la Cote du 18 Décembre 2026" },
    ]);
  });
  it("ignore les liens hors du site officiel", () => {
    const html = `<table><tr><td>Bulletin Officiel de la Cote du 9 Décembre 2026 </td><td><a href="https://exemple.com/boc_20261209.pdf">x</a></td></tr></table>`;
    expect(parseBocListing(html)).toEqual([]);
  });
});

describe("référentiel", () => {
  it("déduit le pays du symbole et le secteur du code officiel", () => {
    expect(countryFromSymbol("SNTS")).toBe("Sénégal");
    expect(countryFromSymbol("ONTBF")).toBe("Burkina Faso");
    expect(countryFromSymbol("ETIT")).toBe("Togo");
    expect(sectorFromCode("FIN")).toBe("Services financiers");
    expect(sectorFromCode("XYZ")).toBeNull();
  });
  it("met en forme les noms et les identifiants", () => {
    expect(displayNameFromBoc("SOCIETE IVOIRIENNE DE BANQUE")).toBe("Societe Ivoirienne de Banque");
    expect(displayNameFromBoc("BICI CI")).toBe("BICI CI");
    expect(slugify("Côte d'Ivoire Énergie")).toBe("cote-d-ivoire-energie");
  });
});
