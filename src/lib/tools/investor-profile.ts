/**
 * Questionnaire « Mon profil d'investisseur » — BRVM PILOT
 *
 * Questionnaire original et pédagogique : il aide à se connaître, il ne remplace pas
 * l'évaluation réglementaire faite par une SGI à l'ouverture d'un compte.
 * Aucune réponse n'est enregistrée : tout est calculé dans le navigateur.
 *
 * Score de risque (questions notées) → Prudent / Équilibré / Dynamique.
 * Garde-fous : horizon de moins de 2 ans ou absence d'épargne de précaution → profil plafonné à
 * « Prudent », avec la priorité affichée en premier.
 */

export interface ProfileOption {
  value: string;
  label: string;
  points?: number;
}

export interface ProfileQuestion {
  id: string;
  block: "situation" | "tolerance" | "experience" | "strategie";
  text: string;
  hint?: string;
  options: ProfileOption[];
}

export const PROFILE_BLOCKS: Record<ProfileQuestion["block"], string> = {
  situation: "Votre situation",
  tolerance: "Votre rapport aux pertes",
  experience: "Votre expérience",
  strategie: "Votre stratégie",
};

export const PROFILE_QUESTIONS: ProfileQuestion[] = [
  {
    id: "horizon",
    block: "situation",
    text: "Dans combien de temps pourriez-vous avoir besoin de l'argent que vous placez en bourse ?",
    options: [
      { value: "lt2", label: "Dans moins de 2 ans", points: 0 },
      { value: "2-5", label: "Entre 2 et 5 ans", points: 1 },
      { value: "5-10", label: "Entre 5 et 10 ans", points: 2 },
      { value: "gt10", label: "Dans plus de 10 ans", points: 3 },
    ],
  },
  {
    id: "reserve",
    block: "situation",
    text: "Avez-vous de l'argent de côté pour faire face à un imprévu (santé, perte de revenu, réparation) ?",
    hint: "C'est l'épargne de précaution : elle reste disponible, hors de la bourse.",
    options: [
      { value: "none", label: "Non, pas encore", points: 0 },
      { value: "lt3", label: "Oui, moins de 3 mois de dépenses", points: 1 },
      { value: "3-6", label: "Oui, entre 3 et 6 mois de dépenses", points: 2 },
      { value: "gt6", label: "Oui, plus de 6 mois de dépenses", points: 3 },
    ],
  },
  {
    id: "share",
    block: "situation",
    text: "Quelle part de votre épargne totale pensez-vous placer en actions ?",
    options: [
      { value: "gt75", label: "Plus des trois quarts", points: 0 },
      { value: "50-75", label: "Entre la moitié et les trois quarts", points: 1 },
      { value: "25-50", label: "Entre un quart et la moitié", points: 2 },
      { value: "lt25", label: "Moins d'un quart", points: 3 },
    ],
  },
  {
    id: "income",
    block: "situation",
    text: "Comment décririez-vous vos revenus des prochaines années ?",
    options: [
      { value: "uncertain", label: "Incertains ou très irréguliers", points: 0 },
      { value: "mostly", label: "Plutôt réguliers", points: 1 },
      { value: "stable", label: "Stables et prévisibles", points: 2 },
    ],
  },
  {
    id: "drop",
    block: "tolerance",
    text: "Vos actions perdent 20 % en quelques mois, sans mauvaise nouvelle sur les sociétés. Que faites-vous ?",
    options: [
      { value: "sell_all", label: "Je vends tout pour arrêter les pertes", points: 0 },
      { value: "sell_part", label: "Je vends une partie pour me rassurer", points: 1 },
      { value: "hold", label: "Je ne change rien et j'attends", points: 2 },
      { value: "plan", label: "Je continue d'investir selon le plan que je m'étais fixé", points: 3 },
    ],
  },
  {
    id: "maxloss",
    block: "tolerance",
    text: "Quelle baisse temporaire de votre capital pourriez-vous supporter sans perdre le sommeil ?",
    options: [
      { value: "5", label: "Moins de 5 %", points: 0 },
      { value: "10", label: "Jusqu'à 10 %", points: 1 },
      { value: "25", label: "Jusqu'à 25 %", points: 2 },
      { value: "more", label: "Plus de 25 %, si j'ai confiance dans mes choix", points: 3 },
    ],
  },
  {
    id: "choice",
    block: "tolerance",
    text: "Sur 5 ans, quel type de placement vous attire le plus ?",
    hint: "Trois situations types, à titre d'illustration.",
    options: [
      { value: "a", label: "Un gain modeste mais très régulier, presque sans baisse", points: 0 },
      { value: "b", label: "Un gain moyen, avec quelques années négatives possibles", points: 2 },
      { value: "c", label: "Un gain potentiel élevé, avec de fortes variations et un risque de perte durable", points: 3 },
    ],
  },
  {
    id: "experience",
    block: "experience",
    text: "Quelle est votre expérience de la bourse ?",
    options: [
      { value: "none", label: "Aucune", points: 0 },
      { value: "learning", label: "Je me forme mais je n'ai pas encore investi", points: 1 },
      { value: "lt3", label: "J'investis depuis moins de 3 ans", points: 2 },
      { value: "gt3", label: "J'investis depuis plus de 3 ans et j'ai déjà traversé des baisses", points: 3 },
    ],
  },
  {
    id: "goal",
    block: "strategie",
    text: "Quel est votre objectif principal ?",
    options: [
      { value: "income", label: "Recevoir des revenus réguliers (dividendes)" },
      { value: "growth", label: "Faire grandir mon capital sur le long terme" },
      { value: "mixed", label: "Un équilibre entre revenus et croissance" },
      { value: "quick", label: "Réaliser un gain rapide, en moins d'un an" },
    ],
  },
  {
    id: "dividends",
    block: "strategie",
    text: "Que comptez-vous faire des dividendes reçus ?",
    options: [
      { value: "spend", label: "Les utiliser pour mes dépenses" },
      { value: "reinvest", label: "Les réinvestir" },
      { value: "both", label: "Un peu des deux" },
    ],
  },
  {
    id: "time",
    block: "strategie",
    text: "Combien de temps pouvez-vous consacrer au suivi de vos placements ?",
    options: [
      { value: "minutes", label: "Quelques minutes par mois" },
      { value: "hours", label: "Une à deux heures par mois" },
      { value: "weekly", label: "Plusieurs heures par semaine" },
    ],
  },
];

