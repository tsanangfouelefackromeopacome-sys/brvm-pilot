import { describe, expect, it } from "vitest";
import { perShareAmounts } from "@/lib/finance/dividends";
import { interpretNotice, type DividendNotice } from "./dividend-notice";

const base: DividendNotice = {
  est_avis_de_paiement_de_dividendes: true,
  societe: "",
  exercice: 2025,
  montant_par_action: null,
  devise: "FCFA",
  nature_du_montant: "non_precise",
  montant_brut: null,
  montant_net: null,
  irvm_personnes_physiques_pct: null,
  irvm_personnes_morales_pct: null,
  contre_valeur_fcfa: null,
  date_paiement: null,
  date_ex_dividende: null,
  date_fermeture_registres: null,
};

describe("lecture d'un avis officiel de dividende", () => {
  it("avis n° 231-2026 Société Générale CI : 2 606 FCFA brut, IRVM 12 % (le tableau de brvm.org l'affiche comme net)", () => {
    const r = interpretNotice(
      {
        ...base,
        societe: "SOCIETE GENERALE COTE D'IVOIRE",
        montant_par_action: 2606,
        nature_du_montant: "brut",
        irvm_personnes_physiques_pct: 12,
        irvm_personnes_morales_pct: 10,
        date_paiement: "2026-08-24",
        date_ex_dividende: "2026-08-21",
        date_fermeture_registres: "2026-08-24",
      },
      { fiscalYear: 2025, pageAmount: 2606 },
    );
    expect(r).toEqual({ gross: 2606, net: null, rate: 12, fromForeignCurrency: false, recordDate: "2026-08-24", exDate: "2026-08-21" });
    // Net pour une personne physique : 2 606 × 0,88
    expect(perShareAmounts(r!.gross, r!.net, r!.rate).net).toBe(2293.28);
  });

  it("avis n° 111-2026 Sonatel : 1 740 FCFA net par action, sans brut ni taux (rien n'est déduit)", () => {
    const r = interpretNotice({ ...base, societe: "SONATEL SENEGAL", montant_par_action: 1740, nature_du_montant: "net", date_fermeture_registres: "2026-05-26" }, { fiscalYear: 2025, pageAmount: 1740 });
    expect(r).toMatchObject({ gross: null, net: 1740, rate: null, recordDate: "2026-05-26" });
  });

  it("garde le brut et le net quand l'avis donne les deux", () => {
    const r = interpretNotice({ ...base, montant_par_action: 1740, nature_du_montant: "net", montant_brut: 1933, montant_net: 1740, irvm_personnes_physiques_pct: 10 }, { fiscalYear: 2025, pageAmount: 1740 });
    expect(r).toMatchObject({ gross: 1933, net: 1740, rate: 10 });
  });

  it("refuse un avis qui ne correspond pas à la ligne (autre exercice, autre montant, autre document)", () => {
    const notice = { ...base, montant_par_action: 1740, nature_du_montant: "net" as const };
    expect(interpretNotice({ ...notice, exercice: 2024 }, { fiscalYear: 2025, pageAmount: 1740 })).toBeNull();
    expect(interpretNotice(notice, { fiscalYear: 2025, pageAmount: 1500 })).toBeNull();
    expect(interpretNotice({ ...notice, est_avis_de_paiement_de_dividendes: false }, { fiscalYear: 2025, pageAmount: 1740 })).toBeNull();
    expect(interpretNotice({ ...base, montant_brut: 100, montant_net: 120 }, { fiscalYear: 2025, pageAmount: 100 })).toBeNull();
  });

  it("montant en dollars : seule une contre-valeur FCFA écrite dans l'avis est retenue", () => {
    const usd = { ...base, montant_par_action: 0.0016, devise: "USD" as const, nature_du_montant: "brut" as const };
    expect(interpretNotice(usd, { fiscalYear: 2025, pageAmount: null })).toBeNull();
    expect(interpretNotice({ ...usd, contre_valeur_fcfa: 0.9 }, { fiscalYear: 2025, pageAmount: null })).toMatchObject({ gross: 0.9, net: null, fromForeignCurrency: true });
  });

  it("ignore une date mal écrite et un taux d'IRVM aberrant", () => {
    const r = interpretNotice({ ...base, montant_par_action: 92, nature_du_montant: "net", irvm_personnes_physiques_pct: 120, date_fermeture_registres: "26/10/2026" }, { fiscalYear: 2025, pageAmount: 92 });
    expect(r).toMatchObject({ net: 92, rate: null, recordDate: null });
  });
});
