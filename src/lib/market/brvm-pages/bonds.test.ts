import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseBondsPage } from "./bonds";
import { PagesFormatError } from "./parse";

const html = () => readFileSync(join(process.cwd(), "tests/fixtures/brvm-pages/obligations_20261216.html"), "utf8");

describe("page « Cours obligations » de brvm.org", () => {
  it("lit les 284 lignes de la séance du 16 décembre 2026", () => {
    const page = parseBondsPage(html());
    expect(page.date).toBe("2026-12-16");
    expect(page.closed).toBe(true);
    expect(page.bonds).toHaveLength(284);
    expect(page.bonds.find((b) => b.symbol === "TPCI.O77")).toEqual({
      symbol: "TPCI.O77",
      name: "TPCI (TX DE BASE + SPREAD)% 2022-2029",
      issueDate: "2023-02-14",
      maturityDate: null,
      price: 10000,
      accruedCoupon: 54.59,
      lastCouponDate: "2026-11-11",
      lastCouponAmount: 143.5,
    });
    expect(page.bonds.find((b) => b.symbol === "TPBF.O28")).toMatchObject({ name: "ETAT DU BURKINA 6,60% 2026-2031", issueDate: "2026-12-15" });
    // Cours à 0 sur la page : pas de cours
    expect(page.bonds.find((b) => b.symbol === "FEPTC.O5")).toMatchObject({ price: null, accruedCoupon: 111.76 });
  });

  it("repère une séance en cours", () => {
    expect(parseBondsPage(html().replace('class="seance-fermee"', 'class="seance-ouverte"')).closed).toBe(false);
  });

  it("signale un changement de présentation", () => {
    expect(() => parseBondsPage(html().replace("Code obligation", "Code"))).toThrow(PagesFormatError);
    expect(() => parseBondsPage(html().replace("11/11/2026 / 143,50", "le 11 novembre"))).toThrow(PagesFormatError);
    // Un montant sans date reste refusé : rien n'est deviné
    expect(() => parseBondsPage(html().replace("11/11/2026 / 143,50", " / 143,50"))).toThrow(PagesFormatError);
  });

  it("« / 0,00 » : aucun coupon encore payé (obligation nouvellement cotée)", () => {
    const page = parseBondsPage(html().replace("11/11/2026 / 143,50", " / 0,00"));
    expect(page.bonds.find((b) => b.symbol === "TPCI.O77")).toMatchObject({ lastCouponDate: null, lastCouponAmount: null, price: 10000 });
  });
});
