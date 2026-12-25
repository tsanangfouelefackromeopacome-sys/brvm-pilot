# Décisions d'architecture et règles éditoriales

Chaque entrée indique le choix, sa raison et ce qu'il faudrait pour le revoir.

## Application

**Next.js App Router, rendu dynamique, Server Actions.** Presque toutes les pages dépendent de
l'utilisateur connecté (cookies Supabase), et la CSP à nonce impose un rendu par requête : toutes les
routes sont donc dynamiques. Cache Components (PPR) n'est pas activé, car cela simplifie le modèle et
évite de mettre en cache une donnée privée par erreur. Les mutations passent par des Server Actions
qui valident leurs entrées avec Zod et renvoient un `ActionResult` (`ok`, `error`, `fieldErrors`).
*À revoir* si les pages publiques (accueil, tarifs, lexique) doivent être servies depuis un CDN :
il faudrait les sortir de la CSP à nonce (empreintes de scripts) et activer le cache pour elles.

**React Compiler activé.** Les formulaires utilisent `useWatch` plutôt que `form.watch`, qui n'est pas
compatible avec le compilateur.

**Proxy (`src/proxy.ts`).** Il rafraîchit la session Supabase, applique des redirections
« optimistes » (pages privées vers `/connexion`) et pose la CSP. Il ne fait aucune autorisation
définitive : celle-ci est refaite côté serveur et en base.

## Données et Supabase

**RLS d'abord.** L'isolement des données repose sur les politiques PostgreSQL, testées contre une vraie
base (`tests/db`). Les opérations d'administration en plusieurs étapes (rôle, suspension, validation
d'un abonnement, diffusion, alerte dividende) sont des fonctions SQL `security definer`. Elles sont
atomiques, vérifient elles-mêmes le rôle et écrivent le journal d'audit dans la même transaction.

**Migrations SQL versionnées, types générés.** `supabase/migrations` fait référence ;
`database.types.ts` est régénéré (`npm run db:types`) et n'est jamais modifié à la main.

**Seeds séparés par usage.** Contenus éditoriaux et référentiel (01 à 04) d'un côté, comptes de
démonstration à mots de passe publics (05, local uniquement) de l'autre, pour qu'une erreur de
manipulation en production ne crée pas de compte connu.

## Honnêteté des données

**Mode démonstration explicite.** Les cours, indices et dividendes du seed sont fictifs, générés de
façon déterministe, marqués `is_demo` ou `source_type = 'demo'`, et signalés par un badge et un
bandeau. Les alertes de dividendes qui en dérivent le précisent (« données de démonstration »).
Aucune source n'est interrogée sans accord : pas de scraping, pas de fausse API.

**Adaptateurs de données.** `MarketDataProvider` isole la source de cours. L'adaptateur licencié attend
un contrat normalisé validé par Zod, et seule la fonction de correspondance change d'un fournisseur à
l'autre. L'état de chaque source (OK, erreur, non configurée, dernière synchronisation) est visible
dans l'administration.

**Calculs de portefeuille.** Méthode du prix moyen pondéré (PMP), frais d'achat inclus dans le coût de
revient, frais de vente déduits du produit (`src/lib/finance/portfolio.ts`, testé). Les plus-values
réalisées et latentes sont toujours distinguées. Une vente supérieure à la quantité détenue à sa date
est refusée. Les valorisations sur cours fictifs sont signalées comme telles.

