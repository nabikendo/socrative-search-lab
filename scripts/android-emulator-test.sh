#!/usr/bin/env bash
# Teste do Atlas rodando dentro do app (celular sem computador), num emulador já ligado.
# Abre o app, que já põe o servidor no ar só para o próprio aparelho; confere que a rede não entra; prepara turma e
# prova; liga o Atlas, faz um aluno responder e desliga.
set -euo pipefail
APK="${1:?caminho do APK}"
PKG=br.com.atlas.provas
OUT=capturas-android
mkdir -p "$OUT"
source "$(dirname "$0")/android-tela.sh"
adb install -r "$APK"
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS || true
# o Node do app roda sozinho? (mesma pasta e mesmas bibliotecas que o serviço usa)
LIBDIR="$(dirname "$(adb shell pm path "$PKG" | head -1 | sed 's/^package://' | tr -d '\r')")/lib/x86_64"
echo "Bibliotecas em $LIBDIR"
cat > /tmp/atlas-node-check.sh <<CHECK
export LD_LIBRARY_PATH=$LIBDIR HOME=/data/data/$PKG/files TMPDIR=/data/data/$PKG/cache
$LIBDIR/libatlasnode.so -e 'const s = require("node:sqlite"); const d = new s.DatabaseSync(":memory:"); console.log("Node", process.version, "sqlite", d.prepare("select 1 as x").get().x, new Intl.DurationFormat("pt-BR").format({ minutes: 2 }))'
echo "saída do node: \$?"
CHECK
adb shell "run-as $PKG sh" < /tmp/atlas-node-check.sh || echo "O Node do app não rodou direto."
adb shell am start -W -n "$PKG/.MainActivity"
adb forward tcp:8080 tcp:8080
log() {
  echo "--- arquivos do app"; adb shell run-as "$PKG" ls -la files files/dados 2>&1 | head -30 || true
  echo "--- log do servidor"; adb shell run-as "$PKG" cat files/atlas-servidor.log 2>&1 | tail -40 || true
  echo "--- processos do app"; APPUID=$(adb shell stat -c %U /data/data/$PKG 2>/dev/null | tr -d '\r' || true); adb shell ps -A -o USER,PID,PPID,STAT,NAME,ARGS | grep -E "u0_a|USER" | grep -vE "com\.google|com\.android|android\.process" | head -20 || true
  echo "--- servidor rodando direto (20 s)"
  cat > /tmp/atlas-server-check.sh <<CHECK
export LD_LIBRARY_PATH=$LIBDIR HOME=/data/data/$PKG/files TMPDIR=/data/data/$PKG/cache PORT=8090 ATLAS_HTTPS_PORT=8490 ATLAS_DATA_DIR=/data/data/$PKG/files/teste-dados
cd /data/data/$PKG/files/atlas-app/v*
ls | head
timeout 20 $LIBDIR/libatlasnode.so --disable-warning=ExperimentalWarning server.mjs 2>&1 | head -40
echo "saída: \$?"
CHECK
  adb shell "run-as $PKG sh" < /tmp/atlas-server-check.sh || true
  echo "--- logcat do app"; APPPID=$(adb shell pidof "$PKG" | tr -d '\r' || true); adb logcat -d | grep -iE "AtlasServer|libatlasnode|phantom|SIGSYS|seccomp|F DEBUG|br\.com\.atlas| $APPPID " | grep -vE "AppsFilter|EGL_emulation|AiAiEcho|ClassLinker" | tail -80 || true
}
# O app continua aberto? O navegador embutido do Android usa as fontes do Google Play Services e, quando esse serviço
# reinicia (o emulador faz isso logo depois de ligar), o Android fecha o app junto. Só esse motivo é aceito.
still_open() {
  adb shell pidof "$PKG" >/dev/null && { echo "ok: o app continua aberto"; return 0; }
  local why; why=$(adb shell dumpsys activity exit-info "$PKG" | grep -A3 "process=$PKG " | head -4 || true)
  if echo "$why" | grep -q 'depends on provider com.google.android.gms/.fonts'; then echo "aviso: o Android fechou o app porque o Google Play Services reiniciou"; return 0; fi
  echo "FALHOU: o app fechou sozinho"; echo "$why"; adb logcat -d -b crash | tail -40; return 1
}
until_healthy || { log; exit 1; }
echo "Atlas no ar, só para o próprio celular:"; curl -fsS http://127.0.0.1:8080/api/health; echo
network_is /prova 503 || { log; exit 1; }
network_is /api/health recusado
network_is /professor recusado

J='content-type: application/json'
C=$(mktemp)
# o adb forward chega ao servidor como 127.0.0.1: é o professor no próprio celular (sem PIN)
curl -fsS -c "$C" -X POST -H "$J" -H 'origin: http://127.0.0.1:8080' http://127.0.0.1:8080/api/auth/local -d '{}' >/dev/null
api() { curl -fsS -b "$C" -H "$J" -H 'origin: http://127.0.0.1:8080' "$@"; }
CLASS=$(api -X POST http://127.0.0.1:8080/api/classes -d '{"name":"1ª A","roster":[{"number":"1","name":"Ana"},{"number":"2","name":"Bruno"}]}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).class.id')
EXAM=$(api -X POST http://127.0.0.1:8080/api/exams -d "{\"title\":\"Prova no celular\",\"classId\":\"$CLASS\",\"questions\":[{\"type\":\"choice\",\"text\":\"pH ácido?\",\"options\":[\"3\",\"7\"],\"correct\":\"3\"}]}" | node -pe 'JSON.parse(require("fs").readFileSync(0)).exam.id')
CODE=$(api -X POST "http://127.0.0.1:8080/api/exams/$EXAM/open" -d '{}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).code')
echo "Prova aberta, código $CODE"
network_is /api/health recusado # a prova aberta, sozinha, não abre a rede
adb shell am start --activity-clear-top -n "$PKG/.MainActivity" --ez atlas_ligar true
network_is /api/health 200 || { log; exit 1; }
network_is /prova 200
echo "Ligado para os alunos."
START=$(curl -fsS -H "$J" -X POST http://127.0.0.1:8080/api/session/start -d "{\"code\":\"$CODE\",\"number\":\"1\",\"deviceId\":\"emulador-aluno-0001\"}")
echo "Aluno entrou: $(echo "$START" | node -pe 'const s=JSON.parse(require("fs").readFileSync(0)); s.student?.name || Object.keys(s).join(",")')"
curl -fsS -o /dev/null -w 'Tela da prova: %{http_code}\n' http://127.0.0.1:8080/prova
curl -fsS -o /dev/null -w 'Painel: %{http_code}\n' http://127.0.0.1:8080/professor
api "http://127.0.0.1:8080/api/exams/$EXAM/results" | node -e 'const d=JSON.parse(require("fs").readFileSync(0)); console.log(`Resultados: ${d.results.length} aluno(s), ${d.participants.length} na turma`); if (!d.results.length) process.exit(1)'
echo "Endereço para os alunos:"; api http://127.0.0.1:8080/api/network 2>/dev/null | head -c 400 || true; echo
adb shell am start --activity-clear-top -n "$PKG/.MainActivity" --ez atlas_desligar true
network_is /api/health recusado || { log; exit 1; }
healthy || { echo "FALHOU: desligar para os alunos fechou também o painel do celular"; log; exit 1; }
echo "Desligou para os alunos, e o painel do celular continua."
log
still_open
