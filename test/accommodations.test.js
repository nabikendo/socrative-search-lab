// Prova adaptada: letra maior e tempo extra por aluno, sem expor quem tem adaptação e sem guardar motivo.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.mjs';
import { cleanAccommodation, hasAccommodation, studentEndsAt, timeIsUp } from '../shared/exam-clock.js';
import { answerSheetSvg } from '../shared/answer-sheet.js';

let app, base, admin, dir;
const call = async (url, { method = 'GET', body, cookie = '' } = {}) => {
  const res = await fetch(base + url, { method, headers: { connection: 'close', ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const type = res.headers.get('content-type') || '';
  return { status: res.status, data: type.includes('json') ? await res.json() : await res.text() };
};
const prof = (url, opts = {}) => call(url, { ...opts, cookie: admin });
const post = (url, body) => prof(url, { method: 'POST', body });

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-adaptada-'));
  app = createApp({ dataDir: dir, pin: '123456', securePort: false });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
  const login = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: '123456' }) });
  admin = login.headers.get('set-cookie').split(';')[0];
});
after(async () => { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); });

// Turma com ANA (sem adaptação) e BRUNO (30 min a mais e letra maior), prova aberta e os dois dentro.
async function classroom(title) {
  const klass = (await post('/api/classes', { name: `Turma ${title}`, roster: [{ number: '1', name: 'ANA' }, { number: '2', name: 'BRUNO' }] })).data.class;
  assert.equal((await post(`/api/classes/${klass.id}/students/2/accommodation`, { extraMinutes: 30, largeText: true })).status, 200);
  const exam = (await post('/api/exams', { title, classId: klass.id, questions: [{ type: 'choice', text: 'Q1', options: ['A', 'B'], correct: 'A', weight: 1 }] })).data.exam;
  const { code } = (await post(`/api/exams/${exam.id}/open`)).data;
  const enter = async (number) => (await call('/api/session/start', { method: 'POST', body: { code, number } })).data;
  const [ana, bruno] = [await enter('1'), await enter('2')];
  const answer = (who) => call('/api/answer', { method: 'POST', body: { sessionId: who.session.id, token: who.session.token, questionId: exam.questions[0].id, answer: 'A' } });
  const beat = async (who) => (await call('/api/session/heartbeat', { method: 'POST', body: { sessionId: who.session.id, token: who.session.token } })).data;
  const submit = (who) => call('/api/session/submit', { method: 'POST', body: { sessionId: who.session.id, token: who.session.token } });
  return { klass, exam, code, ana, bruno, answer, beat, submit };
}
const endedMinutesAgo = (examId, minutes) => app.store.raw.tx(() => app.store.raw.run('UPDATE exams SET scheduled_end=? WHERE id=?', new Date(Date.now() - minutes * 60_000).toISOString(), examId));

test('relógio: o fim de cada aluno é o fim da turma mais o tempo extra dele', () => {
  const end = Date.parse('2027-03-01T12:00:00.000Z');
  const exam = { scheduledEnd: '2027-03-01T12:00:00.000Z' };
  assert.equal(studentEndsAt(exam), end);
  assert.equal(studentEndsAt(exam, { extraMinutes: 30 }), end + 30 * 60_000);
  assert.equal(studentEndsAt({ scheduledEnd: null }, { extraMinutes: 30 }), null, 'sem horário de fim, não há cronômetro');
  assert.equal(timeIsUp({ scheduledEnd: null }), false);
  assert.equal(timeIsUp(exam, null, end), true);
  assert.equal(timeIsUp(exam, { extraMinutes: 30 }, end), false);
  assert.equal(timeIsUp(exam, { extraMinutes: 30 }, end + 30 * 60_000), true);
});

