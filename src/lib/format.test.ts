import { describe, expect, it } from "vitest";
import { formatFCFA, formatPct, formatDate } from "./format";

const clean = (s: string) => s.replace(/[  ]/g, " ");

describe("formatage", () => {
  it("formate les montants en FCFA", () => {
    expect(clean(formatFCFA(1234567))).toBe("1 234 567 FCFA");
    expect(clean(formatFCFA(1500, { signed: true }))).toBe("+1 500 FCFA");
    expect(formatFCFA(null)).toBe("—");
  });
  it("formate les pourcentages", () => {
    expect(clean(formatPct(5.5, { signed: true }))).toBe("+5,50 %");
    expect(clean(formatPct(-2))).toBe("-2,00 %");
  });
  it("formate les dates sans décalage de fuseau", () => {
    expect(formatDate("2026-01-01")).toMatch(/1 janv\.? 2026/);
  });
});
