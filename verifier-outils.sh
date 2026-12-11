#!/usr/bin/env bash
# Vérifie les outils de développement disponibles dans l'environnement.
# Usage : bash verifier-outils.sh

ok()  { printf "  \033[32mOK\033[0m   %-12s %s\n" "$1" "$2"; }
nok() { printf "  \033[31mABSENT\033[0m %-12s\n" "$1"; }

check() {
  local name="$1"; shift
  if command -v "$name" >/dev/null 2>&1; then
    ok "$name" "$("$@" 2>/dev/null | head -1)"
  else
    nok "$name"
  fi
}

echo "Langages et gestionnaires de paquets"
check node    node --version
check npm     npm --version
check pnpm    pnpm --version
check yarn    yarn --version
check bun     bun --version
check tsc     tsc --version
check python3 python3 --version
check uv      uv --version
check go      go version
check cargo   cargo --version

echo "Bases de données"
check sqlite3 sqlite3 --version
check psql    psql --version

echo "Outils"
check git     git --version
check gh      gh --version
check docker  docker --version
check ffmpeg  ffmpeg -version

echo "Navigateur de test (Playwright + Chromium)"
if node -e "require('playwright')" >/dev/null 2>&1 || NODE_PATH="$(npm root -g)" node -e "require('playwright')" >/dev/null 2>&1; then
  ok playwright "chromium préinstallé"
else
  nok playwright
fi

echo "Service Docker"
if docker info >/dev/null 2>&1; then ok dockerd "en marche"; else echo "  (arrêté : lancer 'dockerd &' si besoin)"; fi
