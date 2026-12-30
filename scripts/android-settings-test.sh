#!/usr/bin/env bash
# Teste da abertura e da aparência, num emulador já ligado: o app abre direto no Início, com o Atlas só neste celular;
# liga e desliga pelo botão; o botão Voltar; a aparência no painel, na prova e num Atlas antigo no computador; e a
# troca do ícone, que não pode fechar o app.
set -euo pipefail
APK="${1:?caminho do APK}"
PKG=br.com.atlas.provas
OUT=capturas-android
FAKE="$(mktemp -d)"
mkdir -p "$OUT" "$FAKE/prova"
# página de um Atlas antigo: não conhece a aparência do app
echo '<!doctype html><html lang="pt-BR"><title>Atlas antigo</title><h1>Atlas antigo</h1></html>' > "$FAKE/prova/index.html"
python3 -m http.server 8097 --directory "$FAKE" >/dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null || true' EXIT
source "$(dirname "$0")/android-tela.sh"

NOWHERE=http://10.0.2.2:8098/nada # sem consulta de versões: a atualização tem o próprio teste
ENTRY=.MainActivity # a entrada na lista de apps: uma por ícone
home() { adb shell am start -W --activity-clear-top -n "$PKG/$ENTRY" --es atlas_versoes "$NOWHERE" "$@" >/dev/null; until_healthy; page_is 'document.querySelector("#tab-inicio .phone-card:not(.phone-update)") ? "Início" : "outra"' "Início"; }
LOOK='(r=>[r.dataset.theme||"sistema",r.dataset.fontSize,r.hasAttribute("data-high-contrast")?"contraste":"normal"].join(" "))(document.documentElement)'
TAB='document.querySelector("#app main > section:not([hidden])")?.id || "nenhuma"'
LAN='JSON.parse(AtlasPhone.state()).lan'
icon_is() { # a entrada ligada na lista de apps, depois de sair do app
  local got=""
  adb shell input keyevent KEYCODE_HOME
  for _ in $(seq 1 15); do
    got=$(adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER "$PKG" | tail -1 | tr -d '\r')
    [ "$got" = "$PKG/$1" ] && { echo "ok: na lista de apps, $1"; ENTRY="$1"; return 0; }
    sleep 1
  done
  echo "FALHOU: na lista de apps está $got, devia estar $1"; shot falha; return 1
}
connect() { page_tap .phone-connect; wait_for "Endereço do computador"; }
address() { # em Conectar ao computador: troca o endereço e entra na prova
  tap_node 'resource-id="br.com.atlas.provas:id/endereco"'
  sleep 1
  adb shell input keyevent KEYCODE_MOVE_END
  for _ in $(seq 1 24); do printf 'input keyevent KEYCODE_DEL\n'; done | adb shell
  adb shell input text "$1"
  # com o teclado aberto, Voltar só fecha o teclado
  if adb shell dumpsys input_method | grep -q 'mInputShown=true'; then adb shell input keyevent KEYCODE_BACK; fi
  sleep 1
  tap "Entrar na prova como aluno" exato
}
back() { adb shell input keyevent KEYCODE_BACK; sleep 1; }

phone_size
adb shell cmd uimode night no >/dev/null
adb uninstall "$PKG" >/dev/null 2>&1 || true # o teste da atualização deixa uma versão mais nova
adb install -r "$APK" >/dev/null
adb shell pm clear "$PKG" >/dev/null
# o emulador vem em inglês e o app segue o idioma do aparelho; aqui os textos são conferidos em português
adb shell cmd locale set-app-locales "$PKG" --locales pt-BR
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS || true
adb forward tcp:8080 tcp:8080

echo "--- o app abre direto no Início, com o botão de ligar"
home
shot abertura-1-boas-vindas
seen_welcome
page_is "$TAB" tab-inicio
page_is 'document.querySelector(".phone-power")?.textContent || "sem botão"' "Ligar o Atlas"
page_is "$LAN" off
look_is claro
shot abertura-2-inicio-claro

echo "--- ligar e desligar pelo botão"
page_tap .phone-power
page_is "$LAN" on
page_is 'document.querySelector(".phone-card.on .headline")?.textContent || "desligado"' "Atlas ligado"
page_is '/^\d+\.\d+\.\d+\.\d+:8080$/.test(document.querySelector(".phone-address")?.textContent)' true
network_is /api/health 200
shot abertura-3-ligado
page_tap '.phone-card.on .btn'
page_is 'document.querySelector(".confirm-dialog .headline")?.textContent || "sem pergunta"' "Desligar o Atlas?"
shot abertura-4-desligar
back # fecha a pergunta, e nada muda
page_is '!document.querySelector(".confirm-dialog")' true
page_is "$LAN" on
page_tap '.phone-card.on .btn'
page_tap '.confirm-dialog .btn.danger'
page_is "$LAN" off
network_is /api/health recusado
healthy && echo "ok: o painel do celular continua"

