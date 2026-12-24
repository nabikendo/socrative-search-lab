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

test('com o Atlas ligado no celular, o app não oferece baixar a versão nova', () => {
  const offer = java('Updater').split('private void offerUpdate()')[1];
  const guard = offer.indexOf('AtlasServer.State.RUNNING');
  assert.ok(guard > 0 && guard < offer.indexOf('ACTION_VIEW'));
  assert.match(offer.slice(guard, offer.indexOf('ACTION_VIEW')), /return;/);
});

test('trocar o endereço da consulta só vale no app de teste (debug)', () => {
  const hook = java('MainActivity').split('private void testHook(Intent intent)')[1];
  assert.ok(hook.indexOf('!debuggable()) return;') > 0 && hook.indexOf('!debuggable()) return;') < hook.indexOf('atlas_versoes'));
  assert.match(java('HigActivity'), /boolean debuggable\(\) \{\s+return [^;]*FLAG_DEBUGGABLE\) != 0;/);
});
