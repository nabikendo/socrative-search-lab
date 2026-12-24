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

test('Ajustes do app: cada linha do painel existe nas Configurações, e a tela não lê dados do professor', () => {
  const screen = java('SettingsActivity');
  const panel = read('src/professor/settings.js');
  const ids = [...screen.split('String[][] PANEL')[1].split('};')[0].matchAll(/\{"([a-z]+)", "/g)].map((match) => match[1]);
  const sections = [...panel.split('const sections = [')[1].split('\n];')[0].matchAll(/^ {2}\['([a-z]+)'/gm)].map((match) => match[1]);
  // aparência fica na própria tela do app; o resto está listado, sem sumir nada
  assert.deepEqual([...ids, 'appearance'].sort(), [...sections].sort());
  assert.match(screen, /"\/professor#configuracoes\/" \+ section/);
  assert.match(read('src/professor/main.js'), /tab === 'configuracoes' && section\) selectSection\(section\)/);
  // alunos usam o mesmo app: o PIN só aparece na tela inicial de quem ligou o Atlas, como antes
  assert.doesNotMatch(screen, /AtlasServer\.(pin|dataDir)/);
  assert.match(read('android/app/src/main/AndroidManifest.xml'), /android:name="\.SettingsActivity"[^>]*android:exported="false"/);
});

test('a aparência escolhida no app chega à prova e ao painel, também num Atlas antigo no computador', () => {
  const web = java('WebActivity');
  for (const name of ['String appearance()', 'void setAppearance(String change)', 'String systemTheme()']) assert.match(web, new RegExp(`@JavascriptInterface\\s+public ${name.replace(/[()]/g, '\\$&')}`), name); // \s+: no Windows a linha termina em CRLF
  assert.match(web, /if \(!pageAdopted && sameServer\(Uri\.parse\(url\)\)\)/);
  const theme = read('src/lib/theme.js');
  for (const key of ['atlas.theme', 'atlas.fontsize', 'atlas.highcontrast', 'atlas.compact']) assert.ok(theme.includes(`'${key}'`) && web.includes(`'${key}'`), key);
  // a letra das telas do app cresce como a das páginas
  const css = read('src/styles/base.css');
  const look = java('Appearance');
  const scale = (size) => Number(css.match(new RegExp(`data-font-size="${size}"\\] \\{ --font-scale: ([\\d.]+)`))[1]);
  assert.match(look, new RegExp(`"small"\\.equals\\(size\\) \\? ${scale('small')}f : "large"\\.equals\\(size\\) \\? ${scale('large')}f`));
});
