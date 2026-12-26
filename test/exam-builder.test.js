import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildExam, candidates, questionKey, swapQuestion } from '../shared/exam-builder.js';

const levels = ['easy', 'medium', 'hard'];
const bank = ['Átomo', 'Ligações', 'Soluções'].flatMap((topic, t) => Array.from({ length: 9 }, (_, i) => ({ bankId: t * 10 + i, type: i === 8 ? 'text' : 'choice', topic, skill: `H${t + 1}`, difficulty: levels[i % 3], text: `${topic} ${i}`, options: ['a', 'b'] })));
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const count = (list, key) => list.reduce((map, q) => ({ ...map, [q[key]]: (map[q[key]] || 0) + 1 }), {});

test('respeita quantidade, dificuldade e assunto, e reparte por igual', () => {
  for (let seed = 1; seed < 40; seed++) {
    const { questions, missing } = buildExam(bank, { topics: ['Átomo', 'Soluções'], counts: { easy: 2, medium: 4, hard: 2 } }, seeded(seed));
    assert.deepEqual(missing, {});
    assert.equal(new Set(questions).size, 8);
    assert.deepEqual(count(questions, 'topic'), { Átomo: 4, Soluções: 4 });
    assert.deepEqual(count(questions, 'difficulty'), { easy: 2, medium: 4, hard: 2 });
    assert.ok(questions.every((q) => q.type === 'choice'), 'discursiva só quando pedida');
  }
});

test('ordem: assunto por assunto, da mais fácil para a mais difícil', () => {
  const { questions } = buildExam(bank, { counts: { easy: 3, medium: 3, hard: 3 } }, seeded(3));
  assert.deepEqual([...new Set(questions.map((q) => q.topic))], ['Átomo', 'Ligações', 'Soluções']);
  for (const topic of ['Átomo', 'Ligações', 'Soluções']) {
    const ranks = questions.filter((q) => q.topic === topic).map((q) => levels.indexOf(q.difficulty));
    assert.deepEqual(ranks, [...ranks].sort());
  }
});

test('diz o que faltou em vez de completar com outra coisa', () => {
  const { questions, missing } = buildExam(bank, { topics: ['Átomo'], counts: { easy: 5, any: 1 } }, seeded(9));
  assert.deepEqual(missing, { easy: 2 });
  assert.equal(questions.length, 4);
  assert.deepEqual(buildExam([], { counts: { any: 2 } }), { questions: [], missing: { any: 2 } });
});

test('não repete questão usada em prova nem duplicada no Banco, mesmo com espaços e maiúsculas diferentes', () => {
  const twin = { ...bank[0], bankId: 99, text: `  ${bank[0].text.toUpperCase()} `, options: ['b', 'a'] };
  assert.equal(questionKey(twin), questionKey(bank[0]));
  assert.equal(candidates([...bank, twin], { topics: ['Átomo'] }).length, 8);
  assert.equal(candidates(bank, { topics: ['Átomo'], avoid: new Set([questionKey(bank[0])]) }).length, 7);
});

test('trocar traz outra do mesmo assunto e dificuldade, sem voltar para as recusadas', () => {
  const criteria = { counts: { easy: 1 }, topics: ['Átomo'] };
  const list = [bank[0]];
  const refused = new Set();
  const seen = new Set([0]);
  for (let i = 0; i < 2; i++) {
    const other = swapQuestion(bank, criteria, list, 0, seeded(i + 1), refused);
    assert.deepEqual([other.topic, other.difficulty], ['Átomo', 'easy']);
    assert.ok(!seen.has(other.bankId)); seen.add(other.bankId);
    refused.add(list[0].bankId); list[0] = other;
  }
  assert.equal(swapQuestion(bank, criteria, list, 0, seeded(1), refused).topic, 'Átomo', 'sem outra fácil, vem outra do assunto');
  assert.equal(swapQuestion([bank[0]], criteria, [bank[0]], 0), null);
});
