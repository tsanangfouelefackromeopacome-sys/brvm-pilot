import { cleanText, clip, findFrenchDate } from "./text";

/**
 * Lecture des pages publiques de brvm.org (annonces des sociétés cotées, avis de la
 * bourse, actualités, annuaire des sociétés cotées).
 * Seuls le titre, la date, la société et le lien vers le document officiel sont repris ;
 * le résumé affiché est rédigé par BRVM PILOT (voir `brvmSummary`).
 * robots.txt de brvm.org : Crawl-delay 10 — respecté par la tâche de collecte.
 */

export const BRVM_ORIGIN = "https://www.brvm.org";
/** Pause minimale entre deux pages de brvm.org (Crawl-delay du robots.txt). */
export const BRVM_CRAWL_DELAY_MS = 10_000;

export type NewsCategory =
  | "actualites_brvm"
  | "societes_cotees"
  | "resultats_financiers"
  | "dividendes"
  | "economie_uemoa"
  | "marches_financiers"
  | "education_financiere"
  | "reglementation";

export type PublicationType = "etats_financiers" | "communique" | "avis_assemblee" | "dividende" | "autre";

export type BrvmListKind =
  | "communique"
  | "convocation_ag"
  | "projet_resolution"
  | "franchissement_seuil"
  | "changement_dirigeants"
  | "notation"
  | "avis_brvm"
  | "actualite_brvm";

export interface BrvmList {
  kind: BrvmListKind;
  path: string;
  /** Nom court affiché (« Communiqué », « Convocation à l'assemblée générale »…). */
  label: string;
}

export const BRVM_LISTS: Record<BrvmListKind, BrvmList> = {
  communique: { kind: "communique", path: "/fr/emetteurs/type-annonces/communiques", label: "Communiqué" },
  convocation_ag: {
    kind: "convocation_ag",
    path: "/fr/emetteurs/type-annonces/convocations-assemblees-generales",
    label: "Convocation à l'assemblée générale",
  },
  projet_resolution: { kind: "projet_resolution", path: "/fr/emetteurs/type-annonces/projets-de-resolution", label: "Projet de résolutions" },
  franchissement_seuil: {
    kind: "franchissement_seuil",
    path: "/fr/emetteurs/type-annonces/franchissements-de-seuil",
    label: "Déclaration de franchissement de seuil",
  },
  changement_dirigeants: {
    kind: "changement_dirigeants",
    path: "/fr/emetteurs/type-annonces/changements-de-dirigeants",
    label: "Changement de dirigeants",
  },
  notation: { kind: "notation", path: "/fr/emetteurs/type-annonces/notations-financieres", label: "Notation financière" },
  avis_brvm: { kind: "avis_brvm", path: "/fr/marche/avis-et-publications/avis", label: "Avis de la BRVM" },
  actualite_brvm: { kind: "actualite_brvm", path: "/fr/mediacentre/actualites", label: "Actualité de la BRVM" },
};

export const BRVM_COMPANIES_PATH = "/fr/emetteurs/societes-cotees";
/** L'annuaire tient sur 5 pages de 10 sociétés. */
export const BRVM_COMPANY_PAGES = 5;

export interface BrvmAnnouncement {
  kind: BrvmListKind;
  date: string; // AAAA-MM-JJ
  issuer: string | null;
  title: string;
  /** Lien vers le document officiel (PDF) ou la page de l'actualité. */
  url: string;
  /** Court extrait publié par la BRVM elle-même (actualités uniquement). */
  excerpt?: string;
}

const FILE_RE = /^https:\/\/www\.brvm\.org\/sites\/default\/files\/[A-Za-z0-9._~%()-]+\.pdf$/i;
const PAGE_RE = /^\/fr\/mediacentre\/actualites\/[a-z0-9-]{3,200}$/;

function cell(row: string, field: string) {
  const m = row.match(new RegExp(`<td[^>]*class="[^"]*views-field-${field}[^"]*"[^>]*>([\\s\\S]*?)</td>`));
  return m ? m[1] : null;
}

