#!/usr/bin/env bash
# TEMPORÁRIO: liga e desliga o Atlas várias vezes e pergunta ao Android por que o app foi encerrado. Sai antes de mesclar.
set -uo pipefail
V="$1"; PKG=br.com.atlas.provas; mkdir -p diag; mortes=0; voltas=0
adb install -r android/app/build/outputs/apk/debug/app-debug.apk >/dev/null; adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS || true
pid() { timeout 15 adb shell pidof "$PKG" 2>/dev/null | tr -d '\r' || true; }
for vez in 1 2 3 4 5 6 7 8; do
  timeout 15 adb shell am force-stop "$PKG"; timeout 15 adb logcat -b all -c || true
  timeout 40 adb shell am start -W -n "$PKG/.MainActivity" --ez atlas_ligar true >/dev/null || { echo "DIAG $V volta $vez: o aparelho não respondeu"; break; }
  timeout 15 adb forward tcp:8080 tcp:8080 >/dev/null
  for _ in $(seq 1 40); do curl -fsS -m 2 http://127.0.0.1:8080/api/health >/dev/null 2>&1 && break; sleep 1; done
  sleep $((vez % 3 * 2)); antes=$(pid)
  timeout 40 adb shell am start --activity-clear-top -n "$PKG/.MainActivity" --ez atlas_desligar true >/dev/null
  morto=""; for s in $(seq 1 14); do sleep 2; agora=$(pid); [ "$agora" = "$antes" ] || { morto=$((s * 2)); break; }; done
  voltas=$((voltas + 1))
  if [ -n "$morto" ]; then
    mortes=$((mortes + 1)); echo "DIAG $V volta $vez: app encerrado ${morto}s depois de desligar (era $antes, agora '${agora}')"
    timeout 20 adb shell dumpsys activity exit-info "$PKG" | sed -n '/ApplicationExitInfo #0/,/ApplicationExitInfo #1/p' | head -14 | sed "s/^/SAIDA $V /"
    timeout 20 adb logcat -d -b crash -v brief | tail -45 | sed "s/^/CRASH $V /"
    timeout 20 adb logcat -d -b main,system,events -v time | grep -E "am_kill|am_proc_died|am_crash|am_anr|lowmemorykiller|Force finishing|chromium|ANR in|Killing|Process .*$PKG" | tail -25 | cut -c1-240 | sed "s/^/LOG $V /"
  else echo "DIAG $V volta $vez: vivo"; fi
done
echo "RESULTADO $V: $mortes mortes em $voltas voltas"
