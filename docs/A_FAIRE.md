# BRVM PILOT — ce qui reste à faire

Liste tenue à jour au fil du travail. Dernière mise à jour : 29 décembre 2026.

## À faire par Roméo (services à souscrire ou informations à fournir)

| # | Quoi | Pourquoi | Où le régler |
|---|---|---|---|
| 1 | **Clé API Anthropic** : fait le 23 décembre 2026 (crédit de 5 $). Surveiller la consommation dans la console | Assistant PILOT IA sur Claude Haiku 5.5 | platform.claude.com > Usage |
| 2 | **Nom de domaine** : fait le 23 décembre 2026 (www.brvmpilot.com, anciennes adresses redirigées). Adresses choisies : `noreply@brvmpilot.com` (expéditeur) et `contact@brvmpilot.com` (réponses et contact légal) | — | Les messages reçus sur contact@ arrivent dans Resend (Emails > Receiving) : mettre en place un transfert vers votre boîte habituelle si souhaité |
| 3 | **Service d'envoi d'e-mails** (Resend) : fait le 23 décembre 2026 (clé dans Vercel, SMTP de Supabase réglé, « Mot de passe oublié » par e-mail actif) | Mot de passe oublié, confirmation d'inscription, messages aux abonnés | Vercel : `RESEND_API_KEY` ; Supabase > Authentication > Emails > SMTP Settings : smtp.resend.com, port 465, utilisateur `resend`, mot de passe = la clé Resend, expéditeur `noreply@brvmpilot.com`, nom `BRVM PILOT` |
| 4 | **Mentions légales** : fait (éditeur, NIU, adresse, directeur de la publication ; e-mail public `contact@brvmpilot.com` depuis le 23 décembre 2026) | — | — |
| 5 | **Logo définitif** | Identité visuelle | Envoyer le fichier |
| 6 | **Accord de la BRVM** sur la réutilisation des données du Bulletin Officiel de la Cote | Sécurité juridique (les données sont publiques, citées avec leur source) | Courrier ou e-mail à la BRVM |
| 7 | **Accès aux documents** de `C:\Users\L'OPULENCE\Desktop\BRVM` | Compléter l'Académie avec vos propres contenus (le programme de base est rédigé) | Joindre les fichiers à la conversation, ou partager le dossier par Remote Control |
| 8 | **Essai sur téléphone** des notifications | Vérifier le « Bilan de la séance » du soir et la citation du matin (photo, image, page de la citation) | Profil et paramètres > « Activer sur cet appareil », puis « Envoyer un essai » |
| 9 | **Chariow : faire un vrai achat d'essai** (Pulse vérifié le 23 décembre 2026 : bonne adresse, événement « Vente réussie », les 3 produits cochés — « MON ABONNEMENT - BRVM PILOT » = Essentiel `prd_84ej17`, « La BRVM pour les NULS » = Premium `prd_zdl29x`, « TON PARCOURS COMMENCE ICI ! » = Accompagnement `prd_m9s4lf` ; 4 pulses test bien reçus) | Confirmer l'activation automatique de bout en bout | Acheter l'Essentiel avec l'adresse d'un compte BRVM PILOT déjà créé ; vérifier « Accès activé » dans Administration > Paiements |
| 14 | **Message au support Chariow** : le 23 décembre 2026, « Récupérer les ventes de la boutique » a confirmé que le pare-feu de Chariow (Cloudflare) bloque les serveurs de BRVM PILOT (« Sorry, you have been blocked », erreur 403) | Sans levée du blocage : pas de vérification automatique des numéros de commande ni de récupération des ventes manquées (les notifications Pulse, elles, fonctionnent) | Support Chariow (message prêt dans la conversation) ; puis recliquer sur « Récupérer les ventes de la boutique » |
| 10 | **Google Search Console** : code reçu le 24 décembre 2026, balise HTML posée sur le site (Vercel : `GOOGLE_SITE_VERIFICATION`). Reste à cliquer sur « Valider », puis à envoyer le plan du site. Si la propriété est de type « Domaine », ajouter aussi l'enregistrement TXT `google-site-verification=…` dans Vercel > Domains > brvmpilot.com (Claude n'a pas le droit de modifier le DNS) | Faire connaître le site aux moteurs plus vite | search.google.com/search-console : « Valider », puis Sitemaps > `sitemap.xml`. Bing Webmaster Tools : importer depuis Search Console |
| 13 | **Produit Chariow « Essentiel » à 1 500 FCFA** : fait le 23 décembre 2026 (`prd_84ej17`, description corrigée, offre active) | — | Administration > Paiements pour changer le prix ou le lien |
| 11 | **Hébergement payant** avant l'ouverture des ventes | L'offre gratuite de Vercel (Hobby) est réservée à un usage non commercial ; Supabase Pro ajoute aussi ses propres sauvegardes quotidiennes (en plus de celles de GitHub, ligne 15) | Vercel > Settings > Billing (Pro) ; Supabase > Billing (Pro), recommandé |
| 12 | **Avis juridique** sur l'offre « Accompagnement » | Vérifier qu'elle reste de la formation et ne relève pas du conseil en investissement agréé par l'AMF-UMOA | Juriste ou AMF-UMOA |
| 15 | **Sauvegarde automatique de la base** : fait le 24 décembre 2026 (secrets ajoutés, première sauvegarde chiffrée réussie à 3 h 36 UTC, 380 Ko). Chaque nuit à 3 h 17, conservée 60 jours | Garder la phrase secrète sur papier ; télécharger une sauvegarde par mois sur une clé USB | GitHub > Actions > « Sauvegarde de la base » > dernière exécution > Artifacts. Date de la dernière sauvegarde : page Administration. Pas à pas : `docs/SAUVEGARDES.md` |
| 16 | **Refus des mots de passe divulgués** (contrôle HaveIBeenPwned de Supabase), signalé par le contrôle de sécurité de Supabase | Empêche un membre de choisir un mot de passe déjà paru dans une fuite de données | Supabase > Authentication > Sign In / Providers > Email > « Prevent use of leaked passwords » (option de l'offre Supabase Pro, à activer avec le point 11) |

## À faire par Claude (prochaines étapes)

1. **Après l'étape 5** : intégrer le logo.
2. **Grilles tarifaires des SGI** : 36 SGI sur 40 ont leur grille. Manquent Everest Finance, Oragroup
   Securities, United Capital for Africa et Global Capital : les ajouter dès que leur décision est publiée
   (la veille du lundi et du jeudi les repère) ou qu'un document de la SGI est transmis.

Décision de Roméo (23 décembre 2026) : l'inscription reste **sans confirmation par e-mail**, même si
les e-mails fonctionnent. Le « Mot de passe oublié » par e-mail reste actif.

## Application mobile (App Store et Play Store) — plan

Point de départ : le site est déjà une application web installable (manifeste, icônes, notifications).
Il s'installe aujourd'hui depuis le navigateur avec le bouton « Installer l'application » (accueil,
menu du site, connexion et inscription, barre supérieure de l'application) : installation directe sur
PC et Android (Chrome, Edge, Samsung Internet), avec une courte attente lors d'une première visite
(le navigateur exige environ 30 secondes sur le site) puis « Installer maintenant » ; le guide par le
menu du navigateur reste une autre méthode, repliée. Depuis WhatsApp, Facebook ou TikTok sur Android :
bouton « Ouvrir dans Chrome ». iPhone et iPad : Apple n'autorise aucune installation automatique depuis
un site, guide Partager > « Sur l'écran d'accueil » (une vraie installation en un geste sur iPhone
demande l'application App Store ci-dessous). Le bouton disparaît dans l'application installée.

| Étape | Contenu | À faire par Roméo | À faire par Claude |
|---|---|---|---|
| 1. Android (Play Store) | Application Android qui ouvre BRVM PILOT en plein écran (Trusted Web Activity) | Nom de domaine définitif ; compte Google Play Console (25 USD, une fois) ; 12 testeurs pendant 14 jours si compte personnel récent | Fichier de liaison du domaine, application signée, fiche du store (textes, captures), formulaires « sécurité des données » et « fonctionnalités financières » |
| 2. iPhone (App Store) | Application iPhone (Capacitor) avec de vraies fonctions natives : notifications, partage | Compte Apple Developer (99 USD par an) ; un Mac ou un service de compilation en ligne | Projet iPhone, notifications natives, fiche App Store, réponses aux questions de vérification d'Apple |
| Les deux | Choix du compte : personnel (votre nom affiché) ou entreprise (société immatriculée + numéro D-U-N-S gratuit) | Décider ; demander le D-U-N-S si entreprise | — |

Points d'attention :
- Ventes : dans les applications des stores, un achat numérique (Premium, e-book) doit passer par
  le paiement d'Apple ou de Google (commission de 15 % pour les petits éditeurs). Conseil : pas
  d'achat dans les applications au départ ; l'achat reste sur le site, le membre se connecte avec
  son compte déjà Premium. À revérifier au moment du dépôt (règles changeantes).
- Apple refuse les applications qui ne sont qu'un site web « emballé » : il faut des fonctions
  natives (notifications, partage) et présenter clairement l'application comme éducative.
- Suppression du compte depuis l'application : déjà disponible (Profil), exigée par les deux stores.

## Fait récemment

- **29 décembre 2026** : fiche action (graphique en courbe ou en chandeliers ouverture/clôture par jour,
  semaine, mois ou trimestre, volumes selon la variation de la séance ; moyennes mobiles, Bollinger, RSI,
  MACD ; fourchette de la séance suivante ; cours pour un rendement visé ; sentiment des investisseurs ;
  comptes annuels avec évolution, marge, rentabilité des fonds propres et lien vers le document) ;
  outils « Comparer des actions » et « Si j'avais investi… » ; bilan de séance : « Hors de l'ordinaire »
  et résumé rédigé par l'IA avec contrôle des chiffres ; dividendes : ajout à l'agenda (.ics) et
  rendement net par secteur ; portefeuille : espèces (solde de départ, dépôts, retraits, frais) ;
  rapports des sociétés collectés sur brvm.org et comptes proposés par l'IA, validés par
  l'administrateur (deux premiers comptes publiés : Erium CI et Bank of Africa Bénin, exercice 2025) ;
  page d'accueil : 12 fonctions présentées.

- **26 décembre 2026** : installation directe au clic sur Android et PC (invite du navigateur,
  `navigator.install` des navigateurs récents, attente puis « Installer maintenant »), guide replié en
  « Autre méthode » ; manifeste : `id` ajouté (identique à l'identifiant implicite, sans effet sur les
  installations existantes).
- **26 décembre 2026** : bouton « Installer l'application » sur PC et téléphone (`src/components/pwa/`,
  guides par appareil dans `src/lib/pwa/install.ts`), placé sur l'accueil, dans le menu du site, sous
  les formulaires de connexion et d'inscription, et dans la barre supérieure de l'application. Consignes
  de l'IA des messages de contact affinées : réponses courtes aux remerciements, pas de présentation des
  offres sans question, abonnement et adresses cités seulement quand la demande les concerne.

- **26 décembre 2026** : réponses aux messages de contact directement dans Administration > Messages
  (le bouton « Répondre » ouvrait seulement la messagerie de l'appareil : rien sur un PC sans logiciel
  de messagerie). Envoi par le serveur depuis `support@brvmpilot.com` (Vercel : `EMAIL_SUPPORT_FROM`),
  réponses du destinataire vers `contact@brvmpilot.com`. Modèle d'e-mail institutionnel : logo,
  signature « Service client — L'équipe BRVM PILOT » modifiable, aperçu avant envoi, historique des
  réponses (migration `20270101000700`). Ensuite : réseaux dans la signature (chaîne et groupe WhatsApp,
  TikTok, YouTube, Facebook) et suggestion de réponse rédigée par l'assistant IA pour chaque message,
  déjà présente dans le formulaire au clic sur « Répondre » (à relire, modifier si besoin, puis envoyer).
  Puis deux adresses aux rôles distincts : `support@brvmpilot.com` (assistance : connexion, abonnements,
  paiements, fonctionnalités, réclamations) et `contact@brvmpilot.com` (renseignements, partenariats,
  demandes institutionnelles). Objets du formulaire regroupés, deux nouveaux objets (réclamation, demande
  institutionnelle ; migration `20270101000800`), alerte et réponse depuis la bonne adresse.
- **23 décembre 2026 (nuit, fin)** : grilles tarifaires de 36 SGI sur 40 (migration `20270101000400`).
  26 transcrites des décisions d'homologation de l'AMF-UMOA (ou du CREPMF) publiées sur brvm.org, 9 du relevé
  Rich Bourse transmis par Roméo (avec l'accord de Rich Bourse), plus EIC (grille Ecobank, complétée).
  Chaque grille garde son détail ligne par ligne, sa source et la mention « taux maximum » ou « hors taxes ».
  Dès qu'on saisit sa SGI dans une opération, sa grille s'affiche (courtage, cession sur dossier, garde
  des titres, tenue de compte) avec un lien vers la grille complète. Quand la grille ne donne qu'un plafond,
  le taux réellement payé lors de vos opérations passe avant. Nouvel outil « Frais des SGI »
  (`/outils/frais-sgi`, comparateur et fiche détaillée de chaque SGI). La fiche de chaque SGI (Acteurs agréés)
  montre ses frais et le dépôt minimum pour ouvrir un compte. Coordonnées corrigées d'après le fichier de
  Roméo : 9 sites, 27 e-mails, 28 téléphones, 13 adresses. Veille automatique le lundi et le jeudi
  (`/api/cron/grilles-sgi`) : nouvelle décision sur brvm.org, lecture du PDF par l'IA, grille appliquée
  quand tout concorde, sinon proposée dans Administration > Acteurs agréés (Appliquer / Ignorer).
  Reconnaissance des noms de SGI améliorée (« NSIA Capital », « CGF », « OAM », « GEK », « UCA »…).

- **23 décembre 2026 (nuit, suite)** : portefeuille ajusté aux fractionnements d'actions. Les opérations
  saisies avant un fractionnement sont converties en actions d'aujourd'hui au calcul (quantité × parité,
  prix ÷ parité, montant payé inchangé ; saisies jamais modifiées) : positions, prix moyen, plus-values,
  graphique d'évolution, fiche société, tableau de bord et contexte de l'assistant IA. Une vente de
  280 Sonatel après le 26/10/2026 est acceptée pour 28 achetées avant. Repère « f » et note sous le tableau
  des positions. Alertes « nouvelle publication » : détenteurs comptés après fractionnement. Vérification en
  production de la lecture des avis de dividendes par l'IA : avis lus à chaque passage, taux d'IRVM
  (12 %) et brut/net renseignés, les plus récents d'abord.
- **23 décembre 2026 (nuit)** : frais de courtage calculés automatiquement et import de relevé par l'IA.
  Dans « Ajouter une transaction », la SGI (liste officielle AMF-UMOA, sigle accepté : « FGI », « EIC »…)
  et le tarif servent à pré-remplir les frais, toujours modifiables : 1) votre tarif enregistré (saisi ou lu
  par l'IA sur votre fiche de tarification ou un avis d'opéré, ex. 447,13 FCFA ÷ 44 713 FCFA = 1 %) ;
  2) la grille officielle de la SGI (renseignée par l'administrateur dans Administration > Acteurs agréés,
  source obligatoire ; EIC chargée : courtage 1 % + BRVM 0,2 % + DC/BR 0,1 %, source : grille publiée par
  Ecobank) ; 3) le taux déduit de vos opérations déjà saisies chez cette SGI. Un montant modifié à la main
  n'est jamais écrasé. Nouvelle page « Importer un relevé » (Portefeuille) : photo ou capture, PDF, Excel ou
  CSV (4 Mo, fichier non conservé, 5 lectures par jour) ; l'IA lit le relevé de portefeuille (position =
  achat au prix de revient à la date du relevé), l'historique ou l'avis d'opéré ; chaque ligne est vérifiée
  et corrigée avant l'ajout (société reconnue, doublons et titres déjà saisis décochés, points à vérifier
  signalés, frais absents calculés selon votre tarif). Le cours du jour n'est jamais utilisé comme prix.
