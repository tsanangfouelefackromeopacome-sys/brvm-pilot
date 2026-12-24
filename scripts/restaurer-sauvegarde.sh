#!/usr/bin/env bash
# Restauration d'une sauvegarde BRVM PILOT (fichier .7z produit par scripts/sauvegarde-base.sh)
# dans un projet Supabase NEUF et vide. Ne jamais lancer sur la base en service : la restauration
# recrée les tables et échoue (sans rien modifier) si elles existent déjà.
#
# Utilisation :
#   PASSPHRASE='…' TARGET_DB_URL='postgresql://…' scripts/restaurer-sauvegarde.sh brvm-pilot-sauvegarde-AAAA-MM-JJ.7z
#
# Prérequis : 7-Zip (7z) et psql.
set -euo pipefail

ARCHIVE="${1:?Indiquez le fichier .7z à restaurer}"
: "${PASSPHRASE:?PASSPHRASE manquante}"
: "${TARGET_DB_URL:?TARGET_DB_URL manquante (adresse de connexion du projet neuf)}"
command -v 7z >/dev/null || { echo "7-Zip (7z) introuvable." >&2; exit 1; }
command -v psql >/dev/null || { echo "psql introuvable." >&2; exit 1; }

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
7z x -p"$PASSPHRASE" -o"$WORK" "$ARCHIVE" >/dev/null
cd "$WORK"
for f in roles.sql schema.sql data.sql; do
  [ -s "$f" ] || { echo "Fichier manquant dans l'archive : $f" >&2; exit 1; }
done

# Tout ou rien : une seule transaction, arrêt à la première erreur.
# session_replication_role = replica : les déclencheurs ne se relancent pas pendant l'import.
psql --single-transaction --variable ON_ERROR_STOP=1 --quiet \
  --file roles.sql \
  --file schema.sql \
  --command 'SET session_replication_role = replica' \
  --file data.sql \
  --dbname "$TARGET_DB_URL"
echo "Restauration terminée."
