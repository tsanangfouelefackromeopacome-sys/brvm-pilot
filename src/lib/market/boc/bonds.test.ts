import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BondFormatError, parseBocBonds, validateBocBonds } from "./bonds";
import { parseBoc } from "./parse";
import type { PdfPage } from "./types";

// Pages 1 et 5 à 10 du Bulletin Officiel de la Cote public du 14 décembre 2026
const pages = () => JSON.parse(readFileSync(join(process.cwd(), "tests/fixtures/boc/boc_20261214.bonds.json"), "utf8")) as PdfPage[];
const market = { bondLines: 209, bondVolume: 10270, bondTradedValue: 102596250 };

describe("obligations du Bulletin Officiel de la Cote", () => {
  it("lit les 209 lignes du 14 décembre 2026, avec les totaux publiés", () => {
    const data = parseBocBonds(pages());
    expect(data.bonds).toHaveLength(209);
    expect(data.totals).toEqual({ volume: 10270, tradedValue: 102596250 });
    expect(validateBocBonds(data, market)).toEqual([]);
    const count = (family: string, issuer: string) => data.bonds.filter((b) => b.family === family && b.issuerType === issuer).length;
    expect([count("classique", "etat"), count("classique", "institution"), count("classique", "entreprise")]).toEqual([161, 8, 8]);
    expect([count("gss", "institution"), count("gss", "entreprise"), count("fctc", "etat"), count("fctc", "institution"), count("fctc", "entreprise")]).toEqual([2, 4, 6, 2, 17]);
    expect(data.bonds.filter((b) => b.family === "convertible")).toHaveLength(1);
  });

  it("lit chaque colonne d'une ligne", () => {
    const b = parseBocBonds(pages()).bonds.find((x) => x.symbol === "TPCI.O80");
    expect(b).toEqual({
      symbol: "TPCI.O80",
      name: "TPCI 6% 2023-2030",
      family: "classique",
      issuerType: "etat",
      nominal: 10000,
      previousPrice: 10000,
      price: 10000,
      referencePrice: 10000,
      volume: 12,
      tradedValue: 120000,
      accruedCoupon: 346.85,
      periodicity: "A",
      nextCouponAmount: 600,
      nextCouponDate: "2027-05-17",
      amortization: "ACD",
      exCoupon: false,
      suspended: false,
    });
  });

  it("recolle un montant coupé sur deux lignes et répare un titre mal encodé", () => {
    const data = parseBocBonds(pages());
    // « 100 000 » + « 000 » sur la ligne suivante dans le PDF
    expect(data.bonds.find((b) => b.symbol === "EOS.O23")).toMatchObject({ volume: 10000, tradedValue: 100000000 });
    expect(data.bonds.find((b) => b.symbol === "FEPTC.O1")).toMatchObject({ name: "FCTC EPT 7 % 2023-2030", nominal: 6667, price: null });
    // Non coté (NC), coupon détaché (*) et nominal remboursé en partie
    expect(data.bonds.find((b) => b.symbol === "PTRC.O1")).toMatchObject({ price: null, referencePrice: 14405, exCoupon: true });
    expect(data.bonds.find((b) => b.symbol === "FDFINBF.O2")).toMatchObject({ nominal: 8750, price: 8750, volume: 83 });
  });

  it("lit les premières cotations annoncées (« Opérations en cours »)", () => {
    expect(parseBocBonds(pages()).listings).toEqual([
      { symbol: "TPBF.O28", name: "TPBF 6,60 % 2026-2031", issuer: "TPBF", listingDate: "2026-12-15" },
      { symbol: "TPBF.O29", name: "TPBF 6,75 % 2026-2033", issuer: "TPBF", listingDate: "2026-12-15" },
      { symbol: "TPBF.O30", name: "TPBF 7,00 % 2026-2036", issuer: "TPBF", listingDate: "2026-12-15" },
    ]);
  });

  it("concorde avec la page 1 du bulletin", () => {
    const boc = parseBoc(pages().slice(0, 1));
    expect(boc.market).toMatchObject(market);
  });

  it("refuse des chiffres qui ne concordent pas", () => {
    const data = parseBocBonds(pages());
    data.bonds.find((b) => b.symbol === "TPCI.O80")!.volume = 13;
    expect(validateBocBonds(data, market).join(" ")).toContain("10271 titres");
    expect(validateBocBonds(parseBocBonds(pages()), { ...market, bondLines: 210 }).join(" ")).toContain("210");
  });

  it("tolère l'arrondi au franc des valeurs échangées (BOC du 9 décembre 2026), pas davantage", () => {
    const data = parseBocBonds(pages());
    const line = data.bonds.find((b) => b.symbol === "TPCI.O80")!;
    line.tradedValue += 1;
    expect(validateBocBonds(data, market)).toEqual([]);
    line.tradedValue += 1000;
    expect(validateBocBonds(data, market).join(" ")).toContain("incohérent");
  });

  it("signale l'absence de la rubrique des obligations", () => {
    expect(() => parseBocBonds(pages().slice(0, 1))).toThrow(BondFormatError);
  });
});
