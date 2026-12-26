import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// exam-list.js usa o menu suspenso, que ouve cliques na página: aqui basta um documento que não faz nada.
globalThis.document ??= { addEventListener() {} };
const { isLive, shortDay, situation } = await import('../src/professor/exam-list.js');
const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('situação da prova: diz em palavras o que está acontecendo, não só pela cor', () => {
  assert.deepEqual(situation({ status: 'open', submitted: 3, sessions: 10 }, 28), ['Aberta · 3 de 28 entregues', 'ok']);
  assert.deepEqual(situation({ status: 'open', submitted: 0, sessions: 0 }, 1), ['Aberta · 0 de 1 entregue', 'ok']);
  assert.deepEqual(situation({ status: 'paused', submitted: 1, sessions: 2 }), ['Pausada · 1 de 2 entregues', 'warn']);
  assert.deepEqual(situation({ status: 'open', submitted: 0, sessions: 0 }), ['Aberta · 0 entregas', 'ok']);
  assert.deepEqual(situation({ status: 'closed', submitted: 1, sessions: 1 }, 28), ['Encerrada · 1 entrega', '']);
  assert.deepEqual(situation({ status: 'closed' }, 28), ['Encerrada', '']);
  assert.deepEqual(situation({ status: 'draft' }, 28), ['Rascunho', '']);
  // turma que encolheu depois da prova: nunca mais entregas do que alunos
  assert.deepEqual(situation({ status: 'open', submitted: 5, sessions: 6 }, 4), ['Aberta · 5 de 6 entregues', 'ok']);
});

test('dia da prova: hoje, ontem, dia e mês, e o ano só quando é outro', () => {
  const now = new Date(2026, 11, 26, 0, 5);
  assert.equal(shortDay(new Date(2026, 11, 26, 0, 1), now), 'hoje');
  assert.equal(shortDay(new Date(2026, 11, 25, 23, 59), now), 'ontem');
  assert.match(shortDay(new Date(2026, 9, 3), now), /^3 de out\.?$/);
  assert.equal(shortDay(new Date(2025, 11, 26), now), '26/12/2025');
  assert.equal(shortDay('', now), '');
  assert.equal(shortDay('sem data', now), '');
});

test('só prova aberta ou pausada conta como acontecendo', () => {
  assert.deepEqual(['open', 'paused', 'closed', 'draft', 'scheduled'].map((status) => isLive({ status })), [true, true, false, false, false]);
});

test('lista de provas: nada se perde ao sair, e prova em andamento não pode ser excluída', () => {
  const exam = read('src/professor/exam.js');
  assert.match(exam, /label: 'Salvar', value: 'save'.*label: 'Sair sem salvar', value: 'drop', danger: true/);
  assert.match(exam, /!isLive\(exam\) && menuItem\('Excluir'/);
  // a seta de voltar, abrir outra prova, começar uma nova e importar passam pela mesma pergunta
  assert.ok(exam.match(/await mayLeave\(\)/g).length >= 4);
  // a prova abre no alto da tela, e a lista volta onde estava
  assert.match(exam, /await select\(id\);\s+window\.scrollTo\(0, 0\);/);
  assert.match(exam, /window\.scrollTo\(0, state\.scroll\)/);
});
