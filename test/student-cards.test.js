import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Cartão com QR por aluno: o link leva o código e o número no "#" (não vai ao servidor nem fica no histórico).
const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(base, file), 'utf8');

test('o cartão de cada aluno aponta para /prova#c=código&n=número', () => {
  const print = read('src/professor/print.js');
  assert.match(print, /const link = `\$\{url\}#c=\$\{encodeURIComponent\(code\)\}&n=\$\{encodeURIComponent\(student\.number\)\}`/);
  assert.match(read('src/professor/exam.js'), /Imprimir cartões com QR por aluno/);
});

test('a prova lê o cartão, apaga o # do endereço e ainda pede a confirmação do nome', () => {
  const prova = read('src/prova.js');
  assert.match(prova, /history\.replaceState\(null, '', location\.pathname \+ location\.search\)/);
  assert.match(prova, /\/\^\\d\{4\}\$\/\.test\(code\) && \/\^\\d\{1,4\}\$\/\.test\(number\)/);
  // o cartão só preenche e envia o formulário de entrada: o aluno ainda confirma "Você é …?"
  assert.match(prova, /\$\('#join-form'\)\.requestSubmit\(\)/);
  assert.doesNotMatch(prova.slice(prova.indexOf('async function useCardLink'), prova.indexOf('let candidate')), /startSession/);
});
