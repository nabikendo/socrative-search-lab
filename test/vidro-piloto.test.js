import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// no Windows, o Git troca o fim das linhas; aqui as expressões procuram \n
const read = (relative) => fs.readFileSync(path.join(base, relative), 'utf8').replaceAll('\r\n', '\n');

// Piloto do LiquidGlass: tela isolada, comparável, sem substituir o visual atual.
test('piloto do vidro novo é uma tela própria, ligada no build e no servidor', () => {
  const page = read('vidro-piloto.html');
  assert.match(page, /<liquid-glass[\s>]/, 'a tela usa o elemento da biblioteca');
  assert.match(page, /class="glassy/, 'o vidro atual aparece do lado, para comparar');
  assert.match(page, /<script type="module" src="\/src\/vidro-piloto\.js"><\/script>/);
  const links = [...page.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(links.slice(-2), ['/src/styles/hig.css', '/src/styles/material.css'],
    'mesma ordem de folhas das outras telas');
  assert.doesNotMatch(page, /(?:src|href)="https?:\/\//,
    'nada de fora: o Atlas roda sem Internet durante a aula');
  assert.match(read('vite.config.js'), /'vidro-piloto': resolve\(import\.meta\.dirname, 'vidro-piloto\.html'\)/);
  assert.match(read('server.mjs'), /else if \(rel === '\/vidro-piloto'\) rel = '\/vidro-piloto\.html';/);
});

test('piloto usa só o motor HTML, sem CanvasKit e sem tocar nas outras telas', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.devDependencies['@shayxo.dev/liquidglass'], '2.0.0',
    'versão exata do piloto, como as outras bibliotecas de tela (katex, pdfjs)');
  assert.equal(pkg.dependencies['@shayxo.dev/liquidglass'], undefined);
  assert.doesNotMatch(read('package.json'), /canvaskit/, 'CanvasKit (7,3 MB) fora do piloto');
  const script = read('src/vidro-piloto.js');
  assert.match(script, /import '@shayxo\.dev\/liquidglass';/);
  assert.doesNotMatch(script, /configureCanvasKit|engine=.canvas.|canvaskit-wasm/);
  assert.doesNotMatch(read('vidro-piloto.html'), /engine="canvas"/);
  // Nenhuma tela de verdade carrega o piloto: prova e professor ficam como estão.
  for (const page of ['index.html', 'professor.html', 'prova.html', 'teste.html']) {
    assert.doesNotMatch(read(page), /liquid-glass|vidro-piloto/, `${page} não pode carregar o piloto`);
  }
});
