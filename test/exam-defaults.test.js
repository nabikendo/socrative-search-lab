import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.mjs';

// Os padrões das provas novas eram gravados, mas nenhuma tela os lia.
async function withServer(savedFile, run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-padroes-'));
  if (savedFile) fs.writeFileSync(path.join(dir, 'teacher-settings.json'), JSON.stringify(savedFile));
  const app = createApp({ dataDir: dir, pin: '123456', securePort: false });
  try {
    await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${app.server.address().port}`;
    const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', connection: 'close' }, body: '{"pin":"123456"}' });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    await run(async (body) => {
      const res = await fetch(`${base}/api/teacher-settings`, { method: body ? 'PUT' : 'GET', headers: { cookie, connection: 'close', 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
      return { status: res.status, data: await res.json() };
    });
  } finally { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
}

test('sem nada escolhido, a prova nova continua sem tempo, sem embaralhar, sem gabarito e sem som', async () => {
  await withServer(null, async (settings) => {
    const { data } = await settings();
    assert.deepEqual([data.examMinutes, data.shuffle, data.showAnswerKey, data.deliverySound], [0, false, false, false]);
    assert.equal((await settings({ examMinutes: 45, shuffle: true })).data.examMinutes, 45);
    assert.equal((await settings({ examMinutes: 0 })).data.examMinutes, 0);
    for (const bad of [-1, 481, 1.5, '45', null]) assert.equal((await settings({ examMinutes: bad })).status, 400);
  });
});

test('arquivo da 1.8.0: os 50 minutos e o som que ninguém escolheu não passam a valer; o que foi trocado, sim', async () => {
  await withServer({ theme: 'dark', defaultMinutes: 50, submissionSound: true, shuffle: true }, async (settings) => {
    const { data } = await settings();
    assert.deepEqual([data.theme, data.examMinutes, data.deliverySound, data.shuffle], ['dark', 0, false, true]);
    assert.equal((await settings({ compact: true })).status, 200);
    assert.equal((await settings()).data.examMinutes, 0);
  });
  await withServer({ defaultMinutes: 90 }, async (settings) => {
    assert.equal((await settings()).data.examMinutes, 90);
    await settings({ examMinutes: 0 });
    assert.equal((await settings()).data.examMinutes, 0, 'apagar o tempo não traz o antigo de volta');
  });
});

test('prova nova começa com os padrões, e o som toca só quando chega mais uma entrega', async () => {
  let tones = 0; let onPointer;
  const node = () => ({ frequency: {}, gain: {}, connect: (next) => next, start() { tones += 1; }, stop() {} });
  globalThis.document = { addEventListener: (type, fn) => { if (type === 'pointerdown') onPointer = fn; } };
  globalThis.AudioContext = class { currentTime = 0; resume() {} createOscillator() { return node(); } createGain() { return node(); } };
  const realFetch = globalThis.fetch; let prefs = { examMinutes: 45, shuffle: true, showAnswerKey: true, deliverySound: true };
  globalThis.fetch = async () => ({ ok: true, json: async () => prefs });
  try {
    const { loadExamDefaults, examDefaults, noteDeliveries } = await import('../src/professor/exam-defaults.js');
    assert.deepEqual(examDefaults(), { durationMinutes: null, shuffle: false, feedback: false });
    await loadExamDefaults(); onPointer();
    assert.deepEqual(examDefaults(), { durationMinutes: 45, shuffle: true, feedback: true });
    noteDeliveries('a', 3); assert.equal(tones, 0, 'ao abrir a tela, não toca');
    noteDeliveries('a', 3); assert.equal(tones, 0);
    noteDeliveries('a', 4); assert.equal(tones, 2, 'dois tons por aviso');
    noteDeliveries('b', 9); noteDeliveries('a', 0); assert.equal(tones, 2, 'outra prova ou prova reiniciada não toca');
    prefs = { ...prefs, deliverySound: false }; await loadExamDefaults();
    noteDeliveries('a', 1); assert.equal(tones, 2);
  } finally { globalThis.fetch = realFetch; delete globalThis.document; delete globalThis.AudioContext; }
});
