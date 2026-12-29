/**
 * brvm.org › Rapports sociétés cotées : liste des émetteurs, puis, pour chacun, la liste de ses
 * documents (états financiers, rapports annuels, rapports d'activité trimestriels et semestriels).
 * Seuls le titre, la date (tirée du nom du fichier), le type et le lien vers le PDF original sont repris.
 */
import { aliasSymbol } from "./companies";
import { cleanText, decodeEntities } from "./text";

export const BRVM_REPORTS_PATH = "/fr/rapports-societes-cotees";
export const BRVM_REPORT_ISSUER_PATH = "/fr/rapports-societe-cotes/";
const FILES_PREFIX = "https://www.brvm.org/sites/default/files/";

/**
 * Pages d'émetteur → symbole de l'action. Table vérifiée une à une (nom et description de
 * l'émetteur sur brvm.org) : aucun rapprochement automatique, pour ne jamais rattacher un
 * document à la mauvaise société. Les émetteurs d'obligations ou de fonds ne sont pas repris.
 */
export const REPORT_ISSUERS: Record<string, string> = {
  "air-liquide-ci": "SIVC",
  "bank-africa-bf": "BOABF",
  "bank-africa-bn": "BOAB",
  "bank-africa-ci": "BOAC",
  "bank-africa-ml": "BOAM",
  "bank-africa-ng": "BOAN",
  "bank-africa-sn": "BOAS",
  bbgci: "BBGC",
  "bernabe-ci": "BNBC",
  "bici-ci": "BICC",
  biic: "BICB",
  "bollore-transport-logistics": "SDSC",
  "cfao-motors-ci": "CFAC",
  "cie-ci": "CIEC",
  "coris-bank-international": "CBIBF",
  "crown-siem-ci": "SEMC",
  "ecobank-ci": "ECOC",
  "ecobank-tg": "ETIT",
  "filtisac-ci": "FTSC",
  lnb: "LNBB",
  "nei-ceda-ci": "NEIC",
  "nestle-ci": "NTLC",
  nsbc: "NSBC",
  "onatel-bf": "ONTBF",
  oragroup: "ORGT",
  "orange-ci": "ORAC",
  "palm-ci": "PALC",
  "safca-ci": "SAFC",
  "saph-ci": "SPHC",
  "servair-abidjan-ci": "ABJC",
  "setao-ci": "STAC",
  "sgb-ci": "SGBC",
  sgci: "SGBC",
  sib: "SIBC",
  sicable: "CABC",
  sicor: "SICC",
  sitab: "STBC",
  smb: "SMBC",
  sodeci: "SDCC",
  sogb: "SOGC",
  solibra: "SLBC",
  sonatel: "SNTS",
  sucrivoire: "SCRC",
  total: "TTLC",
  "total-senegal-sa": "TTLS",
  "totalenergies-marketing-sn": "TTLS",
  "tractafric-ci": "PRSC",
  "unilever-ci": "UNLC",
  "uniwax-ci": "UNXC",
  "vivo-energy-ci": "SHEC",
};

export type ReportType =
  | "etats_financiers"
  | "rapport_annuel"
  | "rapport_activite"
  | "autre";

export interface ReportIssuer {
  slug: string;
  code: string;
  name: string;
}

export interface IssuerReport {
  title: string;
  url: string;
  /** Date de publication tirée du nom du fichier (AAAAMMJJ_…) ; null si absente */
  date: string | null;
  type: ReportType;
  /** Exercice des états financiers ou du rapport annuel (« Exercice 2025 ») */
  fiscalYear: number | null;
}

/** Dernière page (numérotée à partir de 0) d'après les liens « ?page=N » de la pagination. */
function lastPageOf(html: string, path: string) {
  const escaped = path.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  const pages = [
    ...html.matchAll(new RegExp(`href="${escaped}\\?page=(\\d+)"`, "g")),
  ].map((m) => Number(m[1]));
  return pages.length ? Math.max(...pages) : 0;
}

