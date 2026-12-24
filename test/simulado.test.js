// Simulado do ENEM: área por questão, tempo contado a partir da abertura e acertos por área.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.mjs';
import { normalizeQuestions } from '../shared/exam.js';
import { pausedFor, studentEndsAt } from '../shared/exam-clock.js';
import { orderForStudent } from '../shared/shuffle.js';
import { formatClock } from '../shared/student-ui.js';
import { classAreas, enemPaceMinutes, formatMinutes, leftOutCount, questionArea, studentAreas } from '../shared/simulado.js';

let app, base, admin, dir;
const call = async (url, { method = 'GET', body, cookie = '' } = {}) => {
  const res = await fetch(base + url, { method, headers: { connection: 'close', ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const type = res.headers.get('content-type') || '';
  return { status: res.status, data: type.includes('json') ? await res.json() : await res.text() };
};
const prof = (url, opts = {}) => call(url, { ...opts, cookie: admin });
const post = (url, body) => prof(url, { method: 'POST', body });
const MIN = 60_000;

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-simulado-'));
  app = createApp({ dataDir: dir, pin: '123456', securePort: false });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
  const login = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: '123456' }) });
  admin = login.headers.get('set-cookie').split(';')[0];
});
after(async () => { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); });

const choice = (id, extra = {}) => ({ id, type: 'choice', text: `Questão ${id}`, options: ['A', 'B'], correct: 'A', weight: 1, ...extra });
const QUESTIONS = [
  choice('n1', { area: 'CN' }), choice('n2', { skill: 'ENEMCN-H17', weight: 3 }), choice('m1', { area: 'MT' }),
  choice('livre'), choice('semgabarito', { area: 'MT', correct: undefined }), { id: 'red', type: 'text', text: 'Redação', area: 'LC', weight: 10 },
];

// Turma com ANA (sem adaptação) e BRUNO (30 min a mais), simulado de 60 minutos aberto e os dois dentro.
async function simulado(title, extra = {}) {
  const klass = (await post('/api/classes', { name: `Turma ${title}`, roster: [{ number: '1', name: 'ANA' }, { number: '2', name: 'BRUNO' }] })).data.class;
  await post(`/api/classes/${klass.id}/students/2/accommodation`, { extraMinutes: 30 });
  const saved = { title, classId: klass.id, simulado: true, durationMinutes: 60, questions: QUESTIONS, ...extra };
  const exam = (await post('/api/exams', saved)).data.exam;
  const { code } = (await post(`/api/exams/${exam.id}/open`)).data;
  const enter = async (number) => (await call('/api/session/start', { method: 'POST', body: { code, number } })).data;
  const [ana, bruno] = [await enter('1'), await enter('2')];
  const send = (who, url, body = {}) => call(url, { method: 'POST', body: { sessionId: who.session.id, token: who.session.token, ...body } });
  return { saved: { ...saved, id: exam.id }, exam, code, ana, bruno,
    answer: (who, questionId, answer) => send(who, '/api/answer', { questionId, answer }),
    beat: async (who) => (await send(who, '/api/session/heartbeat')).data, submit: (who) => send(who, '/api/session/submit') };
}
const set = (examId, column, minutesFromNow) => app.store.raw.tx(() => app.store.raw.run(`UPDATE exams SET ${column}=? WHERE id=?`, new Date(Date.now() + minutesFromNow * MIN).toISOString(), examId));
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 5000, `${message}: ${actual} x ${expected}`);

test('área: vale a que o professor marcou; sem ela, a da habilidade do ENEM ou da questão oficial', () => {
  assert.equal(questionArea({ area: 'MT', skill: 'ENEMCN-H1' }), 'MT');
  assert.equal(questionArea({ skill: 'ENEMCN-H1' }), 'CN');
  assert.equal(questionArea({ enem: { exam: '2023-1-1', number: 46 } }), 'CH');
  assert.equal(questionArea({ enem: { exam: '2023-2-7', number: 136 } }), 'MT');
  assert.equal(questionArea({ skill: 'D17', area: 'XX' }), null);
  assert.deepEqual(normalizeQuestions([choice('a', { area: 'CH' }), choice('b', { area: 'toString' }), choice('c', { skill: 'ENEMCN-H1' })]).map((q) => q.area), ['CH', undefined, undefined]);
});

