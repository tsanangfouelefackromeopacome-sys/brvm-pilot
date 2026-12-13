/**
 * Mise en page de l'image d'une citation (carré 1080 × 1080, modèle du fondateur) :
 * en-tête discret, citation en grands caractères dont la taille diminue avec la
 * longueur pour toujours tenir sous l'en-tête.
 */
export const CARD_SIZE = 1080;
/** Hauteur de l'en-tête (photo, nom, badge, pseudonyme) */
export const CARD_HEADER_HEIGHT = 239;

export function cardFontSize(text: string) {
  const n = text.trim().length;
  if (n <= 60) return 88;
  if (n <= 100) return 78;
  if (n <= 140) return 70;
  if (n <= 190) return 62;
  if (n <= 260) return 54;
  if (n <= 360) return 46;
  if (n <= 480) return 40;
  return 35;
}

/** Typographie de l'image : apostrophes courbes, espaces insécables avant « : ; ? ! » */
export function cardTypography(text: string) {
  return text
    .trim()
    .replace(/'/g, "’")
    .replace(/\s+([:;?!»])/g, "\u00a0$1")
    .replace(/(«)\s+/g, "$1\u00a0");
}

/** Mot de la citation et couleur d'accent éventuelle (index de l'expression mise en valeur) */
export interface CardWord {
  text: string;
  accent: number | null;
}

/**
 * Découpe la citation en mots en repérant les expressions importantes à mettre en
 * couleur (chaque expression garde sa couleur, dans l'ordre où elle est donnée).
 */
export function cardWords(text: string, highlights: readonly string[] = []): CardWord[] {
  const typo = cardTypography(text);
  const accents = new Array<number | null>(typo.length).fill(null);
  highlights.slice(0, 4).forEach((raw, index) => {
    const h = cardTypography(raw);
    if (!h) return;
    let from = 0;
    for (let at = typo.indexOf(h, from); at !== -1; at = typo.indexOf(h, from)) {
      for (let i = at; i < at + h.length; i++) accents[i] ??= index;
      from = at + h.length;
    }
  });
  const words: CardWord[] = [];
  // Espaces ordinaires seulement : l'espace insécable garde la ponctuation avec son mot
  const re = /[^ \t\n\r]+/g;
  for (let m = re.exec(typo); m; m = re.exec(typo)) {
    // Un mot est coloré s'il appartient à une expression (sa partie lettres suffit)
    const slice = accents.slice(m.index, m.index + m[0].length);
    const accent = slice.find((a) => a !== null) ?? null;
    words.push({ text: m[0], accent });
  }
  return words;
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
