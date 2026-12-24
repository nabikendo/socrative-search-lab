import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.mjs';

// Prova feita no papel: o painel lê a folha pela câmera e manda as letras; o servidor grava como uma entrega.
let app, base, admin;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-paper-'));
const call = async (url, { method = 'GET', body, cookie = admin } = {}) => {
  const res = await fetch(base + url, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})) };
};

before(async () => {
  app = createApp({ dataDir: dir, pin: '123456' });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
  const login = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: '123456' }) });
  admin = login.headers.get('set-cookie').split(';')[0];
});
after(async () => { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('a folha de papel vira uma entrega com nota, e não sobrescreve a prova online sem confirmação', async () => {
  const turma = (await call('/api/classes', { method: 'POST', body: { name: '1ª A', roster: [{ number: '3', name: 'Ana' }, { number: '7', name: 'Bruno' }] } })).data.class;
  const { exam } = (await call('/api/exams', { method: 'POST', body: { title: 'Papel', classId: turma.id, questions: [
    { type: 'choice', text: 'pH ácido?', options: ['3', '7', '11'], correct: '3' },
    { type: 'text', text: 'Explique.' },
    { type: 'choice', text: 'Gás nobre?', options: ['Na', 'He', 'Cl'], correct: 'He' },
  ] } })).data;
  const [q1, , q3] = exam.questions;

  assert.equal((await call(`/api/exams/${exam.id}/paper`, { method: 'POST', cookie: '', body: { number: '3', answers: {} } })).status, 401);
  assert.equal((await call(`/api/exams/${exam.id}/paper`, { method: 'POST', body: { number: '99', answers: {} } })).status, 404);

  const saved = await call(`/api/exams/${exam.id}/paper`, { method: 'POST', body: { number: '3', answers: { [q1.id]: 0, [q3.id]: 2, nada: 1 } } });
  assert.equal(saved.status, 200);
  assert.deepEqual([saved.data.name, saved.data.saved, saved.data.total], ['Ana', 2, 2]);

  let results = (await call(`/api/exams/${exam.id}/results`)).data;
  let ana = results.results.find((r) => r.number === '3');
  assert.equal(ana.paper, true);
  assert.equal(ana.status, 'submitted');
  assert.equal(ana.online, false);
  assert.equal(ana.answers[q1.id], '3');
  assert.equal(ana.answers[q3.id], 'Cl');
  assert.equal(ana.score, 1);
  assert.equal(results.exam.classId, turma.id);

  // corrigir a mesma folha de novo troca as respostas (em branco fica vazio)
  await call(`/api/exams/${exam.id}/paper`, { method: 'POST', body: { number: '3', answers: { [q1.id]: 0, [q3.id]: null } } });
  ana = (await call(`/api/exams/${exam.id}/results`)).data.results.find((r) => r.number === '3');
  assert.equal(ana.answers[q3.id], '');
  assert.equal(ana.score, 1);

  // aluno que já fez a prova pelo Atlas: precisa confirmar
  const { code } = (await call(`/api/exams/${exam.id}/open`, { method: 'POST' })).data;
  const started = await call('/api/session/start', { method: 'POST', cookie: '', body: { code, number: '7', deviceId: 'aparelho-bruno-1234' } });
  assert.equal(started.status, 200);
  const blocked = await call(`/api/exams/${exam.id}/paper`, { method: 'POST', body: { number: '7', answers: { [q1.id]: 0 } } });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.data.error, 'paper_already_online');
  assert.equal((await call(`/api/exams/${exam.id}/paper`, { method: 'POST', body: { number: '7', answers: { [q1.id]: 0, [q3.id]: 1 }, overwrite: true } })).status, 200);
  results = (await call(`/api/exams/${exam.id}/results`)).data;
  const bruno = results.results.find((r) => r.number === '7');
  assert.equal(bruno.score, 2);
  assert.equal(bruno.status, 'submitted');

  // depois de corrigida no papel, o aluno não entra de novo pela prova online
  assert.equal((await call('/api/session/start', { method: 'POST', cookie: '', body: { code, number: '3', deviceId: 'aparelho-ana-12345' } })).status, 409);
});