test('guarda só a adaptação: motivo, laudo e observação são descartados, e zerar apaga o registro', async () => {
  assert.deepEqual(cleanAccommodation({ extraMinutes: 999, note: 'x' }), { extraMinutes: 180, largeText: false, highContrast: false });
  assert.equal(hasAccommodation(cleanAccommodation(null)), false);
  const klass = (await post('/api/classes', { name: 'Turma sigilo', roster: [{ number: '1', name: 'ANA' }] })).data.class;
  const url = `/api/classes/${klass.id}/students/1/accommodation`;
  await post(url, { extraMinutes: 15, largeText: true, reason: 'SEGREDO', note: 'SEGREDO', laudo: 'SEGREDO' });
  const rows = () => app.store.raw.all("SELECT value FROM meta WHERE key=?", `accommodation:${app.store.classRoster(klass.id)[0].id}`);
  assert.deepEqual(JSON.parse(rows()[0].value), { extraMinutes: 15, largeText: true, highContrast: false });
  assert.deepEqual((await prof(`/api/classes/${klass.id}/accommodations`)).data.accommodations, { 1: { extraMinutes: 15, largeText: true, highContrast: false } });
  assert.equal((await call(`/api/classes/${klass.id}/accommodations`)).status, 401, 'aluno não lê as adaptações');
  assert.equal((await post(url, { extraMinutes: 181 })).status, 400);
  await post(url, { extraMinutes: 0 });
  assert.equal(rows().length, 0);
  await post(url, { extraMinutes: 15 });
  await prof(`/api/classes/${klass.id}`, { method: 'DELETE' });
  assert.ok(!app.store.raw.all("SELECT value FROM meta WHERE key LIKE 'accommodation:%'").some((row) => row.value.includes('15')), 'excluir a turma apaga as adaptações');
});

test('nada que os colegas veem diz quem tem adaptação', async () => {
  const { exam, code, bruno, klass } = await classroom('Sigilo');
  assert.deepEqual(bruno.student.accommodation, { largeText: true, highContrast: false }, 'o aparelho recebe só o ajuste de tela');
  const seen = [
    (await call('/api/open-exam')).data,
    (await call('/api/identify', { method: 'POST', body: { code, number: '2' } })).data,
    (await prof(`/api/exams/${exam.id}/projector`)).data,
    (await prof(`/api/exams/${exam.id}/results`)).data,
    (await prof(`/api/exams/${exam.id}/export.csv`)).data,
    (await prof(`/api/classes/${klass.id}/roster`)).data, // é desta lista que saem os cartões com QR
  ];
  for (const item of seen) assert.doesNotMatch(JSON.stringify(item), /accommodation|extraMinutes|largeText|adapta|PEI/i);
  await post(`/api/exams/${exam.id}/close`);
});

test('Encerrar mantendo o tempo extra: a turma para, quem tem tempo extra continua e a prova fecha quando ele entrega', async () => {
  const { exam, ana, bruno, answer, beat, submit } = await classroom('Encerrar');
  assert.equal((await beat(bruno)).endsAt, null, 'prova aberta na hora não tem cronômetro');
  assert.deepEqual((await prof(`/api/exams/${exam.id}/extra-time`)).data, { running: 1, minutes: 30, classEnded: false });
  assert.equal((await post(`/api/exams/${exam.id}/close`, { keepExtraTime: true })).data.extraTime, true);
  assert.equal((await answer(ana)).data.error, 'exam_closed');
  assert.equal((await beat(ana)).examOpen, false);
  assert.equal((await answer(bruno)).status, 200);
  const state = await beat(bruno);
  assert.equal(state.examOpen, true);
  assert.ok(Math.abs(state.endsAt - state.serverNow - 30 * 60_000) < 5000);
  const projector = (await prof(`/api/exams/${exam.id}/projector`)).data;
  assert.deepEqual([projector.status, projector.code], ['closed', null], 'o projetor mostra a prova encerrada');
  assert.equal((await prof(`/api/exams/${exam.id}/extra-time`)).data.classEnded, true);
  // encerrar de novo com a mesma opção não dá mais tempo
  await post(`/api/exams/${exam.id}/close`, { keepExtraTime: true });
  assert.equal((await beat(bruno)).endsAt, state.endsAt);
  await submit(bruno);
  app.store.activateSchedules();
  assert.equal(app.store.getExam(exam.id).status, 'closed');
  // abrir de novo não herda o horário que já passou
  await post(`/api/exams/${exam.id}/open`);
  app.store.activateSchedules();
  assert.equal(app.store.getExam(exam.id).status, 'open');
  await post(`/api/exams/${exam.id}/close`);
});

test('quem tem tempo extra e não entrou não segura a prova aberta nem começa depois do fim da turma', async () => {
  const { klass, exam, code, bruno, answer, submit } = await classroom('Faltou');
  app.store.raw.tx(() => app.store.raw.run('INSERT INTO class_roster(class_id,student_id,number,name,position) VALUES(?,?,?,?,?)', klass.id, 'st-faltou', '3', 'CARLA', 2));
  await post(`/api/classes/${klass.id}/students/3/accommodation`, { extraMinutes: 60 });
  assert.equal((await prof(`/api/exams/${exam.id}/extra-time`)).data.minutes, 30, 'conta só quem está fazendo');
  await post(`/api/exams/${exam.id}/close`, { keepExtraTime: true });
  assert.equal((await answer(bruno)).status, 200);
  assert.equal((await call('/api/session/start', { method: 'POST', body: { code, number: '3' } })).data.error, 'exam_closed');
  await submit(bruno);
  app.store.activateSchedules();
  assert.equal(app.store.getExam(exam.id).status, 'closed');
});

