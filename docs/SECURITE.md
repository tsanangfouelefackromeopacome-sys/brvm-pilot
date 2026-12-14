# Sécurité

Ce document décrit le modèle de sécurité de BRVM PILOT, les contrôles en place, la façon dont ils sont
testés et ce qui reste à faire avant ou après la mise en ligne.

## Principes

1. **La base de données est la dernière ligne de défense.** Chaque table du schéma `public` a la RLS
   activée. Les contrôles de l'interface et des Server Actions s'ajoutent à la RLS, ils ne la remplacent pas.
2. **Aucun secret dans le navigateur ni dans le dépôt.** Seules l'URL Supabase et la clé publishable
   sont publiques. Les modules serveur importent `server-only` : une importation accidentelle depuis un
   composant client fait échouer le build.
3. **Moindre privilège.** Le client « service role » (qui contourne la RLS) n'est utilisé que par les
   tâches planifiées authentifiées, la suppression de compte et le blocage Auth d'un compte suspendu,
   toujours après une vérification en base.

## Données personnelles et isolement

| Données | Règle (RLS) |
|---|---|
| Profil | Lecture et modification par son propriétaire ; lecture par un administrateur. Colonnes `role` et `suspended` **non modifiables** par l'API (privilèges de colonnes) |
| Portefeuilles, transactions, dividendes perçus, listes de suivi, secteurs suivis, favoris | Propriétaire uniquement. L'insertion vérifie que le portefeuille visé appartient à l'utilisateur |
| Conversations IA | Propriétaire uniquement |
| Notifications | Lecture, marquage et suppression par le destinataire ; création par un administrateur |
| Paiements, abonnements, commandes | Lecture par le propriétaire ; écriture par un administrateur (fonctions SQL) |
| Messages de contact | Envoi par tous, avec statut initial imposé ; lecture et traitement par un administrateur |
| Journal d'audit (`admin_logs`) | Lecture par un administrateur ; **ajout seul** (UPDATE et DELETE révoqués) |
| Questions de quiz | Aucune lecture directe : les questions passent par une fonction qui **n'expose jamais les bonnes réponses** ; la correction se fait en base |
| Sources de données | Réservées aux administrateurs ; l'état public de la source de marché passe par `market_source_status()` (sans message d'erreur ni configuration) |
| Référentiel, cours, contenus publiés | Lecture publique ; écriture par un administrateur |
| Avis sur les acteurs agréés (`actor_reviews`) | Chaque membre lit, modifie et retire **son** avis ; un administrateur modère (il ne peut changer que le statut d'un avis). Statut « en attente » imposé en base à la création et après modification du commentaire. Le public n'en voit que des résumés (`actor_rating_summary`) et les commentaires publiés **sans auteur** (`actor_public_reviews`) ; rien n'est lisible sans compte |
| Vidéothèque (`video_channels`, `brvm_videos`, `video_playlists`, `video_playlist_items`) | Vidéos visibles et parcours actifs lisibles par les membres connectés (une vidéo masquée n'apparaît dans aucun parcours) ; chaînes et écriture réservées à l'administrateur ; collecte par le serveur (clé de service, jamais dans le navigateur) |

Les privilèges `TRUNCATE` et `TRIGGER` sont retirés aux rôles `anon` et `authenticated`, et les
fonctions de déclencheur ne sont pas appelables par l'API (migration `20261215000100_durcissement.sql`).

## Administration (trois niveaux)

1. **Serveur.** La mise en page `/admin` appelle `requireAdmin()` : un non-administrateur reçoit
   « Page introuvable ». Chaque Server Action d'administration revérifie le rôle (`getAdminContext`,
   qui interroge `is_admin()` en base).
2. **Base.** Les politiques d'écriture exigent `is_admin()`, qui exclut les comptes suspendus. Les
   fonctions sensibles (`admin_set_user_role`, `admin_set_user_suspended`, `admin_stats`,
   `admin_list_users`…) vérifient elles-mêmes le rôle et renvoient l'erreur `42501` sinon.
3. **Traçabilité.** Chaque opération d'administration est inscrite au journal d'audit (Admin > Journal).

Un administrateur ne peut ni retirer son propre rôle ni suspendre son propre compte (contrôlé en base). Une suspension bloque l'espace
membre (redirection vers `/compte-suspendu`) **et** la connexion dans Supabase Auth (bannissement) ;
la session en cours expire avec son jeton d'accès (une heure au plus).

## Authentification

- Supabase Auth : mots de passe de 8 caractères minimum avec lettres et chiffres ; liens à usage
  unique (`token_hash`) traités par `/auth/confirm` quand les e-mails sont actifs.
- **Phase de test (`AUTH_EMAILS=desactives`)** : pas de confirmation de l'adresse e-mail. Conséquences
  assumées : une adresse peut être saisie par quelqu'un d'autre que son propriétaire, et l'inscription
  indique qu'une adresse est déjà utilisée (Supabase renvoie une erreur explicite). La limitation de
  débit sur l'inscription reste active. Mot de passe oublié : un administrateur génère un mot de passe
  temporaire (12 caractères, `crypto.randomInt`), affiché une seule fois, jamais stocké ni journalisé ;
  l'action est journalisée (`mot_de_passe_temporaire`) et refusée pour soi-même et pour un administrateur.
- Messages d'erreur génériques : une connexion échouée ne révèle pas si le compte existe. Avec les
  e-mails actifs, l'inscription répond de la même façon pour une adresse déjà utilisée.
- Redirections après connexion limitées aux chemins internes (`safeRedirectPath`).
- Le proxy rafraîchit la session (cookies `httpOnly` gérés par `@supabase/ssr`) ; l'autorisation est
  toujours refaite côté serveur avec `getUser()`.

## Limitation de débit

| Action | Limite |
|---|---|
| Connexion | 20 tentatives par IP et 8 par adresse e-mail sur 15 min (une connexion réussie remet les compteurs à zéro) |
| Inscription, mot de passe oublié | 5 par IP sur 15 min |
| Formulaire de contact | 3 par IP sur 10 min, plus un champ piège (honeypot) |
| Assistant IA | Quota quotidien par utilisateur, compté **en base** (`AI_DAILY_LIMIT_*`) |
| Administration | Diffusions : 5 par heure ; synchronisations RSS : 6 par 10 min ; suggestions IA : 10 par heure |

Supabase Auth applique en plus ses propres limites (`supabase/config.jsonc` en local, Dashboard >
Authentication > Rate Limits en production).

**Limite connue :** hors quota IA, les compteurs sont en mémoire, donc propres à chaque instance du
serveur. Sur Vercel, ajoutez une limitation partagée avant une forte audience : règles de pare-feu
Vercel, ou un stockage Redis (par exemple Upstash) derrière `src/lib/rate-limit.ts`, dont l'interface
ne change pas.

## En-têtes HTTP

Posés par `next.config.ts` et `src/proxy.ts` sur toutes les pages :

- `Content-Security-Policy` avec un **nonce par requête** : seuls les scripts de l'application
  s'exécutent (`'strict-dynamic'`, aucun script tiers), `object-src 'none'`, `base-uri 'self'`,
  `form-action 'self'`, `frame-ancestors 'none'`. Seuls les lecteurs YouTube (nocookie) et Vimeo
  peuvent être intégrés. `'unsafe-eval'` n'est autorisé qu'en développement. Les styles en ligne restent
  autorisés : React les utilise pour les barres de progression et les graphiques.
- `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin`,
  `Permissions-Policy` (caméra, micro, géolocalisation, paiement et USB désactivés).
- En HTTPS : `Strict-Transport-Security` (2 ans) et `upgrade-insecure-requests`.
- `X-Powered-By` supprimé.

## Entrées, contenus et requêtes sortantes

- Toutes les entrées des Server Actions et des routes sont validées par des schémas Zod côté serveur.
  Les identifiants sont des UUID vérifiés, et les liens saisis par les administrateurs sont limités à
  https ou à des chemins internes.
- Aucun `dangerouslySetInnerHTML`. Le rendu des leçons utilise un convertisseur minimal qui produit
  des éléments React (gras, titres, listes), sans HTML ni liens.
- Flux RSS : protection contre la SSRF (https, hôtes privés et locaux refusés y compris après
  redirection, délai et taille bornés). Le texte importé est débarrassé de tout HTML.
- Les messages d'erreur techniques enregistrés ou renvoyés par les tâches planifiées sont nettoyés
  (paramètres d'URL, identifiants, jetons) par `redactErrorMessage`.
- Tâches planifiées : `Authorization: Bearer <CRON_SECRET>` comparé à temps constant ; sans secret
  configuré, les routes refusent tout (503).

## Paiements

Aucun paiement n'est simulé ni confirmé sans vérification humaine ou webhook signé. Aucune donnée de
carte n'est collectée ni stockée. La table `payments` impose qu'un paiement « réussi » porte une
confirmation (`validation_admin` ou `webhook_verifie`). Exigences pour une intégration future :
[INTEGRATIONS.md](INTEGRATIONS.md#intégrer-un-prestataire-agrégateur-mobile-money-ou-carte).

## Tests de sécurité automatisés

- `npm run test:db` : deux comptes jetables vérifient, contre la vraie base locale (PostgREST et RLS),
  l'isolement des portefeuilles et transactions, l'impossibilité d'écrire chez autrui ou en usurpant
  `user_id`, la protection des colonnes `role` et `suspended`, le refus des fonctions d'administration,
  l'absence d'accès anonyme aux données personnelles, la non-exposition des bonnes réponses des quiz
  et des erreurs des sources.
- `npm run test:e2e` : redirection des pages privées, en-têtes de sécurité et CSP, espace
  d'administration invisible pour un membre, suspension puis réactivation d'un compte, refus des liens
  externes dans les diffusions.
- Tests unitaires : CSP, nettoyage des erreurs, limitation de débit, analyse RSS et protection SSRF,
  validations Zod.

À chaque nouvelle table : RLS dans la migration, puis un cas d'accès dans `tests/db/rls.test.ts`.

## Avant la mise en ligne

- [ ] Secrets uniquement dans les variables Vercel ; `SUPABASE_SECRET_KEY` et `CRON_SECRET` marqués sensibles
- [ ] Comptes de démonstration absents de la base de production (ne jamais exécuter `05_comptes_demo_local.sql`)
- [ ] SMTP dédié et modèles d'e-mails configurés dans Supabase Auth
- [ ] MFA sur les comptes propriétaires Supabase, Vercel, GitHub et sur la boîte e-mail de l'administrateur
- [ ] Sauvegardes de la base (PITR selon l'offre) et procédure de restauration testée
- [ ] Limitation de débit partagée (voir plus haut) si l'audience le justifie
- [ ] Lancer les « Security Advisors » du Dashboard Supabase et traiter les alertes

## Signaler une vulnérabilité

Écrivez à l'adresse de `LEGAL_CONTACT_EMAIL`, ou via la page Contact (sujet « Autre »), sans divulguer
publiquement le détail avant correction.
