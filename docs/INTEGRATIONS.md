# Intégrations externes

Toutes les clés restent **côté serveur** (variables sans préfixe `NEXT_PUBLIC_`). Une intégration non
configurée est présentée comme telle dans l'interface : aucune réponse, donnée ou confirmation n'est
simulée.

## Assistant PILOT IA (Anthropic)

| Variable | Rôle |
|---|---|
| `AI_PROVIDER` | `anthropic` (défaut) ou `aucun` pour désactiver l'assistant |
| `ANTHROPIC_API_KEY` | Clé API (Claude Console, https://console.anthropic.com, rubrique API Keys) |
| `AI_MODEL` | `claude-haiku-5-5` par défaut (le moins coûteux : 0,10 $ / 0,50 $ par million de jetons) |
| `AI_EFFORT` | `low` par défaut (le plus rapide) ; `medium` ou `high` pour des réponses plus réfléchies |
| `AI_DAILY_LIMIT_FREE` / `AI_DAILY_LIMIT_ESSENTIEL` / `AI_DAILY_LIMIT_PREMIUM` | Questions par membre et par jour : 10 (Gratuit, seulement tant que l'offre Essentiel n'est pas ouverte), 15 (Essentiel) et 60 (Premium et Accompagnement) par défaut |

Fonctionnement (`src/lib/ai/`) :

- Les appels partent uniquement du serveur (`/api/assistant`, Server Actions). La clé n'est jamais
  envoyée au navigateur.
- Réflexion adaptative ; effort `AI_EFFORT` (`low` par défaut) pour l'assistant, `low` pour la
  citation du jour, `medium` pour les propositions éditoriales.
- **Repli automatique côté serveur** (`fallbacks: "default"`, en-tête bêta
  `server-side-fallback-2026-07-01`) : envoyé seulement si `AI_MODEL` est un modèle qui l'accepte
  (Opus 5.x, Sonnet 5.5/5.6, Fable, Mythos). Claude Haiku 5.5 ne l'accepte pas. Une réponse refusée
  (`stop_reason: "refusal"`) est signalée à l'utilisateur, sans contenu inventé.
- Le prompt système impose le cadre : éducation financière, pas de recommandation d'achat ou de vente
  personnalisée, pas de cours inventés, rappel des risques.
- Le résumé du portefeuille n'est transmis au modèle **que si l'utilisateur l'a autorisé** (Profil,
  « Assistant PILOT : accès à mon portefeuille »). Ce résumé contient les positions agrégées (titre,
  quantité, prix de revient moyen, dernier cours, avec la mention « démonstration » le cas échéant).
  Les transactions individuelles et les données d'identité ne sont jamais envoyées.
- Les conversations sont stockées dans `ai_conversations` et `ai_messages`, lisibles uniquement par
  leur propriétaire (RLS).
- Les suggestions de publications pour BRVM Inspiration (Admin > Inspiration) utilisent le même
  fournisseur et sont créées en brouillon.

Activation : renseignez `ANTHROPIC_API_KEY` dans `.env.local` (local) ou dans les variables Vercel
(production), puis redémarrez ou redéployez.

### Offre Essentiel (1 500 FCFA) et accès à l'assistant

L'assistant et la rubrique Vidéos BRVM sont réservés aux offres Essentiel, Premium et
Accompagnement **dès que l'offre Essentiel est ouverte** (Administration > Paiements : offre
active, lien Chariow renseigné, prix > 0). Tant qu'elle ne l'est pas, ils restent ouverts à tous
(limite `AI_DAILY_LIMIT_FREE`). Contrôle côté serveur (`src/lib/access/plan-access.ts`) et en base
(`has_essentiel_access()`, migration `20261230000100_offre_essentiel.sql`). Les achats se cumulent
sans perte de jours : un Essentiel acheté pendant un Premium commence à la fin du Premium ; un
Premium acheté pendant un Essentiel reporte les jours d'Essentiel restants après le Premium.
Textes de la boutique : `docs/CHARIOW_OFFRES.md`. Guide PDF : `docs/guide/` (`node scripts/guide-pdf.mjs`).

## Données de marché

Trois modes, choisis par `MARKET_DATA_PROVIDER` :

| Valeur | Données affichées |
|---|---|
| `demo` (par défaut) | Cours et indices du seed, **fictifs**, marqués `is_demo` et signalés par un badge sur chaque écran. Rien n'est récupéré sur Internet. |
| `boc` | **Bulletin Officiel de la Cote (BOC)** publié gratuitement par la BRVM après chaque séance. Recommandé. |
| `brvm_officiel` | Flux d'un fournisseur licencié (API payante, voir plus bas). |

### Bulletin Officiel de la Cote (`boc`)

La BRVM publie chaque jour de séance un PDF public sur
<https://www.brvm.org/fr/bulletins-officiels-de-la-cote> (fichiers `boc_AAAAMMJJ_N.pdf`). Aucune
connexion à un compte n'est nécessaire : BRVM PILOT ne stocke donc **aucun identifiant BRVM**.

Fonctionnement (`src/server/jobs/boc-import.ts`) :

1. Lecture de la page de liste (une requête, délai 45 s, redirections refusées). Seuls les liens
   `https://www.brvm.org/sites/default/files/boc_….pdf` dont la date du titre correspond à celle du
   fichier sont retenus (`src/lib/market/boc/listing.ts`).
