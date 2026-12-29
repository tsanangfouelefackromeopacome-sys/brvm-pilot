/** Couleurs des courbes de comparaison, dans l'ordre de sélection (contrôlées pour rester distinctes, daltonisme compris). */
export const COMPARE_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--foreground)",
] as const;
/** Pointillés propres à chaque courbe, en plus de la couleur */
export const COMPARE_DASH = [undefined, "6 3", "2 3"] as const;
