import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeQuestions, scoreSession } from '../shared/exam.js';
import { rankMissedQuestions, recoveryExam } from '../shared/recovery.js';

const exam = {
  id: 'p-1', title: 'Ligações químicas', classId: 'c-1', annulled: {},
  questions: normalizeQuestions([
    { id: 'facil', type: 'choice', text: 'Fácil', options: ['A', 'B'], correct: 'A' },
    { id: 'dificil', type: 'choice', text: 'Difícil', options: ['A', 'B'], correct: 'A', weight: 2, topic: 'Iônica', explanation: 'Porque sim.' },
    { id: 'aberta', type: 'text', text: 'Explique', weight: 4 },
    { id: 'numero', type: 'numeric', text: 'Quanto?', correct: 10, tolerance: 1 },
  ]),
};
// Mesmo formato de GET /api/exams/:id/results.
const entry = (answers, { grades = {}, status = 'submitted', paper = false, of = exam } = {}) => ({ status, paper, answers, grades, detail: scoreSession(of, answers, grades).detail });
const order = (report) => report.ranked.map((item) => item.question.id);

test('ordena da questão menos acertada para a mais acertada, só com provas entregues', () => {
  const report = rankMissedQuestions(exam, [
    entry({ facil: 'A', dificil: 'B', aberta: 'x', numero: '10,5' }, { grades: { aberta: 3 } }),
    entry({ facil: 'A', dificil: '', aberta: 'y', numero: '50' }, { grades: { aberta: 2 } }),
    entry({ facil: 'B', dificil: 'B' }, { status: 'active' }),
  ]);
  assert.equal(report.sent, 2);
  assert.deepEqual(order(report), ['dificil', 'numero', 'aberta', 'facil']);
  assert.deepEqual(report.ranked.map((item) => item.percent), [0, 50, 63, 100]);
  const { total, missed, blank } = report.ranked[0];
  assert.deepEqual({ total, missed, blank }, { total: 2, missed: 2, blank: 1 }); // em branco também é erro
});

test('questão aberta sem nota e questão anulada ficam fora da lista', () => {
  const annulled = { ...exam, annulled: { facil: { mode: 'credit' } } };
  const report = rankMissedQuestions(annulled, [
    entry({ facil: 'B', dificil: 'A', aberta: 'x', numero: '10' }, { of: annulled }),
    entry({ facil: 'B', dificil: 'A', aberta: '', numero: '10' }, { of: annulled }),
  ]);
  assert.deepEqual(order(report), ['dificil', 'numero']);
  assert.deepEqual(report.pending, [2]);
});

test('folha corrigida pela câmera conta na múltipla escolha e não vira erro nas outras questões', () => {
  const report = rankMissedQuestions(exam, [entry({ facil: 'A', dificil: '' }, { paper: true })]);
  assert.deepEqual(order(report), ['dificil', 'facil']);
  assert.deepEqual(report.pending, []);
  const graded = rankMissedQuestions(exam, [entry({ facil: 'A', dificil: 'A' }, { paper: true, grades: { aberta: 1 } })]);
  assert.deepEqual(order(graded), ['aberta', 'facil', 'dificil']);
});

test('sem entregas não há o que recuperar', () => {
  assert.deepEqual(rankMissedQuestions(exam, []), { ranked: [], pending: [], sent: 0 });
  assert.deepEqual(rankMissedQuestions(exam, [entry({}, { status: 'active' })]).ranked, []);
});

test('a prova nova leva só as escolhidas, na ordem original, completas e com identificadores novos', () => {
  const draft = recoveryExam(exam, ['numero', 'dificil'], { shuffle: true, feedback: false });
  assert.deepEqual([draft.title, draft.classId, draft.shuffle, draft.feedback], ['Recuperação — Ligações químicas', 'c-1', true, false]);
  assert.deepEqual(draft.questions.map((q) => q.text), ['Difícil', 'Quanto?']);
  const { id, ...copy } = draft.questions[0];
  const { id: originalId, ...original } = exam.questions[1];
  assert.deepEqual(copy, original);
  assert.notEqual(id, originalId);
  assert.deepEqual(normalizeQuestions(draft.questions), draft.questions); // o servidor aceita sem mudar nada
  assert.equal(recoveryExam({ ...exam, title: 'x'.repeat(120) }, []).title.length, 120);
});
