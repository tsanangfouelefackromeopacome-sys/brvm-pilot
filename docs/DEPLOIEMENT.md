# Déploiement (Vercel et Supabase)

Ce guide met BRVM PILOT en ligne avec **Supabase** (base de données, authentification) et **Vercel**
(application Next.js). Ces étapes demandent vos comptes et vos décisions : elles ne sont pas
automatisées.

> Avant toute mise en ligne publique : complétez les mentions légales (`LEGAL_*`), relisez les pages
> légales, et faites vérifier le positionnement réglementaire (application éducative, pas de conseil
> en investissement ni de réception d'ordres) par un juriste au fait de la réglementation AMF-UMOA.

## 1. Projet Supabase

1. Créez un projet sur https://supabase.com. Choisissez la région la plus proche de vos utilisateurs
   et conservez le mot de passe de la base dans un gestionnaire de mots de passe.
2. Liez le dépôt au projet, puis appliquez **toutes** les migrations :

```bash
npx supabase login
```

```bash
npx supabase link --project-ref VOTRE_REF_PROJET
```

```bash
npx supabase db push
```

`db push` applique les migrations de `supabase/migrations/` qui n'ont pas encore été appliquées
(10 à ce jour, de `20261210000100` à `20261215000100`). Il **n'exécute pas** les seeds.

### Données initiales

Exécutez les seeds 01 à 04, dans l'ordre, avec la chaîne de connexion du projet (Dashboard >
Connect) ou depuis l'éditeur SQL :

```bash
for f in 01_referentiel_marche 02_inspiration_lexique 03_academie 04_offres_actualites; do psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -1 -f "supabase/seeds/$f.sql"; done
```

- **N'exécutez jamais `05_comptes_demo_local.sql` en production** : ses mots de passe sont publics.
  Pour la même raison, n'utilisez jamais `supabase db push --include-seed` sur ce projet.
- Les cours du seed 01 sont **fictifs** et signalés comme tels. Le référentiel des sociétés (noms,
  secteurs, pays) est à vérifier auprès des publications officielles de la BRVM. Une fois une fiche
  vérifiée, passez `reference_verified` à `true` dans la table `companies` (éditeur SQL) : la fiche
  société cesse alors d'afficher l'avertissement « non encore vérifiée ».
- Les actualités de démonstration du seed 04 peuvent être archivées depuis Admin > Actualités.
- Les « Conseils de Roméo Pacôme Tsanang » sont créés en **brouillon** : à relire et valider avant publication.

### Authentification (Dashboard > Authentication)

