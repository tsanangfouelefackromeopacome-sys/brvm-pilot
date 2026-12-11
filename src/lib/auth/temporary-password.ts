import { randomInt } from "node:crypto";

// Sans caractères ambigus (0/O, 1/l/I) : le mot de passe est dicté ou recopié à la main.
const LETTERS = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";

/** Mot de passe temporaire de 12 caractères, avec au moins une lettre et un chiffre. */
export function generateTemporaryPassword(length = 12): string {
  const all = LETTERS + DIGITS;
  const chars = [LETTERS[randomInt(LETTERS.length)], DIGITS[randomInt(DIGITS.length)]];
  while (chars.length < length) chars.push(all[randomInt(all.length)]);
  // Mélange (Fisher-Yates) pour ne pas fixer la position de la lettre et du chiffre
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
