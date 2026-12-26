import type { MetadataRoute } from "next";

/**
 * Permet d'installer BRVM PILOT sur l'écran d'accueil du téléphone.
 * Indispensable sur iPhone pour recevoir les notifications du bilan du soir.
 * Icône : le logo (« O » doré et éclair) sur un carré blanc arrondi.
 * Version « maskable » : fond blanc plein, logo dans la zone sûre (Android découpe l'icône).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    // Identifiant stable de l'application (égal à l'ancien identifiant implicite, l'adresse de départ) :
    // exigé par l'installation en un clic des navigateurs récents (navigator.install).
    id: "/tableau-de-bord",
    name: "BRVM PILOT",
    short_name: "BRVM PILOT",
    description: "Comprendre les marchés. Maîtriser ses investissements. Construire son patrimoine.",
    lang: "fr",
    start_url: "/tableau-de-bord",
    scope: "/",
    display: "standalone",
    background_color: "#101114",
    theme_color: "#101114",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