**Onglet Outils** (`src/lib/tools`, testé). Neuf outils seulement, ceux dont le résultat peut être
exact : cinq simulateurs (profil d'investisseur, intérêts composés, vivre de ses dividendes,
plus ou moins-value, échéancier d'obligation) calculés dans le navigateur sans rien enregistrer, et
quatre outils de marché construits uniquement sur le Bulletin Officiel de la Cote (fourchette ±7,5 %,
largeur du marché, carte des variations, classement). Conventions affichées dans chaque outil : taux
mensuel équivalent (1 + r)^(1/12) − 1, versements en fin de mois, intérêts obligataires = encours ×
taux ÷ périodicité. Fourchette : ±7,5 % du dernier cours de clôture, arrondie vers l'intérieur au pas de
5 FCFA (au-dessus de 1 000 FCFA) ou 1 FCFA (sous 100 FCFA), règle vérifiée sur toutes les séances
importées ; entre 100 et 1 000 FCFA, le pas n'étant pas vérifié, les bornes exactes sont affichées.
Écartés tant que les données manquent : backtests, rendement de la BRVM sur longue période, indice avec
dividendes réinvestis par année, historique ajusté, calendrier des coupons, corrélations matières
premières. La carte du marché montre des cases de même taille (capitalisation par société non importée).

**Paiements.** Sans prestataire intégré, aucun paiement ne peut être confirmé automatiquement : le
parcours est une demande suivie d'une vérification humaine, journalisée. Une contrainte en base
interdit un paiement « réussi » sans confirmation. *À revoir* avec un agrégateur offrant des webhooks
signés (voir INTEGRATIONS.md).

## Contenus

- Aucune citation n'est attribuée à une personnalité sans source vérifiée : les citations du seed sont
  des contenus originaux de BRVM PILOT.
- Les « Conseils de Roméo Pacôme Tsanang » sont livrés en brouillon et doivent être validés par l'intéressé.
- Les suggestions générées par l'IA sont créées en brouillon et ne peuvent être publiées qu'après une
  validation humaine explicite (case à cocher, vérifiée côté serveur).
- Les articles RSS sont importés en brouillon, sans republier le texte : titre, lien, court extrait,
  puis résumé original rédigé par l'administrateur. Chaque source documente son autorisation.
- Publications officielles (brvm.org, amf-umoa.org) : collectées et publiées automatiquement, car ce
  sont des communications officielles destinées au public. Seuls le titre, la date, la société et le
  lien vers le document sont repris ; le résumé est rédigé par BRVM PILOT, ou bien il s'agit du court
  résumé publié par l'institution, affiché comme un extrait cité. Les actualités d'exemple ont été
  supprimées.
- Un témoignage ne s'affiche que s'il est marqué comme autorisé (`autorise: true`) ; les preuves
  sociales sont anonymisées, et aucun avis rédigé par l'éditeur lui-même n'est présenté comme un avis
  client.
- Positionnement affiché partout : plateforme éducative, ni SGI, ni bourse, ni conseiller agréé.
- Académie : le programme (13 parcours, 99 leçons, 122 questions d'évaluation finale) est écrit en
  texte dans `content/academie/*.md`, relu comme du code, puis transformé en migration SQL idempotente
  (`npx tsx scripts/academie-sql.mts supabase/migrations/…sql`). Les leçons existantes gardent leur
  adresse et leur identifiant (la progression des membres est conservée) ; le réglage de publication
  décidé par l'administrateur n'est jamais écrasé. Les exemples chiffrés portent sur
  des sociétés **fictives** et sont signalés comme tels ; aucune leçon ne recommande d'acheter ou de
  vendre un titre. Les faits réglementaires incertains (frais, taux d'impôt, horaires) renvoient aux
  sources officielles plutôt que d'avancer un chiffre.
- Parcours 13 « La méthode de Roméo Pacôme » : rédigé à partir des documents du fondateur (livre,
  formation, guide), **reformulés** et non recopiés, puisque le livre est vendu comme e-book Premium.
  Les faits datés ont été vérifiés : règlement-livraison en J+2 depuis le 4 décembre 2025, horaires de
  cotation publiés par la BRVM (UTC). Les idées d'autres auteurs (Graham, Lynch, Buffett, Kiyosaki) sont
  résumées sans citation mot pour mot. À la demande de Roméo, le parcours est au niveau
  Intermédiaire, donc réservé au Premium.
- Académie en trois niveaux (demande de Roméo, 15 décembre 2026) : **Débutant** (gratuit),
  **Intermédiaire** et **Expert** (réservés au Premium). Le caractère Premium découle du niveau et
  n'est plus réglé à part : un déclencheur et une contrainte en base l'imposent (migration
  `20261226000100`), quel que soit l'écran qui modifie le parcours. Le verrouillage des leçons et des
  quiz reste celui de la RLS (`has_premium_access()`). Classement retenu, dans l'ordre d'apprentissage :
  Débutant : BRVM, débuter, actions, dividendes, SGI et OPCVM, obligations ; Intermédiaire : méthode
  de Roméo Pacôme, psychologie, risques, information officielle ; Expert : états financiers, analyse
  d'entreprise, portefeuille (ajustement demandé par Roméo, migration `20261226000200`). Pour changer un parcours de niveau : Administration >
  Académie > modifier le cours > Niveau, et `level:` dans `content/academie/*.md`. La page d'accueil
  publique reprend ce classement depuis `ACADEMY_CATEGORIES` (un test vérifie qu'il correspond aux
  fichiers du programme).
- Assistant PILOT et Académie : pour chaque question, l'assistant cherche les leçons en lien (recherche
  plein texte `lessons.search`, sans accents) et reçoit un extrait des trois plus pertinentes. Les règles
  d'accès s'appliquent : un membre gratuit ne reçoit pas d'extrait des parcours Premium.

## Assistant IA

- Abstraction `AiProvider` (`src/lib/ai`). Depuis décembre 2026, l'implémentation Anthropic utilise
  **`claude-haiku-5-5`** (choix du fondateur : le modèle le moins coûteux, environ 1 FCFA par question),
  la réflexion adaptative et un effort `low` pour l'assistant et la citation du jour (réponses rapides),
  `medium` pour les propositions éditoriales de l'admin. Claude Haiku 5.5 n'a pas de repli côté
  serveur : le paramètre `fallbacks` n'est envoyé qu'aux modèles qui l'acceptent (Opus 5.x, Sonnet
  5.5/5.6, Fable, Mythos) ; un refus affiche un message neutre à l'utilisateur.
- Le prompt système interdit de recommander l'achat ou la vente, d'inventer un cours ou un chiffre, et
  impose de renvoyer vers les sources officielles. Les quotas journaliers sont comptés en base.
- Le contexte de portefeuille n'est envoyé qu'avec le consentement de l'utilisateur, sous forme de
  positions agrégées.
- Sociétés citées dans une question (symbole en majuscules ou nom complet) : l'assistant reçoit leurs
  chiffres publics de la dernière séance (BOC), datés, avec la consigne de ne rien recommander. Le
  bouton « Demander à PILOT » de Ma sélection pré-remplit une question que le membre relit et envoie
  lui-même ; rien n'est envoyé à son insu.

## Ma sélection

- Sociétés suivies = liste existante « Mes favoris » (étoile) ; secteurs suivis = table
  `watched_sectors` (RLS : propriétaire seul ; ajout limité aux secteurs présents dans la cote).
- Les remarques sont calculées par des règles fixes et testées (`src/lib/market/selection.ts`) :
  concentration par secteur ou par pays, PER et rendement comparés aux **médianes** de la cote (moins
  sensibles aux valeurs extrêmes que la moyenne), fortes variations depuis janvier, suspensions,
  niveau déclaré. Chacune explique ce que le chiffre peut signifier et renvoie à une leçon gratuite ;
  aucune ne recommande d'acheter ou de vendre. Les moyennes affichées sont des moyennes simples,
  présentées comme telles (ce n'est pas la performance d'un portefeuille).

## Acteurs agréés : fiche, avis et classement

- Les coordonnées viennent de l'annuaire officiel de l'AMF-UMOA (nom, type, pays, forme juridique,
  référence et date d'agrément, siège, boîte postale, téléphone, e-mail, site). Les champs
  `dirigeants`, `detenteurs` et `codeSecret` ne sont jamais lus ni enregistrés.
- L'e-mail n'est gardé que s'il est institutionnel : les messageries gratuites (gmail, yahoo,
  hotmail…) et les adresses au nom d'une personne sont écartées (`publicEmail`, testé). Le site est
  normalisé en `https://domaine/chemin` et rejeté s'il est mal formé (`publicWebsite`, testé).
- Sites vérifiés (15 décembre 2026) : quand l'AMF-UMOA ne publie pas de site, la fiche peut afficher
  un site vérifié par l'équipe (colonne `website_verified`, avec sa date `website_verified_on`). Chaque
  adresse a été ouverte et lue : le site répond et se présente bien comme celui de la société. Les
  listes de Richbourse (SGI en PDF fourni par le fondateur, SGO lue une fois, page autorisée par son
  robots.txt) n'ont servi que de pistes : seule l'adresse du site est reprise. Écartés : site en panne
  ou introuvable, page « en construction », certificat de sécurité refusé. Pas de lecture automatique
  de Richbourse ni de Sika Finance : leurs contenus sont protégés.
- Corrections par l'administrateur (Administration > Acteurs agréés) : site, e-mail, téléphone et
  adresse. La correction passe AVANT la valeur de l'AMF-UMOA (annuaire parfois en retard : NSIA
  Capital y figure encore sous biao.ci) et la lecture quotidienne ne la touche jamais (colonnes
  `*_override`, `website_verified`, `website_hidden`). Champ vide = valeur officielle. Le nom, le type
  et l'agrément ne sont pas modifiables. En base : droit de mise à jour limité à ces colonnes et RLS
  réservée aux administrateurs ; un déclencheur date la correction, note son auteur et remet à zéro
  le contrôle du lien quand l'adresse affichée change. Chaque correction est inscrite au journal.
  La fiche publique indique ce qui a été mis à jour par l'équipe.
