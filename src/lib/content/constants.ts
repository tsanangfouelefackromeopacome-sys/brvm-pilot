/** Libellés et constantes éditoriales partagés (client et serveur). */

export const WEEKLY_CALENDAR = [
  { day: 1, short: "Lun", label: "Lundi", theme: "Motivation", code: "motivation" },
  { day: 2, short: "Mar", label: "Mardi", theme: "Astuce BRVM", code: "astuce_brvm" },
  { day: 3, short: "Mer", label: "Mercredi", theme: "Lexique", code: "lexique" },
  { day: 4, short: "Jeu", label: "Jeudi", theme: "Leçon", code: "lecon" },
  { day: 5, short: "Ven", label: "Vendredi", theme: "Conseil de Roméo Pacôme Tsanang", code: "conseil_opulence" },
  { day: 6, short: "Sam", label: "Samedi", theme: "Culture financière", code: "culture_financiere" },
  { day: 7, short: "Dim", label: "Dimanche", theme: "Bilan", code: "bilan" },
] as const;

export const ACADEMY_CATEGORIES = [
  { code: "comprendre_brvm", label: "Comprendre la BRVM" },
  { code: "debuter_bourse", label: "Débuter en Bourse" },
  { code: "comprendre_actions", label: "Comprendre les actions" },
  { code: "comprendre_dividendes", label: "Comprendre les dividendes" },
  { code: "lire_etats_financiers", label: "Lire les états financiers" },
  { code: "analyser_entreprise", label: "Analyser une entreprise" },
  { code: "construire_portefeuille", label: "Construire un portefeuille" },
  { code: "gerer_risques", label: "Gérer les risques" },
  { code: "sgi_opcvm", label: "Comprendre les SGI et les OPCVM" },
] as const;

export const ACADEMY_CATEGORY_LABEL: Record<string, string> = Object.fromEntries(
  ACADEMY_CATEGORIES.map((c) => [c.code, c.label]),
);

export const LEVEL_LABEL: Record<string, string> = {
  debutant: "Débutant",
  intermediaire: "Intermédiaire",
  avance: "Avancé",
};

export const NEWS_CATEGORIES = [
  { code: "actualites_brvm", label: "Actualités BRVM" },
  { code: "societes_cotees", label: "Sociétés cotées" },
  { code: "resultats_financiers", label: "Résultats financiers" },
  { code: "dividendes", label: "Dividendes" },
  { code: "economie_uemoa", label: "Économie UEMOA" },
  { code: "marches_financiers", label: "Marchés financiers" },
  { code: "education_financiere", label: "Éducation financière" },
] as const;

export const NEWS_CATEGORY_LABEL: Record<string, string> = Object.fromEntries(NEWS_CATEGORIES.map((c) => [c.code, c.label]));

export const PUBLICATION_TYPE_LABEL: Record<string, string> = {
  etats_financiers: "États financiers",
  communique: "Communiqué",
  avis_assemblee: "Avis d'assemblée",
  dividende: "Dividende",
  autre: "Autre",
};

export const QUOTE_CATEGORY_LABEL: Record<string, string> = {
  investissement: "Investissement",
  patience: "Patience",
  discipline: "Discipline",
  epargne: "Épargne",
  education: "Éducation",
  motivation: "Motivation",
};

/** Auteur affichable d'une citation : uniquement s'il est vérifié. */
export function displayAuthor(q: { author_name: string | null; author_verified: boolean }) {
  return q.author_name && q.author_verified ? q.author_name : null;
}
