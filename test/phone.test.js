import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// O Atlas dentro do app Android: ligar para os alunos antes de abrir a prova.
const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(base, 'src/professor/phone.js'), 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, '');

function phone(lan, { answer } = {}) {
  const window = new EventTarget();
  const calls = [];
  const change = (next) => { state = { ...state, lan: next }; window.dispatchEvent(new Event('atlas:phone')); };
  let state = { lan, running: true };
  const bridge = { state: () => JSON.stringify(state), open: () => { calls.push('open'); change('opening'); if (answer) setTimeout(() => change(answer), 5); } };
  const toasts = [];
  const names = ['window', 'globalThis', 'toast', 'h', 'clear', 'askYesNo', 'requestAnimationFrame'];
  const api = new Function(...names, `${source}\nreturn { onPhone, phoneState, turnOn, openRoom };`)(window, lan === undefined ? {} : { AtlasPhone: bridge }, (text) => toasts.push(text), null, null, null, null);
  return { ...api, calls, toasts };
}

test('fora do app Android não há o que ligar: abrir a prova segue igual', async () => {
  const atlas = phone(undefined);
  assert.equal(atlas.onPhone(), false);
  assert.equal(await atlas.turnOn(), true);
  await atlas.openRoom('Prova aberta');
  assert.deepEqual(atlas.toasts, ['Prova aberta']);
});

test('no celular, abrir a prova liga o Atlas e conta', async () => {
  const atlas = phone('off', { answer: 'on' });
  await atlas.openRoom('Prova aberta');
  assert.deepEqual(atlas.calls, ['open']);
  assert.deepEqual(atlas.toasts, ['Prova aberta · Atlas ligado']);
});

test('se o Atlas não ligar, o aviso diz onde tentar', async () => {
  const atlas = phone('off', { answer: 'off' });
  await atlas.openRoom('Prova aberta');
  assert.deepEqual(atlas.toasts, ['Prova aberta. Não consegui ligar o Atlas: tente pelo Início.']);
});

test('já ligado: não liga de novo; resposta estranha do app conta como desligado', async () => {
  const atlas = phone('on');
  assert.equal(await atlas.turnOn(), true);
  assert.deepEqual(atlas.calls, []);
  assert.equal(new Function('globalThis', `${source}\nreturn phoneState();`)({ AtlasPhone: { state: () => 'x' } }).lan, 'off');
});
