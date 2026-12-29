/**
 * Indicateurs techniques calculés sur les cours de clôture
 * ========================================================
 * Formules standard (J. Welles Wilder pour le RSI, Gerald Appel pour le MACD, John Bollinger pour
 * les bandes), appliquées aux clôtures du Bulletin Officiel de la Cote, ramenées à l'action actuelle
 * en cas de fractionnement. Le BOC ne publie ni plus haut ni plus bas de séance : aucun indicateur
 * qui en a besoin (bougies, stochastique, ATR…) n'est proposé.
 *
 * Chaque fonction renvoie un tableau de la même longueur que les cours : null tant qu'il n'y a pas
 * assez de séances pour calculer la valeur.
 */

export type Series = (number | null)[];

const round = (v: number, d = 4) => Math.round(v * 10 ** d) / 10 ** d;

/** Moyenne mobile simple sur `n` séances. */
export function sma(values: number[], n: number): Series {
  const out: Series = new Array(values.length).fill(null);
  if (n < 1) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= n) sum -= values[i - n];
    if (i >= n - 1) out[i] = round(sum / n);
  }
  return out;
}

/**
 * Moyenne mobile exponentielle sur `n` séances : coefficient 2 / (n + 1), première valeur égale à la
 * moyenne simple des `n` premières séances (méthode usuelle).
 */
export function ema(values: Series, n: number): Series {
  const out: Series = new Array(values.length).fill(null);
  const k = 2 / (n + 1);
  const start = values.findIndex((v) => v !== null);
  if (start < 0 || values.length - start < n) return out;
  let prev = 0;
  for (let i = start; i < start + n; i++) prev += values[i] as number;
  prev /= n;
  out[start + n - 1] = round(prev);
  for (let i = start + n; i < values.length; i++) {
    const v = values[i];
    if (v === null) return out;
    prev = v * k + prev * (1 - k);
    out[i] = round(prev);
  }
  return out;
}

export interface BollingerBands {
  middle: Series;
  upper: Series;
  lower: Series;
}

/** Bandes de Bollinger : moyenne simple sur `n` séances ± `width` écarts-types (écart-type de la population). */
export function bollinger(values: number[], n = 20, width = 2): BollingerBands {
  const middle = sma(values, n);
  const upper: Series = new Array(values.length).fill(null);
  const lower: Series = new Array(values.length).fill(null);
  for (let i = n - 1; i < values.length; i++) {
    const mean = middle[i] as number;
    let variance = 0;
    for (let j = i - n + 1; j <= i; j++) variance += (values[j] - mean) ** 2;
    const sd = Math.sqrt(variance / n);
    upper[i] = round(mean + width * sd);
    lower[i] = round(mean - width * sd);
  }
  return { middle, upper, lower };
}

/**
 * RSI de Wilder sur `n` séances : moyennes des hausses et des baisses lissées
 * (moyenne = (moyenne précédente × (n − 1) + valeur du jour) / n), RSI = 100 − 100 / (1 + hausses / baisses).
 */
export function rsi(values: number[], n = 14): Series {
  const out: Series = new Array(values.length).fill(null);
  if (values.length <= n) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= n; i++) {
    const d = values[i] - values[i - 1];
    if (d > 0) gain += d;
    else loss -= d;
  }
  gain /= n;
  loss /= n;
  const value = () =>
    loss === 0 ? (gain === 0 ? 50 : 100) : 100 - 100 / (1 + gain / loss);
  out[n] = round(value(), 2);
  for (let i = n + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    gain = (gain * (n - 1) + Math.max(d, 0)) / n;
    loss = (loss * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = round(value(), 2);
  }
  return out;
}

export interface Macd {
  macd: Series;
  signal: Series;
  histogram: Series;
}

/** MACD : moyenne exponentielle 12 − moyenne exponentielle 26 ; signal : moyenne exponentielle 9 du MACD. */
export function macd(
  values: number[],
  fast = 12,
  slow = 26,
  signalPeriod = 9,
): Macd {
  const f = ema(values, fast);
  const s = ema(values, slow);
  const line: Series = values.map((_, i) =>
    f[i] !== null && s[i] !== null
      ? round((f[i] as number) - (s[i] as number))
      : null,
  );
  const signal = ema(line, signalPeriod);
  const histogram: Series = line.map((m, i) =>
    m !== null && signal[i] !== null ? round(m - (signal[i] as number)) : null,
  );
  return { macd: line, signal, histogram };
}

/** Nombre minimal de séances pour afficher chaque indicateur au moins une fois. */
export const MIN_SESSIONS = {
  sma20: 20,
  sma50: 50,
  bollinger: 20,
  rsi: 15,
  macd: 34,
} as const;
