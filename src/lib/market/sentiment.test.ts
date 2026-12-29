import { describe, expect, it } from "vitest";
import { sentimentShares } from "./sentiment";

describe("sentiment des investisseurs", () => {
  it("parts entières dont la somme fait 100 %", () => {
    // 33 achat, 5 vente, 15 conserver sur 53 votants : 62,26 / 28,30 / 9,43 → 62 / 28 / 10 (le plus fort reste, 0,43, va à « vente »)
    expect(sentimentShares({ achat: 33, vente: 5, conserver: 15 })).toEqual({
      total: 53,
      shares: { achat: 62, conserver: 28, vente: 10 },
    });
    expect(
      sentimentShares({ achat: 1, vente: 1, conserver: 1 }).shares,
    ).toEqual({ achat: 34, conserver: 33, vente: 33 });
    // 4 / 1 / 1 : restes égaux, départagés dans l'ordre achat, conserver, vente
    expect(
      sentimentShares({ achat: 4, vente: 1, conserver: 1 }).shares,
    ).toEqual({ achat: 67, conserver: 17, vente: 16 });
    expect(sentimentShares({ achat: 0, vente: 0, conserver: 0 })).toEqual({
      total: 0,
      shares: { achat: 0, conserver: 0, vente: 0 },
    });
  });
});
