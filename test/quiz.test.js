import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.mjs';
import { createLiveQuiz, QuizError } from '../lib/live-quiz.mjs';
import { publicName, quizQuestions } from '../shared/quiz.js';

const exam = { id: 'e1', title: 'Revisão', status: 'draft', questions: [
  { id: 'a', type: 'choice', text: '2 + 2?', options: ['5', '4', '3'], correct: '4', explanation: 'Conta.' },
  { id: 'b', type: 'text', text: 'Explique', options: [] },
  { id: 'c', type: 'choice', text: 'Capital?', options: ['Rio', 'Brasília'], correct: 'Brasília' },
  { id: 'd', type: 'choice', text: 'Sem gabarito', options: ['x', 'y'] },
] };
const roster = [{ number: '1', name: 'Ana Clara Souza' }, { number: '2', name: 'Bruno Lima' }, { number: '3', name: 'Caio' }];
const rejects = (action, code) => assert.throws(action, (error) => error instanceof QuizError && error.code === code);

function setup(options = {}) {
  let time = 1_000_000;
  const quiz = createLiveQuiz({ now: () => time });
  const { code } = quiz.start({ exam, roster, seconds: 30, ...options });
  const join = (number, deviceId = `ap${number}`) => quiz.join({ code, number, deviceId }).token;
  return { quiz, code, join, wait: (ms) => { time += ms; }, step: () => quiz.stageState().step };
}

test('usa só múltipla escolha com gabarito e mostra só o primeiro nome', () => {
  const { questions, skipped } = quizQuestions(exam.questions);
  assert.deepEqual([questions.map((q) => q.id).join(), skipped], ['a,c', 2]);
  assert.deepEqual(['Maria Eduarda dos Santos', 'Ana', ' João  Silva '].map(publicName), ['Maria S.', 'Ana', 'João S.']);
  const quiz = createLiveQuiz();
  rejects(() => quiz.start({ exam: { ...exam, questions: [exam.questions[1]] } }), 'quiz_no_questions');
  rejects(() => quiz.start({ exam: { ...exam, status: 'open' } }), 'quiz_exam_open');
  rejects(() => quiz.stageState(), 'quiz_closed');
});

test('partida inteira: entra, responde, revela, pontua e termina', () => {
  const { quiz, code, join, step, wait } = setup();
  rejects(() => quiz.join({ code: '0', number: '1', deviceId: 'x' }), 'invalid_code');
  rejects(() => quiz.join({ code, number: '77', deviceId: 'x' }), 'student_not_found');
  const ana = join('1'); const bruno = join('2');
  assert.equal(join('1'), ana, 'o mesmo aparelho volta para o mesmo lugar');
  rejects(() => join('1', 'outro'), 'quiz_name_taken');
  assert.deepEqual(quiz.stageState().names.map((p) => p.name), ['Ana S.', 'Bruno L.']);

  quiz.advance(step());
  const asked = quiz.studentState({ token: ana });
  assert.deepEqual([asked.phase, asked.index, asked.total, asked.question.options.length], ['question', 0, 2, 3]);
  assert.ok(!('correct' in asked) && !('explanation' in asked) && !JSON.stringify(asked).includes('Conta.'), 'o gabarito não vai antes da hora');
  assert.equal(quiz.studentState({ token: ana, have: 0 }).question, undefined, 'a pergunta só vai uma vez');
  const hidden = quiz.stageState();
  assert.ok(!('correct' in hidden) && !('counts' in hidden), 'nem o telão mostra antes');

  wait(3000);
  quiz.answer({ token: ana, index: 0, option: 1 });
  quiz.answer({ token: ana, index: 0, option: 0 }); // vale a primeira
  assert.equal(quiz.stageState().answered, 1);
  rejects(() => quiz.answer({ token: bruno, index: 0, option: 9 }), 'invalid_answer');
  rejects(() => quiz.answer({ token: bruno, index: 1, option: 0 }), 'quiz_time_over');
  const shown = quiz.answer({ token: bruno, index: 0, option: 0 }); // todos responderam: revela sozinho
  assert.deepEqual([shown.phase, shown.correct, shown.hit, shown.points, shown.place], ['reveal', 1, false, 0, 2]);
  assert.deepEqual(quiz.stageState().counts, [1, 1, 0], 'na ordem das alternativas, mesmo quando são números');
  assert.deepEqual(quiz.stageState().top.map((p) => [p.name, p.points]), [['Ana S.', 1000]]);

  const reveal = step();
  quiz.advance(reveal); quiz.advance(reveal); // clique repetido não pula pergunta
  assert.deepEqual([quiz.stageState().phase, quiz.stageState().index], ['question', 1]);
  quiz.answer({ token: bruno, index: 1, option: 1 });
  quiz.advance(step());
  assert.equal(quiz.studentState({ token: ana }).answered, null);
  quiz.advance(step());
  const end = quiz.stageState();
  assert.equal(end.phase, 'end');
  assert.deepEqual(end.summary.map((q) => [q.answered, q.percent]), [[2, 50], [1, 100]]);
  assert.deepEqual(end.top.map((p) => p.place), [1, 1], 'empate divide a posição');
  rejects(() => join('3'), 'quiz_closed');
  quiz.stop();
  rejects(() => quiz.studentState({ token: ana }), 'quiz_closed');
});

