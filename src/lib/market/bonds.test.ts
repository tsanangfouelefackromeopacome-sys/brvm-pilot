import { describe, expect, it } from "vitest";
import { bondSlug, findBondMentions, parseBondName, sovereignCountry, symbolFromSlug } from "./bonds";

const bonds = [
  { id: "1", symbol: "TPCI.O38", name: "TPCI 5,75 % 2019-2026" },
  { id: "2", symbol: "TPCI.O77", name: "TPCI (TX DE BASE + SPREAD)% 2022-2029" },
  { id: "3", symbol: "FEPTC.O5", name: "FCTC EPT 8% 2025-2035" },
  { id: "4", symbol: "FEPTC.O1", name: "FCTC EPT 7 % 2023-2030" },
  { id: "5", symbol: "AFHB.O1", name: "AFRICA HOLDING BOND 7% 2026-2031" },
];
const ids = (title: string) => findBondMentions(title, bonds).map((b) => b.symbol);

describe("obligations : nom officiel, adresses, émetteurs", () => {
  it("lit le taux et les années dans le nom officiel", () => {
    expect(parseBondName("TPCI 5,85% 2025-2032")).toEqual({ couponRate: 5.85, startYear: 2025, endYear: 2032 });
    expect(parseBondName("FCTC EPT 7 % 2023-2030")).toEqual({ couponRate: 7, startYear: 2023, endYear: 2030 });
    // Taux variable, nom tronqué dans le BOC : rien n'est deviné
    expect(parseBondName("TPCI (TX DE BASE + SPREAD)% 2022-2029")).toEqual({ couponRate: null, startYear: 2022, endYear: 2029 });
    expect(parseBondName("ETAT DU SENEGAL 6,40% 2025-202")).toEqual({ couponRate: 6.4, startYear: null, endYear: null });
  });

  it("passe du code à l'adresse de la fiche et inversement", () => {
    expect(bondSlug("TPCI.O77")).toBe("tpci-o77");
    expect(symbolFromSlug("tpci-o77")).toBe("TPCI.O77");
    expect(symbolFromSlug("fdfinbf-o2")).toBe("FDFINBF.O2");
    expect(symbolFromSlug("snts")).toBeNull();
    expect(symbolFromSlug("../admin")).toBeNull();
  });

  it("reconnaît les émetteurs souverains", () => {
    expect(sovereignCountry("TPCI.O77", "TPCI 6% 2023-2030")).toBe("Côte d'Ivoire");
    expect(sovereignCountry("EOS.O23", "ETAT DU SENEGAL 6,60% 2025-2032")).toBe("Sénégal");
    expect(sovereignCountry("ABC.O1", "ETAT DU NIGER 6,5% 2025-2030")).toBe("Niger");
    expect(sovereignCountry("FDFINBF.O2", "FIDELIS FINANCE 7% 2025-2030")).toBeNull();
  });
});

describe("rattachement des avis aux obligations", () => {
  it("par le code cité dans le titre", () => {
    expect(ids("TPCI 5,75 % 2019-2026 (TPCI.O38) : Radiation de la cote")).toEqual(["TPCI.O38"]);
    expect(ids("TPCI.O77 : Suspension de la cotation")).toEqual(["TPCI.O77"]);
    expect(ids("AFRICA HOLDING (AFHB.O1) ; Première cotation")).toEqual(["AFHB.O1"]);
    // « TPCI.O7 » n'est pas « TPCI.O77 »
    expect(ids("TPCI.O7 : Paiement des intérêts")).toEqual([]);
  });

  it("par le nom et les années, sans confondre deux emprunts du même émetteur", () => {
    expect(ids("FCTC EPT 2025-2035 : Notation financière")).toEqual(["FEPTC.O5"]);
    expect(ids("FCTC EPT 2023-2030 : Paiement")).toEqual(["FEPTC.O1"]);
    expect(ids("FCTC EPT : Assemblée générale")).toEqual([]);
    expect(ids("SONATEL 2025-2035 : Dividende")).toEqual([]);
  });
});