2. Seuls les bulletins **pas encore importés** sont téléchargés (table `market_sessions`), au plus 3
   par passage, sur les 30 derniers jours ouvrés. Contrôles : signature `%PDF-`, taille ≤ 20 Mo.
   brvm.org est lent (parfois moins de 60 Ko/s pour un PDF de 1 à 4 Mo) : 10 s de pause avant chaque
   téléchargement (robots.txt : `Crawl-delay: 10`), 150 s au plus par PDF, et un nouveau
   téléchargement n'est commencé que s'il peut finir dans les 300 s autorisées par Vercel
   (`maxDuration = 300` sur la tâche planifiée et sur Admin > Sources) ; sinon, au passage suivant.
3. Extraction du texte avec positions (`unpdf`), puis lecture des colonnes par alignement sur les
   en-têtes (`src/lib/market/boc/parse.ts`) : cours précédent, ouverture, clôture, variation du jour,
   volume, valeur échangée, cours de référence, variation depuis janvier, dernier dividende net et
   date, rendement net, PER, suspension ; indices (Composite, 30, Prestige, Principal, Composite
   rendement global et 7 indices sectoriels) ; capitalisation, volume et valeur du marché, nombre de
   hausses, baisses et inchangés. Un montant trop long pour sa cellule est renvoyé à la ligne dans le
   PDF (« 1 394 374 » puis « 965 » juste en dessous, BOC du 14 décembre 2026) : le morceau aligné sur
   la même cellule « Volume » ou « Valeur » est recollé.
4. **Contrôle de cohérence avant toute écriture** (`validateBoc`) : date attendue, 3 indices
   principaux présents, au moins 30 sociétés sans doublon, sommes des volumes et valeurs égales à la
   ligne « TOTAL », variation de chaque ligne recalculée, hausses + baisses + inchangés = titres
   échangés. Le moindre écart refuse le bulletin (« format non reconnu ») : rien n'est inventé ni
   enregistré à moitié.
5. Écriture en une transaction par la fonction `import_boc_session` (réservée au rôle serveur) :
   cours (`market_prices`, `is_demo = false`), indices, résumé de séance, sociétés nouvellement
   cotées. Au premier import réel, les données fictives du marché (cours, indices, dividendes,
   données financières et publications de démonstration) sont supprimées pour ne pas mélanger les
   historiques.
6. Notification « Bilan de la séance » à chaque membre qui l'a activée (application + téléphone).
   Elle ouvre le **bilan en image** de la séance (`/marche/bilans/seance-AAAA-MM-JJ`), créé à ce
   moment et mis à jour avec les chiffres officiels dès l'arrivée du BOC (voir « Bilans du marché en
   image » ci-dessous).

Gestion des cas particuliers, consignés dans Admin > Sources (journal des 300 dernières tentatives) :

| Situation | Comportement |
|---|---|
| BOC pas encore publié (souvent publié le soir, parfois le lendemain matin) | « En attente », nouvel essai au passage suivant (6 passages entre 16 h 20 et 14 h 40 le lendemain, heure GMT) |
| Jour férié | Aucun bulletin : rien à faire. Alerte aux administrateurs seulement après 3 jours ouvrés sans nouveau BOC |
| Changement de format du PDF | « Format non reconnu », aucune écriture, alerte immédiate aux administrateurs (application + téléphone) |
| Site BRVM injoignable | « Erreur », source marquée en erreur, alerte après 3 échecs consécutifs |

Lancement manuel : Admin > Sources > « Importer le dernier BOC ». Lecture d'un PDF en local, sans
base de données : `npx tsx scripts/boc-lire.mts boc_20261209_2.pdf`.

**Envoi du PDF par l'administrateur** (Admin > Sources > « Importer le BOC moi-même ») : quand le
bulletin n'est pas encore trouvé sur brvm.org, l'administrateur télécharge le PDF officiel et
l'envoie. Le fichier va directement du navigateur vers le compartiment de stockage privé
`boc-manuel` (aucune règle d'accès : un membre ou un visiteur ne peut ni y écrire ni y lire ; l'envoi
utilise un lien signé à usage unique délivré par le serveur après contrôle du rôle administrateur).
Le serveur lit ensuite le fichier, applique **exactement les mêmes contrôles** que l'import
automatique (date lue dans le bulletin, pas de date future), enregistre la séance puis supprime le
fichier (les envois abandonnés sont supprimés après une heure). Une séance déjà importée n'est pas
remplacée ; la source enregistrée est la page officielle des bulletins, et une version corrigée
(« _2 ») publiée ensuite par la BRVM remplace automatiquement l'import manuel. Chaque envoi est
inscrit dans le journal de l'import et dans le journal d'audit.

#### Cours provisoires en attendant le BOC (pages « Journée de cotation »)

Le BOC sort parfois le lendemain. Quand celui de la séance attendue n'est pas encore publié, chaque
passage (et le bouton « Importer le dernier BOC ») lit les pages publiques de brvm.org « Actions »,
« Volumes / Valeurs », « Capitalisations » et « Indices » (4 pages, 10 s d'intervalle,
`src/lib/market/brvm-pages/parse.ts`, `src/server/jobs/provisional-session.ts`). Garde-fous, au
moindre doute rien n'est écrit :

- jamais entre 8 h et 16 h GMT en semaine, et seulement si la page affiche « Séance fermée » ;
- la séance précédente doit être en base : la date retenue est le jour ouvré suivant et doit être la
  séance attendue (sinon jour férié ou bulletin manquant : on attend le BOC) ;
