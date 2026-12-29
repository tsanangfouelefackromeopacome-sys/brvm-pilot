/** Sentiment des investisseurs : avis des membres (achat, conserver, vente) des 30 derniers jours. */

export type Opinion = "achat" | "conserver" | "vente";
export const OPINIONS: Opinion[] = ["achat", "conserver", "vente"];
export const OPINION_LABELS: Record<Opinion, string> = {
  achat: "Achat",
  conserver: "Conserver",
  vente: "Vente",
};
/** En dessous, la tendance n'est pas affichée (un ou deux avis ne disent rien) */
export const MIN_VOTERS = 5;
export const SENTIMENT_DAYS = 30;

export type SentimentCounts = Record<Opinion, number>;

/**
 * Parts en % entières dont la somme fait exactement 100 (méthode du plus fort reste),
 * dans l'ordre achat, conserver, vente.
 */
export function sentimentShares(counts: SentimentCounts): {
  total: number;
  shares: Record<Opinion, number>;
} {
  const total = OPINIONS.reduce((s, o) => s + Math.max(0, counts[o] || 0), 0);
  const shares: Record<Opinion, number> = { achat: 0, conserver: 0, vente: 0 };
  if (!total) return { total, shares };
  // Calcul en entiers : quotient et reste de (avis × 100) ÷ total, sans erreur d'arrondi
  const raw = OPINIONS.map((o) => {
    const scaled = Math.max(0, counts[o] || 0) * 100;
    return { o, floor: Math.floor(scaled / total), rest: scaled % total };
  });
  for (const r of raw) shares[r.o] = r.floor;
  let left = 100 - raw.reduce((s, r) => s + r.floor, 0);
  // Plus forts restes d'abord ; à égalité, ordre achat, conserver, vente
  for (const r of [...raw].sort((a, b) => b.rest - a.rest)) {
    if (left <= 0) break;
    shares[r.o]++;
    left--;
  }
  return { total, shares };
}
