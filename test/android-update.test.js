import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Aviso de versão nova no celular. As regras (comparar versões, exigir o APK) têm testes em android/app/src/test,
// e a tela é conferida no emulador (scripts/android-update-test.sh). Aqui: o que liga o app ao que é publicado.
const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(base, file), 'utf8');
const java = (name) => read(`android/app/src/main/java/br/com/atlas/provas/${name}.java`);

test('o app procura a versão nova no mesmo repositório e com o mesmo nome de APK que o fluxo publica', () => {
  const check = java('UpdateCheck');
  const { owner, repo } = JSON.parse(read('package.json')).build.publish;
  assert.ok(check.includes(`https://api.github.com/repos/${owner}/${repo}/releases/latest`));
  assert.ok(check.includes(`https://github.com/${owner}/${repo}/releases/download/`));
  assert.match(check, /"Atlas-Android-" \+ version \+ "\.apk"/);
  assert.match(read('.github/workflows/android.yml'), /dist-apk\/Atlas-Android-\$VERSION\.apk/);
  assert.match(read('.github/workflows/android.yml'), /gh release upload "v\$VERSION"/);
});

test('com o Atlas ligado para os alunos, o app não baixa nem instala', () => {
  const update = java('AppUpdate');
  assert.match(update, /static boolean blocked\(\) \{ return AtlasServer\.busy\(\); \}/);
  for (const [name, work] of [['static void download(Context screen)', 'new Thread('], ['static void install(Activity screen)', 'startActivity(']]) {
    const body = update.split(name)[1];
    assert.ok(body.indexOf('blocked()) return;') > 0 && body.indexOf('blocked()) return;') < body.indexOf(work), name);
  }
});

test('a versão nova é baixada e instalada dentro do app, sem passar pelo navegador', () => {
  const update = java('AppUpdate');
  assert.match(update, /Intent\.ACTION_INSTALL_PACKAGE\)\.setDataAndType\(UpdateFile\.uri\(version\)/);
  assert.doesNotMatch(update + java('Updater'), /Uri\.parse\([^)]*(url|https)/, 'nenhum endereço da Internet é aberto fora do app');
  // o arquivo só vale inteiro, do Atlas, mais novo e com a mesma assinatura
  const fetch = update.split('private static void fetch(')[1];
  assert.ok(fetch.indexOf('update.sha256.equals(') > 0 && fetch.indexOf('update.sha256.equals(') < fetch.indexOf('verify(') && fetch.indexOf('verify(') < fetch.indexOf('renameTo(target)'));
  assert.match(update, /code\(fresh\) <= code\(mine\)/);
  assert.match(update, /!theirs\.equals\(ours\)/);
  // o instalador recebe só esse arquivo, só para leitura, e nenhum outro app chega a ele sozinho
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  const provider = manifest.match(/<provider[\s\S]*?\/>/)[0];
  assert.match(provider, /android:exported="false"/);
  assert.match(provider, /android:grantUriPermissions="true"/);
  assert.match(manifest, /android\.permission\.REQUEST_INSTALL_PACKAGES/);
});

test('trocar o endereço da consulta e do arquivo só vale no app de teste (debug)', () => {
  const hook = java('AppActivity').split('private void testHook(Intent intent)')[1];
  assert.ok(hook.indexOf('!debuggable()) return;') > 0 && hook.indexOf('!debuggable()) return;') < hook.indexOf('atlas_versoes'));
  assert.match(java('AppActivity'), /boolean debuggable\(\) \{\s+return [^;]*FLAG_DEBUGGABLE\) != 0;/);
  assert.match(java('AppUpdate'), /testFile != null && debuggable\(context\) \? testFile : update\.url/);
});
