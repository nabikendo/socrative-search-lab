// As funções novas usadas na mesma prova: simulado com tempo contado, questões prontas de Química, tempo extra,
// nota na planilha e prova de recuperação.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.mjs';
import { rankMissedQuestions, recoveryExam } from '../shared/recovery.js';
import { gradesFrom } from '../shared/sheet-grades.js';

let app, base, admin, dir;
const call = async (url, { method = 'GET', body, cookie = '' } = {}) => {
  const res = await fetch(base + url, { method, headers: { connection: 'close', ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json() };
};
const prof = async (url, method = 'GET', body = undefined) => {
  const { status, data } = await call(url, { method, body, cookie: admin });
  assert.equal(status, 200, `${method} ${url}: ${JSON.stringify(data)}`);
  return data;
};

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-juntas-'));
  app = createApp({ dataDir: dir, pin: '123456', securePort: false });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
  const login = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: '123456' }) });
  admin = login.headers.get('set-cookie').split(';')[0];
});
after(async () => { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('questões prontas num simulado com tempo extra: áreas, notas e recuperação fecham juntas', async () => {
  // Questões prontas entram no Banco já na área de Ciências da Natureza, e editar no Banco não perde a área.
  await prof('/api/question-packs/quimica-2serie', 'POST', { topics: ['Cinética química'] });
  const bank = (await prof('/api/question-bank')).questions.filter((q) => q.type === 'choice').slice(0, 4);
  assert.ok(bank.every((q) => q.area === 'CN'));
  const { bankId, createdAt, ...first } = bank[0];
  assert.ok(createdAt);
  assert.equal((await prof(`/api/question-bank/${bankId}`, 'PUT', { ...first, difficulty: 'hard' })).question.area, 'CN');

  const klass = (await prof('/api/classes', 'POST', { name: 'Turma junta', roster: [{ number: '1', name: 'ANA LIMA' }, { number: '2', name: 'BRUNO REIS' }] })).class;
  await prof(`/api/classes/${klass.id}/students/2/accommodation`, 'POST', { extraMinutes: 30, largeText: true });
  const { exam } = await prof('/api/exams', 'POST', { title: 'Simulado de Química', classId: klass.id, simulado: true, durationMinutes: 60, questions: bank });
  const { code } = await prof(`/api/exams/${exam.id}/open`, 'POST', {});
  const enter = async (number) => (await call('/api/session/start', { method: 'POST', body: { code, number } })).data;
  const [ana, bruno] = [await enter('1'), await enter('2')];
  const answer = async (who, q, value) => assert.equal((await call('/api/answer', { method: 'POST', body: { sessionId: who.session.id, token: who.session.token, questionId: q.id, answer: value } })).status, 200);
  const wrong = (q) => q.options.find((option) => option !== q.correct);
  await answer(ana, bank[0], bank[0].correct);
  await answer(ana, bank[1], wrong(bank[1]));

  // Acabou o tempo da turma: o que ANA respondeu foi entregue e já tem nota; BRUNO segue no tempo extra, sem nota.
  app.store.raw.tx(() => app.store.raw.run('UPDATE exams SET scheduled_end=? WHERE id=?', new Date(Date.now() - 1000).toISOString(), exam.id));
  app.store.activateSchedules();
  const during = await prof(`/api/exams/${exam.id}/results`);
  assert.deepEqual(gradesFrom(during.results, 3).map((g) => [g.name, g.grade, g.why]), [['ANA LIMA', 0.8, ''], ['BRUNO REIS', null, 'ainda não entregou']]);
  assert.equal(rankMissedQuestions(during.exam, during.results).sent, 1);

  for (const q of bank.slice(0, 3)) await answer(bruno, q, q.correct);
  assert.equal((await call('/api/session/submit', { method: 'POST', body: { sessionId: bruno.session.id, token: bruno.session.token } })).status, 200);
  const done = await prof(`/api/exams/${exam.id}/results`);
  assert.deepEqual(gradesFrom(done.results, 3).map((g) => g.grade), [0.8, 2.3]);

  // Recuperação: a questão em branco para todos vem primeiro; a prova nova guarda a área e não herda o tempo do simulado.
  const { ranked, sent } = rankMissedQuestions(done.exam, done.results);
  assert.equal(sent, 2);
  assert.deepEqual([ranked[0].question.id, ranked[0].percent, ranked[0].blank], [bank[3].id, 0, 2]);
  assert.deepEqual([ranked.at(-1).question.id, ranked.at(-1).percent], [bank[0].id, 100]);
  const listed = (await prof('/api/exams')).exams.find((item) => item.id === exam.id);
  const recovery = (await prof('/api/exams', 'POST', recoveryExam(done.exam, ranked.filter((item) => item.percent < 60).map((item) => item.question.id), listed))).exam;
  assert.deepEqual([recovery.status, recovery.simulado, recovery.durationMinutes, recovery.classId], ['draft', false, null, klass.id]);
  assert.ok(recovery.questions.length && recovery.questions.every((q) => q.area === 'CN' && q.explanation && q.correct));
});
