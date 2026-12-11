# Intégrations externes

Toutes les clés restent **côté serveur** (variables sans préfixe `NEXT_PUBLIC_`). Une intégration non
configurée est présentée comme telle dans l'interface : aucune réponse, donnée ou confirmation n'est
simulée.

## Assistant PILOT IA (Anthropic)

| Variable | Rôle |
|---|---|
| `AI_PROVIDER` | `anthropic` (défaut) ou `aucun` pour désactiver l'assistant |
| `ANTHROPIC_API_KEY` | Clé API (Claude Console, https://console.anthropic.com, rubrique API Keys) |
| `AI_MODEL` | `claude-opus-5-5` par défaut |
| `AI_DAILY_LIMIT_FREE` / `AI_DAILY_LIMIT_PREMIUM` | Messages par utilisateur et par jour (10 et 60 par défaut) |

Fonctionnement (`src/lib/ai/`) :

- Les appels partent uniquement du serveur (`/api/assistant`, Server Actions). La clé n'est jamais
  envoyée au navigateur.
- Réflexion adaptative, effort `medium`.
- **Repli automatique côté serveur activé** (`fallbacks: "default"`, en-tête bêta
  `server-side-fallback-2026-07-01`) : si le modèle principal décline une demande, l'API la rejoue sur
  un modèle de repli. Une réponse refusée (`stop_reason: "refusal"`) est signalée à l'utilisateur, sans
  contenu inventé.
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

1. Lecture de la page de liste (une requête, délai 20 s, redirections refusées). Seuls les liens
   `https://www.brvm.org/sites/default/files/boc_….pdf` dont la date du titre correspond à celle du
   fichier sont retenus (`src/lib/market/boc/listing.ts`).
2. Seuls les bulletins **pas encore importés** sont téléchargés (table `market_sessions`), au plus 3
   par passage, sur les 30 derniers jours ouvrés. Contrôles : signature `%PDF-`, taille ≤ 20 Mo.
3. Extraction du texte avec positions (`unpdf`), puis lecture des colonnes par alignement sur les
   en-têtes (`src/lib/market/boc/parse.ts`) : cours précédent, ouverture, clôture, variation du jour,
   volume, valeur échangée, cours de référence, variation depuis janvier, dernier dividende net et
   date, rendement net, PER, suspension ; indices (Composite, 30, Prestige, Principal, Composite
   rendement global et 7 indices sectoriels) ; capitalisation, volume et valeur du marché, nombre de
   hausses, baisses et inchangés.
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

Gestion des cas particuliers, consignés dans Admin > Sources (journal des 300 dernières tentatives) :

| Situation | Comportement |
|---|---|
| BOC pas encore publié (souvent publié le soir, parfois le lendemain matin) | « En attente », nouvel essai au passage suivant (6 passages entre 16 h 20 et 14 h 40 le lendemain, heure GMT) |
| Jour férié | Aucun bulletin : rien à faire. Alerte aux administrateurs seulement après 3 jours ouvrés sans nouveau BOC |
| Changement de format du PDF | « Format non reconnu », aucune écriture, alerte immédiate aux administrateurs (application + téléphone) |
| Site BRVM injoignable | « Erreur », source marquée en erreur, alerte après 3 échecs consécutifs |

Lancement manuel : Admin > Sources > « Importer le dernier BOC ». Lecture d'un PDF en local, sans
base de données : `npx tsx scripts/boc-lire.mts boc_20261209_2.pdf`.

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

### Fonctionnement actuel (sans prestataire intégré)

1. L'utilisateur choisit une offre (Profil > Abonnement). Les canaux proposés sont ceux que vous avez
   ouverts :
   - le **lien de paiement** de l'offre (Admin > Paiements, champ lien d'achat, https) ;
   - et/ou les **instructions Mobile Money** de la variable `PAYMENT_INSTRUCTIONS` (numéro, bénéficiaire).
   Sans canal, l'interface indique que le paiement n'est pas encore disponible.
2. Après paiement, l'utilisateur envoie une **demande** avec le moyen utilisé et la référence de la transaction.
3. Un administrateur **vérifie lui-même** le paiement (relevé Mobile Money, tableau de bord de la
   boutique), puis valide ou refuse dans Admin > Paiements. La validation active l'abonnement pour la
   durée choisie et notifie l'utilisateur ; elle est journalisée.

Aucun paiement n'est confirmé automatiquement et aucune donnée de carte ne transite par BRVM PILOT.

L'ebook et l'accompagnement sont vendus sur la boutique externe. Les liens se règlent dans
Admin > Ebook. La table `ebook_orders` reste vide tant qu'aucune intégration vérifiée ne l'alimente.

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

Utilisations : alerte à `LEGAL_CONTACT_EMAIL` à chaque message du formulaire de contact (le contenu
du message n'est pas recopié dans l'e-mail) et e-mail à l'utilisateur après la décision sur une
demande d'abonnement. Les e-mails d'authentification (confirmation, mot de passe oublié) sont envoyés
par Supabase Auth : configurez son SMTP (voir [DEPLOIEMENT.md](DEPLOIEMENT.md)).

## Mentions légales

`LEGAL_PUBLISHER_NAME`, `LEGAL_PUBLISHER_DETAILS` (forme juridique, RCCM…), `LEGAL_ADDRESS`,
`LEGAL_CONTACT_EMAIL`, `LEGAL_PUBLICATION_DIRECTOR`, `LEGAL_HOSTING`. Elles alimentent
`/mentions-legales` et `/confidentialite`. Tant qu'une valeur est vide, la page affiche « À compléter
par l'éditeur avant la mise en ligne ». Ces informations ne sont jamais devinées.

## Communauté

Les liens TikTok, WhatsApp et Facebook de la page Contact sont définis dans `src/lib/legal.ts`
(`COMMUNITY_LINKS`).
