/** URL publique du site (liens de partage, e-mails). */
export function siteUrl(path = "") {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${base}${path}`;
}

/** Adresse officielle du site, affichée dans les e-mails envoyés aux utilisateurs (signature, liens, images). */
export const OFFICIAL_SITE_URL = "https://www.brvmpilot.com";

/**
 * Site à afficher dans un e-mail : l'adresse publique configurée, sauf si c'est une adresse de test
 * (poste local, déploiement de prévisualisation) : on montre alors toujours le site officiel.
 */
export function emailSiteUrl() {
  const base = siteUrl();
  return /^https:\/\/(www\.)?brvmpilot\.com$/.test(base) ? base : OFFICIAL_SITE_URL;
}
