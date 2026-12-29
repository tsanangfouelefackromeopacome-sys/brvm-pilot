import { ArrowDownUp, ChartColumn, GitCompareArrows, HandCoins, History, Landmark, LayoutGrid, ListOrdered, Receipt, Scale, Sprout, UserRoundSearch, type LucideIcon } from "lucide-react";

export interface ToolEntry {
  slug: string;
  title: string;
  description: string;
  icon: LucideIcon;
  /** calcul : simulateur à partir de vos chiffres ; marche : données officielles du BOC ; reference : textes officiels (AMF-UMOA) */
  group: "calcul" | "marche" | "reference";
}

export const TOOLS: ToolEntry[] = [
  {
    slug: "profil-investisseur",
    title: "Mon profil d'investisseur",
    description: "Onze questions pour connaître votre rapport au risque et la stratégie qui vous ressemble.",
    icon: UserRoundSearch,
    group: "calcul",
  },
  {
    slug: "interets-composes",
    title: "Calculatrice des intérêts composés",
    description: "Ce que devient votre épargne avec un capital de départ, des versements mensuels et un rendement annuel.",
    icon: Sprout,
    group: "calcul",
  },
  {
    slug: "vivre-de-ses-dividendes",
    title: "Vivre de ses dividendes",
    description: "Le capital à réunir pour le revenu que vous visez, le temps pour y arriver et l'effort mensuel nécessaire.",
    icon: HandCoins,
    group: "calcul",
  },
  {
    slug: "plus-ou-moins-value",
    title: "Plus ou moins-value d'une action",
    description: "Gain ou perte selon le cours de vente, frais de votre SGI et impôt compris, avec le cours d'équilibre.",
    icon: Scale,
    group: "calcul",
  },
  {
    slug: "obligations",
    title: "Intérêts d'une obligation",
    description: "L'échéancier complet : intérêts, remboursements, encours, et le rendement selon votre prix d'achat.",
    icon: Landmark,
    group: "calcul",
  },
  {
    slug: "fourchette-de-cours",
    title: "Fourchette de fluctuation",
    description: "Les cours minimum et maximum possibles de chaque action à la prochaine séance (règle des ±7,5 %).",
    icon: ArrowDownUp,
    group: "marche",
  },
  {
    slug: "largeur-du-marche",
    title: "La hausse profite-t-elle à toutes les valeurs ?",
    description: "Hausses, baisses et valeurs inchangées à chaque séance, comparées à l'indice BRVM Composite.",
    icon: ChartColumn,
    group: "marche",
  },
  {
    slug: "carte-du-marche",
    title: "Carte du marché",
    description: "Toutes les actions en un coup d'œil, par secteur, colorées selon leur variation.",
    icon: LayoutGrid,
    group: "marche",
  },
  {
    slug: "classement",
    title: "Classement des actions",
    description: "Les actions triées par rendement net, PER, variation ou valeur échangée, selon le Bulletin Officiel de la Cote.",
    icon: ListOrdered,
    group: "marche",
  },
  {
    slug: "comparer-des-actions",
    title: "Comparer des actions",
    description: "Deux ou trois actions côte à côte : cours, variations, PER, rendement, liquidité et évolution en base 100.",
    icon: GitCompareArrows,
    group: "marche",
  },
  {
    slug: "si-j-avais-investi",
    title: "Si j'avais investi…",
    description: "Ce que serait devenu un achat passé : cours officiels, fractionnements et dividendes nets réellement versés.",
    icon: History,
    group: "marche",
  },
  {
    slug: "frais-sgi",
    title: "Frais des SGI",
    description: "Courtage, garde des titres et tenue de compte de chaque SGI, d'après les grilles homologuées par l'AMF-UMOA.",
    icon: Receipt,
    group: "reference",
  },
];

export function toolBySlug(slug: string) {
  return TOOLS.find((t) => t.slug === slug);
}
