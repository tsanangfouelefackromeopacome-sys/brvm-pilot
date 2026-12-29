import { describe, expect, it } from "vitest";
import { buildIcs, icsEscape, icsFold } from "./ics";

describe("agenda des dividendes (.ics)", () => {
  it("écrit des journées entières avec textes échappés et lignes CRLF", () => {
    const ics = buildIcs(
      [
        {
          uid: "d1-detachement@brvmpilot.com",
          date: "2026-05-22",
          summary: "Détachement SNTS, 1 740 FCFA net",
          description: "Ligne 1\nLigne 2; fin",
          url: "https://www.brvmpilot.com/marche/SNTS",
        },
      ],
      "Dividendes BRVM",
      new Date("2026-12-29T06:00:00Z"),
    );
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics).toContain(
      "DTSTART;VALUE=DATE:20260522\r\nDTEND;VALUE=DATE:20260523\r\n",
    );
    expect(ics).toContain("DTSTAMP:20261229T060000Z");
    expect(ics).toContain("SUMMARY:Détachement SNTS\\, 1 740 FCFA net");
    expect(ics).toContain("DESCRIPTION:Ligne 1\\nLigne 2\\; fin");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.split("\r\n").filter((l) => /[^\r]\n/.test(l))).toEqual([]);
  });

  it("coupe les lignes longues à 75 octets sans casser les accents", () => {
    const line = `DESCRIPTION:${"é".repeat(60)}`;
    const folded = icsFold(line).split("\r\n");
    expect(folded.every((l) => new TextEncoder().encode(l).length <= 75)).toBe(
      true,
    );
    expect(folded.map((l, i) => (i ? l.slice(1) : l)).join("")).toBe(line);
    expect(icsEscape("a,b;c\\d")).toBe("a\\,b\\;c\\\\d");
  });
});