- **23 décembre 2026 (soirée)** : onglet Dividendes alimenté par la BRVM. Lecture automatique 12 fois par jour
  de la page « Paiement de dividendes » de brvm.org (exercice, détachement, paiement, montant, avis officiel),
  historique 2015-2025 chargé (322 dividendes, 44 sociétés reconnues). Les avis officiels (PDF scannés) sont lus
  par l'IA, les plus récents d'abord, pour préciser brut, net et taux d'IRVM (ex. : Société Générale CI
  2 606 FCFA = brut, IRVM 12 %, alors que le tableau de brvm.org l'affiche comme « net »). Sur vos titres :
  montant que vous toucherez (net et brut) selon le nombre d'actions, compte à rebours avant détachement,
  rappel du dernier dividende pour les titres sans annonce. Nouveau tableau « Historique par société »
  (4 exercices, rendement, évolution, tri), fiche société et tableau de bord en net/brut, alertes
  « dividende annoncé » avec le montant calculé pour chaque détenteur, bouton « Lire les dividendes
  maintenant » dans Administration > Sources. Fractionnements d'actions (page « Fractionnement » de brvm.org,
  36 opérations depuis 2016, relue chaque jour) : un dividende versé avant un fractionnement est ramené à
  l'action actuelle pour le rendement (Sonatel, 10 pour 1 le 26/10/2026 : 1 740 FCFA = 174 FCFA par action
  actuelle, rendement 4,4 % et non 43 %), et les actions saisies avant l'opération sont converties pour le
  calcul des dividendes (28 Sonatel achetées en 2025 = 280 actions aujourd'hui).

- **23 décembre 2026 (matin)** : vidéothèque — YouTube répondait « erreur 503 » sur les flux RSS de toutes les
  chaînes (panne de son côté, constatée aussi hors de Vercel). Quand un flux ne répond pas, les 15 dernières
  vidéos de la chaîne sont maintenant lues avec la clé YouTube (2 unités de quota par chaîne et par heure) ;
  l'ajout d'un parcours passe aussi par la clé. Message d'erreur plus clair quand il n'y a pas de clé.
  Puis correction de « invalid input syntax for type json » sur la chaîne du fondateur : en raccourcissant un
  texte écrit en lettres stylisées (𝐁𝐑𝐕𝐌) ou avec des émojis, un caractère était coupé en deux et la base
  refusait tout l'envoi. Les textes sont maintenant coupés entre deux caractères (vidéos, actualités, boutique).
- **23 décembre 2026 (nuit)** : entrée « Offres et abonnement » dans le menu (groupe Compte), nouvelle page
  `/abonnement` avec les formules détaillées comme sur la page Tarifs (formule en cours signalée, offres
  incluses, achat, activation) ; l'ancienne adresse `/profil/abonnement` y mène ; guide PDF mis à jour.

- **23 décembre 2026 (soir)** : rattrapage des ventes Chariow non notifiées (chaque matin et bouton
  « Récupérer les ventes de la boutique » dans Administration > Paiements), journal de la boutique plus
  lisible.

- **23 décembre 2026 (fin)** : clés Anthropic et Resend ajoutées, SMTP de Supabase réglé ; « Mot de passe
  oublié » envoie désormais l'e-mail (inscription toujours immédiate, sans confirmation) ; offre Essentiel
  activée.
- **23 décembre 2026 (suite)** : offre Essentiel installée dans la base de production et reliée au
  produit Chariow `prd_84ej17` (désactivée en attendant la clé Anthropic) ; adresse du site mise à jour
  dans Supabase (liens des e-mails vers www.brvmpilot.com) ; e-mails envoyés depuis
  `noreply@brvmpilot.com`, réponses vers `contact@brvmpilot.com`, e-mail public des mentions légales.
- 23 décembre 2026 : offre Essentiel à 1 500 FCFA (assistant IA + Vidéos BRVM, désactivée jusqu'à la création du produit Chariow), domaine www.brvmpilot.com avec redirection des anciennes adresses, bouton Retour sur chaque page, assistant sur Claude Haiku 5.5, pages plus rapides, référencement (adresses canoniques, données structurées, page Lexique publique), guide d'utilisation PDF, textes des offres Chariow.

- Mentions légales et confidentialité complétées (20 décembre 2026) d'après l'attestation
  d'immatriculation fiscale : éditeur, NIU, adresse (Akwa, Douala, Cameroun), directeur de la publication.
- Jeton Vercel remplacé et vérifié (20 décembre 2026) : lecture des réglages et des mises en ligne de
  nouveau possible. Elle confirme que la clé Anthropic et le service d'e-mails ne sont pas encore réglés.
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
