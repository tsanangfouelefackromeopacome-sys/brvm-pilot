/**
 * Signature du fondateur sur les citations (nom, pseudonyme, photo), telle
 * qu'elle figure sur ses visuels publiés sur les réseaux sociaux.
 */
export const FOUNDER = {
  name: "Roméo Pacôme Tsanang",
  handle: "@mrl’opulence",
  /** Photo ronde (anneau orange), 256 px */
  avatar: "/images/fondateur/avatar.webp",
  /** Icône des notifications sur téléphone (PNG 192 px) */
  icon: "/images/fondateur/avatar-192.png",
  /** Source affichée pour ses citations originales */
  sourceLabel: "Citation originale de Roméo Pacôme Tsanang",
} as const;

type Attributed = { author_name: string | null; author_verified: boolean };

/** Citation signée par le fondateur */
export function isFounderQuote(q: Attributed) {
  return q.author_verified && q.author_name === FOUNDER.name;
}

/** Version du modèle visuel (photo, en-tête) : à augmenter quand le modèle change, pour renouveler les images en cache */
const CARD_TEMPLATE = 3;

/** Image de la citation (carte à télécharger ou partager). `v` change à chaque modification de la citation ou du modèle. */
export function quoteCardPath(q: { id: string; updated_at?: string | null }, download = false) {
  const params = new URLSearchParams();
  if (q.updated_at) params.set("v", `${Date.parse(q.updated_at) || 0}.${CARD_TEMPLATE}`);
  if (download) params.set("telecharger", "1");
  const query = params.toString();
  return `/api/citations/${q.id}/carte.png${query ? `?${query}` : ""}`;
}

/** Page de la citation dans l'application (texte, image, vidéo) */
export function quotePagePath(id: string) {
  return `/inspiration/citations/${id}`;
}
