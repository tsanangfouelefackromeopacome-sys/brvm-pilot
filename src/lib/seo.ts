import type { MetadataRoute } from "next";
import { PROTECTED_PREFIXES } from "@/lib/auth/routes";
import { PRESENTATION_VIDEO } from "@/lib/presentation-video";

/**
 * Référencement (robots.txt et plan du site).
 * Seules les pages publiques sont proposées aux moteurs de recherche : les espaces
 * membres et l'administration restent privés (connexion requise, voir src/proxy.ts).
 */

/** Pages publiques de présentation, dans l'ordre d'importance. */
export const PUBLIC_PAGES: { path: string; priority: number; changeFrequency: "weekly" | "monthly" | "yearly" }[] = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/tarifs", priority: 0.9, changeFrequency: "monthly" },
  { path: "/ebook", priority: 0.8, changeFrequency: "monthly" },
  { path: "/presentation", priority: 0.8, changeFrequency: "monthly" },
  { path: "/lexique", priority: 0.7, changeFrequency: "weekly" },
  { path: "/contact", priority: 0.5, changeFrequency: "yearly" },
  { path: "/mentions-legales", priority: 0.3, changeFrequency: "yearly" },
  { path: "/conditions", priority: 0.3, changeFrequency: "yearly" },
  { path: "/confidentialite", priority: 0.3, changeFrequency: "yearly" },
];

/**
 * Chemins à ne pas explorer : espaces privés, pages de compte, API, et le lien
 * « Voir la vidéo » (/videos/…), qui compte les clics : un robot fausserait la statistique.
 */
export const DISALLOWED_PATHS = [
  ...PROTECTED_PREFIXES,
  "/mot-de-passe-oublie",
  "/reinitialiser-mot-de-passe",
  "/compte-suspendu",
  "/auth/",
  "/api/",
  "/videos/",
];

/** Nom d'hôte (sans port ni casse) d'une adresse ou d'un en-tête Host. */
function hostname(value: string) {
  try {
    return new URL(value.includes("://") ? value : `https://${value}`).hostname.toLowerCase();
  } catch {
    return "";
  }
}

/**
 * Règles du robots.txt. Le site n'est ouvert aux moteurs que sur son adresse
 * officielle (NEXT_PUBLIC_SITE_URL) : les autres adresses du même site (alias
 * *.vercel.app, prévisualisations) sont fermées pour éviter les doublons sur Google.
 */
export function robotsFor(requestHost: string | null, siteUrl: string): MetadataRoute.Robots {
  const official = hostname(siteUrl);
  if (!requestHost || !official || hostname(requestHost) !== official) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  const base = siteUrl.replace(/\/$/, "");
  return {
    rules: { userAgent: "*", allow: "/", disallow: DISALLOWED_PATHS },
    sitemap: `${base}/sitemap.xml`,
  };
}

/** Plan du site : pages publiques, définitions publiées du lexique, puis bilans du marché publiés. */
export function sitemapEntries(
  siteUrl: string,
  terms: { slug: string; updated_at: string }[],
  reports: { slug: string; kind: string; updated_at: string }[] = [],
): MetadataRoute.Sitemap {
  const base = siteUrl.replace(/\/$/, "");
  return [
    ...PUBLIC_PAGES.map((page) => ({
      url: `${base}${page.path === "/" ? "" : page.path}`,
      changeFrequency: page.changeFrequency,
      priority: page.priority,
      // Vidéo de présentation, pour qu'elle apparaisse dans les résultats vidéo des moteurs.
      ...(page.path === "/presentation" && {
        videos: [
          {
            title: PRESENTATION_VIDEO.title,
            description: PRESENTATION_VIDEO.description,
            thumbnail_loc: `${base}${PRESENTATION_VIDEO.poster}`,
            content_loc: `${base}${PRESENTATION_VIDEO.hd}`,
            duration: PRESENTATION_VIDEO.duration,
            publication_date: PRESENTATION_VIDEO.publishedAt,
          },
        ],
      }),
    })),
    ...terms
      .filter((t) => /^[a-z0-9-]{2,80}$/.test(t.slug))
      .map((t) => ({
        url: `${base}/lexique/${t.slug}`,
        lastModified: new Date(t.updated_at),
        changeFrequency: "monthly" as const,
        priority: 0.6,
      })),
    ...reports
      .filter((r) => /^(seance-\d{4}-\d{2}-\d{2}|mois-\d{4}-\d{2})$/.test(r.slug))
      .map((r) => ({
        url: `${base}/partage/bilan/${r.slug}`,
        lastModified: new Date(r.updated_at),
        changeFrequency: "monthly" as const,
        priority: r.kind === "mois" ? 0.7 : 0.5,
      })),
  ];
}
