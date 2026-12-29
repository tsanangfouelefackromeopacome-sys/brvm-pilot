/**
 * Comparaison de quelques actions : évolution du cours en base 100 et liquidité récente.
 * Les cours reçus sont déjà corrigés des fractionnements (lib/finance/splits).
 */

export interface CloseSeries {
  symbol: string;
  points: { date: string; close: number }[];
}

export type Base100Row = { date: string } & Record<
  string,
  number | string | null
>;

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Évolution en base 100. Séance de départ : la dernière séance à `from` ou avant où chaque action a
 * un cours (même règle que la variation sur un an), sinon la première séance après `from` où elles
 * en ont toutes un. Une action sans cours à une séance garde son dernier cours connu (règle du
 * Bulletin Officiel de la Cote : une action non échangée conserve son cours de la veille).
 * Renvoie les lignes et la séance de départ (null s'il n'y en a pas).
 */
export function base100(
  series: CloseSeries[],
  from: string,
): { rows: Base100Row[]; start: string | null } {
  if (!series.length) return { rows: [], start: null };
  const dates = [
    ...new Set(series.flatMap((s) => s.points.map((p) => p.date))),
  ].sort();
  // Cours connu de chaque action à chaque séance (dernier cours reporté)
  const filled = dates.map(() => ({}) as Record<string, number | null>);
  for (const s of series) {
    let k = 0;
    let last: number | null = null;
    dates.forEach((date, i) => {
      while (k < s.points.length && s.points[k].date <= date)
        last = s.points[k++].close;
      filled[i][s.symbol] = last;
    });
  }
  const complete = (i: number) =>
    series.every((s) => (filled[i][s.symbol] ?? 0) > 0);
  let startIndex = -1;
  for (let i = 0; i < dates.length && dates[i] <= from; i++)
    if (complete(i)) startIndex = i;
  if (startIndex < 0)
    startIndex = dates.findIndex((d, i) => d >= from && complete(i));
  if (startIndex < 0) return { rows: [], start: null };
  const base = filled[startIndex];
  const rows: Base100Row[] = dates.slice(startIndex).map((date, j) => {
    const row: Base100Row = { date };
    for (const s of series)
      row[s.symbol] = round2(
        (filled[startIndex + j][s.symbol]! / base[s.symbol]!) * 100,
      );
    return row;
  });
  return { rows, start: dates[startIndex] };
}

export interface Liquidity {
  /** Nombre de séances prises en compte (au plus `sessions`) */
  sessions: number;
  /** Séances où au moins un titre a été échangé */
  tradedSessions: number;
  /** Valeur échangée moyenne par séance, en FCFA (séances sans échange comprises) */
  averageValue: number;
}

/** Liquidité sur les dernières séances : valeur échangée moyenne et nombre de séances avec échanges. */
export function liquidity(
  rows: { volume: number; tradedValue: number }[],
  sessions = 20,
): Liquidity | null {
  const recent = rows.slice(-sessions);
  if (!recent.length) return null;
  const total = recent.reduce(
    (sum, r) => sum + (Number(r.tradedValue) || 0),
    0,
  );
  return {
    sessions: recent.length,
    tradedSessions: recent.filter((r) => Number(r.volume) > 0).length,
    averageValue: Math.round(total / recent.length),
  };
}