- les 4 pages doivent concorder (volumes, cours, capitalisation = titres × cours, totaux) ;
- chaque variation affichée doit correspondre au cours précédent enregistré, et chaque indice repartir
  de sa dernière valeur enregistrée (preuve que la page montre bien la séance suivante).

Comparaison faite avec le BOC n° 239 du 15 décembre 2026 : ouverture, clôture, variation, volume,
valeur échangée, capitalisation et indices identiques à 100 %. **Non repris** car différents du BOC :
la colonne « Cours veille » (27 sociétés sur 48 fausses), le PER (23 sur 48) et la « Variation
31 décembre » des indices (1,70 % au lieu de 40,34 %). Le rendement net suit la formule du BOC
(dividende net ÷ cours, vérifié sur 43 sociétés sur 43) ; la variation depuis janvier et le PER
restent vides jusqu'au BOC. La séance est marquée `source_url = https://www.brvm.org/fr/cours-actions/0`
et affichée « cours provisoires » (Marché, fiche société, Classement, Carte du marché, Fourchette de
cours). Le BOC remplace ces cours dès sa publication (import automatique ou envoi du PDF).

#### Obligations (Marché > Obligations)

Les obligations cotées (classiques, vertes / sociales, FCTC, sukuk, convertibles) sont suivies
automatiquement, sans aucune saisie à la main (`src/lib/market/boc/bonds.ts`,
`src/lib/market/brvm-pages/bonds.ts`, `src/server/jobs/bonds.ts`, migration `20261228000100_obligations.sql`) :

1. **Avec chaque BOC** (pages 5 à 10 du bulletin) : une ligne par obligation (valeur nominale
   restante, cours précédent, cours du jour ou « NC », cours de référence, volume, valeur, coupon
   couru, périodicité, prochain coupon net et sa date, type d'amortissement, ex-coupon, suspension).
   Contrôles avant écriture : nombre de lignes = « Nombre de lignes obligataires » de la page 1,
   sommes des volumes et valeurs = lignes « TOTAL » de chaque famille et du marché, = chiffres de la
   page 1. Une anomalie dans les obligations n'empêche jamais l'import des actions : elle est notée
   dans le journal (« Obligations non importées : … ») et une alerte est envoyée aux administrateurs.
   Vérifié sur le BOC public du 14 décembre 2026 (209 lignes, 10 270 titres, 102 596 250 FCFA) :
   écart nul.
2. **Nouvelles cotations** : une obligation qui apparaît dans la cote est marquée « nouvelle » à sa
   première séance ; celles qui n'y figurent plus passent en « sortie de la cote » (seulement si la
   liste a été contrôlée complète). La rubrique « Opérations en cours » du BOC annonce les premières
   cotations (« Première cotation le … ») : l'obligation est créée « annoncée » avec sa date, puis
   passe « cotée » dès qu'elle apparaît.
3. **Page « Cours obligations » de brvm.org** (`/fr/cours-obligations/0`), lue à la fin d'un passage
   de l'import du BOC, au plus toutes les 2 heures et seulement « Séance fermée » : nom complet (le BOC
   tronque certains noms), date d'émission, dernier coupon payé, coupon couru et cours affiché. Le
   cours de la page sert seulement pour une séance dont le BOC n'est pas encore importé (il n'écrase
   jamais un chiffre du BOC de la même séance, et un BOC publié en retard n'écrase pas un cours plus
   récent). La page liste aussi des titres échus : un code inconnu n'est ajouté que si sa date
   d'émission date de moins de 10 jours.
4. **Rattrapage** : le dernier BOC importé avant la prise en charge des obligations est relu une fois
   (même délai de 10 s entre deux requêtes ; pour un bulletin envoyé par l'administrateur, le PDF est
   retrouvé dans la liste des bulletins de brvm.org). L'administrateur peut aussi renvoyer le PDF d'une séance
   déjà importée : seules les obligations manquantes sont alors ajoutées.
5. **Actualités** : après chaque collecte, les avis et communiqués de la BRVM sont rattachés aux
   obligations qu'ils citent, par le code (« TPCI.O77 : Suspension… ») ou, à défaut, par le nom et les
   années (« FCTC EPT 2025-2035 : Notation financière »). Ils apparaissent sur la fiche de l'obligation
   et dans Marché > Obligations.

#### OPCVM : FCP et SICAV (Marché > OPCVM)

Les fonds communs de placement (FCP, FCPE, FCPR) et les SICAV sont suivis automatiquement à partir
de la rubrique « OPCVM » placée à la fin de chaque BOC (`src/lib/market/boc/funds.ts`,
`src/lib/market/funds.ts`, `src/server/jobs/funds.ts`, migration `20261229000100_opcvm.sql`) :

1. **Lecture du tableau** : ce tableau est dessiné avec des cellules fusionnées (une société de
   gestion pour plusieurs fonds). Le texte seul ne suffit pas : les traits du tableau sont lus dans
   le PDF (13 traits verticaux = 12 colonnes ; traits horizontaux = lignes et groupes). Pour chaque
   fonds : société de gestion, dépositaire, nom, catégorie, valeur d'origine, valeur liquidative (VL)
   précédente et actuelle avec leurs dates, date d'origine, et la périodicité (sections
   « quotidiennes », « hebdomadaires », « mensuelles »).
