import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  classifyReport,
  parseIssuerReports,
  parseReportIssuers,
  REPORT_ISSUERS,
} from "./brvm-reports";

const fixture = (name: string) =>
  readFileSync(join(process.cwd(), "tests/fixtures/brvm-pages", name), "utf8");

describe("brvm.org › Rapports sociétés cotées", () => {
  it("lit la liste des émetteurs et la pagination", () => {
    const { issuers, lastPage } = parseReportIssuers(
      fixture("rapports_liste_20261229.html"),
    );
    expect(issuers).toHaveLength(30);
    expect(issuers[0]).toEqual({
      code: "1040",
      slug: "air-liquide-ci",
      name: "AIR LIQUIDE CI",
    });
    expect(lastPage).toBe(2);
    // Les 48 actions cotées ont chacune au moins une page d'émetteur
    expect(new Set(Object.values(REPORT_ISSUERS)).size).toBe(48);
  });

  it("lit les documents d'un émetteur : date du fichier, type, exercice ; écarte un document mal rangé", () => {
    const { reports, lastPage, misfiled } = parseIssuerReports(
      fixture("rapports_sonatel_20261229.html"),
      "sonatel",
    );
    expect(lastPage).toBe(5);
    // « ONATEL BF : Rapport d'activité du 3ème trimestre 2022 » rangé sur la page de Sonatel
    expect(misfiled).toBe(1);
    expect(reports).toHaveLength(19);
    expect(reports[3]).toEqual({
      title:
        "SONATEL SN : Etats financiers et attestation des Commissaires Aux Comptes – Exercice 2025",
      url: "https://www.brvm.org/sites/default/files/20260216_-_etats_financiers_2025_et_attestation_des_cac_-_sonatel_sn.pdf",
      date: "2026-02-16",
      type: "autre",
      fiscalYear: null,
    });
    expect(
      reports.find(
        (r) => r.title === "SONATEL SENEGAL : Etats financiers - Exercice 2024",
      ),
    ).toMatchObject({
      date: "2025-02-21",
      type: "etats_financiers",
      fiscalYear: 2024,
    });
    expect(reports[0]).toMatchObject({
      type: "rapport_activite",
      date: "2026-10-29",
      fiscalYear: null,
    });
    // Nom de fichier sans date : date inconnue (le document n'est pas daté au hasard)
    expect(
      reports.find((r) => r.url.includes("comfi_groupe_sonatel_t1_2023"))?.date,
    ).toBeNull();
  });

  it("classe les documents", () => {
    expect(classifyReport("ERIUM CI : Etats financiers - Exercice 2025")).toBe(
      "etats_financiers",
    );
    expect(
      classifyReport("SONATEL SENEGAL : Résultats consolidés - Exercice 2023"),
    ).toBe("etats_financiers");
    expect(
      classifyReport(
        "SONATEL SENEGAL : Rapport d'activités annuel - Exercice 2024",
      ),
    ).toBe("rapport_annuel");
    expect(
      classifyReport(
        "ERIUM CI : Rapport des Commissaires Aux Comptes sur les états financiers",
      ),
    ).toBe("autre");
    expect(
      classifyReport("SONATEL SN : Rapport d'activités - 1er semestre 2026"),
    ).toBe("rapport_activite");
    expect(
      classifyReport("SONATEL SENEGAL : Rapport RSE - Exercice 2023"),
    ).toBe("autre");
    expect(
      classifyReport(
        "BOA CI : Rapport d’examen limité des états financiers - 1er semestre 2026",
      ),
    ).toBe("autre");
    expect(
      classifyReport("BOA BF : Etats financiers - 1er semestre 2026"),
    ).toBe("etats_financiers");
  });
});