- Contrôle des liens : chaque lundi (03 h 23 UTC, second passage 04 h 23 pour les sites restants),
  la page d'accueil de chaque site affiché est ouverte une fois (10 s au plus, 8 en parallèle).
  401, 403 et 429 = le site répond (il filtre seulement les robots). Les liens en panne, avec la
  raison et la date de début de panne, apparaissent dans « À traiter » et dans Administration >
  Acteurs agréés, qui a aussi un bouton de contrôle immédiat. Un lien en panne reste affiché aux
  membres tant que l'administrateur ne le corrige ou ne le masque pas (une panne peut être passagère).
- Ordre des types : SGI, puis SGO (sociétés de gestion d'OPCVM), SICAV, SGP, puis les autres. Trois
  classements : alphabétique, par pays, par note (moyenne puis nombre d'avis).
- Avis : un seul par membre et par acteur (note de 1 à 5 étoiles, commentaire facultatif). La note
  compte tout de suite ; le commentaire n'est visible qu'après relecture (Administration > Avis), et
  repasse en relecture s'il est modifié. Les commentaires publiés sont anonymes (« Avis d'un membre »).
  Les avis rejetés et ceux des comptes suspendus ne comptent pas. Les liens sont refusés dans les
  commentaires. Une note reflète l'expérience d'un membre, pas une évaluation officielle.

## Vidéos BRVM

- Deux blocs : les vidéos de la chaîne du fondateur (@MrLopulence, identifiant vérifié), puis celles
  des autres chaînes, chacun du plus récent au plus ancien, avec filtre par thème et recherche.
- Chaînes de référence suivies dès l'installation, à la demande du fondateur : L'École de la Bourse,
  Richbourse, Sika Finance TV (identifiants vérifiés). D'autres s'ajoutent dans Admin > Vidéothèque par
  leur nom `@…` ou `UC…`.
- « Pour bien débuter : les parcours de référence », entre les vidéos du fondateur et celles des autres
  chaînes : des playlists d'initiation choisies par l'administration (au départ « Initiation BRVM » de
  L'École de la Bourse, « Initiation aux investissements en bourse (BRVM) » et « Après l'initiation en
  bourse » de Richbourse). Les vidéos y sont numérotées dans l'ordre fixé par l'auteur de la playlist,
  et la fenêtre de lecture propose « Précédente / Suivante ». Leurs vidéos ne passent pas par le filtre
  de mots-clés (la playlist a été choisie pour son contenu) et figurent aussi dans « Les autres vidéos ».
  La playlist « SIKA ACADEMY » n'a pas été retenue : ce sont des épisodes d'un concours, pas des leçons.
  Les parcours ne s'affichent pas pendant une recherche ou un filtre par thème.
- Lecture dans l'application par le lecteur officiel YouTube (`youtube-nocookie.com`, déjà autorisé
  dans la politique de sécurité) ; lien « Voir sur YouTube » si l'auteur interdit l'intégration.
  Aucune vidéo n'est copiée : seuls le titre, un extrait de description, la date et la miniature
  YouTube sont enregistrés.
