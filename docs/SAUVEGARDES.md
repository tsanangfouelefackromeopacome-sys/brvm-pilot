# Sauvegardes de la base

Chaque nuit à 3 h 17 (heure d'Abidjan), une tâche GitHub copie **toute la base** de BRVM PILOT :
comptes des membres, portefeuilles, transactions, abonnements, contenus, cours, etc.

- La copie est **chiffrée** (AES-256) dans un fichier `.7z` protégé par votre phrase secrète.
  Le dépôt GitHub étant public, personne ne peut l'ouvrir sans cette phrase.
- Elle est conservée **60 jours** dans GitHub (onglet **Actions**).
- La page **Administration** affiche la date de la dernière sauvegarde. Si elle manque, une alerte
  arrive le matin dans les notifications des administrateurs.

Les espaces de fichiers (e-books, PDF envoyés) sont vides au 24/12/2026 : tout est dans la base.
Si des fichiers y sont déposés plus tard, gardez-en aussi une copie de votre côté.

## Mise en route (une seule fois, environ 5 minutes)

### 1. Récupérer le mot de passe de la base
1. Ouvrez [supabase.com/dashboard](https://supabase.com/dashboard) et le projet **brvm-pilot**.
2. Si vous connaissez le mot de passe choisi à la création du projet, notez-le.
3. Sinon : menu **Database** → **Settings** → **Reset database password** → **Generate a password**
   → copiez-le. (L'application n'utilise pas ce mot de passe : le changer ne la coupe pas.)

### 2. Choisir une phrase secrète
Au moins 20 caractères, par exemple 5 ou 6 mots sans lien entre eux avec un chiffre.
**Écrivez-la sur papier et gardez-la en lieu sûr** : sans elle, les sauvegardes ne peuvent pas être
ouvertes, et personne ne peut la retrouver pour vous.

### 3. Les enregistrer dans GitHub
1. Ouvrez [le dépôt sur GitHub](https://github.com/tsanangfouelefackromeopacome-sys/brvm-pilot).
2. **Settings** → **Secrets and variables** → **Actions** → **New repository secret**.
3. Premier secret : nom `SUPABASE_DB_PASSWORD`, valeur = le mot de passe de l'étape 1.
4. Deuxième secret : nom `BACKUP_PASSPHRASE`, valeur = la phrase secrète de l'étape 2.

### 4. Lancer une première sauvegarde
1. Onglet **Actions** → **Sauvegarde de la base** (à gauche) → **Run workflow** → **Run workflow**.
2. Après 2 à 3 minutes, une coche verte apparaît. La page Administration de l'application affiche
   alors « Dernière sauvegarde : … ».

## Récupérer une sauvegarde sur votre ordinateur

1. GitHub → onglet **Actions** → **Sauvegarde de la base** → cliquez sur une exécution (coche verte).
2. En bas, rubrique **Artifacts** : cliquez sur `brvm-pilot-sauvegarde-AAAA-MM-JJ` (fichier `.zip`).
3. Décompressez le `.zip` : vous obtenez le fichier `.7z`.
4. Ouvrez-le avec [7-Zip](https://www.7-zip.org) (Windows), Keka (Mac) ou ZArchiver (Android) et
   tapez la phrase secrète. Il contient `roles.sql`, `schema.sql`, `data.sql` et `LISEZMOI.txt`.

Conseil : une fois par mois, téléchargez une sauvegarde et rangez-la sur une clé USB ou un disque.
Copiez le fichier tel quel (le `.zip` ou le `.7z`) : il reste chiffré, donc sans danger si la clé est perdue.
Pour vérifier la phrase secrète, ouvrez l'archive avec 7-Zip et regardez la liste des fichiers,
**sans les extraire** : une fois extraits, `data.sql` et les autres sont lisibles par n'importe qui
(comptes, portefeuilles des membres). Si vous les avez extraits, supprimez-les puis videz la corbeille.

## Restaurer (en cas de perte de la base)

À faire par un développeur, dans un **projet Supabase neuf et vide** (jamais sur la base en service) :

```bash
PASSPHRASE='…' TARGET_DB_URL='postgresql://postgres.<nouveau-projet>:<mot-de-passe>@<hôte du pooler>:5432/postgres' \
  scripts/restaurer-sauvegarde.sh brvm-pilot-sauvegarde-AAAA-MM-JJ.7z
```

La restauration se fait en une seule opération (tout ou rien). Ensuite : mettre à jour les adresses
et clés Supabase dans Vercel (`NEXT_PUBLIC_SUPABASE_URL`, clés publique et secrète) et redéployer.

Méthode testée le 24/12/2026 : sauvegarde de la base locale, restauration dans un projet vide,
mêmes nombres de lignes dans toutes les tables vérifiées, connexion d'un membre avec son mot de passe,
règles d'accès (RLS) rétablies sur les 64 tables.

## Bon à savoir

- **Dépôt public et inactivité** : GitHub met en pause les tâches planifiées d'un dépôt public sans
  aucune modification pendant 60 jours. L'alerte du matin vous préviendra ; il suffit alors de cliquer
  sur **Enable workflow** dans l'onglet Actions.
- La sauvegarde n'écrit rien du contenu de la base dans le journal de GitHub.
- Scripts : `scripts/sauvegarde-base.sh` (sauvegarde) et `scripts/restaurer-sauvegarde.sh` (restauration).
  Tâche : `.github/workflows/sauvegarde.yml`. Journal : table `backup_runs`.
