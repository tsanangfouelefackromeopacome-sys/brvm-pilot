# BRVM PILOT

> Comprendre les marchés. Maîtriser ses investissements. Construire son patrimoine.

BRVM PILOT est une plateforme **éducative** pour les investisseurs particuliers de l'UEMOA et du Cameroun :
suivi d'un portefeuille d'actions de la BRVM, calendrier des dividendes, académie, contenus d'inspiration,
actualités et assistant pédagogique propulsé par l'IA. Interface en français, montants en FCFA.

BRVM PILOT **n'est ni une SGI, ni une bourse, ni un conseiller en investissement agréé**. L'application ne
passe aucun ordre et ne fournit pas de conseil personnalisé. Cet avertissement figure dans l'interface.

## Ce qui est réel et ce qui ne l'est pas (encore)

| Domaine | État |
|---|---|
| Comptes, profils, rôles (Visiteur, Gratuit, Premium, Administrateur) | Réel : Supabase Auth et RLS |
| Portefeuille, transactions, PMP, plus-values, dividendes perçus | Réel : calculs sur les saisies de l'utilisateur |
| Cours et indices BRVM | **Données de démonstration fictives**, signalées partout par un badge. Un adaptateur pour un flux licencié est prêt : voir [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md) |
| Assistant PILOT IA | Réel dès qu'une clé Anthropic est fournie, côté serveur. Sans clé, il affiche « non configuré » |
| Abonnements Premium (2 500 FCFA/mois) et Expert (5 000 FCFA/mois), prix indicatifs | Demande, puis vérification manuelle par un administrateur. **Aucun paiement n'est simulé ni confirmé automatiquement** |
| Ebook et accompagnement | Vente sur la boutique externe (liens configurables dans l'administration) |
| Actualités | Rédigées dans l'administration, ou importées **en brouillon** depuis des flux RSS dont l'autorisation est documentée |
| Mentions légales | Structure complète. L'identité de l'éditeur reste « à compléter » tant que les variables `LEGAL_*` sont vides |

## Espaces de l'application

Accueil public et tarifs · Tableau de bord · Marché BRVM et fiches sociétés · Portefeuille ·
Dividendes · BRVM Inspiration (publications, citations, lexique, quiz, favoris) · Académie
(cours, leçons, quiz) · Assistant PILOT IA · Actualités · Ebook · Profil, paramètres et abonnement ·
Notifications · Administration (utilisateurs, paiements, messages, notifications, contenus, Académie,
ebook, sources de données, journal d'audit).

## Pile technique

Next.js 16 (App Router, Server Actions, React 19 et React Compiler) · TypeScript · Tailwind CSS 4 et
shadcn/ui · Supabase (PostgreSQL, Auth, RLS) · Zod et React Hook Form · SDK Anthropic (côté serveur
uniquement) · Vitest et Playwright.

## Démarrage rapide (local)

Prérequis : Node.js 22, Docker (pour Supabase local). Le détail est dans [docs/INSTALLATION.md](docs/INSTALLATION.md).

```bash
npm install
```

```bash
npm run db:start
```

```bash
cp .env.example .env.local
```

Recopiez dans `.env.local` l'URL et les clés affichées par `npx supabase status`, puis :

```bash
npm run db:reset
```

```bash
npm run dev
```

Ouvrez http://localhost:3000. Comptes de démonstration (**base locale uniquement**) :

| Compte | Mot de passe | Rôle |
|---|---|---|
| demo@brvmpilot.local | DemoPilot2026 | Gratuit |
| admin@brvmpilot.local | AdminPilot2026 | Administrateur |

## Scripts

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run build` puis `npm start` | Build et serveur de production |
| `npm run lint` · `npm run typecheck` | ESLint · TypeScript |
| `npm test` | Tests unitaires (Vitest) |
| `npm run test:db` | Tests d'intégration RLS et droits contre la base **locale** |
| `npm run test:e2e` | Parcours de bout en bout (Playwright) contre la base locale |
| `npm run db:start` · `db:stop` · `db:reset` | Supabase local (migrations puis données de démonstration) |
| `npm run db:types` | Régénère `src/lib/supabase/database.types.ts` |

La CI (`.github/workflows/ci.yml`) enchaîne lint, types, tests unitaires, build, puis tests RLS et
parcours e2e sur une Supabase locale jetable.

## Structure

```
src/
  app/            Routes : (marketing) public, (auth), (app) espace connecté, api/ (assistant, cron)
  components/     Composants par domaine (portfolio, market, academy, admin…) et ui/ (shadcn)
  lib/            Logique pure et configuration (finance, format, validation Zod, ai, market, news, security)
  server/         Code serveur uniquement : actions/ (Server Actions), queries/, jobs/ (tâches planifiées)
  proxy.ts        Session Supabase, redirections, Content-Security-Policy par requête
supabase/
  migrations/     Schéma, RLS, fonctions (appliquées dans l'ordre)
  seeds/          Données initiales ; 05_comptes_demo_local.sql : local uniquement
  templates/      Modèles d'e-mails d'authentification (français)
tests/
  db/             Tests RLS (base locale)
  e2e/            Tests Playwright
docs/             Installation, déploiement, intégrations, sécurité, décisions
```

## Documentation

- [docs/INSTALLATION.md](docs/INSTALLATION.md) : environnement local pas à pas
- [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md) : mise en ligne (Vercel et Supabase), tâches planifiées, premier administrateur
- [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md) : IA, données de marché, paiements, actualités, e-mails, mentions légales
- [docs/SECURITE.md](docs/SECURITE.md) : modèle de sécurité, contrôles en place, recommandations
- [docs/DECISIONS.md](docs/DECISIONS.md) : choix d'architecture et règles éditoriales

## Règles non négociables

- Aucune clé secrète dans le navigateur ni dans le dépôt. Seules l'URL Supabase et la clé publishable sont publiques.
- Aucune donnée boursière réelle inventée. Les données fictives sont toujours signalées comme telles.
- Aucun paiement simulé, aucune confirmation automatique sans prestataire vérifié. Aucun numéro de carte n'est stocké.
- Aucune citation attribuée sans source vérifiée. Aucun article protégé republié sans autorisation.
- Chaque utilisateur n'accède qu'à ses propres données (RLS, testée par `npm run test:db`).
