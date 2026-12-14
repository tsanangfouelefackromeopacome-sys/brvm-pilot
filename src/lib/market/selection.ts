/**
 * « Ma sélection » : lecture pédagogique des sociétés et secteurs suivis par un membre,
 * à partir des seuls chiffres publiés dans le Bulletin Officiel de la Cote (fonctions pures,
 * testées). Aucune remarque ne recommande d'acheter ou de vendre : chacune explique ce
 * qu'un chiffre peut signifier et renvoie vers une leçon de l'Académie.
 */
import type { Quote } from "./types";

export interface SelectionLesson {
  href: string;
  label: string;
}

export interface SelectionNote {
  id: string;
  tone: "info" | "attention";
  title: string;
  text: string;
  lesson?: SelectionLesson;
}

export interface GroupStats {
  count: number;
  /** Moyenne simple des variations du jour (titres suspendus et sans variation exclus) */
  avgChangePct: number | null;
  /** Moyenne simple des variations depuis le 1er janvier */
  avgYtdPct: number | null;
  /** Médiane des PER publiés (strictement positifs) */
  medianPer: number | null;
  /** Médiane des rendements nets publiés */
  medianYield: number | null;
  up: number;
  down: number;
  flat: number;
}

export interface SectorStats extends GroupStats {
  sector: string;
  best: { symbol: string; ytdPct: number } | null;
  worst: { symbol: string; ytdPct: number } | null;
  quotes: Quote[];
}

export interface SelectionAnalysis {
  stocks: Quote[];
  summary: GroupStats;
  market: GroupStats;
  sectors: SectorStats[];
  notes: SelectionNote[];
}

/** Leçons gratuites de l'Académie citées dans les remarques (adresses vérifiées par les tests). */
export const SELECTION_LESSONS = {
  diversifier: { href: "/academie/construire-un-portefeuille/diversifier-intelligemment", label: "Diversifier intelligemment" },
  pays: { href: "/academie/gerer-les-risques/risque-pays-et-monetaire", label: "Risque pays, monnaie et inflation" },
  valeur: { href: "/academie/comprendre-les-actions/cours-et-valeur", label: "Le prix n'est pas la valeur" },
  resultats: { href: "/academie/suivre-linformation-officielle/lire-un-communique-de-resultats", label: "Lire un communiqué de résultats" },
  rendement: { href: "/academie/comprendre-les-dividendes/pieges-du-rendement", label: "Les pièges du rendement élevé" },
  baisse: { href: "/academie/gerer-les-risques/gerer-une-baisse", label: "Que faire quand le marché baisse ?" },
  emotions: { href: "/academie/psychologie-de-linvestisseur/peur-et-avidite", label: "Peur et avidité : le cycle des émotions" },
  avis: { href: "/academie/suivre-linformation-officielle/les-avis-de-la-brvm", label: "Les avis de la BRVM" },
  suivre: { href: "/academie/debuter-en-bourse/suivre-son-investissement", label: "Suivre son investissement sans s'épuiser" },
} satisfies Record<string, SelectionLesson>;

/** Seuils des remarques (en %, ou en multiple de la médiane du marché) */
export const SELECTION_THRESHOLDS = {
  sectorShare: 0.6,
  countryShare: 0.75,
  perHigh: 1.5,
  perLow: 0.5,
  yieldHighFactor: 2,
  yieldHighMin: 8,
  yieldUnusual: 20,
  ytdDrop: -20,
  ytdRise: 30,
  beginnerMaxStocks: 8,
} as const;

const finite = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);

