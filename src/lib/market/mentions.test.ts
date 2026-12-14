import { describe, expect, it } from "vitest";
import { quotesMentioned } from "./mentions";
import type { Quote } from "./types";

const q = (symbol: string, companyName: string) => ({ symbol, companyName }) as Quote;
const quotes = [q("SNTS", "Sonatel"), q("ORAC", "Orange Côte d'Ivoire"), q("SIVC", "Air Liquide CI"), q("ETIT", "Ecobank Transnational Inc")];

describe("quotesMentioned", () => {
  it("reconnaît les symboles en majuscules et les noms de société, sans accents", () => {
    const found = quotesMentioned("Que penser du PER de SNTS et de orange cote d'ivoire ?", quotes);
    expect(found.map((x) => x.symbol)).toEqual(["SNTS", "ORAC"]);
  });

  it("ignore un symbole écrit en minuscules ou collé à un autre mot", () => {
    expect(quotesMentioned("snts, XSNTS et SNTSX", quotes)).toEqual([]);
  });

  it("limite le nombre de sociétés retenues", () => {
    expect(quotesMentioned("SNTS ORAC SIVC ETIT", quotes, 2)).toHaveLength(2);
  });
});