test('acertos por área: conta questões, não pesos; redação e questão sem gabarito ficam fora', () => {
  const exam = { questions: normalizeQuestions(QUESTIONS), annulled: {} };
  const detail = { n1: { earned: 0 }, n2: { earned: 3 }, m1: { earned: 1 }, livre: { earned: 1 }, semgabarito: { earned: 1 }, red: { earned: 8 } };
  const table = (areas) => areas.map((a) => [a.label, a.correct, a.total]);
  assert.deepEqual(table(studentAreas(exam, detail)), [['Ciências da Natureza', 1, 2], ['Matemática', 1, 1], ['Sem área', 1, 1]]);
  assert.equal(leftOutCount(exam), 2);
  const annulled = { ...exam, annulled: { n1: { mode: 'remove' }, m1: { mode: 'credit' } } };
  assert.deepEqual(table(studentAreas(annulled, { n2: { earned: 3 }, m1: { earned: 1 } })), [['Ciências da Natureza', 1, 1], ['Matemática', 1, 1], ['Sem área', 0, 1]]);
  const results = [{ status: 'submitted', detail }, { status: 'submitted', detail: {} }, { status: 'active', detail }];
  assert.deepEqual(classAreas(exam, results).map((a) => [a.area, a.students, a.average, a.percent]), [['CN', 2, 0.5, 25], ['MT', 2, 0.5, 50], ['', 2, 0.5, 50]]);
  assert.equal(classAreas(exam, [])[0].percent, null);
});

test('tempos: ritmo do 2º dia do ENEM (90 questões em 5 horas) e textos', () => {
  assert.deepEqual([enemPaceMinutes(90), enemPaceMinutes(45), enemPaceMinutes(10)], [300, 150, 34]);
  assert.deepEqual([formatMinutes(330), formatMinutes(300), formatMinutes(50)], ['5 h 30 min', '5 h', '50 min']);
  assert.deepEqual([formatClock(4830), formatClock(95), formatClock(18000)], ['1:20:30', '1:35', '5:00:00']);
});

test('o editor devolve a área e a referência da questão oficial ao salvar', () => {
  const editor = fs.readFileSync(new URL('../src/professor/exam.js', import.meta.url), 'utf8');
  assert.match(editor.slice(editor.indexOf('function payload()')), /area: q\.area \|\| '', \.\.\.\(q\.enem \? \{ enem: q\.enem \} : \{\}\)/);
});

test('embaralhar um simulado mistura dentro de cada área, sem misturar as áreas', () => {
  const questions = Array.from({ length: 40 }, (_, i) => choice(`q${i}`, { area: i < 20 ? 'CN' : 'MT' }));
  const order = orderForStudent(questions, 'aluno-1', questionArea);
  assert.deepEqual(order.map(questionArea), questions.map(questionArea));
  assert.notDeepEqual(order.map((q) => q.id), questions.map((q) => q.id));
  assert.equal(new Set(order.map((q) => q.id)).size, 40);
});

test('o tempo começa ao abrir, soma o tempo extra de cada aluno e aparece no projetor sem dizer quem tem', async () => {
  const { exam, ana, bruno, beat } = await simulado('Abertura');
  const [a, b] = [await beat(ana), await beat(bruno)];
  near(a.endsAt, a.serverNow + 60 * MIN, 'fim da ANA');
  near(b.endsAt - a.endsAt, 30 * MIN, 'tempo extra do BRUNO');
  const projector = (await prof(`/api/exams/${exam.id}/projector`)).data;
  assert.equal(projector.endsAt, a.endsAt);
  assert.equal(ana.exam.simulado, true);
  assert.deepEqual(ana.exam.questions.map(questionArea), ['CN', 'CN', 'MT', null, 'MT', 'LC']);
  await post(`/api/exams/${exam.id}/close`);
});

