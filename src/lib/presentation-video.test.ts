import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { chapterAt, formatTimestamp, PRESENTATION_CHAPTERS, PRESENTATION_VIDEO } from "./presentation-video";

describe("vidéo de présentation", () => {
  it("le sommaire est dans l'ordre et reste dans la durée de la vidéo", () => {
    expect(PRESENTATION_CHAPTERS[0].start).toBe(0);
    for (let i = 1; i < PRESENTATION_CHAPTERS.length; i++) {
      expect(PRESENTATION_CHAPTERS[i].start).toBeGreaterThan(PRESENTATION_CHAPTERS[i - 1].start);
    }
    expect(PRESENTATION_CHAPTERS.at(-1)!.start).toBeLessThan(PRESENTATION_VIDEO.duration);
    expect(PRESENTATION_CHAPTERS.filter((c) => c.main).map((c) => c.label)).toEqual(["Introduction", "Investir", "Apprendre", "S'informer", "Les formules"]);
  });

  it("affiche les minutes et retrouve la rubrique en cours", () => {
    expect(formatTimestamp(0)).toBe("0:00");
    expect(formatTimestamp(72.8)).toBe("1:12");
    expect(formatTimestamp(210.1)).toBe("3:30");
    expect(chapterAt(PRESENTATION_CHAPTERS, 0)).toBe(0);
    expect(PRESENTATION_CHAPTERS[chapterAt(PRESENTATION_CHAPTERS, 80)].label).toBe("Bilans en image");
    expect(PRESENTATION_CHAPTERS[chapterAt(PRESENTATION_CHAPTERS, 100)].label).toBe("Frais de courtage automatiques");
    expect(PRESENTATION_CHAPTERS[chapterAt(PRESENTATION_CHAPTERS, 262)].label).toBe("Les formules");
    expect(PRESENTATION_CHAPTERS[chapterAt(PRESENTATION_CHAPTERS, 170)].label).toBe("Comparer et simuler");
  });

  it("les fichiers (1080p, 720p, aperçu) existent dans public et restent légers", () => {
    for (const path of [PRESENTATION_VIDEO.hd, PRESENTATION_VIDEO.sd, PRESENTATION_VIDEO.poster]) {
      const file = join(process.cwd(), "public", path);
      expect(existsSync(file), path).toBe(true);
      expect(statSync(file).size).toBeLessThan(40 * 1024 * 1024);
    }
    expect(PRESENTATION_VIDEO.hd.startsWith("/media/")).toBe(true);
  });
});
