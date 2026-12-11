/**
 * Badges de l'Académie — calculés à partir de la progression réelle
 * (leçons terminées, cours complétés, quiz réussis). Aucun badge n'est stocké
 * ni attribué arbitrairement.
 */
export interface BadgeInput {
  lessonsCompleted: number;
  coursesCompleted: number;
  quizzesPassed: number;
  perfectQuizzes: number;
}

export interface Badge {
  code: string;
  label: string;
  description: string;
  earned: boolean;
  /** Progression vers le badge (0-100) */
  progress: number;
}

const pct = (value: number, target: number) => Math.min(100, Math.round((value / target) * 100));

export function computeBadges(i: BadgeInput): Badge[] {
  const defs = [
    { code: "premier_pas", label: "Premier pas", description: "Terminer une première leçon", value: i.lessonsCompleted, target: 1 },
    { code: "apprenti", label: "Apprenti investisseur", description: "Terminer 5 leçons", value: i.lessonsCompleted, target: 5 },
    { code: "assidu", label: "Esprit assidu", description: "Terminer 15 leçons", value: i.lessonsCompleted, target: 15 },
    { code: "premier_cours", label: "Premier cours terminé", description: "Terminer toutes les leçons d'un cours", value: i.coursesCompleted, target: 1 },
    { code: "quiz_reussi", label: "Quiz réussi", description: "Réussir un quiz de l'Académie", value: i.quizzesPassed, target: 1 },
    { code: "sans_faute", label: "Sans faute", description: "Obtenir 100 % à un quiz", value: i.perfectQuizzes, target: 1 },
    { code: "pilote", label: "Pilote confirmé", description: "Terminer 3 cours et réussir 3 quiz", value: Math.min(i.coursesCompleted, i.quizzesPassed), target: 3 },
  ];
  return defs.map((d) => ({ code: d.code, label: d.label, description: d.description, earned: d.value >= d.target, progress: pct(d.value, d.target) }));
}
