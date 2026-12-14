import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseCourseFile } from "@/lib/academy/curriculum";
import { analyzeSelection, groupStats, median, SELECTION_LESSONS } from "./selection";
import type { Quote } from "./types";

let n = 0;
function quote(over: Partial<Quote>): Quote {
  n += 1;
  return {
    securityId: `id-${n}`,
    symbol: `S${n}`,
    companyId: `c-${n}`,
    companyName: `Société fictive ${n}`,
    companySlug: `societe-${n}`,
    sector: "Industriels",
    country: "Sénégal",
    referenceVerified: true,
    priceDate: "2026-12-11",
    close: 1000,
    previousClose: 1000,
    changePct: 0,
    volume: 100,
    tradedValue: 100000,
    ytdChangePct: 5,
    per: 10,
    netYield: 5,
    lastDividendNet: 50,
    lastDividendDate: "2026-07-01",
    suspended: false,
    isDemo: false,
    ...over,
  };
}

describe("median et groupStats", () => {
  it("calcule une médiane paire ou impaire et ignore les valeurs absentes", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it("exclut les titres suspendus des variations et les PER négatifs de la médiane", () => {
    const stats = groupStats([
      quote({ changePct: 2, per: -4 }),
      quote({ changePct: -1, per: 12 }),
      quote({ changePct: 9, suspended: true, per: 20 }),
    ]);
    expect(stats.avgChangePct).toBe(0.5);
    expect(stats.up).toBe(1);
    expect(stats.down).toBe(1);
    expect(stats.medianPer).toBe(16);
  });
});

describe("analyzeSelection", () => {
  it("isole les sociétés suivies et les secteurs connus", () => {
    const a = quote({ symbol: "BBB", sector: "Énergie" });
    const b = quote({ symbol: "AAA", sector: "Énergie", ytdChangePct: 40 });
    const c = quote({ symbol: "CCC", sector: "Télécommunications" });
    const res = analyzeSelection([a, b, c], [a.securityId, b.securityId], ["Énergie", "Secteur inconnu"]);
    expect(res.stocks.map((q) => q.symbol)).toEqual(["AAA", "BBB"]);
    expect(res.sectors.map((s) => s.sector)).toEqual(["Énergie"]);
    expect(res.sectors[0].best).toEqual({ symbol: "AAA", ytdPct: 40 });
    expect(res.market.count).toBe(3);
  });

  it("ne produit aucune remarque pour une sélection vide", () => {
    expect(analyzeSelection([quote({})], [], []).notes).toEqual([]);
  });

  it("signale la concentration sectorielle et le pays dominant", () => {
    const qs = [quote({ sector: "Services financiers" }), quote({ sector: "Services financiers" }), quote({ sector: "Énergie" })];
    const ids = analyzeSelection(qs, qs.map((q) => q.securityId), []).notes.map((x) => x.id);
    expect(ids).toContain("concentration-secteur");
    expect(ids).toContain("concentration-pays");
  });

  it("compare PER et rendement à la médiane du marché et repère les chiffres inhabituels", () => {
    const market = Array.from({ length: 6 }, () => quote({ per: 10, netYield: 5 }));
    const cher = quote({ symbol: "CHER", per: 40 });
    const bas = quote({ symbol: "BAS", per: 3 });
    const sansPer = quote({ symbol: "NOPE", per: null });
    const dividende = quote({ symbol: "DIVI", netYield: 109.28 });
    const res = analyzeSelection([...market, cher, bas, sansPer, dividende], [cher, bas, sansPer, dividende].map((q) => q.securityId), []);
    const byId = Object.fromEntries(res.notes.map((x) => [x.id, x]));
    expect(byId["per-eleve"].text).toContain("CHER (40)");
    expect(byId["per-bas"].text).toContain("BAS (3)");
    expect(byId["per-absent"].text).toContain("NOPE");
    expect(byId["rendement-eleve"].text).toContain("DIVI (109,3 %)");
    expect(byId["rendement-eleve"].text).toContain("mérite d'être vérifié");
    const big = analyzeSelection([quote({ per: 1234.5 }), quote({ per: 10 })], [], []);
    expect(big.market.medianPer).toBe(622.25);
  });

  it("explique les fortes variations, les suspensions et tient compte du niveau déclaré", () => {
    const qs = [
      quote({ symbol: "DOWN", ytdChangePct: -28.83 }),
      quote({ symbol: "UP", ytdChangePct: 44.44 }),
      quote({ symbol: "STOP", suspended: true }),
      ...Array.from({ length: 7 }, () => quote({})),
    ];
    const notes = analyzeSelection(qs, qs.map((q) => q.securityId), [], "debutant").notes;
    const ids = notes.map((x) => x.id);
    expect(ids).toEqual(expect.arrayContaining(["forte-baisse", "forte-hausse", "suspendu", "debutant"]));
    expect(notes.find((x) => x.id === "forte-baisse")!.text).toContain("DOWN (-28,8 %)");
    expect(analyzeSelection(qs, qs.map((q) => q.securityId), [], "avance").notes.map((x) => x.id)).not.toContain("debutant");
  });

  it("ne donne jamais de consigne d'achat ou de vente et cite toujours une leçon", () => {
    const qs = [
      quote({ per: 80, netYield: 30, ytdChangePct: -40, suspended: true }),
      quote({ per: 1, ytdChangePct: 90 }),
      quote({ per: null }),
    ];
    const notes = analyzeSelection([...qs, quote({}), quote({})], qs.map((q) => q.securityId), [], "debutant").notes;
    expect(notes.length).toBeGreaterThan(5);
    for (const note of notes) {
      expect(note.text).not.toMatch(/achetez|vendez|recommand|à acheter|à vendre|bonne affaire\s*!|garanti/i);
      expect(note.lesson?.href).toMatch(/^\/academie\//);
    }
  });
});

describe("leçons citées", () => {
  it("existent dans le programme de l'Académie", () => {
    const dir = join(process.cwd(), "content/academie");
    const paths = new Set(
      readdirSync(dir)
        .filter((f) => f.endsWith(".md"))
        .flatMap((f) => {
          const course = parseCourseFile(readFileSync(join(dir, f), "utf8"), f);
          return course.lessons.map((l) => `/academie/${course.slug}/${l.slug}`);
        }),
    );
    for (const lesson of Object.values(SELECTION_LESSONS)) expect(paths, lesson.href).toContain(lesson.href);
  });
});
