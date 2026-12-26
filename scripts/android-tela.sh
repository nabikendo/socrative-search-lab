#!/usr/bin/env bash
# Funções comuns dos testes no emulador (android-emulator-test.sh, android-update-test.sh e android-settings-test.sh).
# Quem usa define PKG (pacote do app) e OUT (pasta das capturas) antes de chamar "source".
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
phone_size() { # tela do tamanho de um celular comum (o emulador padrão tem 320x640)
  adb shell wm size 1080x2280
  adb shell wm density 420
}
tap_node() { # toca no elemento que tem o atributo dado (os sem texto, como a engrenagem)
  local x1 y1 x2 y2
  read -r x1 y1 x2 y2 <<< "$(screen | grep -oE "$1[^>]*bounds=\"[^\"]*\"" | head -1 | grep -oE '[0-9]+' | tail -4 | tr '\n' ' ')"
  [ -n "$y2" ] || { echo "FALHOU: não achei $1 para tocar"; shot falha; return 1; }
  adb shell input tap $(((x1 + x2) / 2)) $(((y1 + y2) / 2))
}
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
# Por que o app fechou, segundo o próprio Android. Dá certo só num caso: o navegador embutido usa as fontes do Google
# Play Services e, quando esse serviço reinicia (o emulador faz isso logo depois de ligar), o Android fecha o app junto.
closed_by_play_services() {
  adb shell pidof "$PKG" >/dev/null && return 1 # aberto
  local why; why=$(adb shell dumpsys activity exit-info "$PKG" | grep -A3 "process=$PKG " | head -4 || true)
  echo "--- o app está fechado. Motivo dado pelo Android:"; echo "${why:-nenhum}"
  grep -q 'depends on provider com.google.android.gms/.fonts' <<< "$why" && { echo "aviso: o Android fechou o app porque o Google Play Services reiniciou"; return 0; }
  adb logcat -d -b crash | tail -40; return 1
}
page() { # avalia JavaScript na página à vista no app
  local app; app=$(adb shell pidof "$PKG" | tr -d '\r')
  adb forward tcp:9333 "localabstract:webview_devtools_remote_$app" >/dev/null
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
page_tap() { # aperta um botão da página, pelo seletor
  page "(b=>{if(!b)return 'não achei';b.click();return 'ok'})(document.querySelector('$1'))" | grep -qx ok || { echo "FALHOU: sem $1 na página"; shot falha; return 1; }
}
go() { page "dispatchEvent(new CustomEvent('atlas:goto',{detail:'$1'})); 'ok'" >/dev/null; sleep 1; } # outra aba do painel
healthy() { curl -fsS -m 2 http://127.0.0.1:8080/api/health >/dev/null 2>&1; } # pelo próprio celular (adb forward)
until_healthy() { for _ in $(seq 1 90); do healthy && return 0; sleep 2; done; echo "FALHOU: o Atlas não abriu no emulador"; adb shell dumpsys activity activities | grep -E 'topResumedActivity|\* (Task|Hist)' | head -12; adb logcat -d | grep -E "AtlasServer|AtlasUpdate|AndroidRuntime" | tail -20; shot falha; return 1; }
from_network() { # o que um aluno recebe: o app fala com o próprio IP da rede, e não com 127.0.0.1
  local lib; lib="$(dirname "$(adb shell pm path "$PKG" | head -1 | sed 's/^package://' | tr -d '\r')")/lib/x86_64"
  cat > /tmp/atlas-rede.sh <<CHECK
export LD_LIBRARY_PATH=$lib HOME=/data/data/$PKG/files TMPDIR=/data/data/$PKG/cache
$lib/libatlasnode.so -e 'const ip = Object.values(require("os").networkInterfaces()).flat().find((n) => n.family === "IPv4" && !n.internal)?.address || "10.0.2.15"; fetch("http://" + ip + ":8080$1").then((r) => console.log(r.status), () => console.log("recusado"))'
CHECK
  adb shell "run-as $PKG sh" < /tmp/atlas-rede.sh | tr -d '\r' | tail -1
}
network_is() { # caminho, resposta esperada
  local got=""
  for _ in $(seq 1 15); do
    got=$(from_network "$1")
    [ "$got" = "$2" ] && { echo "ok: pela rede, $1 responde $2"; return 0; }
    sleep 1
  done
  echo "FALHOU: pela rede, $1 devia responder $2 e veio $got"; return 1
}
seen_welcome() { page 'fetch("/api/teacher-settings",{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify({welcomeSeen:true})}).then(()=>{document.querySelector(".welcome-dialog")?.remove();return "boas-vindas vistas"})'; }