test('abrir outra prova durante o tempo extra não perde a cópia automática da anterior', async () => {
  const exportDir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-copia-'));
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-copia-dados-'));
  const other = createApp({ dataDir, exportDir, pin: '123456', securePort: false });
  try {
    const { store } = other;
    const klass = store.saveClass('Turma cópia', [{ number: '1', name: 'ANA' }]);
    const questions = [{ type: 'choice', text: 'Q1', options: ['A', 'B'], correct: 'A', weight: 1 }];
    const [first, second] = ['Primeira', 'Segunda'].map((title) => store.saveExam({ title, questions, classId: klass.id }));
    const tick = () => new Promise((resolve) => setTimeout(resolve, 1300)); // o servidor confere a cada segundo
    store.openExam(first.id); await tick();
    store.openExam(second.id); await tick();
    assert.ok(fs.readdirSync(exportDir).some((file) => /^Primeira-.*\.csv$/.test(file)));
    assert.ok(!fs.readdirSync(exportDir).some((file) => file.startsWith('Segunda')));
  } finally { await other.close(); for (const folder of [exportDir, dataDir]) fs.rmSync(folder, { recursive: true, force: true }); }
});

test('Encerrar para todos, e encerrar quando ninguém tem tempo extra, fecha na hora', async () => {
  const first = await classroom('Todos');
  await post(`/api/exams/${first.exam.id}/close`);
  assert.equal(app.store.getExam(first.exam.id).status, 'closed');
  assert.equal((await first.answer(first.bruno)).data.error, 'exam_closed');
  const second = await classroom('Ninguém');
  await second.submit(second.bruno);
  assert.equal((await prof(`/api/exams/${second.exam.id}/extra-time`)).data.running, 0);
  await post(`/api/exams/${second.exam.id}/close`, { keepExtraTime: true });
  assert.equal(app.store.getExam(second.exam.id).status, 'closed');
});

test('prova agendada: o horário da turma termina e o tempo extra segue até o prazo do aluno', async () => {
  const { exam, ana, bruno, answer } = await classroom('Agendada');
  endedMinutesAgo(exam.id, 10);
  app.store.activateSchedules();
  assert.equal(app.store.getExam(exam.id).status, 'open');
  assert.equal((await answer(ana)).data.error, 'exam_closed');
  assert.equal((await answer(bruno)).status, 200);
  endedMinutesAgo(exam.id, 31);
  assert.equal((await answer(bruno)).data.error, 'exam_closed');
  app.store.activateSchedules();
  assert.equal(app.store.getExam(exam.id).status, 'closed');
});

test('folha de respostas com letra maior: textos crescem, nada que a câmera lê muda de lugar', () => {
  const questions = Array.from({ length: 48 }, () => ({ type: 'choice', options: ['a', 'b', 'c', 'd', 'e'] }));
  const sheet = (large) => answerSheetSvg({ title: 'Prova', className: '1ª A', student: { name: 'ANA', number: '27' }, questions, large });
  const marks = (svg) => svg.match(/<(?:rect|circle)[^>]*>/g);
  assert.deepEqual(marks(sheet(true)), marks(sheet(false)));
  const sizes = (svg) => [...svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));
  const [normal, large] = [sizes(sheet(false)), sizes(sheet(true))];
  assert.equal(large.length, normal.length);
  assert.ok(large.every((size, i) => size >= normal[i]) && large.some((size, i) => size > normal[i]));
  const texts = (svg) => svg.replace(/<[^>]*>/g, '|');
  assert.equal(texts(sheet(true)), texts(sheet(false)), 'a folha não diz que é adaptada');
});

test('no aparelho compartilhado, a letra e o contraste da adaptação não ficam para o próximo aluno', () => {
  const code = fs.readFileSync(new URL('../src/prova.js', import.meta.url), 'utf8');
  assert.match(code, /writeJson\(viewKey\(scaleKey\), state\.scale\)/);
  assert.match(code, /writeJson\(viewKey\(contrastKey\), ?enabled\)/);
  const finish = code.slice(code.indexOf('function finish('));
  assert.ok(finish.indexOf('resetView()') < finish.indexOf('state.session = null'));
});