| Réglage | Valeur |
|---|---|
| Site URL | `https://votre-domaine` (identique à `NEXT_PUBLIC_SITE_URL`) |
| Redirect URLs | `https://votre-domaine/**` (ajoutez l'URL Vercel de prévisualisation si besoin) |
| Confirm email | **Désactivé pendant la phase de test** (avec `AUTH_EMAILS=desactives`). À réactiver avec `AUTH_EMAILS=actifs` une fois un SMTP dédié configuré |
| Mot de passe | 8 caractères minimum, lettres et chiffres (aligné sur le formulaire d'inscription) |
| Modèles d'e-mails | Copiez sujet et contenu de `supabase/templates/confirmation.html`, `recovery.html`, `email_change.html` (sujets dans `supabase/config.jsonc`) |
| SMTP | Configurez un SMTP dédié (par exemple Resend) : le SMTP par défaut de Supabase est réservé aux essais et fortement limité |

Recommandé (selon votre offre Supabase) : protection contre les mots de passe divulgués, sauvegardes
avec restauration à un instant donné (PITR), et MFA sur le compte propriétaire du projet.

## 2. Application sur Vercel

1. Poussez le dépôt sur GitHub, puis importez-le dans Vercel (framework Next.js détecté).
2. Déclarez les variables d'environnement (Settings > Environment Variables) :

| Variable | Production |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://votre-domaine` |
| `NEXT_PUBLIC_SUPABASE_URL` | URL du projet Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clé publishable du projet |
| `SUPABASE_SECRET_KEY` | Clé secrète : **sensible**, jamais préfixée `NEXT_PUBLIC_` |
| `CRON_SECRET` | Aléatoire, 16 caractères minimum (`openssl rand -hex 32`) |
| `ANTHROPIC_API_KEY` | Pour activer l'assistant (sinon « non configuré ») |
| `AI_PROVIDER`, `AI_MODEL`, `AI_DAILY_LIMIT_FREE`, `AI_DAILY_LIMIT_PREMIUM` | Voir `.env.example` |
| `MARKET_DATA_PROVIDER` | `boc` : cours réels lus dans le Bulletin Officiel de la Cote de la BRVM (gratuit). `demo` : données fictives |
| `PAYMENT_INSTRUCTIONS` | Instructions Mobile Money (facultatif) |
| `CHARIOW_API_KEY` (sensible) | Clé API de la boutique Chariow, permission `sales.read` seule : activation par numéro de commande. Voir `docs/INTEGRATIONS.md` |
| `CHARIOW_PULSE_SECRET` (sensible) | « Signing secret » du Pulse Chariow (`whsec_…`) : activation automatique à chaque vente |
| `EMAIL_PROVIDER`, `EMAIL_FROM`, `RESEND_API_KEY` | E-mails applicatifs (facultatif) |
| `AUTH_EMAILS` | `desactives` : inscription sans confirmation, mot de passe oublié traité par un administrateur (mot de passe temporaire). `actifs` : confirmation et réinitialisation par e-mail (SMTP requis). Doit correspondre au réglage « Confirm email » de Supabase |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (sensible), `VAPID_SUBJECT` | Notifications sur téléphone et ordinateur (Web Push, gratuit). Clés : `npx web-push generate-vapid-keys` ; sujet : l'adresse https du site |
| `LEGAL_PUBLISHER_NAME`, `LEGAL_PUBLISHER_DETAILS`, `LEGAL_ADDRESS`, `LEGAL_CONTACT_EMAIL`, `LEGAL_PUBLICATION_DIRECTOR`, `LEGAL_HOSTING` | Identité réelle de l'éditeur : **jamais inventée** |

3. Déployez, puis rattachez votre nom de domaine (Settings > Domains). HTTPS est fourni par Vercel ;
   l'application ajoute HSTS et `upgrade-insecure-requests` lorsqu'elle est servie en HTTPS.

### Tâches planifiées

`vercel.json` déclare ces tâches (horaires en UTC, donc heure d'Abidjan ; +1 h à Douala). Le plan
gratuit Hobby de Vercel autorise une exécution par jour et par tâche, à ±59 minutes près : l'import du
BOC est donc déclaré six fois.

| Route | Horaire | Rôle |
|---|---|---|
| `/api/cron/matin` | 06:17 tous les jours | Citation du jour, alertes dividendes, expiration des abonnements |
| `/api/cron/sync-marche` | 17:43 du lundi au vendredi | Synchronisation du flux de marché licencié (si configuré), import RSS en brouillon, puis notification « Bilan de la séance » (une seule par séance réelle, jamais avec les données de démonstration) |
| `/api/cron/boc/1` à `/api/cron/boc/6` | 16:20, 19:20, 22:20 (lun.–ven.), 07:40 et 11:40 (mar.–sam.), 14:40 (lun.–ven.) | Import du Bulletin Officiel de la Cote dès sa publication (avec `MARKET_DATA_PROVIDER=boc`), puis notification « Bilan de la séance ». Un passage sans nouveau bulletin ne fait rien |
| `/api/cron/actus/1` à `/api/cron/actus/16` | minute 05, de 06:05 à 21:05 | Publications officielles de la BRVM et de l'AMF-UMOA (une rubrique à tour de rôle) |
| `/api/cron/videos/1` à `/api/cron/videos/24` | minute 35, toutes les heures | Vidéothèque BRVM : nouvelles vidéos des chaînes suivies (et recherche YouTube si `YOUTUBE_API_KEY` est définie) |
| `/api/cron/sites-acteurs/1` et `/2` | lundi 03 h 23 et 04 h 23 UTC | Contrôle des liens des sites des acteurs agréés (le second passage reprend les sites restants) |

Vercel envoie automatiquement l'en-tête `Authorization: Bearer <CRON_SECRET>` quand la variable
`CRON_SECRET` est définie. Sans elle, les routes répondent 503 ; avec un mauvais secret, 401.
Déclenchement manuel pour tester :

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://votre-domaine/api/cron/matin
```

Sur l'offre gratuite de Vercel, chaque tâche ne s'exécute qu'une fois par jour et l'heure est
approximative. Un autre planificateur peut appeler ces routes avec le même en-tête.

## 3. Premier administrateur

1. Créez votre compte normalement sur `https://votre-domaine/inscription` et confirmez l'e-mail.
2. Dans l'éditeur SQL de Supabase :

```sql
update public.profiles set role = 'administrateur' where email = 'votre-adresse@exemple.com';
```

Les rôles suivants se gèrent ensuite dans Admin > Utilisateurs (chaque changement est journalisé).
Un membre ne peut jamais modifier son propre rôle : la colonne n'est pas modifiable par l'API.

## 4. Vérifications après la mise en ligne

- [ ] Inscription (accès immédiat si `AUTH_EMAILS=desactives`, sinon e-mail de confirmation), connexion, mot de passe oublié
- [ ] `/mentions-legales` et `/confidentialite` sans mention « à compléter »
- [ ] En-têtes de sécurité : `curl -sI https://votre-domaine | grep -i -E "content-security|strict-transport|x-frame"`
- [ ] Tâches planifiées : déclenchement manuel (réponse 200) ; Admin > Sources pour l'état des synchronisations
- [ ] Offres : lien de paiement ou instructions Mobile Money configurés (sinon l'interface indique « paiement non disponible »)
- [ ] Ebook et accompagnement : liens de la boutique dans Admin > Ebook
- [ ] Assistant : une question de test une fois `ANTHROPIC_API_KEY` renseignée
- [ ] Les comptes `@brvmpilot.local` n'existent **pas** en production
- [ ] Google : `/robots.txt` et `/sitemap.xml` répondent sur l'adresse officielle (voir section 6)

## 5. Mises à jour

1. Nouvelle migration : `npx supabase db push` **avant** de déployer la version de l'application qui en dépend.
2. Les migrations sont additives et transactionnelles. En cas de problème, corrigez par une nouvelle
   migration plutôt qu'en modifiant une migration déjà appliquée.
3. Vercel redéploie à chaque push sur la branche de production ; la CI doit être verte avant.

## 6. Référencement (Google)

- `/robots.txt` ouvre aux moteurs de recherche les seules pages publiques (accueil, tarifs, e-book,
  contact, pages légales, définitions du lexique) et ferme les espaces membres, l'administration,
  les pages de compte, `/api/` et `/videos/` (ce lien compte les clics : un robot fausserait la statistique).
- `/sitemap.xml` liste ces pages et chaque définition publiée du lexique (`/lexique/<terme>`). Il est
  régénéré au plus une fois par jour.
- Le site n'est ouvert à Google que sur l'adresse de `NEXT_PUBLIC_SITE_URL`. Sur toute autre adresse
  du même site (alias `*.vercel.app`, prévisualisations), `robots.txt` répond `Disallow: /` pour éviter
  les doublons. **Après le branchement d'un nom de domaine, mettre à jour `NEXT_PUBLIC_SITE_URL`**
  (sinon le nouveau domaine resterait fermé à Google), puis redéployer.
- Pour accélérer l'indexation : Google Search Console > Ajouter une propriété (l'adresse du site) >
  vérifier (balise ou DNS) > Sitemaps > saisir `sitemap.xml`.
