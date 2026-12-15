import { z } from "zod";

/**
 * Acteurs agréés (liste AMF-UMOA) : ordre des catégories, tris et petits outils
 * d'affichage. Fonctions pures, testées dans actors.test.ts.
 */

/**
 * Les acteurs les plus recherchés par un épargnant d'abord : les SGI (pour acheter
 * des actions), puis les SGO (gestion des OPCVM), les SICAV, les SGP, etc.
 */
const TYPE_ORDER: { re: RegExp; short: string }[] = [
  { re: /intermédiation|\(sgi\)/i, short: "SGI" },
  { re: /gestion d.?opcvm|\(sgo\)/i, short: "SGO" },
  { re: /sicav|capital variable/i, short: "SICAV" },
  { re: /gestion de patrimoine|\(sgp\)/i, short: "SGP" },
  { re: /conseil/i, short: "Conseillers (CIB)" },
  { re: /teneurs? de comptes? conservateurs?/i, short: "Teneurs de comptes (TCC)" },
  { re: /listing sponsor/i, short: "Listing sponsors" },
  { re: /fctc|titrisation/i, short: "Gestion de FCTC" },
];

export function actorTypeRank(label: string) {
  const i = TYPE_ORDER.findIndex((t) => t.re.test(label));
  return i < 0 ? TYPE_ORDER.length : i;
}

/** Nom court d'une catégorie pour les filtres (le nom complet reste dans les titres). */
export function actorTypeShort(label: string) {
  return TYPE_ORDER.find((t) => t.re.test(label))?.short ?? label;
}

export function sortActorTypes(labels: string[]) {
  return [...labels].sort((a, b) => actorTypeRank(a) - actorTypeRank(b) || a.localeCompare(b, "fr"));
}

export interface ActorRating {
  reviews: number;
  average: number;
  /** Nombre d'avis à 1, 2, 3, 4 et 5 étoiles. */
  stars: number[];
}

export const ACTOR_SORTS = { nom: "Nom (A → Z)", pays: "Pays", note: "Note des membres" } as const;
export type ActorSort = keyof typeof ACTOR_SORTS;

export function parseActorSort(value: string | undefined): ActorSort {
  return value && value in ACTOR_SORTS ? (value as ActorSort) : "nom";
}

type Sortable = { id: string; name: string; country: string | null };

const byName = (a: Sortable, b: Sortable) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" });

/**
 * Tri à l'intérieur d'une catégorie.
 * - nom : ordre alphabétique ;
 * - pays : par pays (pays inconnu en dernier), puis par nom ;
 * - note : meilleure moyenne d'abord, puis le plus d'avis ; les acteurs sans avis à la fin.
 */
export function sortActors<T extends Sortable>(items: T[], sort: ActorSort, ratings: Map<string, ActorRating>): T[] {
  const list = [...items];
  if (sort === "pays") {
    return list.sort((a, b) => {
      if (!a.country !== !b.country) return a.country ? -1 : 1;
      return (a.country ?? "").localeCompare(b.country ?? "", "fr") || byName(a, b);
    });
  }
  if (sort === "note") {
    return list.sort((a, b) => {
      const ra = ratings.get(a.id);
      const rb = ratings.get(b.id);
      if (!ra?.reviews !== !rb?.reviews) return ra?.reviews ? -1 : 1;
      return (rb?.average ?? 0) - (ra?.average ?? 0) || (rb?.reviews ?? 0) - (ra?.reviews ?? 0) || byName(a, b);
    });
  }
  return list.sort(byName);
}

/** Regroupe une liste déjà triée par pays (pour les intertitres du tri « Pays »). */
export function groupByCountry<T extends Sortable>(items: T[]) {
  const groups: { country: string; items: T[] }[] = [];
  for (const a of items) {
    const country = a.country ?? "Pays non précisé";
    const last = groups.at(-1);
    if (last?.country === country) last.items.push(a);
    else groups.push({ country, items: [a] });
  }
  return groups;
}

/**
 * Numéros de téléphone publiés (parfois plusieurs, séparés par « / » ou « ; »).
 * `href` n'est renseigné que pour un numéro complet, avec indicatif pays.
 */
