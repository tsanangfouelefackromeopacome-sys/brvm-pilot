/**
 * Bilan d'une séance de bourse, calculé à partir des dernières cotations connues.
 * Fonctions pures (aucun accès réseau ni base) : utilisées par le tableau de bord
 * et par la notification du soir.
 */

export interface RecapQuote {
  securityId: string;
  symbol: string;
  companyName: string;
  priceDate: string | null;
  close: number | null;
  previousClose: number | null;
  changePct: number | null;
  tradedValue: number | null;
  isDemo: boolean;
}

export interface RecapMove {
  securityId: string;
  symbol: string;
  name: string;
  changePct: number;
  /** Gain ou perte du jour en FCFA sur la quantité détenue (titres détenus uniquement) */
  change?: number;
}

export interface SessionRecap {
  /** Date de la séance (AAAA-MM-JJ), null si aucune cotation */
  sessionDate: string | null;
  isDemo: boolean;
  /** Titres cotés ce jour-là */
  listed: number;
  up: number;
  flat: number;
  down: number;
  /** Somme des valeurs échangées de la séance, en FCFA */
  tradedValue: number;
  topGainer: RecapMove | null;
  topLoser: RecapMove | null;
  /** null si l'utilisateur ne détient aucun titre coté ce jour-là */
  portfolio: { change: number; changePct: number | null; moves: RecapMove[] } | null;
  /** Favoris non détenus qui ont bougé, plus forts mouvements d'abord */
  watchlist: RecapMove[];
}

const byStrength = (a: RecapMove, b: RecapMove) => Math.abs(b.changePct) - Math.abs(a.changePct);

export function buildSessionRecap(
  quotes: RecapQuote[],
  holdings: { securityId: string; quantity: number }[] = [],
  watchIds: Iterable<string> = [],
): SessionRecap {
  const sessionDate = quotes.reduce<string | null>((max, q) => (q.priceDate && (!max || q.priceDate > max) ? q.priceDate : max), null);
  const session = sessionDate ? quotes.filter((q) => q.priceDate === sessionDate) : [];
  const priced = session.filter((q) => q.changePct != null);
  const move = (q: RecapQuote): RecapMove => ({ securityId: q.securityId, symbol: q.symbol, name: q.companyName, changePct: q.changePct! });

  const sorted = [...priced].sort((a, b) => b.changePct! - a.changePct!);
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];

  // Portefeuille : effet de la séance sur les titres détenus (quantités actuelles)
  const bySecurity = new Map(session.map((q) => [q.securityId, q]));
  let change = 0;
  let previousValue = 0;
  const moves: RecapMove[] = [];
  const held = new Set<string>();
  for (const h of holdings) {
    if (h.quantity <= 0) continue;
    held.add(h.securityId);
    const q = bySecurity.get(h.securityId);
    if (!q || q.close == null || q.previousClose == null || q.changePct == null) continue;
    const delta = h.quantity * (q.close - q.previousClose);
    change += delta;
    previousValue += h.quantity * q.previousClose;
    moves.push({ ...move(q), change: Math.round(delta) });
  }

  const watched = new Set(watchIds);
  const watchlist = priced.filter((q) => watched.has(q.securityId) && !held.has(q.securityId) && q.changePct !== 0).map(move);

  return {
    sessionDate,
    isDemo: session.some((q) => q.isDemo),
    listed: session.length,
    up: priced.filter((q) => q.changePct! > 0).length,
    flat: priced.filter((q) => q.changePct === 0).length,
    down: priced.filter((q) => q.changePct! < 0).length,
    tradedValue: session.reduce((s, q) => s + (q.tradedValue ?? 0), 0),
    topGainer: best && best.changePct! > 0 ? move(best) : null,
    topLoser: worst && worst.changePct! < 0 ? move(worst) : null,
    portfolio: moves.length
      ? {
          change: Math.round(change),
          changePct: previousValue > 0 ? Math.round((change / previousValue) * 10000) / 100 : null,
          moves: moves.sort(byStrength),
        }
      : null,
    watchlist: watchlist.sort(byStrength),
  };
}

/** « +0,62 % » / « −1,40 % » pour les textes de notification (sans dépendre du formatage d'interface). */
function signedPct(value: number) {
  const abs = Math.abs(value).toFixed(2).replace(".", ",");
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${abs} %`;
}

/**
 * Texte de la notification du soir : générique (identique pour tous),
 * le détail personnel se lit sur le tableau de bord.
 */
export function recapNotificationBody(
  recap: SessionRecap,
  index?: { name: string; changePct: number | null } | null,
  cta = "Touchez pour voir le bilan et votre portefeuille.",
): string {
  const parts: string[] = [];
  if (index && index.changePct != null) parts.push(`${index.name} ${signedPct(index.changePct)}.`);
  const breadth = [`${recap.up} hausse${recap.up > 1 ? "s" : ""}`, `${recap.down} baisse${recap.down > 1 ? "s" : ""}`];
  parts.push(`${breadth.join(", ")}.`);
  if (recap.topGainer) parts.push(`En tête : ${recap.topGainer.symbol} ${signedPct(recap.topGainer.changePct)}.`);
  parts.push(cta);
  return parts.join(" ");
}