2. **Contrôles avant écriture** : au moins 30 fonds, une société de gestion pour au moins 80 % d'entre
   eux, et les variations recalculées (VL / VL précédente, VL / valeur d'origine) doivent concorder
   avec les pourcentages imprimés dans le BOC (au moins 80 % des contrôles). Une VL datée après la
   séance ou une date illisible n'est jamais enregistrée ; la ligne est signalée dans le journal.
   Vérifié sur les BOC publics des 7, 9 et 14 décembre 2026 (135 fonds chacun, 24 sociétés de gestion).
3. **Classement** : uniquement selon le code de catégorie du BOC (légende : A actions, OCT obligations
   à court terme, OMLT obligations à moyen et long terme, D diversifiés, C contractuels). Les codes
   absents de la légende (O, M, OATC, OPCR…) sont affichés tels quels dans « Autres codes du BOC ».
   FCP ou SICAV : d'après le nom, ou la liste des SICAV agréées par l'AMF-UMOA ; sinon « non précisée ».
4. **Nouveaux fonds et fonds sortis** : un fonds qui apparaît dans le BOC est signalé « nouveau » ;
   un fonds absent du dernier bulletin passe « sorti » (seulement si la liste lue est complète).
   Le premier import ne signale aucun nouveau fonds.
5. **Historique** : chaque bulletin ajoute ses VL à `fund_navs` ; un bulletin plus récent corrige une
   VL déjà publiée, un bulletin plus ancien complète l'historique sans modifier les fiches.
6. **Rattrapage et envoi du PDF** : comme pour les obligations, le dernier BOC importé avant la prise
   en charge des OPCVM est relu une fois ; un PDF renvoyé par l'administrateur complète les OPCVM
   manquants. Une anomalie n'empêche jamais l'import des actions (journal « OPCVM non importés : … »
   et alerte aux administrateurs).
7. **Actualités** : les avis et communiqués qui citent le nom complet d'un fonds sont rattachés à sa
   fiche.

Pas de repli sur brvm.org pour les VL : la page « Valeurs liquidatives » de brvm.org
(`/fr/valeurs-liquidative`) ne publie aucune valeur (seulement nom, type, SGO, dépositaire, pays),
contient des lignes de test et des doublons, et la rubrique « Publications > Valeurs liquidatives »
est vide. Sans BOC, l'application affiche les dernières VL connues avec leur date ; le BOC suivant
complète l'historique (y compris les VL des jours sans bulletin, publiées avec leur propre date).

Affiché sans calcul hasardeux : cours en FCFA et en % du nominal, « rendement courant » indicatif
(taux × nominal restant ÷ cours, présenté comme tel), jamais de rendement actuariel ni de conseil.

Les bulletins restent la propriété de la BRVM : chaque écran cite la source (« Bulletin Officiel de
la Cote n° … ») avec un lien vers le PDF original. Faites confirmer par la BRVM les conditions de
réutilisation de ces données dans une application destinée au public.

### Fournisseur licencié (`brvm_officiel`)

Pour des données plus riches (plus haut, plus bas, séances en cours), il faut un accord avec la BRVM
ou un fournisseur de données licencié. BRVM PILOT ne suppose l'existence d'aucune API publique.

L'adaptateur `src/lib/market/adapters/licensed-brvm.ts` attend un contrat normalisé :

```
GET {BRVM_DATA_API_URL}            Authorization: Bearer {BRVM_DATA_API_KEY}
{ "date": "AAAA-MM-JJ",
  "quotes": [{ "symbol": "SNTS", "open": 0, "high": 0, "low": 0, "close": 0, "volume": 0, "value": 0 }] }
```

Si votre fournisseur utilise un autre format, adaptez uniquement `mapPayload` dans ce fichier : la
validation Zod, l'ingestion et le suivi d'état restent inchangés.

Mise en service :

1. `MARKET_DATA_PROVIDER=brvm_officiel`, `BRVM_DATA_API_URL` (https obligatoire), `BRVM_DATA_API_KEY`.
2. Supprimez les données fictives pour ne pas mélanger les historiques :

```sql
delete from public.market_prices where is_demo;
delete from public.market_index_values where is_demo;
```

3. Remplacez les dividendes de démonstration (`dividends.source_type = 'demo'`) par les annonces
   officielles, saisies dans l'administration ou fournies par le flux.
4. La tâche `/api/cron/sync-marche` ingère la dernière séance. Son état (OK, erreur, non configuré) et
   la date de dernière synchronisation sont visibles dans Admin > Sources. Les messages d'erreur sont
   nettoyés de tout jeton ou paramètre d'URL avant enregistrement.

Les indices ne sont pas couverts par le contrat ci-dessus : à ajouter selon ce que propose le fournisseur.

## Paiements et abonnements

### Offres

| Offre | Prix | Produit Chariow | Accès |
|---|---|---|---|
| Gratuit | 0 | — | Sans limite de durée |
| Premium + e-book | 5 000 FCFA, paiement unique | `prd_zdl29x` | Premium sans limite de durée |
| Accompagnement | 30 000 FCFA, paiement unique | `prd_m9s4lf` | Premium sans limite de durée + suivi avec le fondateur |

Le lien d'achat et le produit de la boutique de chaque offre sont dans `subscription_plans`
(`purchase_url`, `store_product_id`).

### Boutique Chariow : activation automatique

Un accès n'est activé que si **la boutique confirme la vente**. Quatre chemins, du plus automatique au
plus manuel :

1. **Notification de la boutique (Pulse)** : à chaque vente payée, Chariow appelle
   `POST /api/webhooks/chariow`. La route vérifie la signature `x-chariow-signature` (HMAC-SHA256 du
   corps brut avec `CHARIOW_PULSE_SECRET`, comparaison à temps constant), revérifie la vente auprès de
   l'API si `CHARIOW_API_KEY` est définie, puis appelle `record_store_sale` : le compte ayant **la même
   adresse e-mail** que l'acheteur est activé, **seulement s'il existait avant l'achat**. Sinon, la vente
   reste en attente de son numéro de commande (voir la limite ci-dessous). La réponse indique
   `verification: "api_boutique"` (vente revérifiée avec la clé) ou `"signature_seule"` (clé absente ou
   refusée) : visible dans l'onglet « Deliveries » du Pulse.
2. **Numéro de commande** : sur Profil > Abonnement, le membre saisit le numéro de commande (`sal_…`,
   unique pour chaque achat) reçu par e-mail. Le serveur interroge l'API Chariow (`GET /v1/sales/{id}`)
   avec `CHARIOW_API_KEY`, exige le statut `completed` ou `settled` et un produit reconnu, puis appelle
   `claim_store_sale`. Limite : 8 essais par heure et par compte.
3. **Rattrapage par l'API** (filet de sécurité) : chaque matin (tâche `/api/cron/matin`, 6 h 17 UTC)
   et à la demande (Administration > Paiements > « Récupérer les ventes de la boutique »), le serveur
   lit les ventes payées (`GET /v1/sales?per_page=50&page=N`, 20 pages au plus) et enregistre celles
   des offres BRVM PILOT que la boutique n'a pas notifiées (notification manquée, vente antérieure au
   branchement du produit). Mêmes règles d'activation que les notifications ; origine
   `api_boutique` ; chaque vente rattrapée et chaque refus de la boutique sont notés dans le journal
   (événement `rattrapage_api`). Fonctionne seulement si l'API accepte les appels du site (clé valide
   et pas de blocage par le pare-feu de Chariow).
