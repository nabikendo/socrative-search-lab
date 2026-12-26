#!/usr/bin/env bash
# Teste dos Ajustes do app, num emulador já ligado: com o Atlas desligado, troca a aparência e vê o que falta ligar;
# depois liga pelo próprio ajuste e confere que a escolha chega ao painel, à prova e a um Atlas antigo no computador.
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

NOWHERE=http://10.0.2.2:8098/nada # sem consulta de versões: o aviso tem o próprio teste
ENTRY=.MainActivity # a entrada na lista de apps: uma por ícone
home() { adb shell am start -W --activity-clear-top -n "$PKG/$ENTRY" --es atlas_versoes "$NOWHERE" "$@" >/dev/null; sleep 2; }
top() { for _ in 1 2 3 4; do adb shell input swipe 540 700 540 1900 200; done; sleep 1; }
healthy() { curl -fsS -m 2 http://127.0.0.1:8080/api/health >/dev/null 2>&1; }
# claro ou escuro, pela cor do fundo na beirada esquerda da tela
look_is() {
  local got=""
  for _ in $(seq 1 10); do
    got=$(adb exec-out screencap | python3 -c 'import sys,struct
d=sys.stdin.buffer.read(); w,h=struct.unpack("<II",d[:8]); o=len(d)-w*h*4+((h//2)*w+8)*4
print("escuro" if sum(d[o:o+3])<200 else "claro")')
    [ "$got" = "$1" ] && { echo "ok: tela no $1"; return 0; }
    sleep 1
  done
  echo "FALHOU: a tela está no $got, devia estar no $1"; shot falha; return 1
}
page() { # avalia JavaScript na página aberta no app
  adb forward tcp:9333 "localabstract:webview_devtools_remote_$(adb shell pidof "$PKG" | tr -d '\r')" >/dev/null
  node "$(dirname "$0")/android-pagina.mjs" 9333 "$1"
}
page_is() { # expressão, valor esperado
  local got=""
  for _ in $(seq 1 30); do
    got=$(page "$1" 2>/tmp/pagina.txt || true)
    [ "$got" = "$2" ] && { echo "ok: página com $2"; return 0; }
    sleep 1
  done
  echo "FALHOU: na página, esperava $2 e veio ${got:-$(tail -3 /tmp/pagina.txt)}"; shot falha; return 1
}
LOOK='(r=>[r.dataset.theme||"sistema",r.dataset.fontSize,r.hasAttribute("data-high-contrast")?"contraste":"normal"].join(" "))(document.documentElement)'

tap_node() { # toca no elemento que tem o atributo dado (os sem texto, como a engrenagem)
  local x1 y1 x2 y2
  read -r x1 y1 x2 y2 <<< "$(screen | grep -oE "$1[^>]*bounds=\"[^\"]*\"" | head -1 | grep -oE '[0-9]+' | tail -4 | tr '\n' ' ')"
  [ -n "$y2" ] || { echo "FALHOU: não achei $1 para tocar"; shot falha; return 1; }
  adb shell input tap $(((x1 + x2) / 2)) $(((y1 + y2) / 2))
}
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
address() { # troca o endereço e entra na prova
  top
  tap_node 'resource-id="br.com.atlas.provas:id/endereco"'
  sleep 1
  adb shell input keyevent KEYCODE_MOVE_END
  for _ in $(seq 1 24); do printf 'input keyevent KEYCODE_DEL\n'; done | adb shell
  adb shell input text "$1"
  # com o teclado aberto, Voltar só fecha o teclado
  if adb shell dumpsys input_method | grep -q 'mInputShown=true'; then adb shell input keyevent KEYCODE_BACK; fi
  sleep 1
  tap "Entrar na prova" exato
}

phone_size
adb shell cmd uimode night no >/dev/null
adb install -r "$APK" >/dev/null
adb shell pm clear "$PKG" >/dev/null
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS || true
adb forward tcp:8080 tcp:8080

echo "--- tela inicial: ajustes à vista, com o Atlas desligado"
home
if healthy; then echo "FALHOU: o Atlas já estava ligado"; exit 1; fi
screen | grep -q 'content-desc="Ajustes"' && echo "ok: engrenagem no alto" || { echo "FALHOU: sem a engrenagem"; shot falha; exit 1; }
look_is claro
shot ajustes-1-inicio-claro
scroll_down; scroll_down
for label in "Aparência" "Automático" "Buscar atualização" "Todos os ajustes" "Versão instalada"; do wait_for "$label"; done
shot ajustes-2-inicio-fim-claro

echo "--- aparência escolhida na própria tela inicial"
tap "Aparência" exato
wait_for "Cancelar"
shot ajustes-3-escolher-tema
tap "Escuro" exato
look_is escuro
wait_for "Todos os ajustes"
shot ajustes-4-inicio-fim-escuro
top
shot ajustes-5-inicio-escuro
adb shell am force-stop "$PKG"; home
look_is escuro

echo "--- todos os ajustes, sem ligar o Atlas"
tap_node 'content-desc="Ajustes"'
wait_for "Ícone do app"
shot ajustes-6-tela-escuro
tap "Letra grande" exato
sleep 2
tap "Alto contraste" exato
screen | grep -oE 'text="Alto contraste"[^>]*checked="true"' >/dev/null && echo "ok: alto contraste ligado" || { echo "FALHOU: a chave não ligou"; shot falha; exit 1; }
tap "Buscar atualização" exato
wait_for "Conecte o aparelho à Internet" # o app rola sozinho até a resposta
scroll_down; scroll_down; scroll_down
wait_for "só abrem com o Atlas ligado"
shot ajustes-7-precisa-ligar-escuro
tap "Perfis"
wait_for "só existem no Atlas do computador"
tap "OK" exato
tap "Backup e privacidade"
wait_for "Ligue o Atlas neste celular"
shot ajustes-8-pede-para-ligar
if healthy; then echo "FALHOU: o Atlas ligou sem pedir"; exit 1; fi

echo "--- ligar pelo ajuste abre o painel na seção certa, com a aparência escolhida"
tap "Ligar o Atlas" exato
for _ in $(seq 1 90); do healthy && break; sleep 2; done
healthy
page_is 'document.querySelector("#settings-panel")?.dataset.section || "nada"' backup
page_is "$LOOK" "dark large contraste"
page 'fetch("/api/teacher-settings",{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify({welcomeSeen:true})}).then(()=>{document.querySelector(".welcome-dialog")?.remove();return "boas-vindas vistas"})'
look_is escuro
shot ajustes-9-painel-backup

echo "--- mudar no painel vale no app, e não muda a preferência do servidor"
page 'document.querySelector(".settings-crumb .back").click(); document.querySelector("[data-section=appearance]").click(); "ok"'
page_is 'document.querySelector("#setting-theme [aria-checked=true]")?.dataset.value || "nada"' dark
page 'document.querySelector("#setting-theme [data-value=auto]").click(); "tema automático"'
page_is "$LOOK" "light large contraste" # o sistema está no claro
page_is 'fetch("/api/teacher-settings").then(r=>r.json()).then(p=>p.theme+" "+p.fontSize+" "+p.highContrast)' "auto medium false"
look_is claro
shot ajustes-10-painel-claro
home
look_is claro

echo "--- a prova aberta pelo app usa a mesma aparência"
scroll_down; scroll_down
tap "Aparência" exato
tap "Escuro" exato
look_is escuro
address 127.0.0.1:8080
page_is 'location.pathname' /prova
page_is "$LOOK" "dark large contraste"
sleep 2
shot ajustes-11-prova-escuro

echo "--- estilo Material 3 e outro ícone: valem no app, na página e na lista de apps"
home
tap_node 'content-desc="Ajustes"'
wait_for "Ícone do app"
tap "Material 3" exato
sleep 2
tap_node 'content-desc="Ícone Globo"'
sleep 2
shot ajustes-14-material-e-icone
icon_is .IconeGlobo
healthy && echo "ok: o Atlas continuou ligado" || { echo "FALHOU: trocar o ícone desligou o Atlas"; exit 1; }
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
shot ajustes-15-inicio-material
address 127.0.0.1:8080
page_is 'document.documentElement.dataset.style' material
page_is 'document.documentElement.style.getPropertyValue("--m3-primary").length' 7 # cores do papel de parede
shot ajustes-16-prova-material
home
tap_node 'content-desc="Ajustes"'
wait_for "Ícone do app"
tap "Liquid Glass" exato
sleep 2
tap_node 'content-desc="Ícone Prova"'
sleep 2
icon_is .MainActivity

echo "--- Atlas antigo no computador: a aparência do app também chega"
home --ez atlas_desligar true
address 10.0.2.2:8097
page_is 'document.title' "Atlas antigo"
page_is "$LOOK" "dark large contraste"
page_is 'localStorage.getItem("atlas.theme")' dark

echo "--- tela de ajustes no claro"
home
scroll_down; scroll_down
tap "Aparência" exato
tap "Claro" exato
look_is claro
tap "Todos os ajustes" exato
wait_for "Ícone do app"
shot ajustes-12-tela-claro
scroll_down; scroll_down; scroll_down; scroll_down; scroll_down
shot ajustes-13-precisa-ligar-claro
adb shell cmd uimode night no >/dev/null || true
echo "Ajustes do app conferidos."
