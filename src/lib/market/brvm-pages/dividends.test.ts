import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { latestPerIssuerYear, parseDividendsPage, parseNetAmount } from "./dividends";
import { PagesFormatError } from "./parse";

const page = (n: number) => readFileSync(join(process.cwd(), "tests/fixtures/brvm-pages", `dividendes_20261223_p${n}.html`), "utf8");

describe("page « Paiement de dividendes » de brvm.org", () => {
  it("lit les 10 lignes de la première page et la pagination", () => {
    const { rows, lastPage } = parseDividendsPage(page(0));
    expect(rows).toHaveLength(10);
    expect(lastPage).toBeGreaterThanOrEqual(40);
    expect(rows[0]).toEqual({
      issuer: "BOLLORE TRANSPORT & LOGISTICS",
      fiscalYear: 2025,
      paymentDate: "2026-10-27",
      exDate: "2026-10-26",
      netAmount: 92,
      amountLabel: "92 FCFA",
      noticeUrl: "https://www.brvm.org/sites/default/files/20261009_-_avis_ndeg297_brvmdg_-_paiement_de_dividendes_exo_2025_-_agl_ci.pdf",
      noticeDate: "2026-10-09",
      noticeNumber: 297,
      corrective: false,
    });
    // Montant avec 4 décimales (TotalEnergies Marketing CI)
    expect(rows.find((r) => r.issuer === "TOTAL")).toMatchObject({ fiscalYear: 2025, netAmount: 158.827, exDate: "2026-08-28", paymentDate: "2026-08-31" });
  });

  it("garde l'annonce en dollars sans inventer de contre-valeur, puis préfère l'avis en FCFA", () => {
    const rows = [...parseDividendsPage(page(0)).rows, ...parseDividendsPage(page(2)).rows];
    const usd = rows.find((r) => r.issuer === "ECOBANK TG" && /dollar/.test(r.amountLabel));
    expect(usd).toMatchObject({ netAmount: null, amountLabel: "0,16 cents de dollars", fiscalYear: 2025 });
    const all = [...rows, ...parseDividendsPage(page(6)).rows];
    const ecobank = latestPerIssuerYear(all.filter((r) => r.issuer === "ECOBANK TG"));
    expect(ecobank).toHaveLength(1);
  });

  it("un avis modificatif remplace l'avis d'origine (Bank of Africa Mali, exercice 2024)", () => {
    const rows = parseDividendsPage(page(6)).rows.filter((r) => r.issuer === "BANK OF AFRICA ML" && r.fiscalYear === 2024);
    expect(rows.map((r) => r.netAmount).sort()).toEqual([237.15, 237.5]);
    const [kept] = latestPerIssuerYear(rows);
    expect(kept).toMatchObject({ netAmount: 237.15, corrective: true, noticeNumber: 137 });
  });

  it("lit toutes les écritures de montant rencontrées sur la page", () => {
    expect(parseNetAmount("92 FCFA")).toBe(92);
    expect(parseNetAmount("1 740 FCFA")).toBe(1740);
    expect(parseNetAmount("425 F CFA")).toBe(425);
    expect(parseNetAmount("79,58 FCA")).toBe(79.58);
    expect(parseNetAmount("XOF 8")).toBe(8);
    expect(parseNetAmount("759,2612")).toBe(759.2612);
    expect(parseNetAmount("0,9 FCFA")).toBe(0.9);
    expect(parseNetAmount("0,16 cents de dollars")).toBeNull();
    expect(parseNetAmount("à préciser")).toBeNull();
    expect(parseNetAmount("0 FCFA")).toBeNull();
  });

  it("signale un changement de présentation", () => {
    expect(() => parseDividendsPage(page(0).replace(/views-field-field-emetteur-esv/g, "x"))).toThrow(PagesFormatError);
    expect(() => parseDividendsPage(page(0).replace(/views-field-field-montant-du-dividende-net/g, "views-field-autre"))).toThrow(PagesFormatError);
  });
});

describe("anciennes pages et lignes incomplètes", () => {
  const row = (cells: string) => `<table><thead><tr><th class="views-field views-field-field-emetteur-esv">Emetteur</th></tr></thead><tbody><tr>${cells}</tr></tbody></table>`;
  const td = (field: string, html: string) => `<td class="views-field views-field-${field}" >${html}</td>`;
  const date = (iso: string) => `<span content="${iso}T00:00:00+00:00">x</span>`;
  const cells = (o: { issuer?: string; year?: string; avis?: string | null; amount?: string }) =>
    td("field-emetteur-esv", o.issuer ?? "BANK OF AFRICA CI") +
    td("field-exercice-comptable-esv", o.year ?? "") +
    td("field-date-de-paiement-esv", date("2026-05-06")) +
    td("field-date-ex-dividende", date("2026-05-05")) +
    td("field-montant-du-dividende-net", o.amount ?? "594,528 FCFA") +
    (o.avis === null ? "" : td("field-avis-dividende-esv", `<a href="${o.avis ?? "https://www.brvm.org/sites/default/files/20260410_-_avis_ndeg102_brvmdg_-_paiement_de_dividendes_exo_2025_-_boa_ci.pdf"}">Télécharger</a>`));

  it("prend l'exercice dans le nom de l'avis quand la colonne est vide", () => {
    const [r] = parseDividendsPage(row(cells({}))).rows;
    expect(r).toMatchObject({ issuer: "BANK OF AFRICA CI", fiscalYear: 2025, netAmount: 594.528, noticeNumber: 102 });
  });

  it("accepte les pages de 2015 sans colonne « Avis »", () => {
    const [r] = parseDividendsPage(row(cells({ year: "2015", avis: null }))).rows;
    expect(r).toMatchObject({ fiscalYear: 2015, noticeUrl: null, noticeNumber: null });
  });

  it("ignore une ligne sans émetteur et un lien hors de brvm.org", () => {
    expect(parseDividendsPage(row(cells({ issuer: " ", year: "2018" }))).rows).toEqual([]);
    const [r] = parseDividendsPage(row(cells({ year: "2025", avis: "https://exemple.com/avis.pdf" }))).rows;
    expect(r.noticeUrl).toBeNull();
  });

  it("lit les écritures anciennes du montant", () => {
    expect(parseNetAmount("113,5125 FCF A")).toBe(113.5125);
    expect(parseNetAmount("78 FCFÀ")).toBe(78);
    expect(parseNetAmount("72 CFA")).toBe(72);
    expect(parseNetAmount("3 839 FCA net par action")).toBe(3839);
    expect(parseNetAmount("270 FCFA net par action")).toBe(270);
    expect(parseNetAmount("0,11 $")).toBeNull();
    // Coquilles de saisie : rien n'est deviné
    expect(parseNetAmount("123, 717 FCFA")).toBeNull();
    expect(parseNetAmount("727,91 25 FCFA")).toBeNull();
  });
});
