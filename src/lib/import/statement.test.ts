import { describe, expect, it } from "vitest";
import { buildReviewLines, matchSecurity, type Statement } from "./statement";

const SEC = [
  { id: "snts", symbol: "SNTS", name: "Sonatel" },
  { id: "orac", symbol: "ORAC", name: "Orange Côte d'Ivoire" },
  { id: "sgbc", symbol: "SGBC", name: "Société Générale Côte d'Ivoire" },
  { id: "etit", symbol: "ETIT", name: "Ecobank Transnational Incorporated" },
];
const line = (o: Partial<Statement["lignes"][number]>): Statement["lignes"][number] => ({
  nature: "achat",
  symbole: null,
  libelle: "",
  date: null,
  quantite: null,
  prix_unitaire: null,
  frais: null,
  montant: null,
  ...o,
});
const doc = (lignes: Statement["lignes"], o: Partial<Statement> = {}): Statement => ({ type_document: "historique_operations", nom_sgi: "FGI", date_document: null, lignes, lignes_ignorees: [], ...o });

describe("matchSecurity", () => {
  it("par symbole, puis par nom", () => {
    expect(matchSecurity("snts", "", SEC)?.id).toBe("snts");
    expect(matchSecurity(null, "SONATEL", SEC)?.id).toBe("snts");
    expect(matchSecurity(null, "SOCIETE GENERALE COTE D'IVOIRE", SEC)?.id).toBe("sgbc");
    expect(matchSecurity(null, "Valeur inconnue SA", SEC)).toBeNull();
  });
});

describe("buildReviewLines", () => {
  const today = "2026-12-23";

  it("opération complète : prête à importer (exemple ETIT 733 × 61, frais 447,13)", () => {
    const [l] = buildReviewLines(doc([line({ symbole: "ETIT", libelle: "ECOBANK TRANSNATIONAL", date: "2025-03-10", quantite: 733, prix_unitaire: 61, frais: 447.13 })]), SEC, [], today);
    expect(l).toMatchObject({ include: true, securityId: "etit", side: "achat", date: "2025-03-10", quantity: 733, unitPrice: 61, fees: 447.13, warnings: [] });
    expect(l.label).toBe("ETIT — ECOBANK TRANSNATIONAL");
    const [m] = buildReviewLines(doc([line({ symbole: "ETIT", libelle: "ETIT — ECOBANK", quantite: 1, prix_unitaire: 1 })]), SEC, [], today);
    expect(m.label).toBe("ETIT — ECOBANK");
  });

  it("position d'un relevé : achat au prix de revient, à la date du relevé, sans frais", () => {
    const [l] = buildReviewLines(doc([line({ nature: "position", libelle: "SONATEL", quantite: 280, montant: 700_000, frais: 999 })], { type_document: "releve_portefeuille", date_document: "2026-12-20" }), SEC, [], today);
    expect(l).toMatchObject({ include: true, fromPosition: true, side: "achat", date: "2026-12-20", quantity: 280, unitPrice: 2500, fees: 0 });
  });

  it("prix de revient absent : la ligne reste à compléter (le cours du jour n'est pas utilisé)", () => {
    const [l] = buildReviewLines(doc([line({ nature: "position", symbole: "ORAC", libelle: "ORANGE CI", quantite: 15 })], { date_document: "2026-12-20" }), SEC, [], today);
    expect(l.include).toBe(false);
    expect(l.unitPrice).toBeNull();
    expect(l.warnings.join(" ")).toMatch(/Prix de revient absent/);
  });

  it("société inconnue, date absente ou future, quantité non entière : signalées", () => {
    const [a, b] = buildReviewLines(
      doc([line({ libelle: "SOCIETE X", quantite: 10, prix_unitaire: 1000 }), line({ symbole: "SNTS", libelle: "SONATEL", date: "2027-01-05", quantite: 10.4, prix_unitaire: 2500 })]),
      SEC,
      [],
      today,
    );
    expect(a.include).toBe(false);
    expect(a.warnings.join(" ")).toMatch(/non reconnue.*Date de l'opération absente/);
    expect(b.date).toBe(today);
    expect(b.quantity).toBe(10);
    expect(b.warnings.join(" ")).toMatch(/futur.*non entière/);
  });

  it("déjà présente dans le portefeuille : décochée", () => {
    const existing = [{ securityId: "snts", side: "achat" as const, date: "2026-11-05", quantity: 50, unitPrice: 4000 }];
    const [l] = buildReviewLines(doc([line({ symbole: "SNTS", libelle: "SONATEL", date: "2026-11-05", quantite: 50, prix_unitaire: 4001 })]), SEC, existing, today);
    expect(l.include).toBe(false);
    expect(l.warnings).toContain("Déjà présente dans votre portefeuille.");
  });

  it("position d'un titre déjà saisi dans le portefeuille : décochée", () => {
    const existing = [{ securityId: "orac", side: "achat" as const, date: "2025-01-10", quantity: 5, unitPrice: 14_000 }];
    const [l] = buildReviewLines(doc([line({ nature: "position", symbole: "ORAC", libelle: "ORANGE CI", quantite: 15, prix_unitaire: 14_200 })], { date_document: "2026-12-20" }), SEC, existing, today);
    expect(l.include).toBe(false);
    expect(l.warnings.join(" ")).toMatch(/seconde fois/);
  });

  it("montant net d'une vente sans cours : prix déduit (montant + frais) ÷ quantité", () => {
    const [l] = buildReviewLines(doc([line({ nature: "vente", symbole: "SGBC", libelle: "SGCI", date: "2026-06-01", quantite: 10, montant: 259_000, frais: 1000 })]), SEC, [], today);
    expect(l).toMatchObject({ side: "vente", unitPrice: 26_000, fees: 1000, include: true });
  });
});
