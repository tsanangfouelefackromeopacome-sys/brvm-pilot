import "server-only";
import { serverEnv } from "@/lib/env";

/** Informations de l'éditeur, issues de la configuration (jamais inventées). */
export function legalInfo() {
  const env = serverEnv();
  return {
    publisherName: env.LEGAL_PUBLISHER_NAME ?? null,
    publisherDetails: env.LEGAL_PUBLISHER_DETAILS ?? null,
    address: env.LEGAL_ADDRESS ?? null,
    email: env.LEGAL_CONTACT_EMAIL ?? null,
    director: env.LEGAL_PUBLICATION_DIRECTOR ?? null,
    hosting: env.LEGAL_HOSTING ?? null,
  };
}

/** Canaux publics de la communauté Mr L'Opulence. */
export const COMMUNITY_LINKS = [
  { label: "TikTok", handle: "@podcastopulence", href: "https://www.tiktok.com/@podcastopulence" },
  { label: "Chaîne WhatsApp", handle: "Mr L'Opulence", href: "https://whatsapp.com/channel/0029VaAKTyD3GJP0qinaNO3v" },
  { label: "Facebook", handle: "Mr L'Opulence", href: "https://www.facebook.com/profile.php?id=61589405032888" },
] as const;

export const LEGAL_UPDATED_AT = "2026-12-11";
