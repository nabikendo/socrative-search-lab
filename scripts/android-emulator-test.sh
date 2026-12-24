#!/usr/bin/env bash
# Teste do Atlas rodando dentro do app (celular sem computador), num emulador já ligado.
# Liga o servidor do app, entra como professor pelo próprio aparelho, cria turma e prova e faz um aluno responder.
set -euo pipefail
APK="${1:?caminho do APK}"
PKG=br.com.atlas.provas
adb install -r "$APK"
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS || true
adb shell am start-foreground-service -n "$PKG/.AtlasServer"
adb forward tcp:8080 tcp:8080
log() { adb shell run-as "$PKG" cat files/atlas-servidor.log 2>/dev/null | tail -40 || true; }
ok=""
for i in $(seq 1 90); do
  if curl -fsS -m 2 http://127.0.0.1:8080/api/health >/dev/null 2>&1; then ok=1; break; fi
  sleep 2
done
if [ -z "$ok" ]; then echo "O Atlas não ligou no emulador."; log; adb logcat -d | grep -iE "atlas|linker|AndroidRuntime" | tail -60; exit 1; fi
echo "Atlas ligado no emulador:"; curl -fsS http://127.0.0.1:8080/api/health; echo

J='content-type: application/json'
C=$(mktemp)
# o adb forward chega ao servidor como 127.0.0.1: é o professor no próprio celular (sem PIN)
curl -fsS -c "$C" -X POST -H "$J" -H 'origin: http://127.0.0.1:8080' http://127.0.0.1:8080/api/auth/local -d '{}' >/dev/null
api() { curl -fsS -b "$C" -H "$J" -H 'origin: http://127.0.0.1:8080' "$@"; }
CLASS=$(api -X POST http://127.0.0.1:8080/api/classes -d '{"name":"1ª A","roster":[{"number":"1","name":"Ana"},{"number":"2","name":"Bruno"}]}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).class.id')
EXAM=$(api -X POST http://127.0.0.1:8080/api/exams -d "{\"title\":\"Prova no celular\",\"classId\":\"$CLASS\",\"questions\":[{\"type\":\"choice\",\"text\":\"pH ácido?\",\"options\":[\"3\",\"7\"],\"correct\":\"3\"}]}" | node -pe 'JSON.parse(require("fs").readFileSync(0)).exam.id')
CODE=$(api -X POST "http://127.0.0.1:8080/api/exams/$EXAM/open" -d '{}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).code')
echo "Prova aberta, código $CODE"
START=$(curl -fsS -H "$J" -X POST http://127.0.0.1:8080/api/session/start -d "{\"code\":\"$CODE\",\"number\":\"1\",\"deviceId\":\"emulador-aluno-0001\"}")
echo "Aluno entrou: $(echo "$START" | node -pe 'const s=JSON.parse(require("fs").readFileSync(0)); s.student?.name || Object.keys(s).join(",")')"
curl -fsS -o /dev/null -w 'Tela da prova: %{http_code}\n' http://127.0.0.1:8080/prova
curl -fsS -o /dev/null -w 'Painel: %{http_code}\n' http://127.0.0.1:8080/professor
api "http://127.0.0.1:8080/api/exams/$EXAM/results" | node -e 'const d=JSON.parse(require("fs").readFileSync(0)); console.log(`Resultados: ${d.results.length} aluno(s), ${d.participants.length} na turma`); if (!d.results.length) process.exit(1)'
echo "Endereço para os alunos:"; api http://127.0.0.1:8080/api/network 2>/dev/null | head -c 400 || true; echo
adb shell am start-service -n "$PKG/.AtlasServer" -a br.com.atlas.provas.PARAR
sleep 3
if curl -fsS -m 2 http://127.0.0.1:8080/api/health >/dev/null 2>&1; then echo "O Atlas não desligou."; exit 1; fi
echo "Desligou certo."
log
