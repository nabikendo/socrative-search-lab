import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeItems, MIN_STUDENTS } from '../shared/item-analysis.js';

// 20 alunos com domínio crescente; cada questão recebe uma regra de acerto conhecida.
const N = 20;
const rules = {
  boa: (i) => i >= 10, media: (i) => i >= 8, base: (i) => i >= 12,
  invertida: (i) => i < 10, chute: (i) => i % 2 === 0, facil: () => true, dificil: (i) => i === 19,
};
const exam = { questions: Object.keys(rules).map((id) => ({ id, type: 'choice', text: id, options: ['certa', 'x', 'y', 'z'], correct: 'certa', weight: 2 })), annulled: {} };
const results = Array.from({ length: N }, (_, i) => ({
  status: 'submitted',
  answers: Object.fromEntries(Object.entries(rules).map(([id, rule]) => [id, rule(i) ? 'certa' : i % 3 ? 'x' : 'y'])),
  detail: Object.fromEntries(Object.entries(rules).map(([id, rule]) => [id, { earned: rule(i) ? 2 : 0 }])),
}));
const verdicts = (analysis) => Object.fromEntries(analysis.items.map((item) => [item.question.id, item.verdict]));

test('separa questão boa, chute, gabarito suspeito, fácil e difícil', () => {
  const analysis = analyzeItems(exam, results);
  assert.equal(analysis.ready, true);
  assert.deepEqual(verdicts(analysis), { boa: 'good', media: 'good', base: 'good', invertida: 'review', chute: 'weak', facil: 'easy', dificil: 'hard' });
  const byId = Object.fromEntries(analysis.items.map((item) => [item.question.id, item]));
  assert.equal(byId.boa.percent, 50);
  assert.ok(byId.invertida.separation < -0.3);
  assert.equal(byId.facil.separation, null, 'todos acertaram: não há o que comparar');
  assert.deepEqual(byId.boa.unused, ['z']);
  assert.equal(byId.dificil.trap, 'x');
  assert.equal(byId.boa.trap, null);
});

test('a própria questão não conta no resto da prova', () => {
  // Três questões independentes: contada na soma, cada uma pareceria "separar".
  const three = { questions: exam.questions.slice(0, 3), annulled: {} };
  const pattern = [[1, 1, 1], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const flat = Array.from({ length: 40 }, (_, i) => ({ status: 'submitted', answers: {}, detail: Object.fromEntries(three.questions.map((q, k) => [q.id, { earned: pattern[i % 4][k] * 2 }])) }));
  for (const item of analyzeItems(three, flat).items) assert.equal(item.separation, 0);
});

test('pouca gente, prova aberta e questão anulada ficam de fora', () => {
  assert.equal(analyzeItems(exam, results.slice(0, MIN_STUDENTS - 1)).ready, false);
  assert.equal(analyzeItems(exam, results.map((r) => ({ ...r, status: 'active' }))).ready, false);
  assert.ok(!('boa' in verdicts(analyzeItems({ ...exam, annulled: { boa: { mode: 'credit' } } }, results))));
});

test('folha de papel: questão que não é lida pela câmera não conta como erro', () => {
  const mixed = { questions: [...exam.questions, { id: 'conta', type: 'numeric', text: 'n', options: [], correct: '3', weight: 1 }], annulled: {} };
  const paper = results.map((r) => ({ ...r, paper: true }));
  const item = analyzeItems(mixed, paper).items.at(-1);
  assert.deepEqual([item.question.id, item.percent, item.verdict], ['conta', null, null]);
  assert.deepEqual(verdicts({ items: analyzeItems(mixed, paper).items.slice(0, -1) }), verdicts(analyzeItems(exam, results)));
});
