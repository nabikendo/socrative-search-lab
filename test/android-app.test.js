import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// O app Android abre o mesmo painel do computador: downloads, impressão e tema precisam conversar com o painel.
const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(base, file), 'utf8');
const java = (name) => read(`android/app/src/main/java/br/com/atlas/provas/${name}.java`);

test('o painel usa a ponte AtlasApp do app Android para baixar e imprimir', () => {
  const web = java('WebActivity');
  assert.match(web, /addJavascriptInterface\(new Bridge\(\), "AtlasApp"\)/);
  assert.match(web, /@JavascriptInterface\s+public boolean download\(String url\)/);
  assert.match(web, /@JavascriptInterface\s+public void print\(String title\)/);
  // a ponte só baixa do próprio computador do professor, e só endereços da API
  assert.match(web, /!sameServer\(uri\) \|\| uri\.getPath\(\) == null \|\| !uri\.getPath\(\)\.startsWith\("\/api\/"\)/);
  assert.match(read('src/lib/api.js'), /globalThis\.AtlasApp[\s\S]*app\.download\(new URL\(path, location\.href\)\.href\)/);
  assert.match(read('src/professor/print.js'), /app\.print\(/);
});

test('a prova do aluno não sai do app; links de fora só abrem no painel do professor', () => {
  assert.match(java('WebActivity'), /if \(student \|\| !\("https"\.equals\(scheme\) \|\| "http"\.equals\(scheme\)\)\)/);
});

test('o app segue o tema claro e escuro do sistema com as cores do padrão Apple', () => {
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  assert.match(manifest, /android:theme="@style\/Theme\.Atlas"/);
  for (const folder of ['values', 'values-night']) {
    const colors = read(`android/app/src/main/res/${folder}/colors.xml`);
    for (const name of ['atlas_grouped', 'atlas_cell', 'atlas_label', 'atlas_tint', 'atlas_separator']) assert.match(colors, new RegExp(`name="${name}"`), `${folder}: ${name}`);
  }
  assert.match(read('android/app/src/main/res/values/colors.xml'), /name="atlas_tint">#0068D6</);
  assert.match(read('src/styles/hig.css'), /--hig-tint: #0068d6/);
});

test('celular sem computador: o app liga o servidor com o Node que vem nele', () => {
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  assert.match(manifest, /android:name="\.AtlasServer"[\s\S]*android:foregroundServiceType="specialUse"/);
  assert.match(manifest, /FOREGROUND_SERVICE_SPECIAL_USE/);
  assert.match(read('android/app/build.gradle'), /useLegacyPackaging = true/, 'o Node precisa ficar extraído para poder ser executado');
  const server = read('android/app/src/main/java/br/com/atlas/provas/AtlasServer.java');
  assert.match(server, /"libatlasnode\.so"/);
  assert.match(server, /"ATLAS_LAN_IPS_FILE"/);
  assert.match(server, /getCanonicalPath\(\)\.startsWith\(base\)/, 'o pacote do servidor não pode escrever fora da pasta do app');
  assert.match(read('scripts/android-node.sh'), /patchelf --remove-rpath/);
  assert.match(read('.github/workflows/android.yml'), /android-prepare\.sh "aarch64 arm"/);
});