test('pausar a turma não gasta o tempo; retomar grava o novo fim', async () => {
  const { exam, ana, beat } = await simulado('Pausa');
  const before = (await beat(ana)).endsAt;
  await post(`/api/exams/${exam.id}/pause`);
  set(exam.id, 'paused_at', -10);
  near((await beat(ana)).endsAt, before + 10 * MIN, 'fim durante a pausa');
  await post(`/api/exams/${exam.id}/resume`);
  near((await beat(ana)).endsAt, before + 10 * MIN, 'fim depois da pausa');
  assert.equal(app.store.getExam(exam.id).pausedAt, null);
  // encerrar durante a pausa, mantendo o tempo extra: quem tem 30 minutos recebe os 30 inteiros
  await post(`/api/exams/${exam.id}/pause`);
  set(exam.id, 'scheduled_end', -5); set(exam.id, 'paused_at', -20);
  await post(`/api/exams/${exam.id}/close`, { keepExtraTime: true });
  near(Date.parse(app.store.getExam(exam.id).scheduledEnd), Date.now(), 'fim da turma');
  await post(`/api/exams/${exam.id}/close`);
  // encerrar durante a pausa e reabrir: os minutos parados voltam
  const again = await simulado('Pausa e reabertura');
  await post(`/api/exams/${again.exam.id}/pause`);
  set(again.exam.id, 'scheduled_end', 10); set(again.exam.id, 'paused_at', -30);
  await post(`/api/exams/${again.exam.id}/close`);
  await post(`/api/exams/${again.exam.id}/open`);
  near(Date.parse(app.store.getExam(again.exam.id).scheduledEnd), Date.now() + 40 * MIN, 'fim depois de reabrir');
  await post(`/api/exams/${again.exam.id}/close`);
  // backup feito durante a pausa: restaurar só a prova mantém o início da pausa
  const saved = await simulado('Backup na pausa');
  await post(`/api/exams/${saved.exam.id}/pause`);
  const pausedAt = app.store.getExam(saved.exam.id).pausedAt;
  const copy = JSON.parse(JSON.stringify(app.store.exportBackup()));
  await post(`/api/exams/${saved.exam.id}/close`);
  app.store.restoreSelected(copy, { examIds: [saved.exam.id] });
  assert.equal(app.store.getExam(saved.exam.id).pausedAt, pausedAt);
  await post(`/api/exams/${saved.exam.id}/close`);
  // prova agendada sem duração: o horário de fim é fixo, como antes
  const fixed = { scheduledEnd: '2027-03-01T12:00:00.000Z', pausedAt: '2027-03-01T11:00:00.000Z', durationMinutes: null };
  assert.equal(pausedFor(fixed), 0);
  assert.equal(studentEndsAt(fixed), Date.parse(fixed.scheduledEnd));
});

test('quando o tempo acaba, o que foi respondido é entregue; quem tem tempo extra continua', async () => {
  const { exam, ana, bruno, answer, beat } = await simulado('Fim');
  await answer(ana, 'n1', 'A');
  await answer(bruno, 'm1', 'A');
  set(exam.id, 'scheduled_end', -1);
  assert.equal((await answer(ana, 'n2', 'A')).data.error, 'exam_closed');
  const state = await beat(ana);
  assert.equal(state.submitted, true);
  assert.ok(state.receipt.submittedAt);
  assert.equal((await beat(bruno)).submitted, false);
  assert.equal((await answer(bruno, 'n1', 'A')).status, 200);
  set(exam.id, 'scheduled_end', -31);
  assert.equal((await beat(bruno)).submitted, true);
  assert.equal(app.store.getExam(exam.id).status, 'closed');
  const { exam: shown, results } = (await prof(`/api/exams/${exam.id}/results`)).data;
  assert.equal(shown.simulado, true);
  assert.deepEqual(classAreas(shown, results).map((a) => [a.area, a.average]), [['CN', 1], ['MT', 0.5], ['', 0]]);
});