export function median(values: number[]): number | null {
  const v = values.filter(finite).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

function average(values: (number | null)[]): number | null {
  const v = values.filter(finite);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
}

export function groupStats(quotes: Quote[]): GroupStats {
  const active = quotes.filter((q) => !q.suspended);
  const changes = active.map((q) => q.changePct).filter(finite);
  return {
    count: quotes.length,
    avgChangePct: average(changes),
    avgYtdPct: average(active.map((q) => q.ytdChangePct)),
    medianPer: median(quotes.map((q) => q.per).filter((p): p is number => finite(p) && p > 0)),
    medianYield: median(quotes.map((q) => q.netYield).filter(finite)),
    up: changes.filter((c) => c > 0).length,
    down: changes.filter((c) => c < 0).length,
    flat: changes.filter((c) => c === 0).length,
  };
}

function sectorStats(sector: string, quotes: Quote[]): SectorStats {
  const inSector = quotes.filter((q) => q.sector === sector).sort((a, b) => a.symbol.localeCompare(b.symbol));
  const withYtd = inSector.filter((q) => finite(q.ytdChangePct) && !q.suspended) as (Quote & { ytdChangePct: number })[];
  const sorted = [...withYtd].sort((a, b) => b.ytdChangePct - a.ytdChangePct);
  return {
    sector,
    ...groupStats(inSector),
    best: sorted.length > 1 ? { symbol: sorted[0].symbol, ytdPct: sorted[0].ytdChangePct } : null,
    worst: sorted.length > 1 ? { symbol: sorted.at(-1)!.symbol, ytdPct: sorted.at(-1)!.ytdChangePct } : null,
    quotes: inSector,
  };
}

const fr1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const num = (v: number) => fr1.format(v).replace(/[\u202f\u00a0]/g, " ");
const pct = (v: number) => `${v > 0 ? "+" : ""}${num(v)} %`;

/** « A, B et C » */
function list(items: string[]) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} et ${items.at(-1)}`;
}

function topShare(values: string[]) {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: { key: string; n: number } | null = null;
  for (const [key, n] of counts) if (!best || n > best.n) best = { key, n };
  return best;
}

function buildNotes(stocks: Quote[], market: GroupStats, investorLevel: string | null): SelectionNote[] {
  const notes: SelectionNote[] = [];
  const T = SELECTION_THRESHOLDS;
  const total = stocks.length;
  if (!total) return notes;

  const suspended = stocks.filter((q) => q.suspended);
  if (suspended.length) {
    notes.push({
      id: "suspendu",
      tone: "attention",
      title: "Cotation suspendue",
      text: `La BRVM a suspendu la cotation de ${list(suspended.map((q) => q.symbol))}. Tant que la suspension dure, ces titres ne peuvent pas s'échanger. Les avis de la BRVM en donnent la raison et la durée.`,
      lesson: SELECTION_LESSONS.avis,
    });
  }

  if (total === 1) {
    notes.push({
      id: "une-societe",
      tone: "info",
      title: "Une seule société suivie",
      text: "Un chiffre isolé dit peu de chose. Suivre deux ou trois sociétés d'un même secteur permet de comparer leurs cours, leurs PER et leurs dividendes, et de voir ce qui est habituel ou non.",
      lesson: SELECTION_LESSONS.valeur,
    });
  }

  if (total >= 3) {
    const sector = topShare(stocks.map((q) => q.sector));
    if (sector && sector.n / total >= T.sectorShare) {
      notes.push({
        id: "concentration-secteur",
        tone: "attention",
        title: "Sélection concentrée sur un secteur",
        text: `${sector.n} de vos ${total} sociétés appartiennent au secteur « ${sector.key} ». Si ce secteur traverse une période difficile, l'ensemble de votre sélection en sera affecté. Ce n'est pas une erreur en soi, mais c'est un risque à connaître.`,
        lesson: SELECTION_LESSONS.diversifier,
      });
    }
    const country = topShare(stocks.map((q) => q.country));
    if (country && country.n / total >= T.countryShare) {
      notes.push({
        id: "concentration-pays",
        tone: "info",
        title: "Un seul pays domine",
        text: `${country.n} de vos ${total} sociétés ont leur siège dans le même pays (${country.key}). La BRVM réunit huit pays ; la situation économique d'un seul pays pèse alors davantage sur votre sélection.`,
        lesson: SELECTION_LESSONS.pays,
      });
    }
  }

  const marketPer = market.medianPer;
  if (marketPer) {
    const high = stocks.filter((q) => finite(q.per) && q.per > marketPer * T.perHigh);
    if (high.length) {
      notes.push({
        id: "per-eleve",
        tone: "info",
        title: "PER au-dessus de la médiane du marché",
        text: `${list(high.map((q) => `${q.symbol} (${num(q.per!)})`))} : le PER médian des sociétés cotées est de ${num(marketPer)}. Le marché paie ici plus cher chaque franc de bénéfice. Il peut anticiper une croissance des bénéfices, ou la valorisation peut être tendue ; un bénéfice ponctuellement faible gonfle aussi le PER. Les comptes sur plusieurs années permettent de trancher.`,
        lesson: SELECTION_LESSONS.valeur,
      });
    }
    const low = stocks.filter((q) => finite(q.per) && q.per > 0 && q.per < marketPer * T.perLow);
    if (low.length) {
      notes.push({
        id: "per-bas",
        tone: "info",
        title: "PER en dessous de la médiane du marché",
        text: `${list(low.map((q) => `${q.symbol} (${num(q.per!)})`))} : le PER médian des sociétés cotées est de ${num(marketPer)}. Un PER bas peut signaler une société délaissée par le marché, ou des doutes sur la durabilité de ses bénéfices. À lui seul, il ne fait pas une bonne affaire.`,
        lesson: SELECTION_LESSONS.valeur,
      });
    }
  }
  const noPer = stocks.filter((q) => !finite(q.per) || q.per <= 0);
  if (noPer.length) {
    notes.push({
      id: "per-absent",
      tone: "info",
      title: "PER non publié",
      text: `Les chiffres de la dernière séance ne donnent pas de PER exploitable pour ${list(noPer.map((q) => q.symbol))}. Pour juger de leur valorisation, il faut se reporter à leurs derniers résultats publiés.`,
      lesson: SELECTION_LESSONS.resultats,
    });
  }

  const yieldThreshold = Math.max(T.yieldHighMin, (market.medianYield ?? 0) * T.yieldHighFactor);
  const highYield = stocks.filter((q) => finite(q.netYield) && q.netYield >= yieldThreshold);
  if (highYield.length) {
    const unusual = highYield.some((q) => q.netYield! >= T.yieldUnusual);
    notes.push({
      id: "rendement-eleve",
      tone: "attention",
      title: "Rendement net très élevé",
      text: `${list(highYield.map((q) => `${q.symbol} (${num(q.netYield!)} %)`))}${market.medianYield != null ? ` ; le rendement net médian du marché est de ${num(market.medianYield)} %` : ""}. Un rendement élevé peut venir d'un cours qui a baissé, ou d'un dividende exceptionnel qui ne se répétera pas. Regardez la régularité des dividendes sur plusieurs années.${unusual ? " Un chiffre aussi inhabituel mérite d'être vérifié dans le Bulletin Officiel de la Cote et les communiqués de la société." : ""}`,
      lesson: SELECTION_LESSONS.rendement,
    });
  }

  const drops = stocks.filter((q) => finite(q.ytdChangePct) && q.ytdChangePct <= T.ytdDrop);
  if (drops.length) {
    notes.push({
      id: "forte-baisse",
      tone: "info",
      title: "Forte baisse depuis janvier",
      text: `${list(drops.map((q) => `${q.symbol} (${pct(q.ytdChangePct!)})`))}. Une baisse n'est, à elle seule, ni une occasion ni un danger : cherchez-en d'abord la cause (résultats, dividende détaché, situation du secteur).`,
      lesson: SELECTION_LESSONS.baisse,
    });
  }
  const rises = stocks.filter((q) => finite(q.ytdChangePct) && q.ytdChangePct >= T.ytdRise);
  if (rises.length) {
    notes.push({
      id: "forte-hausse",
      tone: "info",
      title: "Forte hausse depuis janvier",
      text: `${list(rises.map((q) => `${q.symbol} (${pct(q.ytdChangePct!)})`))}. Après une forte hausse, une question utile : les bénéfices ont-ils progressé au même rythme que le cours ? Le PER aide à le vérifier, et à ne pas se laisser guider par l'enthousiasme.`,
      lesson: SELECTION_LESSONS.emotions,
    });
  }

  if (investorLevel === "debutant" && total > T.beginnerMaxStocks) {
    notes.push({
      id: "debutant",
      tone: "info",
      title: "Beaucoup de sociétés pour débuter",
      text: `Vous suivez ${total} sociétés et votre profil indique un niveau débutant. Mieux vaut en connaître peu, mais bien : lisez les comptes de deux ou trois d'entre elles avant d'élargir votre sélection.`,
      lesson: SELECTION_LESSONS.suivre,
    });
  }
  return notes;
}

/**
 * Analyse de la sélection d'un membre.
 * @param quotes toutes les cotations de la dernière séance (référence « marché »)
 * @param followedIds titres suivis (étoile)
 * @param sectors secteurs suivis
 */
export function analyzeSelection(
  quotes: Quote[],
  followedIds: Iterable<string>,
  sectors: Iterable<string>,
  investorLevel: string | null = null,
): SelectionAnalysis {
  const ids = new Set(followedIds);
  const known = new Set(quotes.map((q) => q.sector));
  const stocks = quotes.filter((q) => ids.has(q.securityId)).sort((a, b) => a.symbol.localeCompare(b.symbol));
  const market = groupStats(quotes);
  return {
    stocks,
    summary: groupStats(stocks),
    market,
    sectors: [...new Set(sectors)]
      .filter((s) => known.has(s))
      .sort((a, b) => a.localeCompare(b, "fr"))
      .map((s) => sectorStats(s, quotes)),
    notes: buildNotes(stocks, market, investorLevel),
  };
}
