import { describe, expect, it } from "vitest";
import { adjustedThreshold, alertHit, alertLabel, alertNotification, type PriceAlert } from "./alerts";

const above: PriceAlert = { id: "a", kind: "au_dessus", threshold: 4300, createdSession: "2026-12-22" };
const below: PriceAlert = { id: "b", kind: "en_dessous", threshold: 3900, createdSession: "2026-12-22" };
const move: PriceAlert = { id: "c", kind: "variation", threshold: 5, createdSession: "2026-12-22" };

describe("alertes de cours", () => {
  it("se déclenche quand le seuil est atteint ou franchi", () => {
    expect(alertHit(above, { priceDate: "2026-12-23", close: 4300, changePct: 1 })).toBe(true);
    expect(alertHit(above, { priceDate: "2026-12-23", close: 4295, changePct: 1 })).toBe(false);
    expect(alertHit(below, { priceDate: "2026-12-23", close: 3850, changePct: -2 })).toBe(true);
    expect(alertHit(below, { priceDate: "2026-12-23", close: 3950, changePct: -2 })).toBe(false);
  });

  it("ne tient compte que des séances publiées après la création", () => {
    expect(alertHit(above, { priceDate: "2026-12-22", close: 5000, changePct: 7 })).toBe(false);
    expect(alertHit(above, { priceDate: "2026-12-21", close: 5000, changePct: 7 })).toBe(false);
    expect(alertHit({ ...above, createdSession: null }, { priceDate: "2026-12-21", close: 5000, changePct: 7 })).toBe(true);
  });

  it("repère une forte variation à la hausse comme à la baisse", () => {
    expect(alertHit(move, { priceDate: "2026-12-23", close: 4000, changePct: 7.5 })).toBe(true);
    expect(alertHit(move, { priceDate: "2026-12-23", close: 4000, changePct: -5 })).toBe(true);
    expect(alertHit(move, { priceDate: "2026-12-23", close: 4000, changePct: 4.99 })).toBe(false);
    expect(alertHit(move, { priceDate: "2026-12-23", close: 4000, changePct: null })).toBe(false);
  });

  it("ramène un seuil fixé avant un fractionnement à l'action actuelle", () => {
    const sonatel = [{ date: "2026-10-26", newShares: 10, oldShares: 1 }];
    const old: PriceAlert = { id: "d", kind: "au_dessus", threshold: 30000, createdSession: "2026-10-20" };
    expect(adjustedThreshold(old, sonatel)).toBe(3000);
    expect(adjustedThreshold(old, sonatel, "2026-10-23")).toBe(30000);
    expect(alertHit(old, { priceDate: "2026-10-28", close: 2900, changePct: 0 }, sonatel)).toBe(false);
    expect(alertHit(old, { priceDate: "2026-11-02", close: 3050, changePct: 0 }, sonatel)).toBe(true);
  });

  it("rédige un libellé et une notification compréhensibles", () => {
    expect(alertLabel("au_dessus", 4300)).toMatch(/^Le cours monte au-dessus de 4\s300 FCFA$/);
    expect(alertLabel("variation", 5)).toMatch(/^Le cours varie de plus de 5\s% en une séance$/);
    expect(alertLabel("variation", 2.5)).toMatch(/2,5\s%/);
    const n = alertNotification(above, { symbol: "SNTS", companyName: "Sonatel" }, { priceDate: "2026-12-23", close: 4350, changePct: 2.35 });
    expect(n.title).toBe("Alerte de cours : SNTS");
    expect(n.body).toContain("Sonatel a clôturé à 4");
    expect(n.body).toContain("au-dessus de votre seuil de 4");
    expect(n.body).toContain("pas un conseil d'achat ou de vente");
    const m = alertNotification(move, { symbol: "SNTS", companyName: "Sonatel" }, { priceDate: "2026-12-23", close: 3800, changePct: -6.1 }, { provisional: true });
    expect(m.body).toContain("a reculé de 6,1");
    expect(m.body).toContain("cours provisoire");
  });
});
