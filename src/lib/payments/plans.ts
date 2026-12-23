/** Libellés communs des formules (utilisables côté client et serveur). */

/** Offres payantes, du niveau le plus bas au plus élevé. */
export const PAID_PLAN_CODES = ["essentiel", "premium", "expert"] as const;
export type PaidPlanCode = (typeof PAID_PLAN_CODES)[number];

export function isPaidPlanCode(code: string): code is PaidPlanCode {
  return (PAID_PLAN_CODES as readonly string[]).includes(code);
}

/** Rang d'une offre (0 = gratuit), même règle qu'en base (plan_rank). */
export function planRank(code: string | null | undefined): number {
  return code === "essentiel" ? 1 : code === "premium" ? 2 : code === "expert" ? 3 : 0;
}

/** Suffixe de prix selon la périodicité : « / mois », « pour 12 mois » ou « paiement unique ». */
export function planPriceSuffix(billingPeriod: string, price: number): string | null {
  if (price <= 0) return null;
  if (billingPeriod === "mensuel") return "/ mois";
  if (billingPeriod === "annuel") return "pour 12 mois";
  return "paiement unique";
}

/** Libellé du bouton d'achat sur la boutique externe */
export function purchaseLabel(code: string): string {
  if (code === "essentiel") return "Acheter l'offre Essentiel";
  if (code === "premium") return "Acheter l'e-book";
  if (code === "expert") return "Réserver l'accompagnement";
  return "Acheter sur la boutique";
}

/** Comment l'accès est activé après un achat sur la boutique */
export const ACTIVATION_STEPS =
  "Après l'achat sur la boutique sécurisée Chariow, votre accès s'active tout seul si votre compte BRVM PILOT existe déjà avec la même adresse e-mail. Sinon, saisissez dans votre espace le numéro de commande reçu par e-mail : l'accès s'active dès que la boutique confirme l'achat. Chaque achat donne 12 mois d'accès, renouvelables.";
