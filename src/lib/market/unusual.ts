/**
 * « Hors de l'ordinaire » : variations et volumes d'une séance nettement au-dessus des habitudes
 * de chaque action. Simple constat statistique, ni signal ni conseil.
 *
 * Règles (affichées telles quelles aux utilisateurs) :
 *  - Variation : |variation de la séance| ≥ 3 × moyenne des |variations| des 20 séances
 *    précédentes, et au moins 3 %. La variation est celle du Bulletin Officiel de la Cote, déjà
 *    corrigée des détachements de dividende.
 *  - Volume : titres échangés ≥ 5 × moyenne des 20 séances précédentes (séances sans échange
 *    comprises), moyenne non nulle, et valeur échangée d'au moins 5 millions de FCFA. Les volumes
 *    d'avant un fractionnement sont ramenés à l'action actuelle.
 * Une action doit avoir 20 séances précédentes enregistrées ; une action suspendue n'est pas retenue.
 */
import type { SplitEvent } from "@/lib/finance/splits";

export const UNUSUAL_RULES = {
  sessions: 20,
  changeRatio: 3,
  changeMinPct: 3,
  volumeRatio: 5,
  volumeMinValue: 5_000_000,
} as const;

export interface UnusualRow {
  securityId: string;
  date: string;
  changePct: number | null;
  volume: number;
  tradedValue: number;
  suspended: boolean;
}

export interface UnusualMove {
  securityId: string;
  kind: "variation" | "volume";
  /** Variation de la séance (%) ou titres échangés */
  value: number;
  /** Moyenne des 20 séances précédentes : |variation| (%) ou titres échangés */
  average: number;
  /** value ÷ average (en valeur absolue pour la variation) */
  ratio: number;
  tradedValue: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Variations et volumes inhabituels de la séance `date`, triés du plus marqué au moins marqué. */
export function unusualMoves(
  rows: UnusualRow[],
  date: string,
  splitsBySecurity: Map<string, SplitEvent[]> = new Map(),
): UnusualMove[] {
  const bySecurity = new Map<string, UnusualRow[]>();
  for (const r of rows)
    bySecurity.set(r.securityId, [...(bySecurity.get(r.securityId) ?? []), r]);
  const out: UnusualMove[] = [];
  const { sessions, changeRatio, changeMinPct, volumeRatio, volumeMinValue } =
    UNUSUAL_RULES;
  for (const [securityId, list] of bySecurity) {
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const today = sorted.find((r) => r.date === date);
    if (!today || today.suspended) continue;
    const previous = sorted.filter((r) => r.date < date).slice(-sessions);
    if (previous.length < sessions) continue;

    const changes = previous.map((r) => Math.abs(r.changePct ?? 0));
    const avgChange = changes.reduce((s, v) => s + v, 0) / sessions;
    if (
      today.changePct != null &&
      Math.abs(today.changePct) >= changeMinPct &&
      avgChange > 0 &&
      Math.abs(today.changePct) >= changeRatio * avgChange
    ) {
      out.push({
        securityId,
        kind: "variation",
        value: today.changePct,
        average: round2(avgChange),
        ratio: round2(Math.abs(today.changePct) / avgChange),
        tradedValue: today.tradedValue,
      });
    }

    // Volumes d'avant un fractionnement exprimés en actions d'aujourd'hui (× N/M)
    const splits = (splitsBySecurity.get(securityId) ?? []).filter(
      (s) => s.newShares > 0 && s.oldShares > 0,
    );
    const adjust = (r: UnusualRow) =>
      splits
        .filter((s) => s.date > r.date && s.date <= date)
        .reduce((v, s) => (v * s.newShares) / s.oldShares, r.volume);
    const avgVolume = previous.reduce((s, r) => s + adjust(r), 0) / sessions;
    if (
      avgVolume > 0 &&
      today.tradedValue >= volumeMinValue &&
      today.volume >= volumeRatio * avgVolume
    ) {
      out.push({
        securityId,
        kind: "volume",
        value: today.volume,
        average: Math.round(avgVolume),
        ratio: round2(today.volume / avgVolume),
        tradedValue: today.tradedValue,
      });
    }
  }
  return out.sort((a, b) => b.ratio - a.ratio);
}