4. **Manuel** : le membre envoie une demande (ou contacte le fondateur) ; un administrateur vérifie
   l'achat dans le tableau de bord Chariow, puis valide la demande (Admin > Paiements) ou active l'offre
   directement depuis Admin > Utilisateurs (« Activer une offre »).

Règles communes (migration `20261219000200_achats_boutique.sql`) :

- une vente (`sale_id` unique) n'active **qu'un seul compte** ; les nouvelles tentatives de la boutique
  sont sans effet ;
- l'activation crée un paiement `reussi` (`confirmed_via = 'api_verifiee'`) et un abonnement actif
  **sans date de fin** ; un Accompagnement actif n'est pas remplacé par un achat de l'e-book ;
- les fonctions ne sont exécutables que par le rôle serveur ; la table `store_purchases` n'est lisible
  que par les administrateurs.

**Réglages (une seule fois)** :

1. Chariow > Paramètres > Clés API : créez une clé avec la seule permission `sales.read`, puis
   déclarez-la dans Vercel sous `CHARIOW_API_KEY` (sensible, jamais dans le code ni dans une
   conversation).
2. Chariow > Automatisation > Pulses > Ajouter : URL `https://<votre-domaine>/api/webhooks/chariow`,
   événement « Successful Sale », produits : **tous les produits reliés à une offre** (Essentiel,
   e-book, accompagnement). Un produit absent du Pulse n'envoie aucune notification : seul le
   rattrapage par l'API, ou le numéro de commande, peut alors activer l'accès.
3. Copiez le « Signing secret » du Pulse (onglet Overview) dans Vercel sous `CHARIOW_PULSE_SECRET`.
4. Redéployez. Testez avec l'onglet « Deliveries » du Pulse (rejouer une livraison réelle).

Sans `CHARIOW_API_KEY`, le formulaire « numéro de commande » est remplacé par la demande vérifiée par
l'équipe. Sans `CHARIOW_PULSE_SECRET`, la route répond 503 et la boutique réessaie plus tard.

Sécurité tant que la confirmation d'inscription par e-mail est désactivée (migration
`20261219000300`) : l'adresse d'un nouveau compte n'étant pas prouvée, elle ne suffit pas à activer un
achat. Seul un compte **créé avant l'achat** est activé par l'adresse e-mail ; dans tous les autres cas,
le numéro de commande (preuve d'achat reçue par l'acheteur seul) est exigé. Une fois les e-mails de
confirmation activés (`AUTH_EMAILS=actifs`), l'activation automatique à la création du compte pourra
être rétablie pour les adresses confirmées.

### Demande vérifiée par l'équipe (Mobile Money ou sans boutique)

1. L'utilisateur choisit une offre (Profil > Abonnement) et envoie une **demande** avec le moyen utilisé
   et la référence de la transaction (lien d'achat de l'offre et/ou instructions Mobile Money de
   `PAYMENT_INSTRUCTIONS`).
2. Un administrateur **vérifie lui-même** le paiement, puis valide (durée au choix, ou « sans limite »)
   ou refuse dans Admin > Paiements. La validation notifie l'utilisateur et est journalisée.

Aucune donnée de carte ne transite par BRVM PILOT.

### Intégrer un prestataire (agrégateur Mobile Money ou carte)

À évaluer selon la couverture des pays (UEMOA, Cameroun), les frais et la disponibilité de webhooks
signés, par exemple CinetPay, PayDunya, FedaPay ou Notch Pay. Exigences minimales :

1. **Page de paiement hébergée par le prestataire.** BRVM PILOT ne collecte ni ne stocke jamais de
   numéro de carte.
