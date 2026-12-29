/**
 * Jours de fermeture de la BRVM connus à l'avance : week-ends, jours fériés à date fixe et jours fériés
 * liés à Pâques (jours fériés légaux de Côte d'Ivoire, où siège la BRVM).
 *
 * Vérifié sur l'historique des bulletins 2025-2026 : chacun de ces jours tombé en semaine
 * (1er janvier, lundi de Pâques, 1er mai, Ascension, lundi de Pentecôte, 7 et 15 août, 25 décembre)
 * n'a eu ni séance ni bulletin. Le 1er et le 15 novembre sont tombés un week-end ces deux années.
 *
 * Les fêtes musulmanes (Korité, Tabaski, Maouloud, lendemain de la Nuit du Destin) dépendent de
 * l'observation de la lune : elles ne sont pas listées. Ces jours-là, l'import continue d'attendre
 * le Bulletin Officiel de la Cote, comme avant.
 *
 * Une erreur dans cette liste ne peut que retarder des cours provisoires, jamais en écrire de faux :
 * les cours provisoires doivent toujours repartir exactement des cours de la dernière séance enregistrée.
 */

const FIXED_HOLIDAYS: Record<string, string> = {
  "01-01": "Jour de l'an",
  "05-01": "Fête du Travail",
  "08-07": "Fête de l'Indépendance (Côte d'Ivoire)",
  "08-15": "Assomption",
  "11-01": "Toussaint",
  "11-15": "Journée nationale de la Paix (Côte d'Ivoire)",
  "12-25": "Noël",
};

const DAY_MS = 86_400_000;

function utc(iso: string) {
  return new Date(`${iso}T00:00:00Z`);
}

function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}

function shift(dateISO: string, days: number) {
  return iso(new Date(utc(dateISO).getTime() + days * DAY_MS));
}

/** Dimanche de Pâques (calendrier grégorien, algorithme de Meeus, Jones et Butcher). */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const cache = new Map<number, Map<string, string>>();

/** Jours fériés connus d'une année (date ISO → nom). */
export function brvmHolidays(year: number): Map<string, string> {
  const known = cache.get(year);
  if (known) return known;
  const out = new Map<string, string>();
  for (const [md, name] of Object.entries(FIXED_HOLIDAYS))
    out.set(`${year}-${md}`, name);
  const easter = easterSunday(year);
  out.set(shift(easter, 1), "Lundi de Pâques");
  out.set(shift(easter, 39), "Ascension");
  out.set(shift(easter, 50), "Lundi de Pentecôte");
  cache.set(year, out);
  return out;
}

/** Nom du jour férié connu, ou null. */
export function brvmHolidayName(dateISO: string): string | null {
  return brvmHolidays(Number(dateISO.slice(0, 4))).get(dateISO) ?? null;
}

/** Jour sans séance prévue : samedi, dimanche ou jour férié connu. */
export function isBrvmClosed(dateISO: string): boolean {
  const wd = utc(dateISO).getUTCDay();
  return wd === 0 || wd === 6 || brvmHolidayName(dateISO) !== null;
}

/** Premier jour de séance prévu après la date donnée. */
export function nextSessionDay(dateISO: string): string {
  let d = shift(dateISO, 1);
  while (isBrvmClosed(d)) d = shift(d, 1);
  return d;
}

/** Date donnée si c'est un jour de séance prévu, sinon le jour de séance prévu qui la précède. */
export function sessionDayOnOrBefore(dateISO: string): string {
  let d = dateISO;
  while (isBrvmClosed(d)) d = shift(d, -1);
  return d;
}

/** Jours de séance prévus strictement entre deux dates. */
export function sessionDaysBetween(after: string, before: string): string[] {
  const out: string[] = [];
  for (let d = shift(after, 1); d < before; d = shift(d, 1))
    if (!isBrvmClosed(d)) out.push(d);
  return out;
}

/** Nombre de jours de séance prévus après `from`, jusqu'à `to` inclus. */
export function sessionDaysAfter(from: string, to: string): number {
  let n = 0;
  for (let d = shift(from, 1); d <= to; d = shift(d, 1))
    if (!isBrvmClosed(d)) n++;
  return n;
}
