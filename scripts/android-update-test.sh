#!/usr/bin/env bash
# Teste da atualização dentro do app, num emulador já ligado, com uma página de releases de mentira e uma versão nova
# de verdade (o segundo APK, com a mesma assinatura). Confere: sem aviso quando não há versão nova ou falta o APK;
# aviso guardado sem Internet; nada de instalar com alunos na prova; arquivo danificado recusado; e, no fim, baixar,
# permitir, instalar e encontrar a turma no lugar, sem passar pelo navegador.
set -euo pipefail
APK="${1:?caminho do APK}"
NEW="${2:?caminho do APK mais novo (99.0.0)}"
PKG=br.com.atlas.provas
OUT=capturas-android
FAKE="$(mktemp -d)"
mkdir -p "$OUT"
cp "$NEW" "$FAKE/novo.apk"
python3 -m http.server 8099 --directory "$FAKE" >/dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null || true' EXIT
SIZE=$(stat -c %s "$NEW")
SHA=$(sha256sum "$NEW" | cut -d' ' -f1)

release() { # versão, nome do arquivo anexado, SHA-256
  printf '{"tag_name":"v%s","draft":false,"prerelease":false,"assets":[{"name":"%s","state":"uploaded","size":%s,"digest":"sha256:%s"}]}' "$1" "$2" "$SIZE" "${3:-$SHA}" > "$FAKE/latest"
}
source "$(dirname "$0")/android-tela.sh"
API=http://10.0.2.2:8099/latest
NOWHERE=http://10.0.2.2:8098/nada
open_app() { # endereço da consulta e comandos do teste
  adb shell am force-stop "$PKG"
  adb shell am start -W -n "$PKG/.MainActivity" --es atlas_versoes "$1" --es atlas_arquivo http://10.0.2.2:8099/novo.apk "${@:2}" >/dev/null
  until_healthy
  page_is '!document.querySelector("#app").hidden' true
}
fresh() { adb shell pm clear "$PKG" >/dev/null; adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS || true; }
installed() { adb shell dumpsys package "$PKG" | grep -m1 versionName | sed 's/.*=//' | tr -d '\r '; }
CARD='document.querySelector("#tab-inicio .phone-update")'
card_is() { page_is "($CARD.hidden ? 'nenhum aviso' : $CARD.querySelector('$1')?.textContent) || 'vazio'" "$2"; }
folder_empty() { local left; left=$(adb shell run-as "$PKG" ls files/atualizacao 2>/dev/null | tr -d '\r' || true); [ -z "$left" ] || { echo "FALHOU: sobrou $left"; return 1; }; }
top_activity() { adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' || true; }
top_is() { # espera a tela da frente ser esta: parte do nome, segundos, o que dizer se não abrir
  # uma consulta só por vez: ao trocar de tela, o Android passa um instante sem nenhuma na frente
  local got=""
  for _ in $(seq 1 "$2"); do
    got=$(top_activity)
    if grep -qiE "$1" <<< "$got"; then echo "ok: na frente,$got"; return 0; fi
    sleep 1
  done
  echo "FALHOU: $3"; echo "$got"; shot falha; return 1
}

phone_size
adb forward tcp:8080 tcp:8080
adb install -r "$APK" >/dev/null
fresh
OLD=$(installed)
echo "Versão instalada: $OLD"

echo "--- mesma versão: sem aviso, e buscar responde"
release "$OLD" "Atlas-Android-$OLD.apk"
open_app "$API"; sleep 3
seen_welcome
card_is .headline "nenhum aviso"
go configuracoes
page_tap '[data-section=about]'; sleep 1
page_tap '#settings-panel .phone-update .btn'
page_is 'document.querySelector("#settings-panel .phone-update .caption")?.textContent || "nada"' "Você já tem a versão mais nova ($OLD)."

echo "--- versão nova ainda sem o APK: sem aviso"
fresh
release 99.0.0 Atlas-Linux.zip
open_app "$API"; sleep 3
card_is .headline "nenhum aviso"

echo "--- sem Internet: buscar explica"
fresh
open_app "$NOWHERE"
seen_welcome
go configuracoes
page_tap '[data-section=about]'; sleep 1
page_tap '#settings-panel .phone-update .btn'
page_is 'document.querySelector("#settings-panel .phone-update .caption")?.textContent || "nada"' "Não foi possível buscar agora. Conecte o aparelho à Internet e tente de novo."

echo "--- versão nova com o APK: avisa sozinho, e o aviso fica guardado sem Internet"
fresh
release 99.0.0 Atlas-Android-99.0.0.apk
open_app "$API"
seen_welcome
page 'fetch("/api/classes",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Turma guardada",roster:[{number:"1",name:"Ana"}]})}).then(r=>String(r.status))'
card_is .headline "Atlas 99.0.0 disponível"
shot atualizar-1-aviso
open_app "$NOWHERE"
card_is .headline "Atlas 99.0.0 disponível"

echo "--- com o Atlas ligado para os alunos: não atualiza"
open_app "$API" --ez atlas_ligar true
page_is 'JSON.parse(AtlasPhone.state()).lan' on
page_is "$CARD.querySelector('.btn').disabled" true
shot atualizar-2-atlas-ligado
page 'AtlasPhone.downloadUpdate(); "tentou"'
sleep 2
page_is 'JSON.parse(AtlasPhone.state()).update.phase' idle

echo "--- arquivo diferente do publicado: recusa e apaga"
fresh
release 99.0.0 Atlas-Android-99.0.0.apk "$(printf '0%.0s' $(seq 1 64))"
open_app "$API"
seen_welcome
card_is .headline "Atlas 99.0.0 disponível"
page "$CARD.querySelector('.btn').click(); 'baixar'"
card_is .caption "O arquivo chegou danificado. Tente de novo."
folder_empty; echo "ok: nada ficou guardado"

echo "--- baixar, permitir e instalar"
fresh
release 99.0.0 Atlas-Android-99.0.0.apk
open_app "$API"
seen_welcome
page 'fetch("/api/classes",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Turma guardada",roster:[{number:"1",name:"Ana"}]})}).then(r=>String(r.status))'
card_is .headline "Atlas 99.0.0 disponível"
adb logcat -c || true
page "$CARD.querySelector('.btn').click(); 'baixar'"
card_is .headline "Atlas 99.0.0 pronto para instalar"
shot atualizar-3-permitir
page "$CARD.querySelector('.btn').click(); 'instalar'"
top_is 'ManageExternalSources|settings' 15 "não abriu a permissão do Android"
for _ in $(seq 1 15); do screen | grep -q 'checkable="true"' && break; sleep 1; done # a chave já desenhada
shot atualizar-4-permissao
# liga a chave como a pessoa faria e volta: o app segue sozinho para o instalador
tap_node 'checkable="true"'
sleep 2
adb shell input keyevent KEYCODE_BACK
top_is packageinstaller 60 "o instalador do Android não abriu"
sleep 2
shot atualizar-5-instalador
tap "Update" exato
for _ in $(seq 1 60); do [ "$(installed)" = 99.0.0 ] && break; sleep 2; done
[ "$(installed)" = 99.0.0 ] || { echo "FALHOU: continua na versão $(installed)"; shot falha; exit 1; }
echo "ok: instalada a versão 99.0.0"
if adb logcat -d | grep -E 'START u0 .*android.intent.action.VIEW.*dat=http' | grep .; then echo "FALHOU: passou pelo navegador"; exit 1; fi
sleep 3
shot atualizar-6-instalada
adb shell am start -W -n "$PKG/.MainActivity" >/dev/null # pelo ícone, com o instalador ainda aberto
until_healthy
page_is '!document.querySelector("#app").hidden' true
page_is 'fetch("/api/classes").then(r=>r.json()).then(d=>d.classes[0]?.name||"nenhuma")' "Turma guardada"
card_is .headline "nenhum aviso"
folder_empty; echo "ok: o arquivo baixado foi apagado"
shot atualizar-7-depois

echo "--- página de releases de verdade (só informa)"
adb uninstall "$PKG" >/dev/null
adb install -r "$APK" >/dev/null
adb shell am start -W -n "$PKG/.MainActivity" >/dev/null
until_healthy; sleep 6
page 'JSON.parse(AtlasPhone.state()).update.version || "sem versão nova ou sem resposta do GitHub"' || true
echo "Atualização dentro do app conferida."
