/**
 * Alertes de cours
 * ================
 * Un membre est prévenu quand le cours de clôture d'une action franchit un seuil, ou varie
 * fortement en une séance. Règles :
 *   - seules les séances publiées après la création de l'alerte comptent (pas de déclenchement
 *     immédiat sur un cours déjà connu) ;
 *   - une alerte ne se déclenche qu'une fois ;
 *   - après un fractionnement survenu depuis la création, le seuil en FCFA est ramené à l'action
 *     actuelle (Sonatel 10 pour 1 : un seuil de 30 000 FCFA devient 3 000 FCFA).
 */
import { formatDate, formatFCFA, formatPct } from "@/lib/format";
import { perShareFactorSince, type SplitEvent } from "@/lib/finance/splits";

export const ALERT_KINDS = ["au_dessus", "en_dessous", "variation"] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

/** Nombre maximal d'alertes actives par membre (aussi contrôlé par la base). */
export const MAX_ACTIVE_ALERTS = 30;

/** Seuil de variation sans décimales inutiles : « 5 % », « 2,5 % ». */
const pct = (v: number) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(v)} %`;

export const ALERT_KIND_LABEL: Record<AlertKind, string> = {
  au_dessus: "Le cours monte au-dessus de",
  en_dessous: "Le cours descend en dessous de",
  variation: "Le cours varie de plus de",
};

export interface PriceAlert {
  id: string;
  kind: AlertKind;
  threshold: number;
  /** Dernière séance connue à la création */
  createdSession: string | null;
}

export interface SessionQuote {
  priceDate: string;
  close: number | null;
  changePct: number | null;
}

/** Seuil exprimé en actions d'aujourd'hui (fractionnements survenus depuis la création). */
export function adjustedThreshold(alert: PriceAlert, splits: SplitEvent[] = [], asOf?: string) {
  if (alert.kind === "variation" || !alert.createdSession) return alert.threshold;
  const relevant = asOf ? splits.filter((s) => s.date <= asOf) : splits;
  return Math.round(alert.threshold * perShareFactorSince(relevant, alert.createdSession) * 100) / 100;
}

/** L'alerte se déclenche-t-elle sur cette séance ? */
export function alertHit(alert: PriceAlert, quote: SessionQuote, splits: SplitEvent[] = []): boolean {
  if (alert.createdSession && quote.priceDate <= alert.createdSession) return false;
  if (alert.kind === "variation") return quote.changePct != null && Math.abs(quote.changePct) >= alert.threshold;
  if (quote.close == null || quote.close <= 0) return false;
  const threshold = adjustedThreshold(alert, splits, quote.priceDate);
  return alert.kind === "au_dessus" ? quote.close >= threshold : quote.close <= threshold;
}

/** Description courte d'une alerte : « Le cours monte au-dessus de 4 300 FCFA ». */
export function alertLabel(kind: AlertKind, threshold: number) {
  return `${ALERT_KIND_LABEL[kind]} ${kind === "variation" ? `${pct(threshold)} en une séance` : formatFCFA(threshold)}`;
}

/** Texte de la notification envoyée quand l'alerte se déclenche. */
export function alertNotification(
  alert: PriceAlert,
  security: { symbol: string; companyName: string },
  quote: SessionQuote,
  { provisional = false, splits = [] }: { provisional?: boolean; splits?: SplitEvent[] } = {},
) {
  const title = `Alerte de cours : ${security.symbol}`;
  const close = quote.close != null ? formatFCFA(quote.close) : "—";
  const change = quote.changePct != null ? ` (${formatPct(quote.changePct, { signed: true })} sur la séance)` : "";
  const when = `le ${formatDate(quote.priceDate)}${provisional ? " (cours provisoire affiché sur brvm.org)" : ""}`;
  let body: string;
  if (alert.kind === "variation") {
    const direction = (quote.changePct ?? 0) >= 0 ? "progressé" : "reculé";
    body = `${security.companyName} a ${direction} de ${formatPct(Math.abs(quote.changePct ?? 0))} ${when}, à ${close} : plus que votre seuil de ${pct(alert.threshold)}.`;
  } else {
    const threshold = formatFCFA(adjustedThreshold(alert, splits, quote.priceDate));
    const position = alert.kind === "au_dessus" ? "au-dessus de" : "en dessous de";
    body = `${security.companyName} a clôturé à ${close} ${when}${change}, ${quote.close === adjustedThreshold(alert, splits, quote.priceDate) ? "au niveau de" : position} votre seuil de ${threshold}.`;
  }
  return { title, body: `${body} Alerte d'information, pas un conseil d'achat ou de vente.` };
}
