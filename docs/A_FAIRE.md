# BRVM PILOT — ce qui reste à faire

Liste tenue à jour au fil du travail. Dernière mise à jour : 16 décembre 2026.

## À faire par Roméo (services à souscrire ou informations à fournir)

| # | Quoi | Pourquoi | Où le régler |
|---|---|---|---|
| 1 | **Clé API Anthropic** | Faire fonctionner l'Assistant PILOT IA (aujourd'hui « non configuré ») | console.anthropic.com, puis Vercel : `ANTHROPIC_API_KEY` (type Secret) |
| 2 | **Nom de domaine** (ex. brvmpilot.com) | Adresse professionnelle du site, nécessaire aussi pour les e-mails | Vercel > Settings > Domains |
| 3 | **Service d'envoi d'e-mails** (Resend) | Confirmer les inscriptions, mot de passe oublié, messages aux abonnés | resend.com, puis Vercel : `RESEND_API_KEY`, `EMAIL_FROM` |
| 4 | **Mentions légales** : nom de l'éditeur, statut, adresse, e-mail de contact, directeur de publication | Obligatoire ; jamais inventé | Vercel : variables `LEGAL_*` (voir `.env.example`) |
| 5 | **Logo définitif** | Identité visuelle | Envoyer le fichier |
| 6 | **Accord de la BRVM** sur la réutilisation des données du Bulletin Officiel de la Cote | Sécurité juridique (les données sont publiques, citées avec leur source) | Courrier ou e-mail à la BRVM |
| 7 | **Accès aux documents** de `C:\Users\L'OPULENCE\Desktop\BRVM` | Compléter l'Académie avec vos propres contenus (le programme de base est rédigé) | Joindre les fichiers à la conversation, ou partager le dossier par Remote Control |
| 8 | **Essai sur téléphone** des notifications | Vérifier le « Bilan de la séance » du soir et la citation du matin (photo, image, page de la citation) | Profil et paramètres > « Activer sur cet appareil », puis « Envoyer un essai » |
| 9 | **Essai d'un vrai achat Chariow** (aucune vraie vente reçue au 15 décembre 2026) | Vérifier l'activation automatique de bout en bout | Créer un compte avec une autre adresse, acheter l'e-book avec cette adresse, vérifier le passage en Premium. Facultatif : message au support Chariow pour lever le blocage de l'API |
| 10 | **Google Search Console** (facultatif) | Faire connaître le site à Google plus vite (le plan du site est prêt) | search.google.com/search-console : ajouter l'adresse du site, la vérifier, puis Sitemaps > `sitemap.xml` |

## À faire par Claude (prochaines étapes)

1. **Après l'étape 3 de Roméo (e-mails)** : réactiver la confirmation d'inscription, puis rétablir
   l'activation automatique d'un achat à la création du compte pour les adresses confirmées.

## Fait récemment

- OPCVM (Marché > OPCVM) : les 135 FCP et SICAV publiés dans le BOC, classés par catégorie
  (actions, obligations, diversifiés, autres codes du BOC), filtres FCP / SICAV, périodicité et
  société de gestion ; fiche par fonds (valeur liquidative, historique, société de gestion agréée,
  actualités liées) ; nouveaux fonds et fonds sortis détectés automatiquement à chaque BOC.
- BOC : un écart d'arrondi de 1 FCFA par ligne dans les totaux des obligations (BOC du 9 décembre
  2026) ne bloque plus leur lecture.
- Obligations (Marché > Obligations) : liste de toutes les obligations cotées avec filtres, fiche par
  obligation (caractéristiques, coupons, amortissement, historique des séances, actualités liées),
  nouvelles cotations et premières cotations annoncées, mises à jour automatiquement avec chaque BOC
  et la page « Cours obligations » de brvm.org ; avis et communiqués rattachés automatiquement.
- BOC : lecture corrigée des montants renvoyés à la ligne dans le PDF (bulletin du 14 décembre 2026),
  délais adaptés à la lenteur de brvm.org, et envoi du PDF par l'administrateur quand l'import
  automatique n'a encore rien trouvé (Admin > Sources).
- Cours provisoires de la séance lus sur les pages « Journée de cotation » de brvm.org quand le BOC
  n'est pas encore publié, contrôlés puis remplacés automatiquement par le BOC.
- Visibilité sur Google : `robots.txt` et plan du site (`sitemap.xml`) pour les pages publiques et le lexique.
- Accessibilité : contrôle axe (WCAG 2.2 AA) sans aucun problème sur 62 pages, thèmes sombre et clair,
  ordinateur et téléphone ; contrôle ajouté aux tests automatiques.
- Vitesse : contenu affiché en moins de 2,5 s sur téléphone en 4G lente (graphiques et formulaire
  chargés après la page).
- Cours réels : import automatique du Bulletin Officiel de la Cote, toujours la version la plus récente
  (un bulletin corrigé par la BRVM remplace l'ancien), source et date affichées.
- Offres : Gratuit, Premium + e-book (5 000 FCFA), Accompagnement (30 000 FCFA), activation par la
  boutique Chariow (clés configurées dans Vercel le 12 décembre 2026).
- Actualités : collecte automatique toutes les heures (6 h à 21 h) des publications officielles de la
  BRVM et de l'AMF-UMOA, recherche, annuaire des sociétés cotées et des acteurs agréés.
- Outils : 5 simulateurs (profil, intérêts composés, dividendes, plus-value, obligations) et 4 outils
  sur les données officielles (fourchette ±7,5 %, largeur du marché, carte, classement).
- Académie : 13 parcours (dont « La méthode de Roméo Pacôme »), 99 leçons détaillées avec exemples fictifs, tableaux et encadrés, et une
  évaluation finale par parcours, en trois niveaux : Débutant (gratuit), Intermédiaire et Expert
  (Premium). L'assistant PILOT s'appuie sur ces leçons pour répondre.
- Ma sélection : sociétés et secteurs suivis par chaque membre, chiffres officiels de la dernière
  séance (cours, variations, PER, rendement), comparaison aux médianes du marché et remarques
  pédagogiques reliées aux leçons de l'Académie, sans conseil d'achat ou de vente.
- Acteurs agréés : fiche complète au clic (agrément, adresse et carte, téléphone, e-mail, site),
  notes en étoiles et avis des membres (relus dans Administration > Avis), classement alphabétique,
  par pays ou par note ; les SGO suivent les SGI.
- Sites internet des acteurs (15 décembre 2026) : 22 sites ajoutés (14 SGI, 8 SGO) quand l'AMF-UMOA
  n'en publie pas, chacun vérifié sur le site de la société ; la fiche l'indique.
- Administration > Acteurs agréés : l'administrateur corrige le site, l'e-mail, le téléphone ou
  l'adresse d'un acteur quand l'AMF-UMOA n'est pas à jour (prioritaire, jamais effacé). Les liens des
  sites sont contrôlés chaque lundi ; ceux en panne apparaissent dans « À traiter ».
- Clé YouTube Data API v3 configurée dans Vercel (14 décembre 2026) : recherche « BRVM » sur tout
  YouTube et historique complet des chaînes suivies.
- Vidéos BRVM : vos vidéos, puis « Pour bien débuter » (parcours d'initiation de L'École de la Bourse
  et de Richbourse, à suivre dans l'ordre), puis les vidéos des autres chaînes (dont Sika Finance TV),
  par date et par thème, lecture dans l'application, collecte toutes les heures (Administration > Vidéothèque).