test('o tempo fecha a pergunta sozinho, e o bônus de velocidade só vale quando ligado', () => {
  const { quiz, join, step, wait } = setup({ speedBonus: true });
  const ana = join('1'); const bruno = join('2');
  quiz.advance(step());
  wait(15_000); quiz.studentState({ token: ana }); quiz.studentState({ token: bruno });
  quiz.answer({ token: ana, index: 0, option: 1 });
  wait(10_000); quiz.studentState({ token: bruno });
  wait(5_500);
  assert.equal(quiz.stageState().phase, 'question', 'ainda espera a resposta que está a caminho');
  wait(1000);
  assert.equal(quiz.stageState().phase, 'reveal');
  assert.equal(quiz.stageState().top[0].points, 1250);
  rejects(() => quiz.answer({ token: ana, index: 0, option: 1 }), 'quiz_time_over');
});

test('sem tempo, só o professor fecha; quem fechou o navegador não segura a turma', () => {
  const { quiz, join, step, wait } = setup({ seconds: 0 });
  const ana = join('1'); join('2');
  quiz.advance(step());
  wait(600_000);
  assert.equal(quiz.stageState().phase, 'question');
  assert.equal(quiz.studentState({ token: ana }).endsAt, null);
  assert.equal(quiz.answer({ token: ana, index: 0, option: 1 }).phase, 'reveal', 'Bruno saiu há muito tempo');
  rejects(() => setup({ seconds: 7 }), 'quiz_invalid_time');
});

test('sem lista de alunos, entra pelo nome', () => {
  const quiz = createLiveQuiz();
  const { code } = quiz.start({ exam });
  assert.equal(quiz.join({ code, name: '  Lia   Reis ', deviceId: '1' }).name, 'Lia R.');
  rejects(() => quiz.join({ code, name: 'lia reis', deviceId: '2' }), 'quiz_name_taken');
  rejects(() => quiz.join({ code, name: ' ', deviceId: '3' }), 'name_required');
  const [{ id }] = quiz.stageState().names;
  quiz.remove(id);
  assert.equal(quiz.join({ code, name: 'lia reis', deviceId: '2' }).name, 'lia R.');
});

let app, base, admin;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-quiz-'));
const call = async (url, { method = 'GET', body, cookie = admin } = {}) => {
  const res = await fetch(base + url, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body && JSON.stringify(body) });
  return { status: res.status, headers: res.headers, data: await res.json() };
};
before(async () => {
  app = createApp({ dataDir: dir, pin: '123456' });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${app.server.address().port}`;
  admin = (await call('/api/auth/login', { method: 'POST', body: { pin: '123456' }, cookie: null })).headers.get('set-cookie').split(';')[0];
});
after(async () => { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('API: só o professor comanda, o aluno joga com o código e nada vai para Resultados', async () => {
  const { data: { exam: saved } } = await call('/api/exams', { method: 'POST', body: { title: 'Revisão', questions: exam.questions } });
  const start = `/api/exams/${saved.id}/quiz`;
  for (const [url, method] of [[start, 'POST'], ['/api/quiz/stage', 'GET'], ['/api/quiz/advance', 'POST'], ['/api/quiz/stop', 'POST'], ['/api/quiz/players/x', 'DELETE']]) {
    assert.equal((await call(url, { method, body: method === 'POST' ? {} : undefined, cookie: null })).status, 401, url);
  }
  assert.equal((await call('/api/quiz', { cookie: null })).data.active, false);
  const { data: { code } } = await call(start, { method: 'POST', body: { seconds: 60 } });
  assert.equal((await call(start, { method: 'POST', body: {} })).data.error, 'quiz_running');
  assert.equal((await call('/api/open-exam', { cookie: null })).data.quiz, true);
  const byNumber = (await call('/api/quiz', { cookie: null })).data.byNumber;
  const { data: { token } } = await call('/api/quiz/join', { method: 'POST', body: { code, name: 'Rita', number: '1', deviceId: 'd1' }, cookie: null });
  assert.ok(token, `entrou ${byNumber ? 'pelo número' : 'pelo nome'}`);
  await call('/api/quiz/advance', { method: 'POST', body: { step: 0 } });
  const answered = await call('/api/quiz/answer', { method: 'POST', body: { token, index: 0, option: 1 }, cookie: null });
  assert.deepEqual([answered.data.phase, answered.data.hit], ['reveal', true]);
  assert.equal((await call('/api/quiz/state', { method: 'POST', body: { token: 'falso' }, cookie: null })).status, 401);
  assert.equal((await call(`/api/exams/${saved.id}/results`)).data.results.length, 0);
  assert.equal((await call('/api/quiz/stop', { method: 'POST', body: {} })).status, 200);
  assert.equal((await call('/api/quiz', { cookie: null })).data.active, false);
});