test('reabrir: com alunos dentro e tempo sobrando, segue o mesmo fim; mudar a duração recomeça', async () => {
  const { exam, saved } = await simulado('Reabrir');
  const end = app.store.getExam(exam.id).scheduledEnd;
  const change = await post('/api/exams', { ...saved, durationMinutes: 90 });
  assert.equal(change.status, 409, 'não muda o tempo com a prova aberta');
  assert.equal((await post('/api/exams', { ...saved, title: 'Outro título' })).status, 200);
  await post(`/api/exams/${exam.id}/close`);
  await post(`/api/exams/${exam.id}/open`);
  assert.equal(app.store.getExam(exam.id).scheduledEnd, end);
  await post(`/api/exams/${exam.id}/close`);
  assert.equal((await post('/api/exams', { ...saved, durationMinutes: 90 })).status, 200);
  await post(`/api/exams/${exam.id}/open`);
  near(Date.parse(app.store.getExam(exam.id).scheduledEnd), Date.now() + 90 * MIN, 'nova duração');
  await post(`/api/exams/${exam.id}/close`);
});

test('duração: aceita vazio, recusa valor inválido, vale no agendamento sem encerramento e segue nas cópias', async () => {
  const body = { title: 'Regras', simulado: true, questions: QUESTIONS };
  for (const durationMinutes of [0, 601, 1.5, 'abc']) assert.equal((await post('/api/exams', { ...body, durationMinutes })).status, 400, String(durationMinutes));
  const exam = (await post('/api/exams', { ...body, durationMinutes: 45 })).data.exam;
  const startAt = new Date(Date.now() + 120 * MIN).toISOString();
  const scheduled = (await post(`/api/exams/${exam.id}/schedule`, { startAt })).data.exam;
  assert.equal(Date.parse(scheduled.scheduledEnd) - Date.parse(startAt), 45 * MIN);
  await post(`/api/exams/${exam.id}/schedule/cancel`);
  const copy = (await post(`/api/exams/${exam.id}/version`, { kind: 'second-call' })).data.exam;
  assert.deepEqual([copy.simulado, copy.durationMinutes], [true, 45]);
  const backup = (await prof('/api/backup')).data;
  await post('/api/exams', { ...body, id: exam.id, simulado: false, durationMinutes: null });
  app.store.restoreSelected(typeof backup === 'string' ? JSON.parse(backup) : backup, { examIds: [exam.id] });
  const restored = app.store.getExam(exam.id);
  assert.deepEqual([restored.simulado, restored.durationMinutes], [true, 45]);
});

test('planilha, relatório e devolutiva trazem os acertos por área; prova comum continua igual', async () => {
  const { exam, ana, answer, submit } = await simulado('Planilha');
  await answer(ana, 'n1', 'A'); await answer(ana, 'm1', 'B');
  await submit(ana);
  await post(`/api/exams/${exam.id}/close`);
  const [head, first] = (await prof(`/api/exams/${exam.id}/export.csv`)).data.trim().split('\r\n').map((line) => line.split(';'));
  const at = head.indexOf('Acertos Ciências da Natureza (de 2)');
  assert.deepEqual(head.slice(at, at + 3), ['Acertos Ciências da Natureza (de 2)', 'Acertos Matemática (de 1)', 'Acertos Sem área (de 1)']);
  assert.deepEqual(first.slice(at, at + 3), ['1', '0', '0']);
  assert.match((await prof(`/api/exams/${exam.id}/report.pdf`)).data, /ACERTOS POR AREA[\s\S]*Ciencias da Natureza: media de 1 de 2 \\\(50%\\\)[\s\S]*nao a nota do ENEM/);
  assert.match((await prof(`/api/sessions/${ana.session.id}/report.pdf`)).data, /Ciencias da Natureza: 1 de 2/);
  await post(`/api/exams/${exam.id}/release`, { date: new Date(Date.now() - 1000).toISOString() });
  const review = (await call('/api/session/review', { method: 'POST', body: { sessionId: ana.session.id, token: ana.session.token } })).data;
  assert.deepEqual(review.areas.map((a) => [a.area, a.correct, a.total]), [['CN', 1, 2], ['MT', 0, 1], ['', 0, 1]]);
  const common = await simulado('Comum', { simulado: false, durationMinutes: null });
  assert.doesNotMatch((await prof(`/api/exams/${common.exam.id}/export.csv`)).data, /Acertos/);
  assert.equal((await common.beat(common.ana)).endsAt, null);
  await post(`/api/exams/${common.exam.id}/close`);
});
