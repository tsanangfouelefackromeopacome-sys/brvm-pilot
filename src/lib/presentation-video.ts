/**
 * Vidéo de présentation de BRVM PILOT (motion design, sans voix off).
 * Fichiers servis depuis public/media : 1080p pour les grands écrans, 720p (plus léger) pour les téléphones.
 * Sources (animation, captures, scripts de rendu) : dépôt privé brvm-pilot-medias.
 */
export const PRESENTATION_VIDEO = {
  hd: "/media/brvm-pilot-presentation-1080p.mp4",
  sd: "/media/brvm-pilot-presentation-720p.mp4",
  poster: "/media/brvm-pilot-presentation.jpg",
  /** Durée en secondes (4 min 45,6, arrondie). */
  duration: 286,
  isoDuration: "PT4M46S",
  publishedAt: "2026-12-29",
  title: "Présentation de BRVM PILOT en vidéo",
  description:
    "Découvrez BRVM PILOT en 5 minutes : tableau de bord, marché BRVM, fiche d'une action (chandeliers, comptes annuels, sentiment des investisseurs), bilans en image, portefeuille, espèces et mode Entraînement, frais de courtage automatiques, import de relevé par l'IA, dividendes, comparaison d'actions et « Si j'avais investi… », Académie, assistant IA, actualités et formules.",
  /** Crédit obligatoire de la musique (licence Creative Commons Attribution 4.0). */
  musicCredit: "Musique : « Inspired », Kevin MacLeod (incompetech.com), sous licence Creative Commons Attribution 4.0.",
} as const;

export type PresentationChapter = {
  /** Début dans la vidéo, en secondes. */
  start: number;
  label: string;
  /** Partie principale (Investir, Apprendre…) ou rubrique détaillée. */
  main?: boolean;
  isNew?: boolean;
};

/** Sommaire de la vidéo (début de chaque scène). */
export const PRESENTATION_CHAPTERS: PresentationChapter[] = [
  { start: 0, label: "Introduction", main: true },
  { start: 14.4, label: "Vue d'ensemble" },
  { start: 23.9, label: "Investir", main: true },
  { start: 26.8, label: "Tableau de bord" },
  { start: 38.8, label: "Marché BRVM" },
  { start: 51.3, label: "Fiche d'une action", isNew: true },
  { start: 63.3, label: "Obligations et OPCVM" },
  { start: 72.8, label: "Bilans en image" },
  { start: 85.8, label: "Mon portefeuille" },
  { start: 97.8, label: "Frais de courtage automatiques" },
  { start: 111.3, label: "Import de relevé par l'IA" },
  { start: 122.8, label: "Espèces et entraînement", isNew: true },
  { start: 134.3, label: "Dividendes" },
  { start: 145.8, label: "Ma sélection" },
  { start: 154.8, label: "Outils et simulateurs" },
  { start: 166.8, label: "Comparer et simuler", isNew: true },
  { start: 178.3, label: "Frais des SGI" },
  { start: 189.8, label: "Apprendre", main: true },
  { start: 192.7, label: "Académie BRVM PILOT" },
  { start: 204.2, label: "BRVM Inspiration" },
  { start: 213.2, label: "Assistant PILOT IA" },
  { start: 224.2, label: "Vidéos BRVM" },
  { start: 233.2, label: "S'informer", main: true },
  { start: 236.1, label: "Actualités et acteurs agréés" },
  { start: 247.6, label: "Sur votre téléphone" },
  { start: 258.1, label: "Les formules", main: true },
];

/** « 1:05 » pour 65 secondes. */
export function formatTimestamp(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Index du chapitre en cours de lecture (-1 avant le premier). */
export function chapterAt(chapters: PresentationChapter[], time: number) {
  let index = -1;
  for (let i = 0; i < chapters.length; i++) if (chapters[i].start <= time + 0.05) index = i;
  return index;
}
