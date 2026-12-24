/**
 * Vidéo de présentation de BRVM PILOT (motion design, sans voix off).
 * Fichiers servis depuis public/media : 1080p pour les grands écrans, 720p (plus léger) pour les téléphones.
 */
export const PRESENTATION_VIDEO = {
  hd: "/media/brvm-pilot-presentation-1080p.mp4",
  sd: "/media/brvm-pilot-presentation-720p.mp4",
  poster: "/media/brvm-pilot-presentation.jpg",
  /** Durée en secondes (4 min 10,6, arrondie). */
  duration: 251,
  isoDuration: "PT4M11S",
  publishedAt: "2026-12-24",
  title: "Présentation de BRVM PILOT en vidéo",
  description:
    "Découvrez BRVM PILOT en 4 minutes : tableau de bord, marché BRVM, bilans en image, portefeuille, frais de courtage automatiques, import de relevé par l'IA, dividendes, Académie, assistant IA, actualités et formules.",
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
  { start: 51.3, label: "Obligations et OPCVM" },
  { start: 60.8, label: "Bilans en image", isNew: true },
  { start: 73.8, label: "Mon portefeuille" },
  { start: 85.8, label: "Frais de courtage automatiques", isNew: true },
  { start: 99.3, label: "Import de relevé par l'IA", isNew: true },
  { start: 110.8, label: "Dividendes" },
  { start: 122.3, label: "Ma sélection" },
  { start: 131.3, label: "Outils et simulateurs" },
  { start: 143.3, label: "Frais des SGI", isNew: true },
  { start: 154.8, label: "Apprendre", main: true },
  { start: 157.7, label: "Académie BRVM PILOT" },
  { start: 169.2, label: "BRVM Inspiration" },
  { start: 178.2, label: "Assistant PILOT IA" },
  { start: 189.2, label: "Vidéos BRVM" },
  { start: 198.2, label: "S'informer", main: true },
  { start: 201.1, label: "Actualités et acteurs agréés" },
  { start: 212.6, label: "Sur votre téléphone" },
  { start: 223.1, label: "Les formules", main: true },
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
