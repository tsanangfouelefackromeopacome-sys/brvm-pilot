/**
 * Chandeliers à partir du Bulletin Officiel de la Cote, qui publie pour chaque séance le cours
 * d'ouverture et le cours de clôture, mais pas le plus haut ni le plus bas de la séance :
 *  - jour : corps de l'ouverture à la clôture, sans mèche (rien n'est inventé) ; une séance sans
 *    échange est un simple trait au cours de clôture (inchangé) ;
 *  - semaine, mois, trimestre : ouverture de la première séance échangée, clôture de la dernière
 *    séance, mèches jusqu'au plus haut et au plus bas des ouvertures et clôtures de la période
 *    (les extrêmes atteints pendant les séances ne sont pas connus).
 * Mouvement du marché (couleur des volumes) : variation officielle de la séance publiée par le BOC
 * (vue jour), ou clôture de la période comparée à celle de la période précédente.
 */

export type CandleInterval = "jour" | "semaine" | "mois" | "trimestre";

export interface OhlcRow {
  date: string;
  open: number | null;
  close: number;
  volume: number | null;
  /** Variation officielle de la séance (BOC), en % */
  change?: number | null;
}

export interface Candle {
  /** Date de la première séance de la période (clé de l'axe) */
  date: string;
  end: string;
  open: number;
  close: number;
  high: number;
  low: number;
  volume: number;
  /** Séances avec au moins un échange */
  traded: number;
  /** Mouvement du marché en % : variation officielle (jour) ou clôture / clôture de la période précédente */
  change: number | null;
  sessions: number;
}

const DAY = 86_400_000;

/** Lundi de la semaine (UTC) */
function weekKey(iso: string) {
  const t = Date.parse(`${iso}T00:00:00Z`);
  const dow = (new Date(t).getUTCDay() + 6) % 7;
  return new Date(t - dow * DAY).toISOString().slice(0, 10);
}

function keyOf(iso: string, interval: CandleInterval) {
  if (interval === "jour") return iso;
  if (interval === "semaine") return weekKey(iso);
  if (interval === "mois") return iso.slice(0, 7);
  return `${iso.slice(0, 4)}-T${Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1}`;
}

const isTraded = (r: OhlcRow) =>
  r.open !== null && r.open > 0 && (r.volume ?? 0) > 0;

export function buildCandles(
  rows: OhlcRow[],
  interval: CandleInterval,
): Candle[] {
  const groups = new Map<string, OhlcRow[]>();
  for (const r of rows) {
    const k = keyOf(r.date, interval);
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const out: Candle[] = [];
  let prevClose: number | null = null;
  for (const key of [...groups.keys()].sort()) {
    const list = groups.get(key)!;
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const traded = sorted.filter(isTraded);
    const last = sorted[sorted.length - 1];
    const volume = sorted.reduce((s, r) => s + (r.volume ?? 0), 0);
    const official = interval === "jour" ? (sorted[0].change ?? null) : null;
    const change =
      official !== null
        ? official
        : prevClose
          ? Math.round((last.close / prevClose - 1) * 10_000) / 100
          : null;
    prevClose = last.close;
    if (!traded.length) {
      // Aucun échange : cours de clôture inchangé, simple trait
      out.push({
        date: sorted[0].date,
        end: last.date,
        open: last.close,
        close: last.close,
        high: last.close,
        low: last.close,
        volume,
        traded: 0,
        sessions: sorted.length,
        change,
      });
      continue;
    }
    const prices = traded.flatMap((r) => [r.open!, r.close]);
    out.push({
      date: sorted[0].date,
      end: last.date,
      open: traded[0].open!,
      close: last.close,
      high: Math.max(...prices, last.close),
      low: Math.min(...prices, last.close),
      volume,
      traded: traded.length,
      sessions: sorted.length,
      change,
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