2. **Webhook signé** : une route `src/app/api/webhooks/<prestataire>/route.ts` (déjà exclue du proxy).
   Elle vérifie la signature HMAC du corps brut avec `PAYMENT_WEBHOOK_SECRET`, en comparaison à temps
   constant comme `src/server/jobs/auth.ts`.
3. **Re-vérification côté serveur** du statut auprès de l'API du prestataire avant toute activation.
   Ne jamais se fier à une redirection du navigateur.
4. **Idempotence** par l'identifiant de transaction du prestataire (contrainte d'unicité).
5. Activation via une fonction SQL `security definer` dédiée, sur le modèle de
   `admin_review_subscription` (migration `20261212000100`), avec `confirmed_via = 'webhook_verifie'` (valeur déjà prévue par la contrainte de la table `payments`).
6. Ajoutez la valeur du prestataire à `PAYMENT_PROVIDER` (`src/lib/env.ts`) et des tests (signature
   invalide, rejeu, montant incohérent).

## Publications officielles (BRVM et AMF-UMOA)

Collecte automatique, sans clé ni abonnement, des publications **gratuites et publiques** :

| Source | Rubriques | Lecture |
| --- | --- | --- |
| brvm.org | communiqués, convocations d'AG, projets de résolutions, franchissements de seuil, changements de dirigeants, notations, avis de la BRVM, actualités, annuaire des sociétés cotées | pages HTML (`src/lib/news/official/brvm.ts`) |
| amf-umoa.org | actualités, communiqués, rapports, instructions, circulaires, décisions, consultations ; acteurs agréés | JSON servi par le site lui-même (`src/lib/news/official/amf.ts`) |

- Tâche planifiée `/api/cron/actus/1` à `/api/cron/actus/16` : chaque heure de 6 h à 21 h (UTC = heure
  d'Abidjan). Chaque passage lit les communiqués de la BRVM et **une** autre rubrique à tour de rôle,
  avec **10 s entre deux pages** de brvm.org (Crawl-delay du robots.txt), plus les dernières
  publications de l'AMF-UMOA. Le passage 1 met aussi à jour la liste des acteurs agréés.
- Bouton « Collecter maintenant » dans Admin > Sources ; « Suspendre la collecte » par source.
- Repris : titre, date, société, nature du document, lien vers le document officiel (PDF) ; pour
  l'AMF-UMOA et les actualités de la BRVM, le court résumé publié par l'institution elle-même,
  présenté comme un extrait cité. Jamais le texte complet des documents.
- Les publications sont **publiées directement** (ce sont des communications officielles) ;
  l'administrateur peut en archiver une depuis Admin > Actualités.
- Chaque annonce est rattachée à sa société (table d'alias des noms utilisés par la BRVM, sinon mots
  distinctifs du nom ; aucun rattachement en cas de doute) : elle apparaît sur la fiche société
  (« Publications ») et les membres qui détiennent ou suivent la société sont prévenus (préférence
  « Actualités »), uniquement pour les publications de moins de 3 jours.
- Acteurs agréés : personnes morales uniquement (les apporteurs d'affaires personnes physiques et leurs
  coordonnées ne sont pas repris). Un acteur absent de la dernière liste n'est plus affiché. Pour
  chaque acteur : téléphone, adresse, site et e-mail **institutionnel** seulement (messageries
  gratuites et adresses nominatives écartées) ; dirigeants et actionnaires jamais repris.
- Recherche : colonne `news_articles.search` (texte sans accents, dictionnaire français), utilisée par
  la page Actualités et par l'assistant PILOT IA, qui reçoit les publications liées à la question.
- Si une page change de mise en page, la source passe « En erreur » avec le message exact dans
  Admin > Sources ; rien n'est inventé ni supprimé.

### Rapports des sociétés cotées et comptes lus par l'IA

- Source `brvm_rapports` : brvm.org › Rapports sociétés cotées (`src/lib/news/official/brvm-reports.ts`,
  tâche `src/server/jobs/company-reports.ts`). Tâche planifiée `/api/cron/rapports/1` à `/6`, six fois
  par jour (sur l'offre Hobby de Vercel, déclenchée à un moment quelconque de l'heure prévue).
- Correspondance page d'émetteur → action dans une table **vérifiée une à une** (`REPORT_ISSUERS`,
  48 actions, 50 pages) : aucun rapprochement automatique. Les émetteurs d'obligations, de fonds ou
  radiés sont listés comme « non rattachés » dans Admin > Comptes des sociétés.
- Repris : titre, date (tirée du nom du fichier ; document sans date écarté), type (états financiers,
  rapport annuel, rapport d'activité, autre) et lien vers le PDF. Un document rangé par la BRVM sur la
  page d'une autre société (intitulé nommant une autre société de la table d'alias) est écarté.
  Les documents de moins de 14 jours vont aussi dans les Actualités, avec notification des membres
  qui détiennent ou suivent la société.
- Lecture par l'IA (`src/server/jobs/financial-statements.ts`) : deux états financiers annuels au plus
  par passage, sans chiffres déjà enregistrés. L'IA recopie chiffre d'affaires (ou PNB), résultat net,
  total des capitaux propres, subventions d'investissement, provisions réglementées, nombre d'actions,
  unité et exercice N-1 ; l'application convertit l'unité, calcule les capitaux propres au sens strict
  et contrôle (exercice du titre, unité lue, N-1 déjà enregistré, bénéfice par action comparé au PER du
  BOC). Résultat : une **proposition** (`company_financial_proposals`, lisible par les seuls
  administrateurs) publiée seulement après validation dans Admin > Comptes des sociétés.

