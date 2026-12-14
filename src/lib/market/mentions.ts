/**
 * Sociétés cotées citées dans une question posée à l'assistant PILOT :
 * symbole écrit en majuscules (« SNTS ») ou nom complet de la société.
 */
import type { Quote } from "./types";

const norm = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export function quotesMentioned(message: string, quotes: Quote[], max = 8): Quote[] {
  const text = ` ${norm(message)} `;
  const found = quotes.filter((q) => {
    const symbol = new RegExp(`(^|[^A-Z0-9])${q.symbol.replace(/[^A-Z0-9]/g, "")}([^A-Z0-9]|$)`);
    if (symbol.test(message)) return true;
    const name = norm(q.companyName);
    return name.length >= 5 && text.includes(` ${name} `);
  });
  return found.slice(0, max);
}
