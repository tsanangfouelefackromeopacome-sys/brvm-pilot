import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PagesFormatError } from "./parse";
import { dedupeSplits, parseParity, parseSplitsPage } from "./splits";

const page0 = readFileSync("tests/fixtures/brvm-pages/fractionnement_20261223_p0.html", "utf8");

describe("parseParity", () => {
  it("lit les parités écrites en lettres et en chiffres", () => {
    expect(parseParity("dix (10) actions nouvelles pour une (1) action ancienne")).toEqual({ newShares: 10, oldShares: 1 });
    expect(parseParity("64 actions nouvelles pour une action ancienne")).toEqual({ newShares: 64, oldShares: 1 });
    expect(parseParity("Quatre (4) nouvelles action pour une (1) ancienne")).toEqual({ newShares: 4, oldShares: 1 });
    expect(parseParity("Cent (100) nouvelles actions pour une (1) ancienne")).toEqual({ newShares: 100, oldShares: 1 });
    expect(parseParity("05 actions nouvelles pour 01 action acienne")).toEqual({ newShares: 5, oldShares: 1 });
    expect(parseParity("Quatre (4) nouvelles actions pour une ancienne")).toEqual({ newShares: 4, oldShares: 1 });
    // Coquille de la page (« anciennes » à la place de « nouvelles ») : le sens reste celui d'un fractionnement
    expect(parseParity("dix (10) nouvelles actions anciennes pour une (1) nouvelle")).toEqual({ newShares: 10, oldShares: 1 });
    expect(parseParity("une (1) action nouvelle pour deux (2) anciennes")).toEqual({ newShares: 1, oldShares: 2 });
    expect(parseParity("")).toBeNull();
    expect(parseParity("à préciser")).toBeNull();
  });
});

describe("parseSplitsPage", () => {
  it("lit la page Fractionnement de brvm.org", () => {
    const { rows, lastPage } = parseSplitsPage(page0);
    expect(lastPage).toBe(4);
    expect(rows).toHaveLength(10);
    expect(rows[0]).toMatchObject({ issuer: "SONATEL", date: "2026-10-26", newShares: 10, oldShares: 1 });
    expect(rows[0].noticeUrl).toMatch(/^https:\/\/www\.brvm\.org\/sites\/default\/files\/.+sonatel.+\.pdf$/);
  });

  it("un seul évènement quand deux avis se suivent (valeur théorique puis fractionnement)", () => {
    const kept = dedupeSplits(parseSplitsPage(page0).rows);
    expect(kept.filter((r) => r.issuer === "TRACTAFRIC CI")).toHaveLength(1);
    expect(kept.filter((r) => r.issuer === "SITAB")).toHaveLength(1);
    expect(kept.find((r) => r.issuer === "SITAB")?.date).toBe("2018-07-27");
  });

  it("signale un changement de présentation", () => {
    expect(() => parseSplitsPage("<html><body>rien</body></html>")).toThrow(PagesFormatError);
  });
});
