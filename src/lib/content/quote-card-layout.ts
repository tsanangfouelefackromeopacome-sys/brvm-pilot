/**
 * Mise en page de l'image d'une citation (carré 1080 × 1080, modèle du fondateur) :
 * la taille du texte diminue avec sa longueur pour toujours tenir sous l'en-tête.
 */
export const CARD_SIZE = 1080;

export function cardFontSize(text: string) {
  const n = text.trim().length;
  if (n <= 70) return 68;
  if (n <= 120) return 60;
  if (n <= 180) return 52;
  if (n <= 260) return 46;
  if (n <= 360) return 40;
  if (n <= 480) return 35;
  return 31;
}

/** Nom du fichier téléchargé : citation-roméo-pacome… → caractères simples uniquement */
export function cardFileName(text: string) {
  const words = text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .slice(0, 6)
    .join("-");
  return `citation-${words || "brvm-pilot"}.png`;
}
