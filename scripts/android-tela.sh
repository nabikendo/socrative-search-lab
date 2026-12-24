#!/usr/bin/env bash
# Funções comuns dos testes de tela no emulador (android-update-test.sh e android-settings-test.sh).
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