- Collecte toutes les heures (`/api/cron/videos/1` à `/24`, minute 35 ; déclarée 24 fois car le plan
  gratuit de Vercel n'autorise qu'un passage par jour et par tâche) :
  1. flux RSS publics des chaînes suivies (15 dernières vidéos chacune, sans clé) ;
  2. avec `YOUTUBE_API_KEY` (facultative) : recherche « BRVM » sur les 7 derniers jours, reprise de
     l'historique de chaque chaîne suivie (une par passage), contrôle mensuel des vidéos (supprimées, privées,
     intégration interdite). Sans clé, ce contrôle passe par oEmbed, sans quota.
- Filtre strict : une vidéo d'une autre chaîne n'est retenue que si son titre ou sa description cite
  « BRVM » ou « Bourse Régionale des Valeurs Mobilières ». Pour la chaîne du fondateur, le filtre
  accepte aussi les sujets bourse/investissement. Les vidéos des autres chaînes dont le titre n'est
  qu'une suite de hashtags (« #brvm #bourse #trading ») sont écartées : ce titre n'apprend rien sur
  leur contenu. L'administrateur peut ajouter une vidéo à la main, en masquer une, ou corriger son
  thème (le thème corrigé n'est plus modifié par la collecte).
- Thèmes attribués par mots-clés (testés) : débuter, analyse, dividendes, stratégie, fonds (OPCVM),
  obligations, opérations (introductions, augmentations de capital), actualité du marché, autres.

## Sécurité

- CSP à nonce plutôt que `'unsafe-inline'` pour les scripts. Les styles en ligne restent autorisés
  (attributs `style` de React).
- Limitation de débit en mémoire, suffisante pour une instance ; à remplacer par un stockage partagé
  avant une forte audience (interface inchangée). Une connexion réussie remet les compteurs à zéro,
  pour ne pénaliser que les échecs.
- Suspension de compte à deux niveaux : application (redirection) et Supabase Auth (bannissement).

## Interface

- **Thème sombre par défaut**, thème clair et « système » disponibles. Palette : noir #101114 / #191B20,
  or #D4AF65, blanc, gris #F3F4F6 / #858993, vert #16A36A, rouge #DC4B4B.
- **Couleurs de graphiques** (`--chart-1` à `--chart-5`, `globals.css`) choisies avec un outil de
  validation de palette : écarts suffisants pour les daltonismes courants et contraste sur les deux
  thèmes. Le vert et le rouge sont réservés aux hausses et baisses, toujours accompagnés d'un signe
  (+ / −) : jamais la couleur seule.
- **Mobile d'abord.** Barre de navigation basse sur mobile, barre latérale sur ordinateur. Une règle de
  base donne aux grilles sans colonnes explicites une colonne rétrécissable (`minmax(0, 1fr)`), et les
  zones défilantes sont positionnées, pour qu'un tableau large défile dans sa carte au lieu d'élargir la
  page. Le test e2e « mobile » vérifie l'absence de défilement horizontal sur les pages principales.
- Français uniquement, montants en FCFA (`Intl`, locale `fr-FR`), dates au format français, fuseau
  d'Abidjan (UTC).
- **Logo** (25 décembre 2026) : un « O » doré (#D1A026) traversé d'un éclair, fourni par le fondateur.
  Tracé vectoriel dans `src/components/brand/logo-paths.ts`. L'éclair suit la couleur du texte : noir en
  thème clair, blanc en thème sombre et sur les images des bilans. L'icône d'installation est le logo sur
  un carré blanc arrondi ; la version « maskable » (fond blanc plein, logo réduit) laisse Android découper
  l'icône sans couper l'éclair. Le badge des notifications Android est une silhouette blanche. Fichiers
  sources et usages : `docs/brand/LISEZMOI.md`.

## Bilan du soir : tout dans l'application

Décision du fondateur (décembre 2026) : ne garder que ce qui est automatique, gratuit et léger.

- **Retenu** : le bilan de la séance sur le tableau de bord (`#bilan`) et une notification après
  chaque séance réelle, dans l'application et sur les appareils autorisés (Web Push, gratuit).
  Le texte de la notification est le même pour tous ; le détail personnel se lit dans l'application.
- **Abandonné** : bilan par e-mail (coût d'envoi), publication automatique sur WhatsApp (pas d'outil
  officiel pour les chaînes), TikTok, YouTube et Facebook (validation des plateformes requise),
  vidéo quotidienne générée.
- **Telegram** : gratuit et automatisable, mais reporté. Il n'aurait rien à publier tant que les cours
  réels manquent, et la rediffusion publique dépend des termes de la licence BRVM.
- Aucune notification n'est envoyée avec des données de démonstration.
- **Bilan en image** (demande du fondateur, décembre 2026) : la notification du soir ouvre une image
  du bilan de la séance, à télécharger ou partager, avec un résumé. Chaque mois, 3 à 5 jours après
  la dernière séance, un bilan du mois (top 5 et flop 5, indices, échanges, faits marquants) avec un
  texte rédigé par l'IA et contrôlé. Format portrait 1080 × 1350 (statuts WhatsApp, Facebook,
  Instagram). Phrases et mise en page propres à BRVM PILOT ; les sites cités en exemple servent
  seulement d'inspiration. Chiffres uniquement issus du BOC ou des cours publiés par la BRVM.

## Inscription sans confirmation par e-mail (phase de test)

Décision du fondateur (décembre 2026) : ne pas imposer d'étape d'e-mail tant que l'application est
gratuite et en test, et ne pas payer de service d'envoi pour l'instant.

- Supabase : « Confirm email » désactivé ; application : `AUTH_EMAILS=desactives`.
- L'inscription ouvre directement l'espace membre (`/bienvenue`).
- Mot de passe oublié : la page l'explique honnêtement et renvoie vers Contact ou le groupe WhatsApp ;
  un administrateur donne un mot de passe temporaire depuis Admin > Utilisateurs.
- À revoir dès qu'un domaine et un service d'e-mail (par exemple Resend) sont en place : réactiver
  « Confirm email » et passer `AUTH_EMAILS=actifs`.

## Cours réels : le Bulletin Officiel de la Cote

- Source retenue : le BOC, PDF publié gratuitement par la BRVM après chaque séance. Pas de temps réel :
  les cours de clôture suffisent à une application éducative et au bilan du soir.
- Pas de connexion au compte bfin.brvm.org : la page publique suffit, donc aucun identifiant à stocker.
- Lecture par positions du texte du PDF (alignement à droite des nombres sur les en-têtes de colonnes)
  plutôt que par expressions sur du texte brut : robuste aux noms sur deux lignes et aux cases vides.
- Un bulletin n'est enregistré que s'il passe tous les contrôles de cohérence (totaux, variations
  recalculées, comptes de hausses et baisses). Sinon : aucune écriture et alerte. On préfère un jour
  sans données à un cours faux.
- Le premier import réel supprime les données fictives du marché, pour ne jamais mélanger historique
  fictif et historique réel.
- Six passages planifiés par jour (limite du plan gratuit de Vercel : une exécution quotidienne par
  tâche) car l'heure de publication varie, du soir même au lendemain matin.

## Offres et activation des achats

- Trois offres : Gratuit ; « Premium + e-book » (5 000 FCFA) ; « Accompagnement » (30 000 FCFA). Le plan
  à 2 500 FCFA par mois est supprimé.
- Décision du fondateur (12 décembre 2026) : plus d'accès sans date de fin. Chaque achat donne 12 mois
  d'accès ; un nouvel achat s'ajoute à la durée restante. L'administrateur accorde de 1 à 12 mois.
  Rappels à 30, 7 et 1 jour de l'échéance, puis avis d'expiration (application et téléphone), avec un
  lien vers la page Abonnement pour renouveler.
- Activation automatique, mais jamais sur simple déclaration : soit la boutique notifie la vente
  (signature vérifiée), soit le serveur vérifie le numéro de commande auprès de l'API de la boutique.
  La demande vérifiée par l'équipe reste disponible en secours.
- Correspondance par adresse e-mail pour que le cas le plus courant (compte existant, même adresse sur
  la boutique) ne demande aucune action. Tant que les adresses ne sont pas confirmées par e-mail, elle
  ne vaut que pour un compte créé avant l'achat ; sinon le numéro de commande (unique, reçu par
  l'acheteur seul) est la preuve d'achat. L'API l'écrit `sal_…`, l'e-mail de la boutique l'affiche en
  majuscules sans séparateur (`SAL…`) : les deux sont comparés par une clé commune (lettres et chiffres
  en majuscules). Les numéros de transaction ne sont pas acceptés (plus faciles à deviner).
- Un numéro saisi avant la confirmation de la boutique est enregistré « en attente » : l'accès s'active
  seul dès la notification signée de la vente ; le fondateur peut aussi valider lui-même en comparant
  avec l'e-mail de vente de la boutique. Un numéro n'active qu'un compte, quel que soit le chemin
  (contrôle en base, y compris pour la validation par l'administrateur).
- Notifications de la boutique lues de façon tolérante (vente dans `data`, produits en liste, montant
  en texte…). Un contenu non reconnu est noté avec sa forme (noms des champs et types, jamais les
  valeurs), visible dans Administration > Paiements, pour adapter la lecture.
- Une vente n'active qu'un compte. Les liens et identifiants de produits restent en base, modifiables
  sans redéploiement.
- Le numéro WhatsApp du fondateur, visible sur la page de vente, n'est pas repris dans l'application :
  le contact passe par la page Contact.
- Si l'API de la boutique refuse la clé ou ne répond pas, le numéro de commande saisi par le membre est
  comparé aux ventes déjà enregistrées par une notification signée (vente payée). L'activation ne dépend
  donc pas de la clé API, seulement du secret des notifications. Le test de la clé (Administration >
  Paiements) affiche la réponse exacte de Chariow, y compris un éventuel blocage par son pare-feu.
- 15 décembre 2026 : les appels du site vers l'API Chariow restent bloqués par le pare-feu Cloudflare
  de Chariow (erreur 403). Roméo a choisi de **garder Chariow** : l'activation repose sur les
  notifications signées, la demande vérifiée par l'équipe reste possible, et le message au support
  Chariow est facultatif. Aucun autre prestataire n'est intégré pour l'instant.
- 23 décembre 2026 : la page Chariow affichait « 3+ achats » pour le produit relié à l'offre Essentiel
  (`prd_84ej17`) sans qu'aucune notification n'arrive (ventes réalisées sur l'ancien produit avant son
  branchement, ou produit absent du Pulse). Ajout d'un **rattrapage par l'API** : lecture des ventes
  payées chaque matin et à la demande de l'administrateur, enregistrement des ventes manquantes avec
  l'origine `api_boutique` (migration `20261231000100`). Les règles d'activation ne changent pas : un
  compte n'est activé par l'adresse e-mail que s'il existait avant l'achat ; sinon l'acheteur saisit
  son numéro de commande. En mode quotidien, un passage sans nouveauté n'est pas noté et un même refus
  de la boutique n'est noté qu'une fois par semaine, pour garder le journal lisible.
- 23 décembre 2026 (suite) : le premier essai du rattrapage en production confirme le blocage par le
  pare-feu Cloudflare de Chariow (page « Sorry, you have been blocked », erreur 403) : la levée relève du
  support Chariow. Aucun contournement (proxy, changement d'adresse) n'est tenté. En attendant, les accès
  s'activent par les notifications Pulse signées, et sinon par la validation de l'administrateur.
- 23 décembre 2026 : page « Offres et abonnement » (`/abonnement`) dans le menu de l'espace membre, pour
  que chacun voie le contenu de chaque formule avant de choisir. Les cartes sont le même composant que la
  page Tarifs (`PlanCard`). La formule en cours et les offres déjà incluses n'ont pas de bouton d'achat
  (sauf « Renouveler » pour la formule en cours). `/profil/abonnement` redirige (liens des notifications
  déjà envoyées) ; l'onglet « Abonnement » du profil reste, car les textes des pages Chariow citent
  « Profil > Abonnement ».

## Citations signées par le fondateur et image à partager

- À la demande de Roméo Pacôme Tsanang, les citations originales de la plateforme portent sa signature (photo, nom, pseudonyme « @mrl’opulence ») au lieu de « Équipe BRVM PILOT ». Les citations d'une autre personne restent soumises à la vérification de la source ; sans vérification, elles sont affichées sans auteur.
- Chaque citation a une image carrée 1080 × 1080 générée par le serveur (`/api/citations/[id]/carte.png`) sur son propre modèle visuel : l'en-tête (photo, nom, badge, pseudonyme) est repris de son modèle, la flèche du bas est retirée, le texte s'adapte à la longueur. Police IBM Plex Sans (licence OFL, fichier joint dans `src/assets/citation`).
- L'image d'une citation publiée est lisible sans compte (aperçu des liens WhatsApp/Facebook, notification) et mise en cache ; le paramètre `v` (date de modification) la renouvelle dès que la citation change. Une citation masquée n'est visible que par l'administrateur, sans cache.
- La notification du matin ouvre la page de la citation (texte, image à télécharger ou partager, vidéo). Sur téléphone : photo du fondateur dans le coin ; grande image sous le texte sur Android (l'iPhone n'affiche pas cette image). Un « widget » sur l'écran d'accueil n'est pas possible pour un site web : il faudrait une application native (Play Store / App Store).

## Référencement : robots.txt et plan du site

- Seules les pages publiques sont proposées aux moteurs ; les préfixes privés viennent de
  `PROTECTED_PREFIXES` (`src/lib/auth/routes.ts`), source unique aussi utilisée par le proxy.
- Le robots.txt dépend de l'en-tête `Host` : il n'ouvre le site que sur l'adresse officielle
  (`NEXT_PUBLIC_SITE_URL`) et ferme les alias pour éviter le contenu en double.
- Le plan du site lit le lexique publié avec la clé publique (RLS), sans session, et garde les pages
  publiques si la base ne répond pas.

## Accessibilité (WCAG 2.2 AA)

- Contrôle automatique avec axe (`@axe-core/playwright`) dans les tests de bout en bout : pages
  publiques, espace membre et administration, en thème sombre et clair. Un problème WCAG A ou AA
  fait échouer la CI (`tests/e2e/accessibilite.ts`).
- Couleurs de texte ajustées pour un contraste d'au moins 4,5:1, y compris sur les fonds teintés :
  or `#806121`, hausse `#0f7249`, baisse `#af3535` en clair ; hausse `#18b576`, baisse `#e57a7a`,
  texte secondaire `#9da0a8` en sombre. Même teinte, seule la luminosité change.
- Liens placés dans une phrase : soulignés (la couleur seule ne suffit pas à les distinguer).
- Tableaux qui défilent : zone nommée et atteignable au clavier (`ScrollRegion`).
- Boutons à icône : le nom lu par les lecteurs d'écran contient le texte visible (initiales du
  compte, nombre de notifications, « Suivre » / « Suivi »).
- Pages de connexion : zones `main` et `aside` ; titres sans saut de niveau (états vides en h2,
  sous-titres des leçons en h2).

## Vitesse sur téléphone à connexion lente

- Mesure (15 décembre 2026, build de production local, « 4G lente » : 1,6 Mbit/s, 562 ms de
  latence, processeur 4 fois plus lent) : contenu principal affiché en 1,6 à 2,4 s sur l'accueil,
  les tarifs, la connexion, le tableau de bord, le marché, une fiche société, le portefeuille,
  l'Académie et les acteurs agréés (seuil « bon » de Google : 2,5 s). Lighthouse mobile : 100 sur
  les pages publiques. Serveur Vercel (`cdg1`) et base Supabase (`eu-west-3`) sont tous deux à Paris.
- La bibliothèque de graphiques (environ 120 Ko compressés) est chargée après le reste de la page
  (`next/dynamic`, `ssr: false`) : le cadre du graphique garde sa hauteur, rien ne bouge à l'écran.
  Fichiers : `*-plot.tsx` (tracé) et le composant parent (titre, périodes, légende).
- Le formulaire de transaction (validation zod, react-hook-form) n'est téléchargé qu'à l'ouverture
  de la fenêtre, préchargé dès que le doigt ou la souris approche du bouton.
- La police à chasse fixe (administration uniquement) n'est plus préchargée sur chaque page.

## Cours provisoires de brvm.org avant le BOC

- Les pages « Journée de cotation » de brvm.org affichent la séance dès sa clôture, le BOC arrive
  parfois le lendemain. On les lit **seulement** si le BOC de la séance attendue manque, et les
  cours sont marqués « provisoires » puis remplacés par le BOC.
- On ne reprend que les chiffres vérifiés identiques au BOC (comparaison complète sur la séance du
  15 décembre 2026). Les colonnes qui diffèrent du BOC (« Cours veille », PER, variation annuelle
  des indices) sont ignorées : mieux vaut une case vide qu'un chiffre faux.
- La date de séance n'est pas écrite sur ces pages (seulement l'heure courante) : elle est déduite
  de la dernière séance en base et confirmée par l'enchaînement des cours et des indices. En cas de
  doute (jour férié, bulletin manquant), on attend le BOC.
- Pas de nouvelle tâche planifiée : la lecture se fait dans les passages du BOC (même budget de
  temps, 10 s entre deux pages de brvm.org).

## Obligations : le BOC d'abord, la page brvm.org en complément (16 décembre 2026)

- Le référentiel des obligations naît du BOC, jamais de la page « Cours obligations » de brvm.org :
  cette page compte 284 lignes dont des titres échus, sans famille, émetteur, nominal ni périodicité.
  Elle complète le BOC (noms complets, date d'émission, dernier coupon payé) et donne le cours d'une
  séance dont le bulletin n'est pas encore publié.
- Table `bonds` séparée de `securities` : un code obligataire contient un point (« TPCI.O77 ») et
  n'a ni société, ni dividende, ni PER. L'adresse de la fiche remplace le point par un tiret
  (`/marche/obligations/tpci-o77`).
- La « dernière séance » qui autorise la mise à jour des fiches est celle du dernier BOC importé
  (historique `bond_quotes`), pas la date de la page brvm.org.
- Premier import : aucune obligation n'est annoncée « nouvelle » (sinon 209 fausses nouveautés) ;
  la rubrique « Nouvelles cotations » s'appuie alors sur la date d'émission publiée par brvm.org.
- Pas de rendement actuariel : il dépend du calendrier d'amortissement, qui n'est pas publié dans le
  BOC. Seul un « rendement courant » indicatif est affiché, avec son mode de calcul.

## OPCVM : seulement les valeurs liquidatives publiées dans le BOC (20 décembre 2026)

- Source unique des VL : la rubrique « OPCVM » du BOC. La page « Valeurs liquidatives » de
  brvm.org n'en donne aucune (et compte des lignes de test : « Asset Corp », « BankCorp »…) ; elle
  n'est donc pas utilisée, et un fonds absent du BOC n'est pas affiché.
- Les fiches de fonds ne sont pas copiées des sites d'agrégation (Sika Finance, Richbourse) : la
  présentation par catégorie s'en inspire, les chiffres viennent uniquement du BOC.
- Classement par le code du BOC, jamais par le nom du fonds ; les codes absents de la légende du BOC
  sont montrés tels quels plutôt qu'interprétés.
- Pas de niveau de risque, ni de « capitalisation / distribution », ni de performance 1 an / 3 ans :
  le BOC ne les publie pas. Les performances sur 1 et 3 ans pourront être calculées quand
  l'historique enregistré couvrira ces durées. La performance « par an en moyenne » n'est affichée
  que si la date d'origine date d'au moins un an.
- Table `funds` identifiée par le nom normalisé (`name_key`) : le BOC ne donne pas de code aux fonds.
  Adresse de la fiche : `/marche/opcvm/fcp-soaga-epargne-actions`.
- Noms abrégés des sociétés de gestion (« NSIA AM », « SGCAMWA »…) reliés à la liste de l'AMF-UMOA
  par une table de correspondance vérifiée ; sans correspondance sûre, aucun lien n'est affiché.

## Offre Essentiel, nom de domaine, bouton Retour et référencement (23 décembre 2026)

- **Offre Essentiel (1 500 FCFA, 12 mois)** : Assistant PILOT IA (15 questions par jour) et Vidéos
  BRVM. Créée désactivée : l'administrateur l'ouvre en collant le lien Chariow et en cochant
  « Active ». Tant qu'elle est fermée, rien ne change pour les membres (assistant et vidéos ouverts
  à tous). Rangs : Essentiel 1, Premium 2, Accompagnement 3 ; les achats se cumulent sans perte de
  jours (`prepare_access_period`). Activation identique aux autres offres : notification signée de
  la boutique, numéro de commande vérifié auprès de Chariow, ou validation par l'équipe.
- **Domaine** : adresse officielle `https://www.brvmpilot.com` (NEXT_PUBLIC_SITE_URL). Les anciennes
  adresses `brvmpilot.vercel.app` et `brvm-pilot-gamma.vercel.app` redirigent (308) vers la même page
  du nouveau domaine, sauf `/api/` (notifications Chariow, tâches planifiées) et `/_next/`.
- **Bouton Retour** sur chaque page : page précédente de l'application, sinon rubrique parente
  (lien ouvert directement). Masqué quand la page a déjà son propre lien de retour.
- **Vitesse** : le profil est lu en même temps que la vérification de session ; le compteur de
  notifications part en parallèle ; les pages publiques lisent la session dans le jeton signé
  (vérification locale ES256, sans appel réseau).
- **Référencement** : adresse canonique par page publique, données structurées Organization et
  WebSite, page publique `/lexique`, codes de validation Google et Bing par variables d'environnement.

## Tests

| Niveau | Outil | Ce qu'il garantit |
|---|---|---|
| Unitaires | Vitest | Calculs financiers, validations, RSS, CSP, nettoyage des erreurs, limitation de débit |
| Base de données | Vitest et Supabase local | RLS, privilèges de colonnes, fonctions d'administration |
| Bout en bout | Playwright | Parcours visiteur, membre, administrateur ; en-têtes ; mobile |

La CI exécute les trois niveaux sur une base locale jetable : aucun test ne touche la production.

Les specs Playwright importent `test` et `expect` depuis `tests/e2e/fixtures.ts`, pas depuis
`@playwright/test`. Raison : pendant un chargement complet d'une page de l'espace membre, Next.js
envoie d'abord le squelette de `loading.tsx`, puis la page dans un bloc caché `<div hidden id="S:0">`.
React 19.2 regroupe ces mises en place et peut attendre jusqu'à environ 300 ms (davantage juste après
le début de la navigation). Si React affiche la page entre-temps, la copie cachée reste quelques
instants dans le document. Le visiteur ne voit rien, mais les sélecteurs stricts de Playwright comptent
aussi les éléments cachés et trouvaient deux éléments au lieu d'un (tests instables). Le `page` de ce
fichier attend donc, après `goto` et `reload`, qu'aucun bloc `S:…` ne reste. Pour un autre chargement
complet (formulaire GET), appeler `waitForStreamedContent(page)` après la navigation. Aucune relance
automatique n'est utilisée pour masquer ce cas en local.
