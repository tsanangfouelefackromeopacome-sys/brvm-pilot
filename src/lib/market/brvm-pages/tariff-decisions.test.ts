import { describe, expect, it } from "vitest";
import { canAutoApply, decisionSourceLabel, interpretTariffDecision, parseTariffDecisions, sgiNameFromTitle, type TariffDecisionReading } from "./tariff-decisions";

const row = (title: string, date: string, file: string) => `
  <tr class="odd">
    <td class="views-field views-field-title" >${title}</td>
    <td class="views-field views-field-field-objet-instruction" ></td>
    <td class="views-field views-field-field-date-pub-instruction" ><span class="date-display-single" content="${date}T00:00:00+00:00">x</span></td>
    <td class="views-field views-field-field-fichier-instruction" ><a href="https://www.brvm.org/sites/default/files/${file}" class="btn-download">Télécharger</a></td>
  </tr>`;

const PAGE = `<table><thead><tr><th class="views-field views-field-title">Titre</th></tr></thead><tbody>
${row("Décision N°PAMF-UMOA/2026/149 – Homologation des tarifs de la SGI NSIA CAPITAL ", "2026-05-21", "decision_149.pdf")}
${row("Décision N°AMF-UMOA/2026/346 – Non-renouvellement de l&#039;Agrément du cabinet CFIC", "2026-11-17", "decision_346.pdf")}
${row("Décision N°PAMF-UMOA – 272 -2025 - Homologation des tarifs de la SGO SOAGA applicables aux OPCVM", "2025-09-01", "soaga.pdf")}
${row("Homologation des tarifs de la SGI ONE AFRICA MARKETS CÔTE D&#039;IVOIRE", "2026-07-04", "oam.pdf")}
</tbody></table>`;

describe("décisions d'homologation des tarifs (brvm.org)", () => {
  it("ne garde que les tarifs des SGI, avec date, référence et PDF", () => {
    const rows = parseTariffDecisions(PAGE);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ sgiName: "SGI NSIA CAPITAL", publishedOn: "2026-05-21", decisionRef: "PAMF-UMOA/2026/149", url: "https://www.brvm.org/sites/default/files/decision_149.pdf" });
    expect(rows[1]).toMatchObject({ sgiName: "SGI ONE AFRICA MARKETS CÔTE D'IVOIRE", decisionRef: null });
  });

  it("page méconnaissable : erreur explicite", () => {
    expect(() => parseTariffDecisions("<html>maintenance</html>")).toThrow(/tableau introuvable/);
  });

  it("nom de la SGI dans les différents titres", () => {
    expect(sgiNameFromTitle("Décision CREPMF : Homologation des tarifs CGF BOURSE")).toBe("CGF BOURSE");
    expect(sgiNameFromTitle("CREMPF : Homologation des tarifs de Coris Bourse")).toBe("Coris Bourse");
    expect(sgiNameFromTitle("Décision CREPMF : Homologation des tarifs SGO NSIA ASSET MANAGEMENT")).toBeNull();
  });
});

const reading = (over: Partial<TariffDecisionReading> = {}): TariffDecisionReading => ({
  est_une_grille_de_sgi: true,
  nom_sgi: "SGI NSIA CAPITAL",
  reference_decision: "PAMF-UMOA/2026/149",
  date_decision: "2026-05-18",
  lignes: [
    { section: "Marché primaire", rubrique: "Commissions de placement", base: "Montant placé", taux: "Négociable" },
    { section: "Marché secondaire", rubrique: "Commissions de courtage sur transactions ordinaires", base: "Montant de la transaction", taux: "1 %  maximum" },
    { section: "Marché secondaire", rubrique: "Commissions de courtage sur transactions sur dossier", base: null, taux: "0,81 % maximum" },
    { section: "Conservation et tenue de compte", rubrique: "Commissions de conservation", base: null, taux: "0,125 % par trimestre maximum" },
    { section: "Conservation et tenue de compte", rubrique: "Frais de tenue de compte", base: null, taux: "2 500 FCFA par trimestre" },
  ],
  courtage_actions_pct: 1,
  courtage_est_un_maximum: true,
  courtage_minimum_fcfa: null,
  taux_hors_taxes: false,
  ...over,
});

describe("lecture d'une décision par l'IA", () => {
  it("grille complète, textes nettoyés", () => {
    const p = interpretTariffDecision(reading())!;
    expect(p).toMatchObject({ buyPct: 1, isMax: true, decidedOn: "2026-05-18", decisionRef: "PAMF-UMOA/2026/149" });
    expect(p.lines[1].taux).toBe("1 % maximum");
  });

  it("document hors sujet ou taux aberrant", () => {
    expect(interpretTariffDecision(reading({ est_une_grille_de_sgi: false }))).toBeNull();
    expect(interpretTariffDecision(reading({ courtage_actions_pct: 45 }))?.buyPct).toBeNull();
    expect(interpretTariffDecision(reading({ date_decision: "18/05/2026" }))?.decidedOn).toBeNull();
  });

  it("application automatique seulement quand tout concorde", () => {
    const p = interpretTariffDecision(reading())!;
    const ok = { sameSgi: true, hasCurrent: true, currentEffectiveDate: "2025-01-01", publishedOn: "2026-05-21" };
    expect(canAutoApply(p, ok)).toBe(true);
    expect(canAutoApply(p, { ...ok, sameSgi: false })).toBe(false);
    expect(canAutoApply(p, { ...ok, currentEffectiveDate: "2026-09-01" })).toBe(false);
    expect(canAutoApply({ ...p, lines: p.lines.slice(0, 3) }, ok)).toBe(false);
    expect(canAutoApply({ ...p, buyPct: 4 }, ok)).toBe(false);
    expect(canAutoApply(p, { ...ok, currentEffectiveDate: null })).toBe(false);
    expect(canAutoApply(p, { ...ok, hasCurrent: false, currentEffectiveDate: null })).toBe(true);
  });

  it("libellé de la source", () => {
    expect(decisionSourceLabel("PAMF-UMOA/2026/149", "2026-05-18")).toBe("Décision AMF-UMOA n° PAMF-UMOA/2026/149 du 18/05/2026 — homologation des tarifs (PDF publié par la BRVM)");
    expect(decisionSourceLabel("PCR/DA/2018/052", null)).toMatch(/^Décision du CREPMF/);
  });
});
