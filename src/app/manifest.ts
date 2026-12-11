import type { MetadataRoute } from "next";

/**
 * Permet d'installer BRVM PILOT sur l'écran d'accueil du téléphone.
 * Indispensable sur iPhone pour recevoir les notifications du bilan du soir.
 * Icônes provisoires, à remplacer par le logo définitif.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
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
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
