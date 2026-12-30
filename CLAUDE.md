# BRVM PILOT — consignes pour Claude

Lu automatiquement au début de chaque session. À tenir à jour quand une règle ou une façon de
travailler change. Le point sur ce qui reste à faire est dans `docs/A_FAIRE.md` : le lire en premier.

## Le propriétaire et la façon de répondre

- Roméo Pacôme Tsanang Fouelefack, investisseur et formateur BRVM (Cameroun), fondateur de l'application.
- Répondre **uniquement en français**, simplement, étape par étape.
- Ne demander une intervention humaine que si elle est indispensable : accès à un service externe,
  clé API, validation d'un paiement, décision réglementaire, autorisation de déploiement.
- Publication déjà autorisée : « rajoute tout, sans plus demander mon accord si tu veux publier ou pas…
  Lorsque c'est fait, tu me notifies ». Vérifier, publier, contrôler en ligne, puis prévenir.
- Améliorer ce qui existe sans changer ce qui est déjà validé. En cas de doute sur une information,
  ne pas l'insérer : ne jamais fournir d'information erronée aux utilisateurs.

## Règles absolues

- Ne jamais inventer de cours, de données boursières ni de chiffres BRVM réels. Données fictives
  seulement pour la démonstration, et clairement signalées.
- Ne jamais simuler une connexion à une API qui n'existe pas, ni un paiement ou sa confirmation.
  Ne jamais enregistrer de numéro de carte bancaire.
- Toutes les clés API restent côté serveur ; aucune clé secrète dans le navigateur ni dans le code
  (le dépôt est **public**). Ne jamais afficher la valeur d'un secret ni demander une clé dans la
  conversation.
- Chaque membre ne voit que son propre portefeuille et ses transactions (RLS). L'accès
  administrateur est protégé côté serveur et en base. Le client « service role » ne sert jamais aux
  requêtes d'un utilisateur.
- BRVM PILOT n'est ni une SGI, ni une bourse, ni un conseiller agréé : aucune recommandation d'achat
  ou de vente. Pas de citation attribuée sans vérification. Pas de republication d'articles protégés.
- Ne pas prétendre avoir fait une opération non exécutée. Pas de bouton décoratif sans fonction.
- brvm.org : respecter le robots.txt (10 s entre deux pages). Ne pas collecter Sikafinance.
- Ne jamais versionner de copie de la base, de données de membres ni de fichier de session.

## Publier

- Une poussée sur `main` déploie en production sur Vercel (www.brvmpilot.com). Travailler sur une
  branche, puis : `git fetch origin main && git merge-base --is-ancestor origin/main HEAD && git push origin HEAD:main`.
- Attendre l'état READY du déploiement (projet `prj_k44MQmnDmvUBc3yJ7agJEgPm6wJQ`, équipe
  `team_ygr3qy3Gts3LyOcj0lpe4zBI`) :
  `curl -s "https://api.vercel.com/v6/deployments?projectId=…&teamId=…&limit=1&target=production"`.
  Le jeton est enregistré dans l'environnement Claude (secret réseau « Vercel - jeton de déploiement »).
- Puis vérifier les pages en ligne (curl).
- Vercel est sur l'offre Hobby : une tâche planifiée à la minute X de l'heure H part à un moment
  quelconque de cette heure.

## Base de production (Supabase, projet `oagjjrvdfbpknygpfely`)

- Requêtes SQL par l'API de gestion : `POST https://api.supabase.com/v1/projects/oagjjrvdfbpknygpfely/database/query`
  avec `{"query": "…"}` (secret réseau « Supabase - jeton d'accès personnel »). Lecture par défaut.
- Une migration appliquée à la main s'écrit dans une transaction qui ajoute aussi sa ligne dans
  `supabase_migrations.schema_migrations (version, name)`. Les migrations sont dans `supabase/migrations`.
- Contrôles : `GET …/advisors/security` et `…/advisors/performance`.
- Sauvegarde chiffrée chaque nuit (GitHub Actions) : voir `docs/SAUVEGARDES.md`.

## Développement local

- `npx supabase start`, puis `npx supabase db reset` (données de démonstration). Comptes de démo :
  voir `docs/INSTALLATION.md`.
- Vérifications avant de publier :
  - `npx vitest run`
  - `npm run -s test:db` (base locale réinitialisée)
  - `npx tsc --noEmit -p .`
  - `npx eslint src tests --quiet`
  - e2e : `npx next build`, `npx next start -p 3100`, puis
    `PLAYWRIGHT_BASE_URL=http://localhost:3100 npx playwright test tests/e2e --reporter=line`
    (ajouter `PLAYWRIGHT_CHROMIUM_EXECUTABLE=…` si Chromium est ailleurs).
- Next.js 16 : `params` et `searchParams` sont des Promises. React Compiler actif : pas de composant
  défini dans un rendu. Graphiques Recharts chargés côté client (`ssr: false`).
- Ne lancer Prettier que sur les fichiers créés dans la session (sinon gros reformatage).

## Faits BRVM utiles

- Le Bulletin Officiel de la Cote donne ouverture, clôture et cours moyen, **pas de plus haut ni de
  plus bas** : chandeliers ouverture/clôture, aucun indicateur qui a besoin du plus haut et du plus bas
  (décision du propriétaire, 30/12/2026 : ne plus le proposer).
- Variation officielle de la séance : `market_prices.change_pct`.
- Capitaux propres SYSCOHADA au sens strict = total CP − subventions d'investissement − provisions
  réglementées.

## Où trouver quoi

| Sujet | Fichier |
| --- | --- |
| Ce qui reste à faire, fait récemment | `docs/A_FAIRE.md` |
| Sources de données, collectes, IA, paiements | `docs/INTEGRATIONS.md` |
| Déploiement, variables d'environnement | `docs/DEPLOIEMENT.md` |
| Sécurité | `docs/SECURITE.md` |
| Choix faits et pourquoi | `docs/DECISIONS.md` |
| Sauvegardes et restauration | `docs/SAUVEGARDES.md` |
| Guide PDF | `docs/guide/guide-utilisation.html` → `CHROMIUM_PATH=… node scripts/guide-pdf.mjs` |
| Sources des vidéos de présentation | dépôt privé `brvm-pilot-medias` (README) |
