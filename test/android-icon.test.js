import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Ícone adaptativo do APK: mesmo losango e degradê do Atlas no computador, com versões redonda e monocromática.
const res = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../android/app/src/main/res');
const read = (file) => fs.readFileSync(path.join(res, file), 'utf8');

test('o APK usa o ícone adaptativo do Atlas (redondo e monocromático incluídos)', () => {
  for (const file of ['mipmap-anydpi-v26/ic_launcher.xml', 'mipmap-anydpi-v26/ic_launcher_round.xml']) {
    const icon = read(file);
    assert.match(icon, /<background android:drawable="@drawable\/ic_launcher_background"/, file);
    assert.match(icon, /<foreground android:drawable="@drawable\/ic_launcher_foreground"/, file);
    assert.match(icon, /<monochrome android:drawable="@drawable\/ic_launcher_foreground"/, file);
  }
  assert.match(fs.readFileSync(path.join(res, '../AndroidManifest.xml'), 'utf8'), /android:roundIcon="@mipmap\/ic_launcher_round"/);
});

test('o degradê do APK é o mesmo do ícone do computador', () => {
  const svg = fs.readFileSync(path.join(res, '../../../../../build/icon.svg'), 'utf8');
  const colors = read('values/colors.xml');
  for (const color of svg.match(/stop-color="(#[0-9a-f]{6})"/gi).slice(0, 2).map((m) => m.slice(12, 19))) {
    assert.match(colors, new RegExp(color, 'i'), `cor ${color} do degradê`);
  }
});
