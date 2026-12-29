/**
 * Leçons de l'Académie qui se prolongent par un exercice dans un portefeuille d'entraînement
 * (argent fictif, cours officiels, frais réels d'une SGI). Clé : « cours/leçon ».
 */
const PRACTICE: Record<string, string> = {
  "debuter-en-bourse/passer-son-premier-ordre": "Passez un premier ordre fictif : choisissez une société et une quantité, et lisez le détail des frais avant de confirmer.",
  "debuter-en-bourse/le-budget-de-linvestisseur": "Ouvrez un portefeuille fictif avec le montant que vous comptez vraiment investir, et voyez ce qu'il permet d'acheter frais compris.",
  "debuter-en-bourse/suivre-son-investissement": "Suivez un portefeuille fictif séance après séance : valeur totale, liquidités et résultat depuis le départ.",
  "debuter-en-bourse/les-erreurs-du-debutant": "Testez sans risque : multipliez les allers-retours dans un portefeuille fictif et regardez ce que coûtent les frais.",
  "comprendre-la-brvm/comment-se-forme-un-cours": "Passez un ordre fictif au cours de clôture officiel de la dernière séance et suivez comment ce cours évolue ensuite.",
  "comprendre-la-brvm/lire-une-cote-et-un-indice": "Achetez quelques actions fictives et comparez leur évolution à celle du BRVM Composite.",
  "comprendre-les-actions/pourquoi-le-cours-varie": "Achetez fictivement une action et observez ses variations dans les prochaines séances, sans risquer d'argent.",
  "comprendre-sgi-et-opcvm/les-frais": "Ouvrez deux portefeuilles d'entraînement avec deux SGI différentes : le même achat n'y coûte pas les mêmes frais.",
  "methode-romeo-pacome/lire-une-grille-de-frais": "Mettez la grille en pratique : chaque ordre fictif détaille le courtage, la taxe et les commissions BRVM et DC/BR.",
  "construire-un-portefeuille/diversifier-intelligemment": "Construisez un portefeuille fictif réparti sur plusieurs sociétés et secteurs, et regardez sa répartition.",
  "construire-un-portefeuille/taille-des-positions": "Répartissez un capital fictif entre plusieurs lignes et vérifiez la part de chacune dans la valeur totale.",
  "construire-un-portefeuille/reequilibrer": "Entraînez-vous à rééquilibrer : vendez une partie de la ligne qui pèse trop lourd et rachetez ailleurs, frais compris.",
  "construire-un-portefeuille/investissement-programme": "Simulez un plan programmé : achetez un petit montant fictif après chaque bulletin et suivez votre prix moyen.",
  "construire-un-portefeuille/mesurer-sa-performance": "Mesurez la performance d'un portefeuille fictif : résultat depuis le départ, frais payés et plus-values latentes.",
  "construire-un-portefeuille/journal-dinvestisseur": "Notez la raison de chaque ordre fictif dans votre journal, puis relisez-la quand le cours a bougé.",
  "gerer-les-risques/gerer-une-baisse": "Vivez une baisse sans risque : gardez un portefeuille fictif quelques semaines et observez vos réactions.",
};

export function practiceFor(courseSlug: string, lessonSlug: string): string | null {
  return PRACTICE[`${courseSlug}/${lessonSlug}`] ?? null;
}
