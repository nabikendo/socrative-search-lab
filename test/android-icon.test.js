import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_ICONS, DEFAULT_ICON } from '../shared/app-icons.js';

// Os mesmos ícones nas páginas, no computador e no Android (node scripts/icones.mjs gera todos a partir de build/icones).
const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...parts) => path.join(base, ...parts);
const res = (...parts) => at('android/app/src/main/res', ...parts);
const java = (name) => fs.readFileSync(at('android/app/src/main/java/br/com/atlas/provas', `${name}.java`), 'utf8');
const manifest = fs.readFileSync(at('android/app/src/main/AndroidManifest.xml'), 'utf8');
const pngSize = (file) => { const data = fs.readFileSync(file); return [data.readUInt32BE(16), data.readUInt32BE(20)]; };

test('cada ícone tem o desenho, a versão das páginas, a do computador e as três camadas do Android', () => {
  for (const { id } of APP_ICONS) {
    const drawing = fs.readFileSync(at('build/icones', `${id}.svg`), 'utf8');
    for (const layer of ['fundo', 'frente', 'mono']) assert.match(drawing, new RegExp(`<g id="${layer}"`), `${id}: ${layer}`);
    assert.doesNotMatch(drawing, /<script|href="http|<image/i, `${id}: o desenho não busca nada de fora`);
    assert.deepEqual(pngSize(at('public/icones', `${id}.png`)), [192, 192], `${id}: páginas`);
    assert.deepEqual(pngSize(at('build/app-icons', `${id}.png`)), [256, 256], id);
    const icon = fs.readFileSync(res('mipmap-anydpi-v26', `ic_${id}.xml`), 'utf8');
    for (const [tag, layer] of [['background', 'fundo'], ['foreground', 'frente'], ['monochrome', 'mono']]) {
      assert.match(icon, new RegExp(`<${tag} android:drawable="@mipmap/ic_${id}_${layer}"`), `${id}: ${tag}`);
      assert.equal(fs.readFileSync(res('mipmap-xxxhdpi', `ic_${id}_${layer}.webp`)).subarray(8, 12).toString(), 'WEBP', `${id}: ${layer}`);
    }
  }
});

test('o APK abre com o ícone padrão, redondo e monocromático incluídos', () => {
  for (const file of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
    const icon = fs.readFileSync(res('mipmap-anydpi-v26', file), 'utf8');
    assert.match(icon, new RegExp(`<foreground android:drawable="@mipmap/ic_${DEFAULT_ICON}_frente"`), file);
    assert.match(icon, new RegExp(`<monochrome android:drawable="@mipmap/ic_${DEFAULT_ICON}_mono"`), file);
  }
  assert.match(manifest, /<application[^>]*android:roundIcon="@mipmap\/ic_launcher_round"/);
});

test('Android: uma entrada por ícone na lista de apps, e só a do padrão começa ligada', () => {
  const entries = [...manifest.matchAll(/<activity-alias([^>]*)>([\s\S]*?)<\/activity-alias>/g)].map(([, tag, body]) => ({
    name: tag.match(/android:name="\.(\w+)"/)[1], on: tag.match(/android:enabled="(\w+)"/)[1], icon: tag.match(/android:icon="@mipmap\/(\w+)"/)[1], tag, body }));
  assert.equal(entries.length, APP_ICONS.length);
  for (const [index, { id, name }] of APP_ICONS.entries()) {
    // ".MainActivity" é a entrada que já existia: os atalhos criados antes continuam abrindo o Atlas
    const entry = entries.find((item) => item.name === (id === DEFAULT_ICON ? 'MainActivity' : `Icone${name}`));
    assert.ok(entry, id);
    assert.equal(index === 0, id === DEFAULT_ICON, 'o padrão vem primeiro');
    assert.equal(entry.on, String(id === DEFAULT_ICON), id);
    assert.equal(entry.icon, id === DEFAULT_ICON ? 'ic_launcher' : `ic_${id}`);
    // aberta direto pela entrada, a tela do Atlas se fechava segundos depois de trocar o ícone
    assert.match(entry.tag, /android:targetActivity="\.EntryActivity"/);
    assert.match(entry.body, /android\.intent\.category\.LAUNCHER/);
  }
  assert.equal(manifest.match(/category\.LAUNCHER/g).length, APP_ICONS.length, 'nenhuma outra tela aparece na lista de apps');
  const door = manifest.match(/<activity\s+android:name="\.EntryActivity"[^>]*>/)[0];
  for (const rule of ['taskAffinity=""', 'noHistory="true"', 'excludeFromRecents="true"']) assert.ok(door.includes(`android:${rule}`), rule);
  assert.match(java('EntryActivity'), /new Intent\(this, AppActivity\.class\)[\s\S]*FLAG_ACTIVITY_NEW_TASK[\s\S]*finish\(\);/);
  // a entrada padrão pode estar desligada: o app abre a própria tela inicial pela classe de verdade
  for (const name of ['AtlasServer', 'SettingsActivity', 'WebActivity', 'Updater', 'HigActivity']) assert.doesNotMatch(java(name), /MainActivity\.class/, name);
  const list = (source, field) => [...source.split(`String[] ${field} = {`)[1].split('}')[0].matchAll(/"(\w+)"/g)].map((match) => match[1]);
  assert.deepEqual(list(java('Appearance'), 'ICONS'), APP_ICONS.map((icon) => icon.id));
  assert.deepEqual(list(java('AppIcon'), 'NAMES'), APP_ICONS.map((icon) => icon.name));
});
