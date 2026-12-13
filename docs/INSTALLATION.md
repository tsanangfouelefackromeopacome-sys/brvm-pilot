# Installation locale

## Prérequis

- **Node.js 22** (npm inclus)
- **Docker** (Docker Desktop, OrbStack ou Docker Engine) : Supabase local tourne dans des conteneurs
- Git

Le CLI Supabase est une dépendance du projet (`npx supabase …`) : aucune installation globale n'est nécessaire.

## 1. Dépendances

```bash
npm install
```

## 2. Base de données locale

```bash
npm run db:start
```

Le premier démarrage télécharge les images Docker (quelques minutes). Les services inutiles en
développement (Studio, Realtime, etc.) sont désactivés par le script ; pour Studio, lancez plutôt
`npx supabase start`.

Afficher l'URL et les clés locales (format `CLÉ=valeur`) :

```bash
npx supabase status -o env
```

## 3. Variables d'environnement

```bash
cp .env.example .env.local
```

Renseignez au minimum :

| Variable | Valeur locale |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `API_URL` affichée par `supabase status` (http://127.0.0.1:54321) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `PUBLISHABLE_KEY` (commence par `sb_publishable_`) |
| `SUPABASE_SECRET_KEY` | `SECRET_KEY` (commence par `sb_secret_`, serveur uniquement) |
| `CRON_SECRET` | une chaîne aléatoire d'au moins 16 caractères, par exemple `openssl rand -hex 24` |

Les autres variables sont facultatives : sans elles, les fonctions concernées s'affichent comme « non
configurées » au lieu d'être simulées. Voir [INTEGRATIONS.md](INTEGRATIONS.md).

`.env.local` est ignoré par Git. Ne le commitez jamais.

## 4. Schéma et données de démonstration

```bash
npm run db:reset
```

Cette commande applique les migrations de `supabase/migrations/` dans l'ordre, puis les seeds de
`supabase/seeds/` :

| Fichier | Contenu |
|---|---|
| `01_referentiel_marche.sql` | Sociétés cotées (référentiel à vérifier) et **cours fictifs** marqués `is_demo` |
| `02_inspiration_lexique.sql` | Publications, citations originales, lexique (conseils de Roméo Pacôme Tsanang en brouillon) |
| `03_academie.sql` | Les trois quiz d'origine (les cours et leçons viennent de la migration `20261222000200_academie_programme.sql`, générée depuis `content/academie/`) |
| `04_offres_actualites.sql` | Offres Premium et Expert, ebook, accompagnement, actualités de démonstration |
| `05_comptes_demo_local.sql` | Comptes de démonstration : **local uniquement** |

## 5. Lancer l'application

```bash
npm run dev
```

Ouvrez http://localhost:3000 et connectez-vous avec `demo@brvmpilot.local` / `DemoPilot2026`
(membre gratuit) ou `admin@brvmpilot.local` / `AdminPilot2026` (administrateur).

Les e-mails d'authentification envoyés en local (confirmation, réinitialisation) sont visibles dans
Mailpit : http://127.0.0.1:54324.

## 6. Vérifications

```bash
npm run lint && npm run typecheck && npm test
```

```bash
npm run test:db
```

```bash
npm run test:e2e
```

- `test:db` crée deux comptes jetables dans la base **locale**, vérifie l'isolement des données (RLS)
  et les droits, puis les supprime. Le test refuse de s'exécuter si l'URL Supabase n'est pas locale.
- `test:e2e` démarre `next dev` si aucun serveur ne tourne. Pour viser un build de production :
  `npm run build && npx next start -p 3000`, puis `PLAYWRIGHT_BASE_URL=http://localhost:3000 npm run test:e2e`.
- Si les navigateurs Playwright ne sont pas installés : `npx playwright install chromium`. Pour utiliser
  un Chromium existant : `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/chemin/vers/chrome`.

## Après une modification du schéma

1. Créez une migration : `npx supabase migration new nom_explicite`, puis écrivez le SQL (avec RLS).
2. Appliquez-la : `npm run db:reset`.
3. Régénérez les types : `npm run db:types`.
4. Ajoutez les cas d'accès correspondants dans `tests/db/rls.test.ts`.

## Problèmes fréquents

| Symptôme | Solution |
|---|---|
| « Supabase n'est pas configuré » | `NEXT_PUBLIC_SUPABASE_URL` ou `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` manquant dans `.env.local` ; redémarrez `npm run dev` |
| `supabase start` échoue | Docker n'est pas démarré, ou les ports 54321 à 54324 sont occupés (`npx supabase stop` puis relancer) |
| « Trop de tentatives de connexion » | Limitation anti-force brute (en mémoire) : attendez la fin de la fenêtre ou redémarrez le serveur de développement |
| Les tâches `/api/cron/*` répondent 503 | `CRON_SECRET` absent ou trop court (16 caractères minimum) |
