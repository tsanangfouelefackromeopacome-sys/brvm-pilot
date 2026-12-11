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

const nextConfig: NextConfig = {
  poweredByHeader: false,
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
};

export default nextConfig;
