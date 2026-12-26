import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Página do Atlas na loja de aplicativos do Linux (AppStream): licença, ícone e notas da versão atual.
const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(base, 'package.json'), 'utf8'));
const xml = fs.readFileSync(path.join(base, 'build/linux/br.com.atlas.provas.metainfo.xml'), 'utf8');

test('a loja do Linux mostra a licença GPL e liga os metadados ao atalho instalado', () => {
  assert.match(xml, /<project_license>GPL-3\.0-or-later<\/project_license>/);
  assert.match(xml, /<launchable type="desktop-id">atlas-provas\.desktop<\/launchable>/);
  assert.match(xml, /<content_rating type="oars-1\.1"\/>/);
  assert.ok(pkg.build.deb.fpm.some((item) => item.endsWith('=/usr/share/metainfo/br.com.atlas.provas.metainfo.xml')));
});

test('cada versão tem notas na loja do Linux (a mais nova primeiro)', () => {
  const version = pkg.version.split('-')[0];
  const releases = [...xml.matchAll(/<release version="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(releases[0], version, `acrescente <release version="${version}"> no topo de build/linux/br.com.atlas.provas.metainfo.xml`);
});

test('ícone próprio em todos os tamanhos (sem o ícone padrão do Electron)', () => {
  for (const size of [16, 32, 48, 64, 128, 256, 512]) assert.ok(fs.statSync(path.join(base, `build/icons/${size}x${size}.png`)).size > 0, `${size}x${size}`);
  assert.equal(pkg.build.linux.icon, 'build/icons');
  assert.equal(pkg.build.win.icon, 'build/icon.png');
  assert.ok(pkg.build.files.includes('build/app-icons/*.png'), 'a janela usa o ícone escolhido pelo professor');
});
