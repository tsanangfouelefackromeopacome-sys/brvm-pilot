#!/usr/bin/env bash
# Sauvegarde complète de la base Supabase de BRVM PILOT, chiffrée.
#
# Utilisé chaque semaine par .github/workflows/sauvegarde.yml ; peut aussi être lancé à la main.
# Variables attendues :
#   DB_URL      adresse de connexion PostgreSQL (avec le mot de passe)
#   PASSPHRASE  phrase secrète de chiffrement (20 caractères au minimum)
#   OUT_DIR     dossier de sortie (facultatif, par défaut le dossier courant)
#
# Résultat : un seul fichier « brvm-pilot-sauvegarde-AAAA-MM-JJ.7z », chiffré en AES-256 (noms
# des fichiers compris). Il contient les rôles, la structure et toutes les données, comptes des
# membres inclus (schéma auth), selon la méthode de sauvegarde recommandée par Supabase.
# Rien du contenu de la base n'est affiché dans le journal (dépôt public).
set -euo pipefail

: "${DB_URL:?DB_URL manquant}"
: "${PASSPHRASE:?PASSPHRASE manquante}"
if [ "${#PASSPHRASE}" -lt 20 ]; then
  echo "La phrase secrète doit faire au moins 20 caractères." >&2
  exit 1
fi
command -v supabase >/dev/null || { echo "Supabase CLI introuvable." >&2; exit 1; }
command -v 7z >/dev/null || { echo "7-Zip (7z) introuvable." >&2; exit 1; }

OUT_DIR="${OUT_DIR:-$PWD}"
DATE="$(date -u +%Y-%m-%d)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/sauvegarde"
cd "$WORK/sauvegarde"

echo "1/4 Rôles"
supabase db dump --db-url "$DB_URL" -f roles.sql --role-only >/dev/null
echo "2/4 Structure"
supabase db dump --db-url "$DB_URL" -f schema.sql >/dev/null
echo "3/4 Données"
supabase db dump --db-url "$DB_URL" -f data.sql --use-copy --data-only \
  -x "storage.buckets_vectors" -x "storage.vector_indexes" >/dev/null

# Contrôles : fichiers non vides, tables essentielles présentes (aucun contenu affiché)
for f in roles.sql schema.sql data.sql; do
  [ -s "$f" ] || { echo "Fichier vide : $f" >&2; exit 1; }
done
for t in 'auth.users' 'public.profiles' 'public.transactions' 'public.portfolios' 'public.market_prices'; do
  grep -q "COPY \"\{0,1\}${t%%.*}\"\{0,1\}\.\"\{0,1\}${t#*.}\"\{0,1\} " data.sql || { echo "Table absente de la sauvegarde : $t" >&2; exit 1; }
done

cat > LISEZMOI.txt <<EOF
Sauvegarde de la base BRVM PILOT du ${DATE} (UTC)

roles.sql   rôles de la base
schema.sql  structure (tables, fonctions, règles d'accès)
data.sql    toutes les données, comptes des membres compris

Restauration dans un projet Supabase neuf (voir docs/SAUVEGARDES.md du dépôt) :
  psql --single-transaction --variable ON_ERROR_STOP=1 \\
    --file roles.sql --file schema.sql \\
    --command 'SET session_replication_role = replica' \\
    --file data.sql --dbname "<adresse de connexion du nouveau projet>"
ou plus simplement : scripts/restaurer-sauvegarde.sh
EOF

echo "4/4 Chiffrement"
mkdir -p "$OUT_DIR"
ARCHIVE="$OUT_DIR/brvm-pilot-sauvegarde-${DATE}.7z"
rm -f "$ARCHIVE"
# -mhe=on : les noms des fichiers sont chiffrés eux aussi
7z a -t7z -mx=9 -mhe=on -p"$PASSPHRASE" "$ARCHIVE" roles.sql schema.sql data.sql LISEZMOI.txt >/dev/null
# Vérification : l'archive s'ouvre avec la phrase secrète et son contenu est intact
7z t -p"$PASSPHRASE" "$ARCHIVE" >/dev/null
echo "Sauvegarde prête : $(basename "$ARCHIVE") ($(du -h "$ARCHIVE" | cut -f1))"
