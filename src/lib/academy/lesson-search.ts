/**
 * Recherche de leçons pour l'assistant PILOT : mots-clés d'une question, classement
 * des leçons trouvées et extrait des passages utiles (fonctions pures, testées).
 */

const STOP_WORDS = new Set([
  "quel", "quelle", "quels", "quelles", "comment", "pourquoi", "combien", "quand", "est-ce",
  "cette", "votre", "notre", "vous", "nous", "dans", "avec", "pour", "sont", "leur", "leurs",
  "faire", "faut", "peux", "peut", "dois", "veux", "suis", "etre", "avoir", "plus", "moins",
  "tres", "sans", "entre", "aussi", "alors", "donc", "mais", "elle", "elles", "ils", "ceux",
  "quoi", "dont", "chez", "apres", "avant", "bourse", "brvm", "action", "actions", "bonjour",
  "merci", "explique", "expliquer", "moi", "svp", "stp",
]);

/** Mots significatifs d'une question, sans accents ni mots vides (8 au plus). */
export function questionKeywords(question: string, max = 8): string[] {
  const words = question
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^-+|-+$/g, ""))
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
  return [...new Set(words)].slice(0, max);
}

const normalize = (s: string) => s.normalize("NFKD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Racine approximative : « dividendes » et « dividende » se retrouvent. */
const stem = (w: string) => (w.length > 5 ? w.slice(0, w.length - 2) : w);

function occurrences(text: string, needle: string, cap: number) {
  let n = 0;
  let i = text.indexOf(needle);
  while (i !== -1 && n < cap) {
    n += 1;
    i = text.indexOf(needle, i + needle.length);
  }
  return n;
}

/** Pertinence d'une leçon : un mot présent dans le titre compte triple. */
export function lessonScore(title: string, content: string, words: string[]) {
  const t = normalize(title);
  const c = normalize(content);
  return words.reduce((sum, w) => {
    const s = stem(w);
    return sum + (t.includes(s) ? 3 : 0) + occurrences(c, s, 5);
  }, 0);
}

/** Texte lisible sans balises Markdown (titres, encadrés, gras, tableaux). */
function plain(block: string) {
  return block
    .split("\n")
    .map((l) =>
      l
        .replace(/^>\s?/, "")
        .replace(/^#{2,3}\s+/, "")
        .replace(/\*\*/g, "")
        .replace(/^\|?\s*:?-{3,}.*$/, "")
        .replace(/\s*\|\s*/g, " | ")
        .replace(/^\s*\|\s*|\s*\|\s*$/g, "")
        .trim(),
    )
    .filter(Boolean)
    .join(" ");
}

/**
 * Extrait d'une leçon : les blocs qui contiennent le plus de mots de la question,
 * remis dans l'ordre du texte, sans dépasser `max` caractères.
 */
export function lessonExcerpt(content: string, words: string[], max = 1400): string {
  const blocks = content
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((b, index) => ({ index, text: plain(b) }))
    .filter((b) => b.text.length > 0);
  const stems = words.map(stem);
  const scored = blocks
    .map((b) => {
      const n = normalize(b.text);
      return { ...b, score: stems.reduce((s, w) => s + (n.includes(w) ? 1 : 0), 0) };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const picked: typeof blocks = [];
  let total = 0;
  for (const b of scored) {
    if (b.score === 0 && picked.length) break;
    const room = max - total - (picked.length ? 3 : 0);
    if (room < 80) break;
    const text = b.text.length > room ? `${b.text.slice(0, room - 1).trimEnd()}…` : b.text;
    picked.push({ index: b.index, text });
    total += text.length + (picked.length > 1 ? 3 : 0);
  }
  return picked
    .sort((a, b) => a.index - b.index)
    .map((b) => b.text)
    .join(" … ");
}