export function phoneLinks(raw: string | null | undefined): { label: string; href: string | null }[] {
  return (raw ?? "")
    .split(/[/;,]|\s{2,}/)
    .map((part) => part.trim())
    .filter((part) => part.replace(/\D/g, "").length >= 6)
    .map((label) => {
      const digits = label.replace(/\D/g, "");
      const international = /^\s*(\+|00)/.test(label) || (/^22\d|^245/.test(digits) && digits.length >= 11);
      const number = digits.replace(/^00/, "");
      return { label, href: international && number.length >= 10 && number.length <= 15 ? `tel:+${number}` : null };
    });
}

/** Lien de carte pour l'adresse du siège (ouvre l'application Cartes sur téléphone). */
export function mapLink(parts: (string | null | undefined)[]) {
  const query = parts.filter(Boolean).join(", ");
  return query ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}` : null;
}

/** Nom de domaine affiché pour un site web (sans « https:// »). */
export function websiteLabel(url: string) {
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, "")}${u.pathname === "/" ? "" : u.pathname}`;
  } catch {
    return url;
  }
}

export interface ActorContactFields {
  website: string | null;
  email: string | null;
  phone: string | null;
  head_office: string | null;
  website_verified?: string | null;
  website_verified_on?: string | null;
  website_hidden?: boolean | null;
  email_override?: string | null;
  phone_override?: string | null;
  head_office_override?: string | null;
}

/**
 * Site affiché pour un acteur : celui vérifié ou corrigé par l'équipe BRVM PILOT en priorité
 * (l'annuaire de l'AMF-UMOA n'est pas toujours à jour), sinon celui publié par l'AMF-UMOA,
 * sauf si l'administrateur l'a masqué.
 */
export function actorWebsite(actor: Pick<ActorContactFields, "website" | "website_verified" | "website_verified_on" | "website_hidden">) {
  if (actor.website_verified) {
    return {
      url: actor.website_verified,
      verifiedOn: actor.website_verified_on ?? null,
      replacesOfficial: Boolean(actor.website) && actor.website !== actor.website_verified,
    };
  }
  if (actor.website && !actor.website_hidden) return { url: actor.website, verifiedOn: null, replacesOfficial: false };
  return null;
}

/** Coordonnées affichées (corrections de l'équipe en priorité) et liste des informations corrigées. */
export function actorCoordinates(actor: ActorContactFields) {
  const site = actorWebsite(actor);
  const corrected = [
    site?.verifiedOn ? "le site internet" : null,
    actor.email_override ? "l'e-mail" : null,
    actor.phone_override ? "le téléphone" : null,
    actor.head_office_override ? "l'adresse" : null,
  ].filter((x): x is string => x !== null);
  return {
    site,
    siteHidden: !site && Boolean(actor.website) && Boolean(actor.website_hidden),
    email: actor.email_override || actor.email,
    phone: actor.phone_override || actor.phone,
    headOffice: actor.head_office_override || actor.head_office,
    corrected,
  };
}

/** « a », « a et b », « a, b et c ». */
export function joinFr(items: string[]) {
  return items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`;
}

export const actorReviewSchema = z.object({
  actorId: z.uuid({ error: "Acteur inconnu." }),
  rating: z.number({ error: "Choisissez une note." }).int().min(1, { error: "Choisissez une note de 1 à 5 étoiles." }).max(5),
  comment: z
    .string()
    .trim()
    .max(800, { error: "800 caractères au maximum." })
    .transform((s) => s.replace(/\s+\n/g, "\n").replace(/\n{3,}/g, "\n\n"))
    .refine((s) => s.length === 0 || s.length >= 3, { error: "Le commentaire est trop court (3 caractères au minimum)." })
    .refine((s) => !/https?:\/\/|www\./i.test(s), { error: "Les liens ne sont pas acceptés dans les avis." }),
});

export const REVIEW_STATUS_LABEL: Record<string, string> = {
  en_attente: "En cours de relecture",
  publie: "Publié",
  rejete: "Non publié",
};