export type Answers = Record<string, string | undefined>;

export type ProfileKey = "prudent" | "equilibre" | "dynamique";

export const MAX_SCORE = PROFILE_QUESTIONS.reduce((s, q) => s + Math.max(0, ...q.options.map((o) => o.points ?? 0)), 0);

export function isComplete(answers: Answers) {
  return PROFILE_QUESTIONS.every((q) => q.options.some((o) => o.value === answers[q.id]));
}

export function riskScore(answers: Answers): number {
  return PROFILE_QUESTIONS.reduce((s, q) => s + (q.options.find((o) => o.value === answers[q.id])?.points ?? 0), 0);
}

/** Seuils : jusqu'à 40 % du score maximal → Prudent ; à partir de 72 % → Dynamique */
export function profileFromScore(score: number): ProfileKey {
  const ratio = score / MAX_SCORE;
  if (ratio < 0.4) return "prudent";
  if (ratio < 0.72) return "equilibre";
  return "dynamique";
}

export interface ProfileContent {
  title: string;
  summary: string;
  markers: string[];
}

export const PROFILES: Record<ProfileKey, ProfileContent> = {
  prudent: {
    title: "Prudent",
    summary:
      "Vous tenez avant tout à protéger votre capital. Les fortes variations des actions risquent de vous mettre mal à l'aise, ou votre situation ne vous permet pas encore de les supporter.",
    markers: [
      "Consolidez d'abord votre épargne de précaution, hors de la bourse.",
      "Gardez une part d'actions limitée et entrez progressivement, par petits montants réguliers.",
      "Étudiez les placements moins volatils, comme les obligations, et les sociétés aux dividendes réguliers.",
      "Fixez-vous des règles par écrit avant d'investir : combien, à quel rythme, pour combien de temps.",
    ],
  },
  equilibre: {
    title: "Équilibré",
    summary:
      "Vous acceptez des baisses passagères en échange d'un meilleur potentiel à moyen terme, à condition de garder une base solide et une bonne diversification.",
    markers: [
      "Associez des sociétés aux dividendes réguliers et quelques valeurs de croissance, dans plusieurs secteurs et pays.",
      "Évitez de concentrer votre épargne sur une seule société ou un seul secteur.",
      "Investissez à intervalles réguliers plutôt qu'en une seule fois.",
      "Relisez votre portefeuille une ou deux fois par an, à partir des publications officielles.",
    ],
  },
  dynamique: {
    title: "Dynamique",
    summary:
      "Votre horizon long et votre tolérance aux baisses vous permettent d'accepter une part importante d'actions. Ce profil demande de la discipline : les fortes baisses font partie du chemin.",
    markers: [
      "Une part d'actions importante est envisageable, mais la diversification reste indispensable.",
      "Analysez chaque société (résultats, dette, dividendes) avant d'investir : un potentiel élevé ne dispense pas d'analyse.",
      "Prévoyez à l'avance votre conduite en cas de baisse de 20 à 30 %, pour ne pas décider sous le coup de l'émotion.",
      "N'oubliez pas la liquidité : certaines actions de la BRVM s'échangent peu, il peut être long de vendre.",
    ],
  },
};

