import test from 'node:test';
import assert from 'node:assert/strict';
import { bendAt } from '../src/lib/lens.js';

// A barra do celular: uma cápsula de 352 × 62.
const at = (x, y) => bendAt(x, y, 352, 62, 31, 22);

test('lente do vidro: o meio da barra não se mexe', () => {
  assert.deepEqual(at(176, 31), [0, 0]);
});
test('lente do vidro: na borda, a imagem vem de dentro para fora, igual dos dois lados', () => {
  const [left] = at(1, 31); const [right] = at(351, 31);
  assert.ok(left > 0.6 && left <= 1, `esquerda ${left}`);
  assert.ok(Math.abs(left + right) < 1e-9, 'os lados se espelham');
  const [, top] = at(176, 1); const [, bottom] = at(176, 61);
  assert.ok(top > 0.6 && Math.abs(top + bottom) < 1e-9);
});
test('lente do vidro: o desvio diminui da borda para o meio e nunca passa do limite', () => {
  let last = 2;
  for (let y = 0.5; y < 31; y += 1) { const [, dy] = at(176, y); assert.ok(dy <= last && dy >= 0, `y=${y}`); last = dy; }
  for (let x = 0.5; x < 352; x += 7) for (let y = 0.5; y < 62; y += 3) assert.ok(Math.hypot(...at(x, y)) <= 1 + 1e-9);
});
