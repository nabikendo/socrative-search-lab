#!/usr/bin/env bash
# Teste do aviso de versão nova no app, num emulador já ligado, com uma página de releases de mentira.
# Confere na tela: sem aviso quando não há versão nova ou falta o APK, aviso guardado sem Internet,
# bloqueio com o Atlas ligado no celular e o convite para baixar.
set -euo pipefail
APK="${1:?caminho do APK}"
PKG=br.com.atlas.provas
OUT=capturas-android
FAKE="$(mktemp -d)"
mkdir -p "$OUT"
python3 -m http.server 8099 --directory "$FAKE" >/dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null || true' EXIT

release() { # versão, nome do arquivo anexado
  printf '{"tag_name":"v%s","draft":false,"prerelease":false,"assets":[{"name":"%s","state":"uploaded","size":72610923}]}' "$1" "$2" > "$FAKE/latest"
}
screen() { adb shell uiautomator dump /sdcard/tela.xml >/dev/null 2>&1 || true; adb shell cat /sdcard/tela.xml 2>/dev/null || true; }
shot() {
  adb exec-out screencap -p > "$OUT/$1.png"
  # também no registro, para quem não consegue baixar o artefato (como em capturas.yml)
  base64 -w 3000 "$OUT/$1.png" | sed "s|^|ATLASIMG $1.png |"
}
wait_for() { for _ in $(seq 1 20); do if screen | grep -qiF -- "$1"; then echo "ok: na tela, \"$1\""; return 0; fi; sleep 1; done; echo "FALHOU: não apareceu \"$1\""; screen | grep -o 'text="[^"]*"' | head -40; shot falha; return 1; }
absent() { if screen | grep -qiF -- "$1"; then echo "FALHOU: apareceu \"$1\""; shot falha; return 1; fi; echo "ok: não aparece \"$1\""; }
scroll_down() { adb shell input swipe 540 1700 540 900 300; sleep 1; }
tap() { # toca no elemento cujo texto contém $1, sem ligar para maiúsculas (rola a tela se precisar)
  local bounds="" any='[^"]*'
  [ "${2:-}" = exato ] && any='' # botões: "Baixar" também está no texto do aviso
  for _ in $(seq 1 6); do
    bounds=$(screen | grep -oiE "text=\"$any$1$any\"[^>]*bounds=\"\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]\"" | head -1 | grep -oE '[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+' | tr -c '0-9\n' ' ' || true)
    [ -n "$bounds" ] && break
    scroll_down
  done
  [ -n "$bounds" ] || { echo "FALHOU: não achei \"$1\" para tocar"; shot falha; return 1; }
  read -r x1 y1 x2 y2 <<< "$(echo $bounds)"
  adb shell input tap $(((x1 + x2) / 2)) $(((y1 + y2) / 2))
}
open_app() { adb shell am force-stop "$PKG"; adb shell am start -W -n "$PKG/.MainActivity" --es atlas_versoes "$1" "${@:2}" >/dev/null; }
API=http://10.0.2.2:8099/latest

# tela do tamanho de um celular comum (o emulador padrão tem 320x640)
adb shell wm size 1080x2280
adb shell wm density 420

adb install -r "$APK" >/dev/null
adb shell pm clear "$PKG" >/dev/null
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS || true
INSTALLED=$(adb shell dumpsys package "$PKG" | grep -m1 versionName | sed 's/.*=//' | tr -d '\r ')
echo "Versão instalada: $INSTALLED"

echo "--- mesma versão: sem aviso"
release "$INSTALLED" "Atlas-Android-$INSTALLED.apk"
open_app "$API"; sleep 4
absent "disponível: atualizar"
tap "Buscar atualização"
scroll_down
wait_for "Nenhuma versão nova"

echo "--- versão nova ainda sem o APK: sem aviso"
adb shell pm clear "$PKG" >/dev/null
release 99.0.0 Atlas-Linux.zip
open_app "$API"; sleep 4
absent "disponível: atualizar"

echo "--- versão nova com o APK: avisa sozinho"
adb shell pm clear "$PKG" >/dev/null
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS || true
release 99.0.0 Atlas-Android-99.0.0.apk
open_app "$API"
wait_for "Atlas 99.0.0 disponível: atualizar"
shot 1-aviso
tap "disponível: atualizar"
wait_for "73 MB"
shot 2-baixar
tap "Depois" exato

echo "--- sem Internet: o aviso continua, e buscar explica"
open_app "http://10.0.2.2:8098/nada"
wait_for "Atlas 99.0.0 disponível: atualizar"
tap "Buscar atualização"
scroll_down
wait_for "Conecte o aparelho à Internet"

echo "--- Atlas ligado neste celular: não oferece baixar"
open_app "$API" --ez atlas_ligar true
adb forward tcp:8080 tcp:8080
for _ in $(seq 1 60); do curl -fsS -m 2 http://127.0.0.1:8080/api/health >/dev/null 2>&1 && break; sleep 2; done
curl -fsS -m 2 http://127.0.0.1:8080/api/health >/dev/null
sleep 3
# ao ligar, o app abre o painel sozinho: volta para a tela inicial sem desligar
adb shell am start --activity-clear-top -n "$PKG/.MainActivity" --es atlas_versoes "$API" >/dev/null
wait_for "Atlas 99.0.0 disponível: atualizar"
tap "disponível: atualizar"
wait_for "O Atlas está ligado neste celular"
absent "Baixar"
shot 3-atlas-ligado
curl -fsS -m 2 http://127.0.0.1:8080/api/health >/dev/null && echo "ok: o Atlas continua ligado"
tap "OK" exato

echo "--- Atlas desligado: Baixar abre o APK no navegador"
adb shell am start --activity-clear-top -n "$PKG/.MainActivity" --es atlas_versoes "$API" --ez atlas_desligar true >/dev/null
sleep 4
adb logcat -c || true
tap "disponível: atualizar"
wait_for "73 MB"
tap "Baixar" exato
sleep 3
adb logcat -d | grep -E 'START u0 .*android.intent.action.VIEW.*dat=https://github.com' | head -1 | grep . || { echo "FALHOU: não abriu o endereço do APK"; shot falha; exit 1; }

echo "--- página de releases de verdade (só informa)"
adb shell pm clear "$PKG" >/dev/null
adb shell am start -W -n "$PKG/.MainActivity" >/dev/null; sleep 8
screen | grep -oE 'text="Atlas [0-9.]+ disponível: atualizar"' || echo "sem resposta do GitHub nesta execução"
echo "Aviso de versão nova conferido."
