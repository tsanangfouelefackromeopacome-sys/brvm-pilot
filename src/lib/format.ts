/** Formatage français (FCFA, pourcentages, dates). */

const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 });

export function formatNumber(value: number | null | undefined, decimals: 0 | 2 = 0): string {
  if (value == null || Number.isNaN(value)) return "—";
  return decimals === 2 ? nf2.format(value) : nf0.format(value);
}

/** 12345.6 → « 12 346 FCFA » (ou avec décimales si demandé) */
export function formatFCFA(value: number | null | undefined, opts: { decimals?: 0 | 2; signed?: boolean } = {}): string {
  if (value == null || Number.isNaN(value)) return "—";
  const decimals = opts.decimals ?? (Number.isInteger(value) || Math.abs(value) >= 1000 ? 0 : 2);
  const sign = opts.signed && value > 0 ? "+" : "";
  return `${sign}${formatNumber(value, decimals)} FCFA`;
}

export function formatCompactFCFA(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  return `${compact.format(value)} FCFA`;
}

export function formatPct(value: number | null | undefined, opts: { signed?: boolean } = {}): string {
  if (value == null || Number.isNaN(value)) return "—";
  const sign = opts.signed && value > 0 ? "+" : "";
  return `${sign}${nf2.format(value)} %`;
}

const dateFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dateLongFmt = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
});
const dateTimeFmt = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Abidjan",
});

function toDate(value: string | Date): Date {
  if (value instanceof Date) return value;
  // Une date AAAA-MM-JJ est interprétée en UTC pour éviter les décalages de fuseau.
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : new Date(value);
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  return dateFmt.format(toDate(value));
}

export function formatDateLong(value: string | Date | null | undefined): string {
  if (!value) return "—";
  return dateLongFmt.format(toDate(value));
}

/** Date et heure (fuseau GMT, celui d'Abidjan) */
export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  return `${dateTimeFmt.format(toDate(value))} GMT`;
}

/** Date du jour au format AAAA-MM-JJ (UTC) */
export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function trendClass(value: number | null | undefined): string {
  if (value == null || value === 0) return "text-muted-foreground";
  return value > 0 ? "text-positive" : "text-negative";
}
