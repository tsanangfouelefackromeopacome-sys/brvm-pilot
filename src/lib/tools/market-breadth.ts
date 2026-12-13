/**
 * Largeur du marché : « la hausse profite-t-elle à toutes les valeurs ? » — BRVM PILOT
 *
 * Chiffres officiels du Bulletin Officiel de la Cote : nombre d'actions en hausse, en baisse
 * et inchangées à chaque séance, comparés à la variation de l'indice BRVM Composite.
 *  - Hausse large   : l'indice monte et plus de valeurs montent qu'elles ne baissent.
 *  - Hausse étroite : l'indice monte alors que les baisses sont aussi nombreuses ou plus nombreuses
 *                     (quelques grosses capitalisations tirent l'indice).
 *  - Baisse large / étroite : symétriquement.
 * Ligne avance-déclin : cumul, séance après séance, de (hausses − baisses).
 */

export interface BreadthSession {
  date: string;
  up: number;
  down: number;
  flat: number;
  /** Variation du BRVM Composite ce jour-là, en % (null si inconnue) */
  indexChangePct: number | null;
}

export type BreadthVerdict = "hausse_large" | "hausse_etroite" | "baisse_large" | "baisse_etroite" | "stable" | "inconnu";

export const VERDICT_LABEL: Record<BreadthVerdict, string> = {
  hausse_large: "Hausse large",
  hausse_etroite: "Hausse étroite",
  baisse_large: "Baisse large",
  baisse_etroite: "Baisse étroite",
  stable: "Indice stable",
  inconnu: "Indice non disponible",
};

export function breadthVerdict(s: BreadthSession): BreadthVerdict {
  if (s.indexChangePct == null) return "inconnu";
  if (s.indexChangePct > 0) return s.up > s.down ? "hausse_large" : "hausse_etroite";
  if (s.indexChangePct < 0) return s.down > s.up ? "baisse_large" : "baisse_etroite";
  return "stable";
}

/** Part des hausses parmi les valeurs qui ont bougé (en %), null si aucune n'a bougé */
export function advanceShare(s: Pick<BreadthSession, "up" | "down">): number | null {
  const moved = s.up + s.down;
  return moved > 0 ? (s.up / moved) * 100 : null;
}

export interface BreadthRow extends BreadthSession {
  verdict: BreadthVerdict;
  advanceShare: number | null;
  /** Ligne avance-déclin cumulée depuis la première séance affichée */
  adLine: number;
}

/** Séances triées par date croissante, avec verdict et ligne avance-déclin. */
export function breadthRows(sessions: BreadthSession[]): BreadthRow[] {
  const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
  let ad = 0;
  return sorted.map((s) => {
    ad += s.up - s.down;
    return { ...s, verdict: breadthVerdict(s), advanceShare: advanceShare(s), adLine: ad };
  });
}

export interface BreadthSummary {
  sessions: number;
  totalUp: number;
  totalDown: number;
  narrowRises: number;
  broadRises: number;
  narrowFalls: number;
  broadFalls: number;
}

export function breadthSummary(rows: BreadthRow[]): BreadthSummary {
  return {
    sessions: rows.length,
    totalUp: rows.reduce((s, r) => s + r.up, 0),
    totalDown: rows.reduce((s, r) => s + r.down, 0),
    broadRises: rows.filter((r) => r.verdict === "hausse_large").length,
    narrowRises: rows.filter((r) => r.verdict === "hausse_etroite").length,
    broadFalls: rows.filter((r) => r.verdict === "baisse_large").length,
    narrowFalls: rows.filter((r) => r.verdict === "baisse_etroite").length,
  };
}
