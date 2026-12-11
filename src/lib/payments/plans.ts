/** Libellés communs des formules (utilisables côté client et serveur). */

/** Suffixe de prix selon la périodicité : « / mois », « / an » ou « paiement unique ». */
export function planPriceSuffix(billingPeriod: string, price: number): string | null {
  if (price <= 0) return null;
  if (billingPeriod === "mensuel") return "/ mois";
  if (billingPeriod === "annuel") return "/ an";
  return "paiement unique";
}

/** Libellé du bouton d'achat sur la boutique externe */
export function purchaseLabel(code: string): string {
  if (code === "premium") return "Acheter l'e-book";
  if (code === "expert") return "Réserver l'accompagnement";
  return "Acheter sur la boutique";
}

/** Comment l'accès est activé après un achat sur la boutique */
export const ACTIVATION_STEPS =
  "Après l'achat sur la boutique sécurisée Chariow, saisissez dans votre espace le code ou le numéro de commande reçu par e-mail, ou contactez le fondateur : l'équipe vérifie l'achat puis active votre accès.";
