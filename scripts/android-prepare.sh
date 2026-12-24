#!/usr/bin/env bash
# Junta no projeto Android o que o celular precisa para rodar o Atlas sozinho:
#   assets/atlas-server.zip  -> servidor (server.mjs, lib, shared, dist e as dependências de produção)
#   jniLibs/<abi>/           -> Node.js para Android (scripts/android-node.sh)
# Uso: scripts/android-prepare.sh [arquiteturas]   (padrão: "aarch64 arm"; "x86_64" serve para o emulador)
# Antes: npm ci && npm run build.
set -euo pipefail
cd "$(dirname "$0")/.."
ARCHS="${1:-aarch64 arm}"
APP=android/app/src/main
[ -f dist/index.html ] || { echo "Falta a pasta dist: rode npm run build." >&2; exit 1; }

STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT
mkdir -p "$STAGE/atlas"
cp -R server.mjs lib shared dist package.json package-lock.json "$STAGE/atlas/"
(cd "$STAGE/atlas" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund >/dev/null && rm -rf node_modules/electron-updater node_modules/builder-util-runtime package-lock.json)
mkdir -p "$APP/assets"
rm -f "$APP/assets/atlas-server.zip"
(cd "$STAGE/atlas" && zip -qr -9 "$OLDPWD/$APP/assets/atlas-server.zip" .)
echo "Servidor: $(du -h "$APP/assets/atlas-server.zip" | cut -f1)"

for arch in $ARCHS; do
  case "$arch" in
    aarch64) abi=arm64-v8a ;;
    arm) abi=armeabi-v7a ;;
    x86_64) abi=x86_64 ;;
    *) echo "Arquitetura desconhecida: $arch" >&2; exit 1 ;;
  esac
  rm -rf "$APP/jniLibs/$abi"
  bash scripts/android-node.sh "$arch" "$APP/jniLibs/$abi"
done
