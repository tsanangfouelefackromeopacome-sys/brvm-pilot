/**
 * « Santé du portefeuille » : des constats chiffrés et une comparaison avec l'indice BRVM Composite.
 * Uniquement des faits calculés à partir des transactions saisies et des cours publiés :
 * aucune recommandation d'achat ou de vente.
 */
import type { Trade } from "./portfolio";

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

export interface HealthLine {
  securityId: string;
  symbol: string;
  name: string;
  sector: string;
  country: string | null;
  /** Valeur au dernier cours (ou coût de revient si le titre n'a pas de cours) */
  value: number;
}

export interface HealthFacts {
  lines: number;
  sectors: number;
  countries: number;
  sectorsListed: number;
  countriesListed: number;
  top: { symbol: string; name: string; pct: number } | null;
  /** Poids cumulé des 3 premières lignes (null sous 4 lignes : il vaudrait 100 %) */
  top3Pct: number | null;
  topSector: { name: string; pct: number } | null;
}

/** Concentration et diversification, à partir des lignes encore détenues. */
export function healthFacts(lines: HealthLine[], listed: { sectors: number; countries: number }): HealthFacts {
  const held = lines.filter((l) => l.value > 0).sort((a, b) => b.value - a.value);
  const total = held.reduce((s, l) => s + l.value, 0);
  const pct = (v: number) => (total > 0 ? round1((v / total) * 100) : 0);
  const bySector = new Map<string, number>();
  for (const l of held) bySector.set(l.sector, (bySector.get(l.sector) ?? 0) + l.value);
  const topSector = [...bySector.entries()].sort((a, b) => b[1] - a[1])[0];
  return {
    lines: held.length,
    sectors: bySector.size,
    countries: new Set(held.map((l) => l.country).filter(Boolean)).size,
    sectorsListed: listed.sectors,
    countriesListed: listed.countries,
    top: held[0] ? { symbol: held[0].symbol, name: held[0].name, pct: pct(held[0].value) } : null,
    top3Pct: held.length > 3 ? pct(held.slice(0, 3).reduce((s, l) => s + l.value, 0)) : null,
    topSector: topSector ? { name: topSector[0], pct: pct(topSector[1]) } : null,
  };
}

export interface IndexPoint {
  date: string;
  value: number;
}

export type IndexComparison =
  | {
      status: "ok";
      since: string;
      until: string;
      /** Variation de l'indice entre le premier achat et la dernière séance */
      indexChangePct: number;
      bought: number;
      soldNet: number;
      portfolioValue: number;
      /** Ce que vaudraient aujourd'hui les mêmes montants placés dans l'indice aux mêmes dates */
      indexValue: number;
      portfolioGain: number;
      indexGain: number;
      portfolioGainPct: number;
      indexGainPct: number;
      /** Une vente a dépassé la valeur de la réplique : comparaison approchée */
      approximate: boolean;
    }
  | { status: "no-trades" }
  | { status: "history-too-short"; since: string; historyStart: string | null };

/** Dernière valeur publiée le jour même ou avant (jours sans séance). Séries triées par date croissante. */
function valueAt(series: IndexPoint[], date: string): number | null {
  let lo = 0;
  let hi = series.length - 1;
  let found: number | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (series[mid].date <= date) {
      found = series[mid].value;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/**
 * Comparaison « à flux identiques » (méthode dite PME) : chaque achat, frais compris, achète
 * fictivement des parts de l'indice le même jour ; chaque vente, frais déduits, en retire le même montant.
 * Les deux portefeuilles ont ainsi reçu et rendu exactement le même argent aux mêmes dates.
 * Dividendes exclus des deux côtés (le BRVM Composite est un indice de prix).
 */
export function compareWithIndex(trades: Trade[], series: IndexPoint[], portfolioValue: number, until: string): IndexComparison {
  if (!trades.length) return { status: "no-trades" };
  const sorted = [...trades].sort((a, b) => (a.date === b.date ? (a.createdAt ?? "").localeCompare(b.createdAt ?? "") : a.date.localeCompare(b.date)));
  const since = sorted[0].date;
  const historyStart = series[0]?.date ?? null;
  const start = valueAt(series, since);
  const end = valueAt(series, until);
  if (!start || !end || !historyStart || historyStart > since) return { status: "history-too-short", since, historyStart };

  let units = 0;
  let bought = 0;
  let soldNet = 0;
  let approximate = false;
  for (const t of sorted) {
    const level = valueAt(series, t.date);
    if (!level) return { status: "history-too-short", since, historyStart };
    const gross = t.quantity * t.unitPrice;
    if (t.side === "achat") {
      bought += gross + t.fees;
      units += (gross + t.fees) / level;
    } else {
      soldNet += gross - t.fees;
      units -= (gross - t.fees) / level;
      if (units < 0) {
        units = 0;
        approximate = true;
      }
    }
  }
  const indexValue = units * end;
  const portfolioGain = portfolioValue + soldNet - bought;
  const indexGain = indexValue + soldNet - bought;
  return {
    status: "ok",
    since,
    until,
    indexChangePct: round2((end / start - 1) * 100),
    bought: round2(bought),
    soldNet: round2(soldNet),
    portfolioValue: round2(portfolioValue),
    indexValue: round2(indexValue),
    portfolioGain: round2(portfolioGain),
    indexGain: round2(indexGain),
    portfolioGainPct: bought > 0 ? round2((portfolioGain / bought) * 100) : 0,
    indexGainPct: bought > 0 ? round2((indexGain / bought) * 100) : 0,
    approximate,
  };
}
