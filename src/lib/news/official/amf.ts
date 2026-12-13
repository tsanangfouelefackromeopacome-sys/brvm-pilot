import { z } from "zod";
import type { NewsCategory } from "./brvm";
import { cleanText, clip } from "./text";

/**
 * Données publiques du site de l'Autorité des Marchés Financiers de l'UMOA
 * (amf-umoa.org) : actualités, communiqués, textes réglementaires et liste des
 * acteurs agréés. Le site les sert lui-même en JSON à ses visiteurs.
 * Repris : titre, date, catégorie, court résumé officiel, lien vers l'original.
 */

export const AMF_ORIGIN = "https://www.amf-umoa.org";
export const AMF_API = `${AMF_ORIGIN}/service/api/elastic`;

export type AmfKind = "actualite_amf" | "communique_amf" | "rapport_amf" | "reglementation_amf";

const AMF_CATEGORY: Record<string, { kind: AmfKind; category: NewsCategory; label: string }> = {
  Actualite: { kind: "actualite_amf", category: "marches_financiers", label: "Actualité" },
  Communique: { kind: "communique_amf", category: "marches_financiers", label: "Communiqué" },
  Rapport: { kind: "rapport_amf", category: "marches_financiers", label: "Rapport" },
  Instruction: { kind: "reglementation_amf", category: "reglementation", label: "Instruction" },
  Circulaire: { kind: "reglementation_amf", category: "reglementation", label: "Circulaire" },
  Decision: { kind: "reglementation_amf", category: "reglementation", label: "Décision" },
  Consultation: { kind: "reglementation_amf", category: "reglementation", label: "Consultation publique" },
};

const publicationSchema = z.object({
  id: z.number().int().positive(),
  titre: z.string().nullish(),
  resume: z.string().nullish(),
  categorie: z.string().nullish(),
  date: z.string().nullish(),
  createdDate: z.string().nullish(),
  documentUrl: z.string().nullish(),
  valide: z.boolean().nullish(),
  abroge: z.boolean().nullish(),
});

export interface AmfPublication {
  amfId: number;
  kind: AmfKind;
  category: NewsCategory;
  /** Nature du texte (« Instruction », « Communiqué »…). */
  label: string;
  title: string;
  summary: string;
  date: string; // AAAA-MM-JJ
  url: string;
  documentUrl: string | null;
}

const DOC_RE = /^[A-Za-z0-9_.-]{5,160}\.pdf$/i;

function isoDay(...values: (string | null | undefined)[]) {
  for (const v of values) {
    const m = v?.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
  }
  return null;
}

/** Publications de l'AMF-UMOA lisibles ; les textes abrogés ou non validés sont ignorés. */
export function parseAmfPublications(json: unknown): AmfPublication[] {
  if (!Array.isArray(json)) return [];
  const out: AmfPublication[] = [];
  for (const raw of json) {
    const p = publicationSchema.safeParse(raw);
    if (!p.success) continue;
    const a = p.data;
    if (a.valide === false || a.abroge === true) continue;
    const meta = AMF_CATEGORY[a.categorie ?? ""];
    const date = isoDay(a.date, a.createdDate);
    const title = cleanText(a.titre);
    if (!meta || !date || title.length < 5) continue;
    const resume = cleanText(a.resume);
    // Les textes réglementaires ont souvent un titre court (« Instruction n°81… ») : on garde l'objet en résumé.
    const summary =
      resume.length >= 20
        ? `Extrait publié par l'AMF-UMOA : « ${clip(resume, 420)} »`
        : `${meta.label} publié par l'AMF-UMOA le ${date.split("-").reverse().join("/")}. Consultez le document original pour le détail.`;
    const doc = a.documentUrl && DOC_RE.test(a.documentUrl) ? `${AMF_API}/download/files/${a.documentUrl}` : null;
    out.push({
      amfId: a.id,
      kind: meta.kind,
      category: meta.category,
      label: meta.label,
      title: clip(meta.kind === "reglementation_amf" && !/^(instruction|circulaire|d[ée]cision)/i.test(title) ? `${meta.label} : ${title}` : title, 200),
      summary,
      date,
      url: `${AMF_ORIGIN}/actuality-details?actualiteId=${a.id}`,
      documentUrl: doc,
    });
  }
  return out;
}

const actorSchema = z.object({
  id: z.number().int().positive(),
  lib: z.string().nullish(),
  typeLib: z.string().nullish(),
  typeId: z.number().nullish(),
  paysLib: z.string().nullish(),
  formeJuridiqueLib: z.string().nullish(),
  agrement: z.string().nullish(),
  dateAgrement: z.string().nullish(),
  siege: z.string().nullish(),
  bp: z.string().nullish(),
  telephone: z.string().nullish(),
  actif: z.boolean().nullish(),
  validite: z.boolean().nullish(),
  isDeleted: z.boolean().nullish(),
});

export interface AmfActor {
  amfId: number;
  name: string;
  typeLabel: string;
  country: string | null;
  legalForm: string | null;
  approvalRef: string | null;
  approvalDate: string | null;
  headOffice: string | null;
  phone: string | null;
  isActive: boolean;
}

function titleCaseCountry(s: string) {
  const c = cleanText(s).toLocaleLowerCase("fr");
  return c.replace(/(^|[\s'-])(\p{L})/gu, (_, sep: string, l: string) => sep + l.toLocaleUpperCase("fr")).replace(/\bD'/g, "d'");
}

/**
 * Acteurs agréés (SGI, sociétés de gestion, conseillers…). Les personnes physiques
 * (apporteurs d'affaires) sont écartées : leurs coordonnées personnelles ne sont pas reprises.
 */
export function parseAmfActors(json: unknown): AmfActor[] {
  if (!Array.isArray(json)) return [];
  const out: AmfActor[] = [];
  for (const raw of json) {
    const p = actorSchema.safeParse(raw);
    if (!p.success) continue;
    const a = p.data;
    if (a.isDeleted) continue;
    if (/personne physique/i.test(a.formeJuridiqueLib ?? "")) continue;
    const name = cleanText(a.lib);
    const typeLabel = cleanText(a.typeLib);
    if (name.length < 2 || typeLabel.length < 2) continue;
    const office = [cleanText(a.siege), cleanText(a.bp)].filter((x) => x.length > 2);
    const uniqueOffice = office.filter((x, i) => !office.slice(0, i).some((y) => y.includes(x) || x.includes(y)));
    out.push({
      amfId: a.id,
      name: clip(name, 200),
      typeLabel: clip(typeLabel, 120),
      country: a.paysLib ? titleCaseCountry(a.paysLib) : null,
      legalForm: a.formeJuridiqueLib ? clip(cleanText(a.formeJuridiqueLib), 60) : null,
      approvalRef: a.agrement ? clip(cleanText(a.agrement), 60) : null,
      approvalDate: isoDay(a.dateAgrement),
      headOffice: uniqueOffice.length ? clip(uniqueOffice.join(", ").replace(/[,\s]+$/, ""), 240) : null,
      phone: a.telephone && cleanText(a.telephone).length >= 6 ? clip(cleanText(a.telephone), 80) : null,
      isActive: a.actif !== false && a.validite !== false,
    });
  }
  return out;
}