## Vidéos BRVM (YouTube)

| Variable | Rôle |
|---|---|
| `YOUTUBE_API_KEY` | Facultative. Clé « YouTube Data API v3 » (Google Cloud > API et services > Identifiants > Clé API ; restreindre la clé à cette API). Quota gratuit de 10 000 unités par jour : la collecte en utilise environ 2 500 |

- Sans clé : flux RSS publics des chaînes suivies (15 dernières vidéos de chacune) et des parcours
  (15 premières vidéos de chaque playlist), contrôle des vidéos par oEmbed. La chaîne du fondateur
  (`UC0e442RfqOmEntsPWsASx6A`), L'École de la Bourse, Richbourse et Sika Finance TV sont suivies dès
  l'installation ; d'autres chaînes s'ajoutent dans Admin > Vidéothèque par leur identifiant `UC…`.
- Avec clé : en plus, recherche « BRVM » sur 7 jours à chaque passage, reprise de l'historique de chaque
  chaîne suivie (une par passage), parcours complets (200 vidéos au plus), ajout d'une chaîne par son
  nom `@…`, contrôle mensuel des vidéos.
- Parcours : Admin > Vidéothèque > « Parcours pour débuter », en collant le lien d'une playlist
  (`…?list=PL…`) ; le titre et la chaîne sont lus dans son flux RSS. Chaque parcours est relu une fois par
  jour (3 au plus par passage).
- La clé reste côté serveur ; elle n'apparaît jamais dans les messages d'erreur enregistrés.
- Lecture par le lecteur officiel `youtube-nocookie.com` (seul cadre autorisé par la politique de
  sécurité) ; miniatures servies par `i.ytimg.com`.

## Actualités (flux RSS autorisés)

Les sources se déclarent une par une dans Admin > Sources :

- URL **https** du flux (RSS 2.0, RDF ou Atom), catégorie, et **description de l'autorisation de
  réutilisation** (20 caractères minimum : licence, contrat, accord écrit), plus une case de confirmation ;
- la source est créée **désactivée**. Activez-la, puis « Synchroniser » ou attendez la tâche planifiée.

Garanties de l'import (`src/lib/news/`, `src/server/jobs/news-sync.ts`) :

- Les articles sont importés **en brouillon**, avec le titre, le lien vers l'original et un extrait
  (300 caractères maximum, HTML retiré). Rien n'est publié automatiquement.
- Avant publication, l'administrateur rédige un **résumé original** et coche la case qui le confirme.
  Le lien vers la source est affiché avec `rel="noopener noreferrer nofollow"`.
- Protection SSRF : https uniquement, pas d'identifiants dans l'URL, hôtes locaux et adresses privées
  refusés (y compris après redirection, 3 au maximum), délai de 10 s, taille limitée à 2 Mo.

## E-mails

| Variable | Rôle |
|---|---|
| `EMAIL_PROVIDER` | `console` (journal serveur, par défaut) ou `resend` |
| `RESEND_API_KEY` | Clé Resend (serveur) |
| `EMAIL_FROM` | Expéditeur sur un domaine vérifié chez Resend |
| `EMAIL_REPLY_TO` | Adresse qui reçoit les réponses des membres (facultatif) |
| `EMAIL_SUPPORT_FROM` | Adresse d'**assistance** (connexion, abonnements, paiements, fonctionnalités, réclamations) : expéditeur des réponses correspondantes, ex. `BRVM PILOT - Service client <support@brvmpilot.com>` (facultatif, sinon `EMAIL_FROM`) |
| `EMAIL_CONTACT_FROM` | Adresse de **communication générale** (renseignements, partenariats, demandes institutionnelles), ex. `BRVM PILOT <contact@brvmpilot.com>` (facultatif : à défaut `BRVM PILOT <EMAIL_REPLY_TO>`) |

Utilisations : alerte à `LEGAL_CONTACT_EMAIL` à chaque message du formulaire de contact (le contenu
du message n'est pas recopié dans l'e-mail), e-mail à l'utilisateur après la décision sur une
demande d'abonnement, et **réponses aux messages de contact** écrites dans Administration > Messages.

### Réponses aux messages de contact

- Bouton « Répondre » : formulaire intégré (objet, texte, signature, citation du message d'origine,
  passage en « Traité »), aperçu fidèle de l'e-mail, puis envoi par le serveur. Aucune messagerie
  installée sur l'appareil n'est nécessaire.
- **Deux adresses, deux rôles** (les deux reçoivent : Resend accepte toute adresse du domaine) :
  `support@` pour l'assistance utilisateurs (objets « Question sur une fonctionnalité », « Connexion et
  compte », « Abonnement et paiement », « Réclamation ou demande d'assistance ») et `contact@` pour la
  communication générale (« Demande de renseignements », « Partenariat ou collaboration commerciale »,
  « Demande institutionnelle », « Données personnelles », adresse publiée dans les mentions légales).
  L'alerte d'un nouveau message part vers l'adresse de son objet ; la réponse est proposée depuis cette
  même adresse (modifiable dans « Envoyer depuis ») et les réponses du destinataire y reviennent. Les
  e-mails d'activation ou de refus d'un accès renvoient aussi vers `support@`. La page Contact présente
  les deux adresses ; Administration > Messages les distingue (badge et filtre « Adresse »).
