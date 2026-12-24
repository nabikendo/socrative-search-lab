import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitMath, hasMath, plainMath } from '../shared/rich-text.js';
import { extractJson } from '../lib/ai.mjs';

const kinds = (text) => splitMath(text).map((part) => `${part.type}:${part.value}${part.display ? ':d' : ''}`);

test('fórmulas entre $ viram matemática; o resto continua texto', () => {
  assert.deepEqual(kinds('Calcule $x^2 + 1$ agora.'), ['text:Calcule ', 'math:x^2 + 1', 'text: agora.']);
  assert.deepEqual(kinds('$$\\frac{a}{b}$$'), ['math:\\frac{a}{b}:d']);
  assert.deepEqual(kinds('\\(a+b\\) e \\[c\\]'), ['math:a+b', 'text: e ', 'math:c:d']);
  assert.deepEqual(kinds('Água: $\\ce{H2O}$'), ['text:Água: ', 'math:\\ce{H2O}']);
  assert.deepEqual(kinds('$2x+1$'), ['math:2x+1']);
});

test('dinheiro em reais não vira fórmula', () => {
  for (const text of ['Custa R$ 5,00 e R$ 10,00.', 'Custa R$5 e R$10.', 'US$ 3 ou R$ 4', 'Paguei $ 5 e $ 7', 'Escreva \\$ para cifrão']) {
    assert.equal(hasMath(text), false, text);
  }
  assert.equal(plainMath('Escreva \\$ para cifrão'), 'Escreva $ para cifrão');
  // a fórmula de verdade ao lado do dinheiro continua funcionando
  assert.deepEqual(kinds('R$ 5 por $x$ kg'), ['text:R$ 5 por ', 'math:x', 'text: kg']);
});

test('fórmula sem fechamento ou atravessando parágrafo continua texto', () => {
  assert.equal(hasMath('Começa $x + 1 e não fecha'), false);
  assert.equal(hasMath('Linha $x\n\ny$'), false);
});

test('versão só-texto deixa a química legível', () => {
  assert.equal(plainMath('Reação: $\\ce{2H2 + O2 -> 2H2O}$'), 'Reação: 2H2 + O2 -> 2H2O');
});

test('JSON da IA com LaTeX de barra simples é lido sem estragar as quebras de linha', () => {
  const raw = '{"text":"Calcule $\\frac{1}{2}$ de $\\ce{H2O}$.\\nDepois some.","options":["$\\sqrt{4}$","\\theta"]}';
  const draft = extractJson(raw);
  assert.equal(draft.text, 'Calcule $\\frac{1}{2}$ de $\\ce{H2O}$.\nDepois some.');
  assert.deepEqual(draft.options, ['$\\sqrt{4}$', '\\theta']);
  assert.equal(extractJson('{"a":"\\\\frac ok"}').a, '\\frac ok');
});
