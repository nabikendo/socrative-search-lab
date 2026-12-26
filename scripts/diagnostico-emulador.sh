#!/usr/bin/env bash
# TEMPORÁRIO: abre o painel na primeira vez e mede se o aparelho continua respondendo. Sai antes de mesclar.
set -uo pipefail
V="$1"; PKG=br.com.atlas.provas; mkdir -p diag
adb shell wm size 1080x2280; adb shell wm density 420
adb install -r android/app/build/outputs/apk/debug/app-debug.apk >/dev/null
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS || true
QEMU=$(pgrep -f 'qemu-system' | head -1); cpu() { awk '{print int(($14+$15)/100)}' "/proc/$QEMU/stat" 2>/dev/null || echo morto; }
adb shell am start -W -n "$PKG/.MainActivity" --ez atlas_ligar true >/dev/null
adb forward tcp:8080 tcp:8080
for _ in $(seq 1 40); do curl -fsS -m 2 http://127.0.0.1:8080/api/health >/dev/null 2>&1 && break; sleep 1; done
start=$(date +%s); alive=sim
for i in $(seq 1 10); do
  before=$(cpu); t=$(date +%s%N)
  if timeout 25 adb exec-out screencap -p > "diag/$i.png" 2>/dev/null && [ -s "diag/$i.png" ]; then r=ok; mudo=0; else r=SEM-RESPOSTA; mudo=$((${mudo:-0} + 1)); fi
  echo "DIAG $V +$(( $(date +%s) - start ))s foto $i: $r em $(( ($(date +%s%N) - t) / 1000000 )) ms, CPU do emulador $before→$(cpu) s, memória $(awk '/VmRSS/{print int($2/1024)}' /proc/$QEMU/status 2>/dev/null || echo morto) MB"
  kill -0 "$QEMU" 2>/dev/null || { alive=NAO; break; }
  [ "$mudo" -ge 2 ] && { alive=TRAVADO; break; }
  sleep 3
done
timeout 20 adb logcat -d 2>/dev/null | grep -E " chromium: |ANR in" | tail -40 | sed "s/^/LOG $V /"
echo "RESULTADO $V: emulador vivo=$alive"
