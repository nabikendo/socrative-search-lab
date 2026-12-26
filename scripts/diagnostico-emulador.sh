#!/usr/bin/env bash
# TEMPORÁRIO: abre o painel pela primeira vez, três vezes, e mede se o aparelho continua respondendo. Sai antes de mesclar.
set -uo pipefail
V="$1"; PKG=br.com.atlas.provas; mkdir -p diag
adb shell wm size 1080x2280; adb shell wm density 420
adb install -r android/app/build/outputs/apk/debug/app-debug.apk >/dev/null
QEMU=$(pgrep -f 'qemu-system' | head -1); vivas=0
for vez in 1 2 3; do
  timeout 20 adb shell pm clear "$PKG" >/dev/null; timeout 20 adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS || true
  timeout 40 adb shell am start -W -n "$PKG/.MainActivity" --ez atlas_ligar true >/dev/null
  timeout 20 adb forward tcp:8080 tcp:8080 >/dev/null
  for _ in $(seq 1 40); do curl -fsS -m 2 http://127.0.0.1:8080/api/health >/dev/null 2>&1 && break; sleep 1; done
  mudo=0; for i in 1 2 3 4 5 6; do
    if timeout 25 adb exec-out screencap -p > "diag/$vez-$i.png" 2>/dev/null && [ -s "diag/$vez-$i.png" ]; then mudo=0; else mudo=$((mudo + 1)); fi
    kill -0 "$QEMU" 2>/dev/null || { mudo=9; break; }
    [ "$mudo" -ge 2 ] && break
    sleep 3
  done
  echo "DIAG $V abertura $vez: parou na foto $i, sem resposta=$mudo"
  [ "$mudo" -ge 2 ] && break
  vivas=$((vivas + 1))
done
echo "RESULTADO $V: $vivas de 3 aberturas de pé"
