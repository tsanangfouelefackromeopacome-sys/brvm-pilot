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

Par défaut, `MARKET_DATA_PROVIDER=demo` : les cours et indices affichés sont ceux du seed, **fictifs**,
marqués `is_demo` et signalés par un badge sur chaque écran. Rien n'est récupéré sur Internet.

BRVM PILOT ne suppose l'existence d'aucune API publique officielle et **ne fait pas de scraping**. Pour
afficher des cours réels, il faut un accord avec la BRVM ou un fournisseur de données licencié.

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
