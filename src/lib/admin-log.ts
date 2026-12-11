/** Libellés lisibles des actions du journal d'audit (repli : mots du code, accents rétablis). */
const WORDS: Record<string, string> = {
  actualite: "actualité",
  cree: "créé",
  creee: "créée",
  lecon: "leçon",
  modifie: "modifié",
  modifiee: "modifiée",
  supprime: "supprimé",
  supprimee: "supprimée",
  synchronisee: "synchronisée",
  traite: "traité",
  valide: "validé",
  refuse: "refusé",
  refusee: "refusée",
  annule: "annulé",
  annulee: "annulée",
  ia: "IA",
  video: "vidéo",
  ajoutee: "ajoutée",
  affichee: "affichée",
  masquee: "masquée",
};

const ACTIONS: Record<string, string> = {
  modification_role: "Modification de rôle",
  suspension: "Suspension de compte",
  reactivation: "Réactivation de compte",
  diffusion_notification: "Diffusion de notification",
  alerte_dividende: "Alerte dividende",
  publication_statut: "Statut de publication modifié",
  mot_de_passe_temporaire: "Mot de passe temporaire attribué",
  abonnement_attribue: "Offre activée par un administrateur",
  abonnement_valide: "Demande d'activation validée",
  abonnement_refuse: "Demande d'activation refusée",
};

export function adminActionLabel(action: string): string {
  if (ACTIONS[action]) return ACTIONS[action];
  const text = action
    .split("_")
    .map((w) => WORDS[w] ?? w)
    .join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
