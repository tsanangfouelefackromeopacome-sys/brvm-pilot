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

/**
 * Adresse publique à afficher sur ce qui est partagé (légendes, images des bilans et des citations) :
 * jamais une adresse de test (« localhost », prévisualisation) — toujours le site officiel dans ce cas.
 */
export function publicSiteUrl(path = "") {
  return `${emailSiteUrl()}${path}`;
}