export function parseReportIssuers(html: string): {
  issuers: ReportIssuer[];
  lastPage: number;
} {
  const issuers: ReportIssuer[] = [];
  const re =
    /<td class="views-field views-field-field-code-emetteur"\s*>\s*(\d+)\s*<\/td>\s*<td class="views-field views-field-title"\s*>\s*<div><a href="\/fr\/rapports-societe-cotes\/([a-z0-9-]+)">([\s\S]*?)<\/a><\/div>/g;
  for (const m of html.matchAll(re))
    issuers.push({
      code: m[1],
      slug: m[2],
      name: cleanText(decodeEntities(m[3])),
    });
  return { issuers, lastPage: lastPageOf(html, BRVM_REPORTS_PATH) };
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export function classifyReport(title: string): ReportType {
  const t = fold(title);
  if (
    /commissaires|\bcacs?\b|attestation|examen limite|rapport (?:general|special)/.test(
      t,
    )
  )
    return "autre";
  if (
    /etats? financiers|resultats? (?:financiers|consolides|annuels)|comptes (?:annuels|consolides)/.test(
      t,
    )
  )
    return "etats_financiers";
  if (/rapport (?:annuel|d'activites? annuel)/.test(t)) return "rapport_annuel";
  if (/trimestr|semestr|\b[1-4] ?t ?20\d\d\b|\bt[1-4]\b/.test(t))
    return "rapport_activite";
  return "autre";
}

/** Exercice d'états financiers ou d'un rapport annuel d'après le titre (« Exercice 2025 ») ; null pour un rapport trimestriel ou semestriel. */
export function reportFiscalYear(
  title: string,
  type: ReportType = classifyReport(title),
): number | null {
  if (type !== "etats_financiers" && type !== "rapport_annuel") return null;
  const t = fold(title);
  if (/trimestr|semestr/.test(t)) return null;
  const m =
    t.match(
      /exercice\s*(?:clos\s*(?:le\s*)?(?:au\s*)?\d{1,2}\s*\w*\s*)?(20\d\d|19\d\d)/,
    ) ?? t.match(/\b(20\d\d)\b/);
  return m ? Number(m[1]) : null;
}

function fileDate(url: string): string | null {
  const m = url.slice(FILES_PREFIX.length).match(/^(\d{4})(\d{2})(\d{2})_/);
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) &&
    d.toISOString().slice(0, 10) === iso &&
    m[1] >= "1998"
    ? iso
    : null;
}

/**
 * Documents d'une page d'émetteur. Un document dont l'intitulé nomme clairement une autre société
 * (d'après la table d'alias exacte) est écarté : la BRVM en range parfois un sur la mauvaise page.
 */
export function parseIssuerReports(
  html: string,
  slug: string,
): { reports: IssuerReport[]; lastPage: number; misfiled: number } {
  const symbol = REPORT_ISSUERS[slug];
  const reports: IssuerReport[] = [];
  let misfiled = 0;
  const re =
    /<td class="views-field views-field-nothing"\s*>\s*<strong>([\s\S]*?)<\/strong>\s*<\/td>\s*<td class="views-field views-field-field-fichier[^"]*"\s*>\s*<a href="([^"]+)"/g;
  for (const m of html.matchAll(re)) {
    const title = cleanText(
      decodeEntities(m[1].replace(/<[^>]+>/g, " ")),
    ).slice(0, 200);
    const url = decodeEntities(m[2]).trim();
    if (
      !url.startsWith(FILES_PREFIX) ||
      !/\.pdf$/i.test(url) ||
      title.length < 3
    )
      continue;
    const owner = aliasSymbol(title.split(/\s*:\s*/)[0] ?? "");
    if (symbol && owner && owner !== symbol) {
      misfiled++;
      continue;
    }
    const type = classifyReport(title);
    reports.push({
      title,
      url,
      date: fileDate(url),
      type,
      fiscalYear: reportFiscalYear(title, type),
    });
  }
  return {
    reports,
    lastPage: lastPageOf(html, `${BRVM_REPORT_ISSUER_PATH}${slug}`),
    misfiled,
  };
}