export interface StrategyAdvice {
  title: string;
  text: string;
}

export interface ProfileResult {
  score: number;
  maxScore: number;
  profile: ProfileKey;
  /** Garde-fous déclenchés (affichés en premier) */
  priorities: string[];
  strategy: StrategyAdvice[];
  /** Cours de l'Académie conseillés (slugs) */
  courses: string[];
}

export function evaluateProfile(answers: Answers): ProfileResult | null {
  if (!isComplete(answers)) return null;
  const score = riskScore(answers);
  let profile = profileFromScore(score);
  const priorities: string[] = [];
  if (answers.reserve === "none") {
    priorities.push("Constituez d'abord une épargne de précaution (idéalement 3 à 6 mois de dépenses), disponible à tout moment et placée hors de la bourse.");
  }
  if (answers.horizon === "lt2") {
    priorities.push("L'argent dont vous aurez besoin dans moins de 2 ans ne devrait pas être placé en actions : en cas de baisse, vous n'auriez pas le temps d'attendre la remontée.");
  }
  if (priorities.length) profile = "prudent";

  const strategy: StrategyAdvice[] = [];
  const courses = new Set<string>();
  switch (answers.goal) {
    case "income":
      strategy.push({
        title: "Stratégie de revenus",
        text: "Vous cherchez des dividendes réguliers. Apprenez à vérifier qu'un dividende est soutenable : régularité des versements passés, part du bénéfice distribuée, niveau de dette.",
      });
      courses.add("comprendre-les-dividendes");
      break;
    case "growth":
      strategy.push({
        title: "Stratégie de croissance",
        text: "Vous visez la croissance du capital. Le réinvestissement des dividendes et le temps sont vos meilleurs alliés : l'analyse des résultats sur plusieurs années devient essentielle.",
      });
      courses.add("analyser-une-entreprise");
      break;
    case "mixed":
      strategy.push({
        title: "Stratégie mixte",
        text: "Vous combinez revenus et croissance. Répartissez votre portefeuille entre sociétés distributrices régulières et sociétés en développement, puis gardez cet équilibre dans le temps.",
      });
      courses.add("construire-un-portefeuille");
      break;
    case "quick":
      strategy.push({
        title: "Attention à l'objectif de gain rapide",
        text: "À la BRVM, une action ne peut varier que de 7,5 % par séance et beaucoup de titres s'échangent peu : chercher un gain en moins d'un an expose à de fortes pertes. La bourse récompense surtout la patience.",
      });
      courses.add("psychologie-de-linvestisseur");
      courses.add("gerer-les-risques");
      break;
  }
  if (answers.dividends === "reinvest") {
    strategy.push({ title: "Réinvestir les dividendes", text: "Réinvestir vos dividendes fait travailler les intérêts composés : utilisez la calculatrice dédiée pour mesurer l'effet sur 10 ou 20 ans." });
  } else if (answers.dividends === "spend") {
    strategy.push({ title: "Vivre de ses dividendes", text: "Si vous comptez sur vos dividendes pour vos dépenses, estimez le capital nécessaire avec le simulateur « Vivre de ses dividendes », en gardant une marge : un dividende peut baisser." });
  }
  if (answers.time === "minutes") {
    strategy.push({ title: "Peu de temps disponible", text: "Privilégiez une approche simple : versements réguliers, diversification large, et éventuellement des OPCVM gérés par des professionnels agréés." });
    courses.add("comprendre-sgi-et-opcvm");
  } else if (answers.time === "weekly") {
    strategy.push({ title: "Du temps pour analyser", text: "Profitez-en pour suivre les publications officielles (résultats, assemblées générales, dividendes) des sociétés que vous détenez." });
    courses.add("suivre-linformation-officielle");
  }
  if (answers.experience === "none" || answers.experience === "learning") courses.add("debuter-en-bourse");
  if (profile === "prudent") courses.add("comprendre-les-obligations");

  return { score, maxScore: MAX_SCORE, profile, priorities, strategy, courses: [...courses] };
}
