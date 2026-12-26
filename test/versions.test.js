import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VERSION_LETTERS, answerLetters, assignVersions, originalChoice, versionKeys, versionQuestions } from '../shared/versions.js';
import { keepsOptionOrder, orderForStudent } from '../shared/shuffle.js';

const question = (i, extra = {}) => ({ id: `q${i}`, type: 'choice', text: `Questão ${i}`, options: ['um', 'dois', 'três', 'quatro', 'cinco'].map((t) => `${t} ${i}`), correct: `três ${i}`, weight: 1, ...extra });
const exam = { id: 'prova-1', questions: Array.from({ length: 10 }, (_, i) => question(i + 1)) };

test('A é a prova salva; B, C e D trazem as mesmas questões em ordens diferentes e sempre iguais', () => {
  const versions = [...VERSION_LETTERS].map((letter) => versionQuestions(exam, letter));
  assert.deepEqual(versions[0], exam.questions);
  assert.equal(new Set(versions.map((list) => list.map((q) => q.id).join())).size, 4);
  for (const list of versions) {
    assert.deepEqual(list.map((q) => q.id).sort(), exam.questions.map((q) => q.id).sort());
    for (const q of list) {
      const original = exam.questions.find((item) => item.id === q.id);
      assert.deepEqual([...q.options].sort(), [...original.options].sort());
      assert.equal(q.correct, original.correct);
    }
  }
  assert.deepEqual(versionQuestions(exam, 'C'), versionQuestions(structuredClone(exam), 'C'), 'imprimir de novo dá a mesma versão');
  assert.throws(() => versionQuestions(exam, 'E'));
});

test('prova pequena: as versões não repetem a ordem enquanto houver ordem livre', () => {
  for (let n = 0; n < 60; n++) {
    const small = { id: `p${n}`, questions: [question(1), question(2), question(3)] };
    const orders = [...VERSION_LETTERS].map((letter) => versionQuestions(small, letter).map((q) => q.id).join());
    assert.equal(new Set(orders).size, 4, `prova ${n}`);
  }
});

test('alternativas que dependem da posição ficam onde estão', () => {
  for (const last of ['Todas as anteriores', 'Nenhuma das alternativas', 'nenhuma das anteriores.', 'N.D.A.', 'A e C estão corretas', 'Apenas as alternativas A e B', 'As alternativas acima', 'Todas estão corretas', 'Alternativas B, C e D']) {
    assert.equal(keepsOptionOrder(['x', 'y', last]), true, last);
  }
  assert.equal(keepsOptionOrder(['Verdadeiro', 'Falso']), true);
  for (const common of [['A água e o sal', 'O óleo', 'E o vento levou'], ['a e b são positivos', '2', '3'].slice(1), ['Vitamina A', 'Vitamina C', 'Vitamina D'], ['Todas as plantas', 'Nenhuma planta']]) {
    assert.equal(keepsOptionOrder(common), false, common.join(' | '));
  }
  const fixed = { id: 'x', questions: [question(1, { options: ['Na', 'K', 'Todas as anteriores'], correct: 'K' }), question(2)] };
  for (const letter of 'BCD') assert.deepEqual(versionQuestions(fixed, letter).find((q) => q.id === 'q1').options, ['Na', 'K', 'Todas as anteriores']);
  assert.deepEqual(orderForStudent(fixed.questions, 'aluno').find((q) => q.id === 'q1').options, ['Na', 'K', 'Todas as anteriores'], 'vale também na prova pelo celular');
});

test('no simulado do ENEM as áreas continuam juntas', () => {
  const mock = { id: 's', simulado: true, questions: Array.from({ length: 12 }, (_, i) => question(i + 1, { area: i < 6 ? 'CN' : 'MT' })) };
  for (const letter of 'BCD') assert.equal(versionQuestions(mock, letter).map((q) => q.area).join(''), 'CN'.repeat(6) + 'MT'.repeat(6));
});

test('a marca feita em qualquer versão volta para a alternativa certa da prova original', () => {
  for (const letter of VERSION_LETTERS) for (const q of versionQuestions(exam, letter)) {
    const original = exam.questions.find((item) => item.id === q.id);
    const marked = answerLetters(q).charCodeAt(0) - 65; // o aluno marca a letra do gabarito da versão dele
    assert.equal(original.options[originalChoice(exam, q, marked)], original.correct);
    assert.equal(originalChoice(exam, q, null), null);
    assert.equal(originalChoice(exam, q, 9), null);
  }
});

test('gabarito das versões e rodízio pela lista', () => {
  const mixed = { id: 'm', questions: [question(1), question(2, { type: 'multi', correct: ['um 2', 'dois 2'] }), { id: 'q3', type: 'numeric', text: 'n', options: [], correct: 2.5 }, { id: 'q4', type: 'text', text: 't', options: [] }] };
  const keys = versionKeys(mixed, 3);
  assert.equal(keys.length, 4);
  assert.deepEqual(keys[0].answers.map((a) => a.letter), ['A', 'B', 'C']);
  assert.deepEqual(keys.map((row) => row.answers[0].answer), ['C', 'A, B', '2,5', 'aberta']);
  for (const column of [0, 1, 2]) assert.equal(keys.filter((row) => row.answers[column].answer === '2,5').length, 1);
  const students = Array.from({ length: 6 }, (_, i) => ({ number: String(i + 1) }));
  assert.equal(assignVersions(students, 4).map((a) => a.version).join(''), 'ABCDAB');
  assert.equal(assignVersions(students, 1).map((a) => a.version).join(''), 'AAAAAA');
});
