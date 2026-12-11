import "server-only";
import { serverEnv } from "@/lib/env";

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  mobile_money: "Mobile Money",
  lien_externe: "Paiement en ligne (lien sécurisé)",
  manuel: "Manuel",
  agregateur: "Agrégateur de paiement",
};

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  en_attente: "En attente de vérification",
  reussi: "Vérifié",
  echoue: "Non vérifié",
  rembourse: "Remboursé",
  annule: "Annulé",
};

export const SUBSCRIPTION_STATUS_LABEL: Record<string, string> = {
  en_attente: "En attente de vérification",
  active: "Actif",
  expiree: "Expiré",
  annulee: "Annulé",
};

/**
 * Canaux de paiement ouverts. Aucun paiement n'est simulé : sans canal configuré,
 * l'interface indique simplement que le paiement n'est pas encore disponible.
 */
export function paymentChannels(plan: { purchase_url: string | null }) {
  const instructions = serverEnv().PAYMENT_INSTRUCTIONS?.trim() || null;
  return {
    externalUrl: plan.purchase_url,
    mobileMoneyInstructions: instructions,
    available: Boolean(plan.purchase_url || instructions),
  };
}
