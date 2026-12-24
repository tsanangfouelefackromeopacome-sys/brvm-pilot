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
  avis_publie: "Avis sur un acteur publié",
  avis_rejete: "Avis sur un acteur rejeté",
  avis_en_attente: "Avis sur un acteur remis en relecture",
  avis_supprime: "Avis sur un acteur supprimé",
  acteur_corrige: "Coordonnées d'un acteur agréé corrigées",
  liens_acteurs_controles: "Liens des sites des acteurs contrôlés",
  videotheque_collecte: "Vidéothèque : recherche lancée",
  videotheque_chaine_ajoutee: "Vidéothèque : chaîne ajoutée",
  videotheque_chaine_activee: "Vidéothèque : chaîne reprise",
  videotheque_chaine_suspendue: "Vidéothèque : chaîne suspendue",
  videotheque_chaine_supprimee: "Vidéothèque : chaîne retirée",
  videotheque_video_ajoutee: "Vidéothèque : vidéo ajoutée",
  videotheque_video_masquee: "Vidéothèque : vidéo masquée",
  videotheque_video_affichee: "Vidéothèque : vidéo affichée",
  videotheque_parcours_ajoute: "Vidéothèque : parcours ajouté",
  videotheque_parcours_active: "Vidéothèque : parcours réaffiché",
  videotheque_parcours_suspendu: "Vidéothèque : parcours suspendu",
  videotheque_parcours_supprime: "Vidéothèque : parcours retiré",
  bilan_modifie: "Bilan du marché : texte corrigé",
  bilan_masque: "Bilan du marché masqué",
  bilan_affiche: "Bilan du marché affiché",
  bilan_regenere: "Bilan du marché régénéré",
  bilan_mois_prepare: "Bilan du mois préparé",
  bilan_notifie: "Bilan du mois envoyé aux membres",
};

export function adminActionLabel(action: string): string {
  if (ACTIONS[action]) return ACTIONS[action];
  const text = action
    .split("_")
    .map((w) => WORDS[w] ?? w)
    .join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
