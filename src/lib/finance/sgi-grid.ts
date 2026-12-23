import { z } from "zod";
import type { FeeSchedule } from "./fees";

/**
 * Grille tarifaire d'une SGI telle que publiée (annexe « Conditions générales de tarification »
 * des décisions d'homologation de l'AMF-UMOA). Les taux sont repris tels quels, en texte : la
 * plupart sont des plafonds (« maximum ») ou des fourchettes, et la SGI peut appliquer moins.
 */

export const GRID_SECTIONS = ["Marché primaire", "Marché secondaire", "Conservation et tenue de compte", "Autres services"] as const;

export interface GridLine {
  section: string;
  rubrique: string;
  base: string | null;
  taux: string;
}

const lineSchema = z.object({
  section: z.string().min(1).max(80),
  rubrique: z.string().min(1).max(200),
  base: z.string().max(200).nullish().transform((v) => v || null),
  taux: z.string().min(1).max(600),
});

/** Lignes valides d'une grille enregistrée (les lignes mal formées sont ignorées). */
export function parseGridLines(value: unknown): GridLine[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => {
    const r = lineSchema.safeParse(v);
    return r.success ? [r.data] : [];
  });
}

/** Lignes regroupées par rubrique principale, dans l'ordre de la décision. */
export function groupGrid(lines: GridLine[]) {
  const order = (s: string) => {
    const i = (GRID_SECTIONS as readonly string[]).indexOf(s);
    return i === -1 ? GRID_SECTIONS.length : i;
  };
  const sections = [...new Set(lines.map((l) => l.section))].sort((a, b) => order(a) - order(b));
  return sections.map((section) => ({ section, lines: lines.filter((l) => l.section === section) }));
}

export interface GridHighlights {
  /** Courtage sur les transactions ordinaires (achat ou vente en bourse) */
  courtage: string | null;
  /** Courtage sur les transactions « sur dossier » (cessions hors séance) */
  dossier: string | null;
  /** Droits de garde des titres */
  conservation: string | null;
  tenueCompte: string | null;
}

const find = (lines: GridLine[], test: RegExp) => lines.find((l) => test.test(l.rubrique))?.taux ?? null;

/** Les quatre frais que paie un investisseur particulier, tirés de la grille. */
export function gridHighlights(lines: GridLine[]): GridHighlights {
  return {
    courtage: find(lines, /courtage.*ordinaire/i),
    dossier: find(lines, /(courtage|transactions?).*dossier/i),
    conservation: find(lines, /^commissions? de conservation/i),
    tenueCompte: find(lines, /tenue de compte/i),
  };
}

export type TariffSourceKind = "decision_amf" | "sgi" | "releve" | "admin";

export interface TariffSourceFields {
  sourceKind: string;
  sourceLabel: string;
  decisionRef: string | null;
  effectiveDate: string | null;
}

const frDate = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
};

/** Source courte, pour une liste : « Décision AMF-UMOA du 18/05/2026 », « Relevé Rich Bourse »… */
export function tariffSourceShort(t: TariffSourceFields) {
  if (t.sourceKind === "decision_amf") {
    const authority = t.decisionRef?.startsWith("PCR") ? "Décision du CREPMF" : "Décision AMF-UMOA";
    if (t.effectiveDate) return `${authority} du ${frDate(t.effectiveDate)}`;
    const year = t.decisionRef?.match(/(20\d\d)/)?.[1];
    return year ? `${authority} de ${year}` : authority;
  }
  if (t.sourceKind === "releve") {
    const date = t.sourceLabel.match(/\d{2}\/\d{2}\/\d{4}/)?.[0];
    const who = /rich ?bourse/i.test(t.sourceLabel) ? "Relevé Rich Bourse" : "Relevé";
    return date ? `${who} du ${date}` : who;
  }
  return t.sourceLabel.length > 60 ? `${t.sourceLabel.slice(0, 57)}…` : t.sourceLabel;
}

/** Grille officielle d'une SGI, telle qu'utilisée pour pré-remplir les frais et l'afficher. */
export interface OfficialTariff {
  schedule: FeeSchedule;
  sourceLabel: string;
  sourceUrl: string | null;
  /** Taux de courtage = plafond homologué ou haut de fourchette */
  isMax?: boolean;
  /** Taux tel que publié (fourchette, tranches, plafond) */
  range?: string | null;
  /** Taux hors taxes */
  exclTax?: boolean;
  /** Source courte (« Décision AMF-UMOA du 18/05/2026 ») */
  sourceShort?: string;
  highlights?: GridHighlights;
}

/** Colonnes de broker_tariffs lues pour l'affichage (la grille complète est lue à part, sur la fiche). */
export const BROKER_TARIFF_COLUMNS =
  "market_actor_id, buy_commission_pct, sell_commission_pct, min_commission, tax_pct, market_fees_included, source_label, source_url, effective_date, note, commission_is_max, commission_range, prices_excl_tax, source_kind, decision_ref, grid_lines";

export interface BrokerTariffRow {
  market_actor_id: string;
  buy_commission_pct: number;
  sell_commission_pct: number;
  min_commission: number | null;
  tax_pct: number;
  market_fees_included: boolean;
  source_label: string;
  source_url: string | null;
  effective_date: string | null;
  note: string | null;
  commission_is_max: boolean;
  commission_range: string | null;
  prices_excl_tax: boolean;
  source_kind: string;
  decision_ref: string | null;
  grid_lines: unknown;
}

export function officialTariffFromRow(o: BrokerTariffRow): OfficialTariff & { effectiveDate: string | null; note: string | null; decisionRef: string | null; sourceKind: string } {
  return {
    schedule: {
      mode: "detail",
      buyPct: Number(o.buy_commission_pct),
      sellPct: Number(o.sell_commission_pct),
      minCommission: o.min_commission === null ? null : Number(o.min_commission),
      taxPct: Number(o.tax_pct),
      marketFeesIncluded: o.market_fees_included,
    },
    sourceLabel: o.source_label,
    sourceUrl: o.source_url,
    effectiveDate: o.effective_date,
    note: o.note,
    decisionRef: o.decision_ref,
    sourceKind: o.source_kind,
    isMax: o.commission_is_max,
    range: o.commission_range,
    exclTax: o.prices_excl_tax,
    sourceShort: tariffSourceShort({ sourceKind: o.source_kind, sourceLabel: o.source_label, decisionRef: o.decision_ref, effectiveDate: o.effective_date }),
    highlights: gridHighlights(parseGridLines(o.grid_lines)),
  };
}
