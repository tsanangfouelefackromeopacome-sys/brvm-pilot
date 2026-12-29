/**
 * Fourchette de fluctuation d'une action à la BRVM — BRVM PILOT
 *
 * À chaque séance, le cours d'une action ne peut s'écarter de plus de 7,5 % de son cours de
 * référence. Le cours de référence de la séance suivante est le dernier cours de clôture publié
 * dans le Bulletin Officiel de la Cote (vérifié sur toutes les séances importées : identiques).
 *
 * Les cours se cotent par « pas » : 5 FCFA pour les actions observées au-dessus de 1 000 FCFA,
 * 1 FCFA pour celles cotées sous 100 FCFA. Entre 100 et 1 000 FCFA, aucun pas n'a pu être vérifié :
 * seules les bornes exactes sont alors affichées.
 * Les bornes « cotables » sont arrondies VERS L'INTÉRIEUR de la fourchette (jamais au-delà de 7,5 %).
 */

export const DAILY_LIMIT_PCT = 7.5;

/** Pas de cotation vérifié sur les données officielles, ou null s'il n'est pas connu. */
export function tickFor(referencePrice: number): number | null {
  if (referencePrice >= 1000) return 5;
  if (referencePrice > 0 && referencePrice < 100) return 1;
  return null;
}

export interface PriceLimits {
  reference: number;
  /** Bornes exactes (référence × 0,925 et × 1,075) */
  lowExact: number;
  highExact: number;
  /** Bornes arrondies au pas de cotation, vers l'intérieur (null si le pas n'est pas connu) */
  low: number | null;
  high: number | null;
  tick: number | null;
}

/** Arrondi robuste aux erreurs de virgule flottante (ex. 25 800 × 1,075 = 27 734,999…) */
function snap(value: number) {
  return Math.round(value * 1e6) / 1e6;
}

export function priceLimits(referencePrice: number, limitPct = DAILY_LIMIT_PCT): PriceLimits | null {
  if (!(referencePrice > 0)) return null;
  const lowExact = snap(referencePrice * (1 - limitPct / 100));
  const highExact = snap(referencePrice * (1 + limitPct / 100));
  const tick = tickFor(referencePrice);
  return {
    reference: referencePrice,
    lowExact,
    highExact,
    tick,
    low: tick ? Math.ceil(lowExact / tick) * tick : null,
    high: tick ? Math.floor(highExact / tick) * tick : null,
  };
}

export interface ReferenceEvent {
  /** Date de détachement du dividende ou date d'effet du fractionnement */
  date: string;
  kind: "dividende" | "fractionnement";
}

export interface ReferenceAdjustment extends ReferenceEvent {
  /** true si l'opération a lieu dès la séance qui suit la dernière clôture */
  nextSession: boolean;
}

/**
 * Opération qui change le cours de référence d'une action : le jour du détachement d'un dividende
 * ou d'un fractionnement, la BRVM ajuste le cours de référence, donc la fourchette n'est plus
 * calculable à partir de la dernière clôture. Renvoie la première opération prévue dans les
 * 7 jours qui suivent la dernière clôture (séance suivante comprise), ou null.
 */
export function referenceAdjustment(lastCloseDate: string, nextSessionDate: string, events: ReferenceEvent[]): ReferenceAdjustment | null {
  const limit = new Date(Date.parse(`${lastCloseDate}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
  const next = events.filter((e) => e.date > lastCloseDate && e.date <= (nextSessionDate > limit ? nextSessionDate : limit)).sort((a, b) => a.date.localeCompare(b.date))[0];
  return next ? { ...next, nextSession: next.date <= nextSessionDate } : null;
}
