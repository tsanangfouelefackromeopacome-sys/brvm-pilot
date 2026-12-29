import { describe, expect, it } from "vitest";
import { expectedSession, businessDaysBetween } from "@/server/jobs/boc-import";
import {
  brvmHolidayName,
  easterSunday,
  isBrvmClosed,
  nextSessionDay,
  sessionDayOnOrBefore,
  sessionDaysBetween,
} from "./brvm-calendar";

describe("calendrier des séances de la BRVM", () => {
  it("calcule Pâques et les jours fériés qui en dépendent", () => {
    expect(easterSunday(2025)).toBe("2025-04-20");
    expect(easterSunday(2026)).toBe("2026-04-05");
    expect(easterSunday(2027)).toBe("2027-03-28");
    expect(brvmHolidayName("2027-03-29")).toBe("Lundi de Pâques");
    expect(brvmHolidayName("2027-05-06")).toBe("Ascension");
    expect(brvmHolidayName("2027-05-17")).toBe("Lundi de Pentecôte");
  });

  it("retrouve les jours sans bulletin de 2025-2026 tombés en semaine (historique réel)", () => {
    // Jours fériés connus tombés en semaine : aucun BOC publié ces jours-là sur brvm.org
    const closed = [
      "2025-04-21",
      "2025-05-01",
      "2025-05-29",
      "2025-06-09",
      "2025-08-07",
      "2025-08-15",
      "2025-12-25",
      "2026-01-01",
      "2026-04-06",
      "2026-05-01",
      "2026-05-14",
      "2026-05-25",
      "2026-08-07",
      "2026-12-25",
    ];
    for (const d of closed) expect(isBrvmClosed(d), d).toBe(true);
    // Séances réelles (BOC publiés) : veille de Noël, 31 décembre, lendemain de Pâques + 1
    for (const d of [
      "2026-12-24",
      "2025-12-31",
      "2026-12-23",
      "2025-04-22",
      "2026-04-07",
    ])
      expect(isBrvmClosed(d), d).toBe(false);
  });

  it("enchaîne les séances en sautant week-ends et jours fériés", () => {
    expect(nextSessionDay("2026-12-24")).toBe("2026-12-28");
    expect(nextSessionDay("2026-12-14")).toBe("2026-12-15");
    expect(nextSessionDay("2026-12-31")).toBe("2027-01-04");
    expect(sessionDayOnOrBefore("2026-12-27")).toBe("2026-12-24");
    expect(sessionDaysBetween("2026-12-24", "2026-12-29")).toEqual([
      "2026-12-28",
    ]);
  });

  it("séance attendue et retard des bulletins tiennent compte des jours fériés", () => {
    // Lendemain de Noël : la dernière séance attendue est le 24, pas le 25
    expect(expectedSession(new Date("2026-12-26T08:20:00Z"))).toBe(
      "2026-12-24",
    );
    expect(expectedSession(new Date("2026-12-28T15:30:00Z"))).toBe(
      "2026-12-24",
    );
    expect(expectedSession(new Date("2026-12-28T16:20:00Z"))).toBe(
      "2026-12-28",
    );
    expect(expectedSession(new Date("2026-12-29T07:40:00Z"))).toBe(
      "2026-12-28",
    );
    expect(expectedSession(new Date("2027-01-02T10:00:00Z"))).toBe(
      "2026-12-31",
    );
    expect(businessDaysBetween("2026-12-24", "2026-12-28")).toBe(1);
    expect(businessDaysBetween("2026-12-14", "2026-12-18")).toBe(4);
  });
});