/** Tableaux d'annonces (communiqués, convocations, avis…) : une ligne = un document PDF. */
export function parseBrvmTable(html: string, kind: BrvmListKind): BrvmAnnouncement[] {
  const start = html.indexOf('class="views-table');
  if (start < 0) return [];
  const end = html.indexOf("</table>", start);
  const table = html.slice(start, end > 0 ? end : undefined);
  const out: BrvmAnnouncement[] = [];
  for (const [, row] of table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const dateCell = cell(row, "field-date-(?:annonce|avis)");
    const iso = dateCell?.match(/content="(\d{4}-\d{2}-\d{2})T/)?.[1];
    const href = row.match(/href="([^"]+)"[^>]*class="[^"]*btn-download/)?.[1];
    const title = cleanText(cell(row, "title"));
    if (!iso || !href || title.length < 3) continue;
    const url = href.startsWith("/") ? `${BRVM_ORIGIN}${href}` : href;
    if (!FILE_RE.test(url)) continue;
    const issuer = cleanText(cell(row, "og-group-ref"));
    out.push({ kind, date: iso, issuer: issuer.length >= 2 ? issuer : null, title: clip(title, 200), url });
  }
  return out;
}

/** Page « Actualités » de la BRVM : titre, court chapeau et lien vers l'article. */
export function parseBrvmMediaNews(html: string, today: string): BrvmAnnouncement[] {
  const out: BrvmAnnouncement[] = [];
  const blocks = html.split(/<div class="views-row views-row-\d+/).slice(1);
  for (const block of blocks) {
    const content = block.match(/<div class="field-content col-md-8[^"]*">([\s\S]*?)<a href="([^"]+)"[^>]*>\s*Lire plus/);
    if (!content) continue;
    const [, inner, href] = content;
    if (!PAGE_RE.test(href)) continue;
    const firstP = inner.indexOf("<p");
    const title = cleanText(firstP > 0 ? inner.slice(0, firstP) : inner);
    const excerpt = cleanText(firstP > 0 ? inner.slice(firstP) : "");
    if (title.length < 5) continue;
    const found = findFrenchDate(`${title} ${excerpt}`);
    const date = found && found <= today ? found : today;
    out.push({ kind: "actualite_brvm", date, issuer: "BRVM", title: clip(sentenceCase(title), 200), url: `${BRVM_ORIGIN}${href}`, excerpt: clip(excerpt, 400) });
  }
  return out;
}

/** Titres écrits tout en majuscules sur brvm.org : ramenés à une casse de phrase lisible. */
export function sentenceCase(title: string) {
  const letters = title.replace(/[^\p{L}]/gu, "");
  const upper = letters.replace(/[^\p{Lu}]/gu, "");
  if (letters.length < 12 || upper.length / letters.length < 0.8) return title;
  const lower = title.toLocaleLowerCase("fr");
  return lower.charAt(0).toLocaleUpperCase("fr") + lower.slice(1).replace(/\bbrvm\b/g, "BRVM").replace(/\buemoa\b/g, "UEMOA").replace(/\bumoa\b/g, "UMOA");
}

export interface BrvmCompanyProfile {
  name: string;
  country: string | null;
  pageUrl: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
}

const FLAG_COUNTRY: [RegExp, string][] = [
  [/ivoire/i, "Côte d'Ivoire"],
  [/benin/i, "Bénin"],
  [/burkina/i, "Burkina Faso"],
  [/mali/i, "Mali"],
  [/niger/i, "Niger"],
  [/senegal/i, "Sénégal"],
  [/togo/i, "Togo"],
  [/guinee|bissau/i, "Guinée-Bissau"],
];

function div(block: string, cls: string) {
  const m = block.match(new RegExp(`<div class="${cls}[^"]*"?>([\\s\\S]*?)</div>`));
  return m ? m[1] : null;
}

/** Annuaire des sociétés cotées de brvm.org (adresse, téléphone, site, lien vers la fiche). */
export function parseBrvmCompanies(html: string): BrvmCompanyProfile[] {
  const out: BrvmCompanyProfile[] = [];
  const blocks = html.split(/<div class="views-row views-row-\d+/).slice(1);
  for (const block of blocks) {
    const titleHtml = div(block, "title");
    const href = block.match(/href="(\/fr\/emetteurs\/societes-cotees\/[a-z0-9-]{2,160})"/)?.[1];
    if (!titleHtml || !href) continue;
    const name = cleanText(titleHtml);
    if (name.length < 2) continue;
    const flag = titleHtml.match(/src="[^"]*\/flag\/public\/([^"?]+)/)?.[1] ?? "";
    const country = FLAG_COUNTRY.find(([re]) => re.test(flag))?.[1] ?? null;
    const address = [cleanText(div(block, "adresse_sgi")), cleanText(div(block, "bp"))].filter(Boolean).join(", ");
    const email = block.match(/href="mailto:([^"@\s]{1,80}@[^"\s]{3,120})"/)?.[1] ?? null;
    const phone = cleanText(div(block, "tel_sgi"));
    const siteHref = (div(block, "site_sgi") ?? "").match(/href="(https?:\/\/[^"\s]{4,200})"/)?.[1] ?? null;
    out.push({
      name,
      country,
      pageUrl: `${BRVM_ORIGIN}${href}`,
      address: address.length >= 3 ? clip(address, 200) : null,
      phone: phone.length >= 6 ? clip(phone, 60) : null,
      email: email ? email.toLowerCase() : null,
      website: siteHref,
    });
  }
  return out;
}

const DIVIDEND = /dividende|coupon|mise en paiement/i;
const RESULTS = /r[ée]sultat|[ée]tats? financiers|rapport (annuel|d['’]activit|financier|semestriel)|chiffre d['’]affaires|activit[ée] (du|au|trimestr|semestr)|comptes (annuels|consolid)|trimestre|semestre/i;

/** Catégorie d'actualité et type de publication (fiche société) d'une annonce de la BRVM. */
export function classifyBrvm(kind: BrvmListKind, title: string): { category: NewsCategory; publicationType: PublicationType } {
  if (kind === "actualite_brvm") return { category: "actualites_brvm", publicationType: "autre" };
  if (kind === "avis_brvm") return { category: DIVIDEND.test(title) ? "dividendes" : "actualites_brvm", publicationType: DIVIDEND.test(title) ? "dividende" : "autre" };
  if (DIVIDEND.test(title)) return { category: "dividendes", publicationType: "dividende" };
  if (kind === "convocation_ag" || kind === "projet_resolution") return { category: "societes_cotees", publicationType: "avis_assemblee" };
  if (RESULTS.test(title)) return { category: "resultats_financiers", publicationType: "etats_financiers" };
  return { category: "societes_cotees", publicationType: kind === "communique" ? "communique" : "autre" };
}

function frDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/** Résumé factuel rédigé par BRVM PILOT (aucun texte repris du document). */
export function brvmSummary(a: BrvmAnnouncement): string {
  const when = frDate(a.date);
  switch (a.kind) {
    case "actualite_brvm":
      return a.excerpt && a.excerpt.length >= 20
        ? `Extrait publié par la BRVM : « ${a.excerpt} »`
        : `Actualité publiée par la BRVM sur son site officiel le ${when}. Ouvrez le lien pour lire l'article complet.`;
    case "avis_brvm":
      return `Avis officiel de la Bourse Régionale des Valeurs Mobilières publié le ${when}. Ouvrez le document original (PDF) pour en lire le détail.`;
    default: {
      const who = a.issuer ?? "Une société cotée";
      return `${BRVM_LISTS[a.kind].label} de ${who}, publié sur le site officiel de la BRVM le ${when}. Ouvrez le document original (PDF) pour le lire en entier.`;
    }
  }
}