echo "--- o botão Voltar fecha o que está por cima, volta ao Início e só então sai"
go configuracoes
page_tap '[data-section=appearance]'
page_is 'document.querySelector("#settings-panel")?.dataset.section || "nada"' appearance
back
page_is '!document.querySelector("#settings-panel") && document.querySelector("#tab-configuracoes").hidden === false' true
back
page_is "$TAB" tab-inicio
back
adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' | grep -q "$PKG" && { echo "FALHOU: Voltar no Início não saiu do app"; shot falha; exit 1; }
echo "ok: saiu do app"
home

echo "--- aparência escolhida no painel vale no app inteiro, e não muda a preferência do servidor"
go configuracoes
page_tap '[data-section=appearance]'
page_tap '#setting-theme [data-value=dark]'
page_tap '#setting-fontSize [data-value=large]'
page_tap '#setting-highContrast'
page_is "$LOOK" "dark large contraste"
page_is 'fetch("/api/teacher-settings").then(r=>r.json()).then(p=>p.theme+" "+p.fontSize+" "+p.highContrast)' "auto medium false"
look_is escuro
adb shell am force-stop "$PKG"; home
look_is escuro
page_is "$LOOK" "dark large contraste"
shot abertura-5-inicio-escuro

echo "--- conectar ao computador, e a prova com a mesma aparência"
page_tap .phone-connect
wait_for "Provas sem Internet" # na primeira vez, as boas-vindas do app abrem por cima
look_is escuro
shot abertura-6-boas-vindas-do-app
tap "Pular" exato
wait_for "Endereço do computador"
look_is escuro
shot abertura-6-conectar-escuro
address 127.0.0.1:8080
page_is 'location.pathname' /prova
page_is "$LOOK" "dark large contraste"
sleep 2
shot abertura-7-prova-escuro
page_is 'typeof AtlasPhone' undefined # a prova e o Atlas do computador não ligam nem atualizam o app

echo "--- estilo Material 3 e outro ícone: valem no app, na página e na lista de apps"
home
connect
tap_node 'content-desc="Ajustes"'
wait_for "Ícone do app"
shot abertura-8-ajustes-escuro
tap "Material 3" exato
sleep 2
tap_node 'content-desc="Ícone Globo"'
sleep 2
shot abertura-9-material-e-icone
icon_is .IconeGlobo
healthy && echo "ok: o Atlas continuou no ar" || { echo "FALHOU: trocar o ícone desligou o Atlas"; exit 1; }
# o Android só fecha as telas da entrada desligada segundos depois: volta logo pelo ícone novo, e a tela tem de continuar lá
open_icon() { adb shell am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -f 0x10200000 -n "$PKG/$ENTRY" >/dev/null; }
open_icon
wait_for "Ícone do app"
sleep 15
wait_for "Ícone do app"
adb shell input keyevent KEYCODE_HOME
sleep 3
open_icon
wait_for "Ícone do app"
echo "ok: trocar o ícone não fechou o Atlas"
home
page_is 'document.documentElement.dataset.style' material
page_is 'document.documentElement.style.getPropertyValue("--m3-primary").length' 7 # cores do papel de parede
shot abertura-10-inicio-material-escuro
go configuracoes
page_tap '[data-section=appearance]'
page_tap '#setting-theme [data-value=light]'
page_tap '#setting-fontSize [data-value=medium]'
page_tap '#setting-highContrast'
look_is claro
shot abertura-11-aparencia-material
home
shot abertura-12-inicio-material
page_tap .phone-power
page_is "$LAN" on
sleep 1
shot abertura-13-ligado-material
home --ez atlas_desligar true
page_is "$LAN" off
connect
shot abertura-14-conectar-material

echo "--- Atlas antigo no computador: a aparência do app também chega"
address 10.0.2.2:8097
page_is 'document.title' "Atlas antigo"
page_is "$LOOK" "light medium normal"
page_is 'localStorage.getItem("atlas.theme")' light
home
connect
tap_node 'content-desc="Ajustes"'
wait_for "Ícone do app"
tap "Liquid Glass" exato
sleep 2
tap_node 'content-desc="Ícone Prova"'
sleep 2
icon_is .MainActivity
echo "Abertura e aparência do app conferidas."
