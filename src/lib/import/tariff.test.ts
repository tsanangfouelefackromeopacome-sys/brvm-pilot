import { describe, expect, it } from "vitest";
import { interpretTariffSheet, type TariffSheet } from "./tariff";

const sheet = (o: Partial<TariffSheet>): TariffSheet => ({
  type_document: "grille_tarifaire",
  nom_sgi: "ECOBANK INVESTMENT CORPORATION",
  date_document: null,
  courtage_achat_pct: null,
  courtage_vente_pct: null,
  courtage_minimum_fcfa: null,
  taxe_sur_courtage_pct: null,
  commissions_brvm_dcbr_incluses: null,
  taux_global_pct: null,
  montant_brut_operation: null,
  total_frais_operation: null,
  remarques: null,
  ...o,
});

describe("interpretTariffSheet", () => {
  it("grille EIC : courtage 1 % + commissions BRVM/DC/BR à part", () => {
    const r = interpretTariffSheet(sheet({ courtage_achat_pct: 1, commissions_brvm_dcbr_incluses: false }));
    expect(r.schedule).toEqual({ mode: "detail", buyPct: 1, sellPct: 1, minCommission: null, taxPct: 0, marketFeesIncluded: false });
    expect(r.brokerName).toBe("ECOBANK INVESTMENT CORPORATION");
  });

  it("avis d'opéré : taux réellement payé (447,13 ÷ 44 713 = 1 %)", () => {
    const r = interpretTariffSheet(sheet({ type_document: "avis_opere", nom_sgi: "FGI", montant_brut_operation: 44_713, total_frais_operation: 447.13 }));
    expect(r.schedule).toEqual({ mode: "global", buyPct: 1, sellPct: 1, minCommission: null, taxPct: 0 });
    expect(r.notes[0].replace(/\u202f/g, " ")).toBe("Taux déduit de l'avis d'opéré : frais 447,13 FCFA pour 44 713 FCFA d'opération.");
  });

  it("taux invraisemblables ignorés, document hors sujet signalé", () => {
    expect(interpretTariffSheet(sheet({ courtage_achat_pct: 45 })).schedule).toBeNull();
    expect(interpretTariffSheet(sheet({ type_document: "autre" })).schedule).toBeNull();
    const r = interpretTariffSheet(sheet({ courtage_achat_pct: 0.9, taxe_sur_courtage_pct: 18, courtage_minimum_fcfa: 2500, date_document: "2025-13-40" }));
    expect(r.schedule).toMatchObject({ buyPct: 0.9, sellPct: 0.9, taxPct: 18, minCommission: 2500 });
    expect(r.documentDate).toBeNull();
    expect(r.notes.join(" ")).toMatch(/ne précise pas/);
  });
});
