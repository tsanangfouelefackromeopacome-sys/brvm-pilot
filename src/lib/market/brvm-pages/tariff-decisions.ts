import { z } from "zod";
import { GRID_SECTIONS, type GridLine } from "@/lib/finance/sgi-grid";
import { PagesFormatError } from "./parse";

/**
 * Décisions d'homologation des tarifs des SGI, publiées par l'AMF-UMOA et mises en ligne par la BRVM
 * (page « Instructions, circulaires et autres textes publiés par l'AMF-UMOA » de brvm.org).
 * Chaque décision a en annexe les « Conditions générales de tarification » de la SGI.
 */

export const BRVM_DECISIONS_PATH = "/fr/node/315";
export const BRVM_FILES_PREFIX = "https://www.brvm.org/sites/default/files/";

export interface TariffDecisionRow {
  title: string;
  url: string;
  publishedOn: string | null;
  /** « PAMF-UMOA/2026/149 » quand le titre le donne */
  decisionRef: string | null;
  /** Nom de la SGI tel qu'écrit dans le titre */
  sgiName: string;
}

const decode = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Nom de la SGI dans « … Homologation des tarifs de la SGI NSIA CAPITAL ». */
export function sgiNameFromTitle(title: string): string | null {
  const m = title.match(/homologation\s+des\s+tarifs\s+(.+)$/i);
  if (!m) return null;
  // Tarifs d'une SGO, d'une SGP, d'un dépositaire… : hors du champ des SGI
  if (/\b(SGO|SGP|SICAV|FCP|dépositaire|asset management)\b/i.test(m[1])) return null;
  const name = m[1]
    .replace(/^(de\s+la\s+|de\s+l'|du\s+|de\s+|des\s+)/i, "")
    .replace(/\s+applicables?\b.*$/i, "")
    .trim();
  return name.length >= 2 ? name.slice(0, 120) : null;
}

export function parseTariffDecisions(html: string): TariffDecisionRow[] {
  if (!html.includes("views-field-title")) throw new PagesFormatError("Page des décisions de l'AMF-UMOA : tableau introuvable (présentation modifiée ?).");
  const rows: TariffDecisionRow[] = [];
  for (const [, row] of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const rawTitle = row.match(/views-field-title"\s*>([\s\S]*?)<\/td>/)?.[1];
    if (!rawTitle) continue;
    const title = decode(rawTitle);
    const sgiName = sgiNameFromTitle(title);
    if (!sgiName) continue;
    const href = row.match(/href="([^"]+\.pdf)"/i)?.[1];
    if (!href) continue;
    const url = href.startsWith("/") ? `https://www.brvm.org${href}` : href;
    if (!url.startsWith(BRVM_FILES_PREFIX) || url.length > 500) continue;
    const date = row.match(/content="(\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
    const ref = title.match(/N°\s*(P?AMF-UMOA\/\d{4}\/\d{1,4})/i)?.[1]?.toUpperCase() ?? null;
    rows.push({ title: title.slice(0, 300), url, publishedOn: date, decisionRef: ref, sgiName });
  }
  return rows;
}

/** Lecture par l'IA d'une décision d'homologation (PDF) : la grille complète, ligne par ligne. */
export const tariffDecisionSchema = z.object({
  est_une_grille_de_sgi: z.boolean(),
  nom_sgi: z.string().nullable(),
  reference_decision: z.string().nullable(),
  date_decision: z.string().nullable(),
  lignes: z.array(
    z.object({
      section: z.enum(GRID_SECTIONS),
      rubrique: z.string(),
      base: z.string().nullable(),
      taux: z.string(),
    }),
  ),
  courtage_actions_pct: z.number().nullable(),
  courtage_est_un_maximum: z.boolean(),
  courtage_minimum_fcfa: z.number().nullable(),
  taux_hors_taxes: z.boolean(),
});

export type TariffDecisionReading = z.infer<typeof tariffDecisionSchema>;

export const TARIFF_DECISION_INSTRUCTIONS = `Ce PDF est une décision de l'AMF-UMOA (ou de l'ancien CREPMF) qui homologue les tarifs d'une SGI de la BRVM. Son annexe s'intitule souvent « Conditions générales de tarification ».
Règles :
- N'invente rien et ne corrige rien : recopie chaque libellé et chaque taux tel qu'il est écrit, en français (« 1 % maximum », « 2 500 FCFA par trimestre », « Néant »).
- lignes : une entrée par prestation de l'annexe, dans l'ordre du document. section = « Marché primaire » (placement, introduction en bourse, arrangement…), « Marché secondaire » (courtage, transactions sur dossier…), « Conservation et tenue de compte » (droits de garde, tenue de compte, gestion sous mandat) ou « Autres services » (transferts, nantissement, ouverture de compte…). base = base de calcul (« Montant de la transaction »…) ou null.
- Quand une prestation a plusieurs tranches ou plusieurs taux, réunis-les dans le même champ taux, séparés par « ; ».
- courtage_actions_pct : taux de courtage sur les transactions ordinaires d'actions (le maximum si c'est une fourchette ou un plafond), par exemple 1 pour « 1 % ». null s'il n'est pas lisible.
- courtage_est_un_maximum : true si l'annexe parle de « maximum », de plafond ou de fourchette pour ce courtage.
- taux_hors_taxes : true si l'annexe précise que les taux sont hors taxes (HT).
- date_decision au format AAAA-MM-JJ (date de signature de la décision) si elle est lisible.
- est_une_grille_de_sgi : false si le document n'est pas une homologation des tarifs d'une SGI ; lignes est alors vide.`;

export interface TariffProposal {
  sgiName: string | null;
  decisionRef: string | null;
  decidedOn: string | null;
  buyPct: number | null;
  isMax: boolean;
  exclTax: boolean;
  minCommission: number | null;
  lines: GridLine[];
}

const clip = (s: string, n: number) => s.replace(/\s+/g, " ").trim().slice(0, n);
const validDate = (d: string | null) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && d >= "2000-01-01" ? d : null);

/** Contrôles de vraisemblance sur la lecture de l'IA ; null si le document n'est pas exploitable. */
export function interpretTariffDecision(r: TariffDecisionReading): TariffProposal | null {
  if (!r.est_une_grille_de_sgi) return null;
  const lines = r.lignes
    .map((l) => ({ section: l.section, rubrique: clip(l.rubrique, 200), base: l.base ? clip(l.base, 200) || null : null, taux: clip(l.taux, 600) }))
    .filter((l) => l.rubrique && l.taux)
    .slice(0, 80);
  const pct = r.courtage_actions_pct;
  const buyPct = pct != null && Number.isFinite(pct) && pct > 0 && pct < 10 ? Math.round(pct * 10_000) / 10_000 : null;
  if (!lines.length && buyPct === null) return null;
  const min = r.courtage_minimum_fcfa;
  return {
    sgiName: r.nom_sgi ? clip(r.nom_sgi, 120) : null,
    decisionRef: r.reference_decision ? clip(r.reference_decision, 80) : null,
    decidedOn: validDate(r.date_decision),
    buyPct,
    isMax: r.courtage_est_un_maximum,
    exclTax: r.taux_hors_taxes,
    minCommission: min != null && Number.isFinite(min) && min > 0 && min < 10_000_000 ? Math.round(min) : null,
    lines,
  };
}

export const tariffProposalSchema = z.object({
  sgiName: z.string().max(120).nullable(),
  decisionRef: z.string().max(80).nullable(),
  decidedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  buyPct: z.number().positive().lt(10).nullable(),
  isMax: z.boolean(),
  exclTax: z.boolean(),
  minCommission: z.number().positive().lt(10_000_000).nullable(),
  lines: z
    .array(z.object({ section: z.string().min(1).max(80), rubrique: z.string().min(1).max(200), base: z.string().max(200).nullable(), taux: z.string().min(1).max(600) }))
    .max(80),
});

/**
 * Une grille lue peut être appliquée sans intervention quand tout concorde : SGI reconnue (titre et
 * document), courtage plausible, annexe complète et décision plus récente que la grille en place.
 */
export function canAutoApply(
  p: TariffProposal,
  ctx: { sameSgi: boolean; hasCurrent: boolean; currentEffectiveDate: string | null; publishedOn: string | null },
) {
  if (!ctx.sameSgi || p.buyPct === null || p.buyPct < 0.05 || p.buyPct > 2.5) return false;
  if (p.lines.length < 5 || !p.lines.some((l) => /courtage.*ordinaire/i.test(l.rubrique))) return false;
  const date = p.decidedOn ?? ctx.publishedOn;
  if (!date) return false;
  // Grille en place sans date : impossible de savoir laquelle est la plus récente
  if (ctx.hasCurrent && !ctx.currentEffectiveDate) return false;
  return !ctx.currentEffectiveDate || date >= ctx.currentEffectiveDate;
}

const frDate = (iso: string) => iso.split("-").reverse().join("/");

/** Libellé de la source enregistré avec la grille. */
export function decisionSourceLabel(ref: string | null, decidedOn: string | null) {
  const authority = ref?.startsWith("PCR") ? "Décision du CREPMF (aujourd’hui AMF-UMOA)" : "Décision AMF-UMOA";
  return `${authority}${ref ? ` n° ${ref}` : ""}${decidedOn ? ` du ${frDate(decidedOn)}` : ""} — homologation des tarifs (PDF publié par la BRVM)`.slice(0, 200);
}