- Modèle institutionnel (`src/lib/contact/reply.ts`) : en-tête sombre avec le logo, texte, signature de
  l'équipe (service, mention, téléphone facultatif, adresse de contact, site, chaîne et groupe WhatsApp,
  icônes TikTok, YouTube et Facebook, devise) avec le logo de l'application, message d'origine cité,
  rappel « plateforme éducative ». Liens des réseaux : `COMMUNITY_LINKS` (`src/lib/founder.ts`). Aucun nom ni photo de
  personne. Version texte brut jointe pour les messageries qui n'affichent pas le HTML. Images du
  modèle : `public/email/`.
- Signature par défaut : « Service client — L'équipe BRVM PILOT » depuis `support@`, « Communication et
  partenariats — L'équipe BRVM PILOT » depuis `contact@` ; chaque administrateur retrouve ensuite celle de
  sa dernière réponse envoyée depuis la même adresse.
- Une réponse n'est enregistrée (table `contact_replies`, historique en ajout seul, lecture réservée à
  l'administration) qu'après acceptation par Resend ; sinon, la raison exacte du refus s'affiche.
  Le journal d'administration note l'envoi sans le texte ni l'adresse.
- **Suggestion de l'assistant IA** : dès qu'un message arrive, le serveur demande à l'IA (après la réponse
  au visiteur, sans le ralentir) un projet de réponse, enregistré dans `contact_messages.ai_suggestion`.
  En cliquant sur « Répondre », le texte est déjà rempli avec cette suggestion ; l'administrateur la relit,
  la modifie s'il le faut, puis envoie. Message sans suggestion (reçu avant la mise en service, IA
  momentanément indisponible) : elle est rédigée à l'ouverture du formulaire. « Nouvelle suggestion » en
  demande une autre. L'IA ne reçoit que le message, le prénom, l'objet, les offres actives (table
  `subscription_plans`) et, pour un membre connecté, l'état de ses accès (jamais son portefeuille).
  Consignes : `src/lib/ai/contact-reply.ts` (rien d'inventé, aucun conseil d'investissement, aucune
  confirmation de paiement, jamais de mot de passe ni de numéro de carte, pas de signature : elle est
  ajoutée par le modèle). Rien n'est jamais envoyé sans le clic « Envoyer la réponse ». Sans
  `ANTHROPIC_API_KEY`, le formulaire reste vide comme avant.

Les e-mails d'authentification (confirmation, mot de passe oublié) sont envoyés
par Supabase Auth : configurez son SMTP (voir [DEPLOIEMENT.md](DEPLOIEMENT.md)).

## Mentions légales

`LEGAL_PUBLISHER_NAME`, `LEGAL_PUBLISHER_DETAILS` (forme juridique, RCCM…), `LEGAL_ADDRESS`,
`LEGAL_CONTACT_EMAIL`, `LEGAL_PUBLICATION_DIRECTOR`, `LEGAL_HOSTING`. Elles alimentent
`/mentions-legales` et `/confidentialite`. Tant qu'une valeur est vide, la page affiche « À compléter
par l'éditeur avant la mise en ligne ». Ces informations ne sont jamais devinées.

## Communauté

Les liens TikTok, WhatsApp et Facebook de la page Contact sont définis dans `src/lib/legal.ts`
(`COMMUNITY_LINKS`).

## Bilans du marché en image

Tables et fichiers : `market_reports` (migration `20270101000600_bilans_marche.sql`),
`src/lib/market/reports.ts` (calculs et textes, sans accès réseau), `src/server/jobs/market-reports.ts`
(lecture des données, enregistrement, notification), `src/server/report-card.tsx` (image).

- **Séance** : avec la notification du soir (`announceSessionRecap`), puis rattrapage chaque matin des
  45 derniers jours (bilans manquants ou restés provisoires alors que le BOC est arrivé). Chiffres
  provisoires de brvm.org d'abord, remplacés par ceux du BOC.
- **Mois** : tâche du matin, à partir du 3 du mois suivant, dès que le BOC de la dernière séance du
  mois est importé (au plus tard le 5 avec les chiffres disponibles, signalés « provisoires », puis
  mis à jour sans nouvelle notification à l'arrivée du BOC). Variation d'un titre : dernier cours du
  mois / dernier cours du mois précédent, fractionnements compris.
- **Séance manquante** : si le cours de veille d'une séance ne correspond pas à la clôture de la
  séance précédente enregistrée, une séance a eu lieu sans être dans les données (BOC non publié par
  la BRVM). Elle est comptée dans le nombre de séances et signalée : les totaux d'échanges ne
  l'incluent pas. Les variations du mois restent exactes.
- **Texte du mois** : rédigé par l'IA (`AI_MODEL`) à partir des seuls chiffres déjà formatés et des
  publications officielles du mois (identifiant, date, titre). Contrôle avant publication : JSON
  valide, longueurs, aucun nombre absent des données fournies, aucune formulation de conseil, faits
  marquants choisis parmi les publications fournies. Une nouvelle tentative, puis texte type.
- **Partage** : image `/api/bilans/[slug]/image.png` (1080 × 1350, publique pour les bilans publiés,
  `?v=` versionnée, `?telecharger=1`), page publique `/partage/bilan/[slug]` (aperçu du lien avec
  l'image), présente dans le plan du site.
- **Administration** (`/admin/bilans`) : corriger le texte (il n'est plus remplacé automatiquement),
  masquer, régénérer, préparer et envoyer le bilan du mois.

