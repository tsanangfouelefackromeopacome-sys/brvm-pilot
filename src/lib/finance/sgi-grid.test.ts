import { describe, expect, it } from "vitest";
import { gridHighlights, groupGrid, officialTariffFromRow, parseGridLines, tariffSourceShort } from "./sgi-grid";

const lines = [
  { section: "Marché secondaire", rubrique: "Commissions de courtage sur transactions ordinaires", base: "Montant de la transaction", taux: "1 % maximum" },
  { section: "Marché secondaire", rubrique: "Commissions de courtage sur transactions sur dossier", base: "Montant de la transaction", taux: "0,81 % maximum" },
  { section: "Conservation et tenue de compte", rubrique: "Commissions de conservation", base: "Valeur du portefeuille", taux: "0,125 % par trimestre maximum" },
  { section: "Conservation et tenue de compte", rubrique: "Frais de tenue de compte", base: null, taux: "2 500 FCFA par trimestre" },
  { section: "Marché primaire", rubrique: "Commission de placement", base: "Montant souscrit", taux: "Néant" },
];

describe("grilles des SGI", () => {
  it("ignore les lignes mal formées", () => {
    expect(parseGridLines([...lines, { section: "x" }, null, "texte"])).toHaveLength(5);
    expect(parseGridLines("pas une liste")).toEqual([]);
  });

  it("regroupe dans l'ordre : primaire, secondaire, conservation", () => {
    expect(groupGrid(parseGridLines(lines)).map((g) => g.section)).toEqual(["Marché primaire", "Marché secondaire", "Conservation et tenue de compte"]);
  });

  it("retrouve les quatre frais d'un particulier", () => {
    expect(gridHighlights(parseGridLines(lines))).toEqual({
      courtage: "1 % maximum",
      dossier: "0,81 % maximum",
      conservation: "0,125 % par trimestre maximum",
      tenueCompte: "2 500 FCFA par trimestre",
    });
  });

  it("source courte selon l'origine", () => {
    expect(tariffSourceShort({ sourceKind: "decision_amf", sourceLabel: "…", decisionRef: "PAMF-UMOA/2026/149", effectiveDate: "2026-05-18" })).toBe("Décision AMF-UMOA du 18/05/2026");
    expect(tariffSourceShort({ sourceKind: "decision_amf", sourceLabel: "…", decisionRef: "PCR/DA/2018/052", effectiveDate: null })).toBe("Décision du CREPMF de 2018");
    expect(tariffSourceShort({ sourceKind: "releve", sourceLabel: "Grille homologuée relevée sur Rich Bourse le 23/12/2026", decisionRef: null, effectiveDate: null })).toBe(
      "Relevé Rich Bourse du 23/12/2026",
    );
  });

  it("ligne de la base → tarif utilisable", () => {
    const t = officialTariffFromRow({
      market_actor_id: "a",
      buy_commission_pct: 1,
      sell_commission_pct: 1,
      min_commission: null,
      tax_pct: 0,
      market_fees_included: false,
      source_label: "Décision",
      source_url: null,
      effective_date: "2026-05-18",
      note: null,
      commission_is_max: true,
      commission_range: null,
      prices_excl_tax: false,
      source_kind: "decision_amf",
      decision_ref: "PAMF-UMOA/2026/149",
      grid_lines: lines,
    });
    expect(t).toMatchObject({ isMax: true, schedule: { mode: "detail", buyPct: 1 }, highlights: { courtage: "1 % maximum" }, sourceShort: "Décision AMF-UMOA du 18/05/2026" });
  });
});
