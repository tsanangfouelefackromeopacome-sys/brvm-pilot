import { describe, expect, it } from "vitest";
import { DISALLOWED_PATHS, PUBLIC_PAGES, robotsFor, sitemapEntries } from "./seo";
import { PRESENTATION_VIDEO } from "./presentation-video";

const SITE = "https://brvmpilot.vercel.app";

describe("robots.txt", () => {
  it("ouvre les pages publiques et ferme les espaces privés sur l'adresse officielle", () => {
    const robots = robotsFor("brvmpilot.vercel.app", SITE);
    expect(robots.sitemap).toBe(`${SITE}/sitemap.xml`);
    const rules = Array.isArray(robots.rules) ? robots.rules[0] : robots.rules;
    expect(rules.allow).toBe("/");
    for (const path of ["/tableau-de-bord", "/portefeuille", "/admin", "/api/", "/videos/", "/profil"]) {
      expect(rules.disallow).toContain(path);
    }
    // Aucune page publique n'est bloquée.
    for (const page of PUBLIC_PAGES) {
      expect(DISALLOWED_PATHS.some((d) => page.path !== "/" && page.path.startsWith(d))).toBe(false);
    }
    expect(DISALLOWED_PATHS).not.toContain("/");
  });

  it("ferme tout sur les autres adresses du site (alias, prévisualisations)", () => {
    for (const host of ["brvm-pilot-gamma.vercel.app", "brvm-pilot-abc123.vercel.app", null, ""]) {
      const robots = robotsFor(host, SITE);
      expect(robots.rules).toEqual({ userAgent: "*", disallow: "/" });
      expect(robots.sitemap).toBeUndefined();
    }
  });

  it("ignore la casse et le port de l'en-tête Host", () => {
    const robots = robotsFor("BRVMPILOT.vercel.app:443", SITE);
    expect(robots.sitemap).toBe(`${SITE}/sitemap.xml`);
    expect(robotsFor("localhost:3000", "http://localhost:3000/").sitemap).toBe("http://localhost:3000/sitemap.xml");
  });
});

describe("plan du site", () => {
  it("liste les pages publiques puis les définitions publiées du lexique", () => {
    const entries = sitemapEntries(`${SITE}/`, [
      { slug: "dividende", updated_at: "2026-12-01T10:00:00Z" },
      { slug: "../admin", updated_at: "2026-12-01T10:00:00Z" },
    ]);
    const urls = entries.map((e) => e.url);
    expect(urls[0]).toBe(SITE);
    expect(urls).toContain(`${SITE}/tarifs`);
    expect(urls).toContain(`${SITE}/lexique/dividende`);
    expect(urls.some((u) => u.includes("admin"))).toBe(false);
    expect(entries.find((e) => e.url.endsWith("/lexique/dividende"))?.lastModified).toEqual(new Date("2026-12-01T10:00:00Z"));
  });

  it("déclare la vidéo de présentation avec des adresses complètes", () => {
    const entry = sitemapEntries(SITE, []).find((e) => e.url === `${SITE}/presentation`);
    expect(entry?.videos).toHaveLength(1);
    const video = entry!.videos![0];
    expect(video.thumbnail_loc).toBe(`${SITE}/media/brvm-pilot-presentation.jpg`);
    expect(video.content_loc).toBe(`${SITE}/media/brvm-pilot-presentation-1080p.mp4`);
    expect(video.duration).toBe(PRESENTATION_VIDEO.duration);
    // Les autres pages n'ont pas de vidéo.
    expect(sitemapEntries(SITE, []).filter((e) => e.videos).length).toBe(1);
  });
});
