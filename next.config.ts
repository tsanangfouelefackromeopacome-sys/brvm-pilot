import type { NextConfig } from "next";

/**
 * Décision d'architecture : Cache Components (PPR) est volontairement désactivé.
 * L'application est majoritairement authentifiée (cookies Supabase) et chaque
 * page privée dépend de l'utilisateur courant : le rendu dynamique classique est
 * plus simple et plus sûr. Voir docs/DECISIONS.md.
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // HTTPS obligatoire en production (sans effet en développement local en HTTP).
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
];
// La Content-Security-Policy (avec nonce par requête) est posée par src/proxy.ts.

/**
 * Anciennes adresses du site, déjà diffusées (réseaux sociaux, messages, QR codes).
 * Elles redirigent définitivement (308) vers l'adresse officielle, en gardant la page
 * et les paramètres demandés. Les routes /api/ ne sont pas redirigées : les
 * notifications de vente Chariow et les tâches planifiées continuent d'arriver
 * même si elles visent encore une ancienne adresse.
 */
const LEGACY_HOSTS = ["brvmpilot.vercel.app", "brvm-pilot-gamma.vercel.app"];

function canonicalOrigin() {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "");
    if (url.protocol !== "https:" || LEGACY_HOSTS.includes(url.hostname)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // Relevés et fiches de tarification envoyés pour lecture par l'IA (4 Mo au plus, sous la
    // limite de 4,5 Mo par requête de l'hébergeur).
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async redirects() {
    // Ancienne adresse de la page d'abonnement (liens des notifications et e-mails déjà envoyés) ;
    // les paramètres (?offre=…) sont conservés.
    const moved = [{ source: "/profil/abonnement", destination: "/abonnement", permanent: false }];
    const origin = canonicalOrigin();
    if (!origin) return moved;
    return [
      ...LEGACY_HOSTS.map((host) => ({
        source: "/:path((?!api/|_next/).*)",
        has: [{ type: "host" as const, value: host.replace(/\./g, "\\.") }],
        destination: `${origin}/:path`,
        permanent: true,
      })),
      ...moved,
    ];
  },
};

export default nextConfig;
