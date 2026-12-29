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

/**
 * Les trois niveaux de l'Académie. Seul le niveau Débutant est gratuit : Intermédiaire et Expert
 * sont réservés au Premium (règle fixée en base, migration 20261226000100).
 */
export const ACADEMY_LEVELS = [
  {
    code: "debutant",
    label: "Débutant",
    premium: false,
    description: "Les bases pour comprendre la BRVM et faire vos premiers pas. Gratuit pour tous les membres.",
  },
  {
    code: "intermediaire",
    label: "Intermédiaire",
    premium: true,
    description: "Pour investir avec méthode et mieux maîtriser les risques. Réservé aux membres Premium.",
  },
  {
    code: "expert",
    label: "Expert",
    premium: true,
    description: "Pour analyser une société en profondeur et piloter votre portefeuille. Réservé aux membres Premium.",
  },
] as const;

/** Thèmes des parcours, dans l'ordre d'apprentissage, avec leur niveau (présentation publique). */
export const ACADEMY_CATEGORIES = [
  { code: "comprendre_brvm", label: "Comprendre la BRVM", level: "debutant" },
  { code: "debuter_bourse", label: "Débuter en Bourse", level: "debutant" },
  { code: "comprendre_actions", label: "Comprendre les actions", level: "debutant" },
  { code: "comprendre_dividendes", label: "Comprendre les dividendes", level: "debutant" },
  { code: "sgi_opcvm", label: "Comprendre les SGI et les OPCVM", level: "debutant" },
  { code: "comprendre_obligations", label: "Comprendre les obligations", level: "debutant" },
  { code: "methode_fondateur", label: "La méthode de Roméo Pacôme", level: "intermediaire" },
  { code: "psychologie_investisseur", label: "Psychologie de l'investisseur", level: "intermediaire" },
  { code: "gerer_risques", label: "Gérer les risques", level: "intermediaire" },
  { code: "suivre_information", label: "Suivre l'information officielle", level: "intermediaire" },
  { code: "lire_etats_financiers", label: "Lire les états financiers", level: "expert" },
  { code: "analyser_entreprise", label: "Analyser une entreprise", level: "expert" },
  { code: "construire_portefeuille", label: "Construire un portefeuille", level: "expert" },
] as const;

export const ACADEMY_CATEGORY_LABEL: Record<string, string> = Object.fromEntries(
  ACADEMY_CATEGORIES.map((c) => [c.code, c.label]),
);

/** Libellé du niveau d'un parcours de l'Académie. */
export const LEVEL_LABEL: Record<string, string> = Object.fromEntries(ACADEMY_LEVELS.map((l) => [l.code, l.label]));

export const NEWS_CATEGORIES = [
  { code: "actualites_brvm", label: "Actualités BRVM" },
  { code: "societes_cotees", label: "Sociétés cotées" },
  { code: "resultats_financiers", label: "Résultats financiers" },
  { code: "dividendes", label: "Dividendes" },
  { code: "economie_uemoa", label: "Économie UEMOA" },
  { code: "marches_financiers", label: "Marchés financiers" },
  { code: "education_financiere", label: "Éducation financière" },
  { code: "reglementation", label: "Réglementation" },
] as const;

/** Nature du document officiel (actualités collectées automatiquement). */
export const NEWS_DOC_TYPE_LABEL: Record<string, string> = {
  communique: "Communiqué",
  convocation_ag: "Convocation à l'assemblée générale",
  projet_resolution: "Projet de résolutions",
  franchissement_seuil: "Franchissement de seuil",
  changement_dirigeants: "Changement de dirigeants",
  notation: "Notation financière",
  avis_brvm: "Avis de la BRVM",
  actualite_brvm: "Actualité de la BRVM",
  actualite_amf: "Actualité de l'AMF-UMOA",
  communique_amf: "Communiqué de l'AMF-UMOA",
  rapport_amf: "Rapport de l'AMF-UMOA",
  reglementation_amf: "Texte réglementaire",
};

export const NEWS_CATEGORY_LABEL: Record<string, string> = Object.fromEntries(NEWS_CATEGORIES.map((c) => [c.code, c.label]));

export const PUBLICATION_TYPE_LABEL: Record<string, string> = {
  etats_financiers: "États financiers",
  rapport_annuel: "Rapport annuel",
  rapport_activite: "Rapport d'activité",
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
