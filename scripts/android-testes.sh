#!/usr/bin/env bash
# Os três testes no emulador, um depois do outro. Um teste só se repete, e uma vez, quando o próprio Android diz que
# fechou o app porque o Google Play Services reiniciou (ver closed_by_play_services). Qualquer outra falha reprova.
set -uo pipefail
cd "$(dirname "$0")/.."
PKG=br.com.atlas.provas
OUT=capturas-android
source scripts/android-tela.sh
falhou=0
for teste in emulator update settings; do
  echo "=== $teste"
  bash "scripts/android-$teste-test.sh" "$@" && continue
  echo "=== $teste não passou"
  if closed_by_play_services; then echo "=== $teste, de novo"; bash "scripts/android-$teste-test.sh" "$@" && continue; closed_by_play_services || true; fi
  falhou=1
done
exit $falhou
