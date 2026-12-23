/**
 * Texte sûr pour la base de données. Les émojis et les lettres stylisées (𝐁𝐑𝐕𝐌…) occupent
 * deux unités en JavaScript : couper un texte entre les deux laisse un demi-caractère que
 * PostgreSQL refuse (« invalid input syntax for type json »), et tout l'envoi échoue.
 */

/** Retire les demi-caractères isolés (une paire complète reste intacte). */
export function wellFormed(s: string) {
  return s.replace(/\p{Surrogate}/gu, "");
}

/** Les `end` premières unités du texte, sans jamais couper un caractère en deux. */
export function sliceSafe(s: string, end: number) {
  const cut = s.slice(0, Math.max(0, end));
  return /[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut;
}
