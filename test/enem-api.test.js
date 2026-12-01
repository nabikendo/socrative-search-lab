import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.mjs';
import { toBankQuestion } from '../lib/enem-routes.mjs';

let app, base, dir, admin;
const call = async (url, { method = 'GET', body, cookie = admin } = {}) => {
  const res = await fetch(base + url, { method, headers: { connection: 'close', ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const type = res.headers.get('content-type') || '';
  return { status: res.status, type, data: type.includes('json') ? await res.json() : await res.arrayBuffer() };
};
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-enem-api-'));
  app = createApp({ dataDir: dir, pin: '123456', securePort: 0 });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${app.server.address().port}`;
  admin = (await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: '123456' }) })).headers.get('set-cookie').split(';')[0];
});
after(async () => { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('ENEM: só o professor consulta anos, cadernos e gabaritos', async () => {
  assert.equal((await call('/api/enem/years', { cookie: '' })).status, 401);
  const { data } = await call('/api/enem/years');
  assert.deepEqual(data.years.map((y) => y.year), [2025, 2024, 2023, 2022, 2021, 2020]);
  const exams = (await call('/api/enem/exams?year=2023')).data.exams;
  assert.equal(exams.length, 8);
  const key = (await call('/api/enem/exams/2023-2-7?area=MT')).data.answerKey;
  assert.equal(key.length, 45);
  assert.ok(key.every((k) => k.area === 'MT'));
  assert.equal((await call('/api/enem/exams/2023-2-7?area=ZZ')).status, 400);
  assert.equal((await call('/api/enem/exams/1999-1-1')).status, 404);
});

test('ENEM: questões com gabarito, filtro por área e busca sem acento', async () => {
  const all = (await call('/api/enem/exams/2023-1-1/questions')).data.questions;
  assert.equal(all.length, 95);
  const ch = (await call('/api/enem/exams/2023-1-1/questions?area=CH')).data.questions;
  assert.equal(ch.length, 45);
  const found = (await call(`/api/enem/exams/2023-1-1/questions?q=${encodeURIComponent('sertao')}`)).data.questions;
  assert.ok(found.length >= 1 && found.every((q) => JSON.stringify(q).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes('sertao')));
  assert.ok(all.every((q) => q.annulled || /^[A-E]$/.test(q.answer)));
});

test('ENEM: conferência de respostas valida as letras', async () => {
  const key = (await call('/api/enem/exams/2023-2-7')).data.answerKey.filter((k) => !k.annulled);
  const responses = { [key[0].number]: key[0].answer.toLowerCase(), [key[1].number]: key[1].answer === 'A' ? 'B' : 'A' };
  const { data } = await call('/api/enem/exams/2023-2-7/check', { method: 'POST', body: { responses } });
  assert.equal(data.result.correct, 1);
  assert.equal(data.result.wrong, 1);
  assert.equal((await call('/api/enem/exams/2023-2-7/check', { method: 'POST', body: { responses: { 91: 'Z' } } })).status, 400);
  const lc = (await call('/api/enem/exams/2023-1-1/check', { method: 'POST', body: { responses: {}, language: 'espanhol', area: 'LC' } })).data.result;
  assert.equal(lc.total, 45, 'LC com uma língua estrangeira: 45 questões');
});

test('ENEM: temas de redação e figuras públicas sem sair da pasta de dados', async () => {
  const essays = (await call('/api/enem/essays')).data.essays;
  assert.equal(essays.length, 6);
  const q = (await call('/api/enem/exams/2023-1-1/questions')).data.questions.find((x) => x.blocks.some((b) => b.src));
  const src = q.blocks.find((b) => b.src).src;
  const image = await call(`/api/enem/figuras/${src}`, { cookie: '' });
  assert.equal(image.status, 200);
  assert.equal(image.type, 'image/webp');
  assert.ok(image.data.byteLength > 1000);
  assert.equal((await call('/api/enem/figuras/..%2Fgabaritos.json/x.webp', { cookie: '' })).status, 404);
  assert.equal((await call('/api/enem/figuras/2023-1-1/naoexiste.webp', { cookie: '' })).status, 404);
});

test('ENEM: copiar para o Banco guarda texto, alternativas, gabarito e a referência oficial', async () => {
  const q = (await call('/api/enem/exams/2023-2-7/questions')).data.questions.find((x) => x.alternatives.every((a) => a.figure));
  const saved = (await call(`/api/enem/exams/2023-2-7/questions/${q.number}/bank`, { method: 'POST', body: {} })).data.question;
  assert.deepEqual(saved.enem, { exam: '2023-2-7', number: q.number });
  assert.deepEqual(saved.options, ['Alternativa A', 'Alternativa B', 'Alternativa C', 'Alternativa D', 'Alternativa E']);
  assert.equal(saved.correct, `Alternativa ${q.answer}`);
  assert.match(saved.topic, /^ENEM 2023 · /);
  const english = (await call('/api/enem/exams/2023-1-1/questions/1/bank', { method: 'POST', body: { language: 'ingles' } })).data.question;
  assert.equal(english.enem.language, 'ingles');
  const bank = (await call('/api/question-bank')).data.questions;
  assert.equal(bank.length, 2);
  assert.equal((await call('/api/enem/exams/2023-2-7/questions/999/bank', { method: 'POST', body: {} })).status, 404);
});

test('ENEM: questão anulada vai para o Banco sem gabarito', () => {
  const exam = { id: '2023-2-7', year: 2023 };
  const q = { number: 164, area: 'MT', language: null, annulled: true, answer: null, blocks: [{ type: 'text', text: 'Enunciado' }], alternatives: ['A', 'B', 'C', 'D', 'E'].map((letter) => ({ letter, text: `opção ${letter}` })) };
  const bank = toBankQuestion(exam, q);
  assert.equal(bank.correct, undefined);
  assert.deepEqual(bank.enem, { exam: '2023-2-7', number: 164 });
});
