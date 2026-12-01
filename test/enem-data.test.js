import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseAnswerKey, validateAnswerKey, EnemImportError } from '../shared/enem-import.js';
import { openEnemStore, expandAnswerKey, ENEM_DATA_DIR } from '../lib/enem-store.mjs';
import { createApp } from '../server.mjs';

const tempDir = (prefix) => fs.mkdtempSync(path.join(os.tmpdir(), prefix));
const data = (file) => JSON.parse(fs.readFileSync(path.join(ENEM_DATA_DIR, file), 'utf8'));

// Gabarito fictício montado como os trechos de texto de um PDF: números à esquerda e letras à direita na mesma
// altura, em duas colunas. As letras são inventadas para o teste; não representam nenhuma prova real.
function fakeKeyItems({ day, letters, annulledFootnote, splitNumber }) {
  const items = [{ str: `CADERNO ${day === 1 ? 1 : 7}`, x0: 300, x1: 360, y0: 10, y1: 18 }, { str: 'Azul', x0: 300, x1: 320, y0: 22, y1: 30 }, { str: 'Gabarito 2099', x0: 200, x1: 260, y0: 10, y1: 18 }];
  const [first, last] = day === 1 ? [1, 90] : [91, 180];
  const half = (last - first + 1) / 2;
  for (let n = first; n <= last; n++) {
    const right = n - first >= half;
    const row = (n - first) % half;
    const y1 = 60 + row * 12; const x = right ? 300 : 40;
    if (splitNumber === n) { items.push({ str: String(n).slice(0, 2), x0: x, x1: x + 8, y0: y1 - 8, y1 }, { str: String(n).slice(2), x0: x + 8, x1: x + 12, y0: y1 - 8, y1 }); }
    else items.push({ str: String(n), x0: x, x1: x + 12, y0: y1 - 8, y1 });
    if (annulledFootnote === n) continue;
    const letter = letters[(n - first) % letters.length];
    items.push({ str: letter, x0: x + 60, x1: x + 66, y0: y1 - 8, y1 });
    if (day === 1 && n <= 5) items.push({ str: letters[(n + 2) % letters.length], x0: x + 100, x1: x + 106, y0: y1 - 8, y1 });
  }
  if (annulledFootnote) items.push({ str: `* Questão ${annulledFootnote} Anulada`, x0: 40, x1: 160, y0: 700, y1: 708 });
  return items;
}

test('gabarito do 1º dia: inglês e espanhol nas questões 1 a 5, cabeçalho e número partido em dois trechos', () => {
  const key = parseAnswerKey(fakeKeyItems({ day: 1, letters: 'ABCDE', splitNumber: 21 }));
  assert.equal(validateAnswerKey(key), true);
  assert.deepEqual([key.year, key.day, key.booklet, key.color], [2099, 1, 1, 'AZUL']);
  assert.equal(key.answers.length, 95);
  assert.deepEqual(key.answers.filter((a) => a.number === 1).map((a) => [a.language, a.answer]), [['ingles', 'A'], ['espanhol', 'D']]);
  assert.equal(key.answers.find((a) => a.number === 21).answer, 'A', '"2" + "1" colados viram a questão 21');
});

test('gabarito do 2º dia: questão anulada pela nota de rodapé; faltar uma questão é erro', () => {
  const key = parseAnswerKey(fakeKeyItems({ day: 2, letters: 'EDCBA', annulledFootnote: 157 }));
  assert.equal(key.day, 2);
  assert.deepEqual(key.answers.filter((a) => a.annulled).map((a) => a.number), [157]);
  const broken = fakeKeyItems({ day: 2, letters: 'EDCBA' }).filter((it) => it.str !== '120');
  assert.throws(() => parseAnswerKey(broken), EnemImportError);
});

test('gabaritos oficiais embutidos: 2020 a 2025, oito cadernos por ano, todos completos', () => {
  const { gabaritos } = data('gabaritos.json');
  assert.equal(gabaritos.length, 48);
  assert.equal(new Set(gabaritos.map((g) => g.id)).size, 48);
  for (let year = 2020; year <= 2025; year++) assert.equal(gabaritos.filter((g) => g.year === year).length, 8, `ano ${year}`);
  for (const key of gabaritos) {
    assert.match(key.source, /^https:\/\/download\.inep\.gov\.br\/enem\/provas_e_gabaritos\/\d{4}_GB_impresso_D[12]_CD\d\.pdf$/);
    assert.equal(expandAnswerKey(key).length, key.day === 1 ? 95 : 90, key.id);
  }
});

test('temas oficiais de redação de 2020 a 2025, com a fonte do INEP', () => {
  const { temas } = data('redacao.json');
  assert.deepEqual(temas.map((t) => t.year), [2020, 2021, 2022, 2023, 2024, 2025]);
  for (const t of temas) { assert.ok(t.theme.length > 20, String(t.year)); assert.match(t.source, /download\.inep\.gov\.br/); }
});

test('banco do ENEM: criado e preenchido na primeira abertura, com questões de 2023 ligadas ao gabarito', () => {
  const dir = tempDir('atlas-enem-');
  try {
    const enem = openEnemStore({ dataDir: dir });
    assert.ok(fs.existsSync(path.join(dir, 'enem.sqlite')));
    assert.deepEqual(enem.years().map((y) => y.year), [2025, 2024, 2023, 2022, 2021, 2020]);
    assert.equal(enem.years().find((y) => y.year === 2023).hasQuestions, true);
    for (const [id, count] of [['2023-1-1', 95], ['2023-2-7', 90]]) {
      const questions = enem.questions(id);
      assert.equal(questions.length, count, id);
      for (const q of questions) {
        assert.deepEqual(q.alternatives.map((a) => a.letter), ['A', 'B', 'C', 'D', 'E'], `${id} q${q.number}`);
        assert.ok(q.alternatives.every((a) => a.text || a.figure), `${id} q${q.number}: alternativa sem conteúdo`);
        assert.ok(q.blocks.length > 0, `${id} q${q.number}: enunciado vazio`);
        assert.ok(q.annulled || /^[A-E]$/.test(q.answer), `${id} q${q.number}: sem gabarito`);
        for (const src of [...q.blocks.filter((b) => b.src).map((b) => b.src), ...q.alternatives.filter((a) => a.figure).map((a) => a.figure)]) {
          assert.ok(enem.figurePath(src), `figura ausente: ${src}`);
        }
      }
    }
    assert.equal(enem.questions('2023-1-1', { area: 'CH' }).length, 45);
    assert.deepEqual(enem.questions('2023-1-1', { area: 'LC' }).filter((q) => q.number <= 5).map((q) => q.language).sort(), ['espanhol', 'espanhol', 'espanhol', 'espanhol', 'espanhol', 'ingles', 'ingles', 'ingles', 'ingles', 'ingles']);
    assert.equal(enem.figurePath('../gabaritos.json'), null, 'não sai da pasta de figuras');
    assert.throws(() => enem.questions('2023-1-1', { area: 'XX' }));
    enem.close();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('conferência de respostas: acertos, erros, em branco, anuladas e percentual por área', () => {
  const dir = tempDir('atlas-enem-');
  try {
    const enem = openEnemStore({ dataDir: dir });
    const key = enem.answerKey('2023-2-7');
    const annulled = key.find((k) => k.annulled);
    const [first, second] = key.filter((k) => !k.annulled);
    const wrong = 'ABCDE'.replace(second.answer, '')[0];
    const result = enem.check('2023-2-7', { [first.number]: first.answer, [second.number]: wrong });
    assert.deepEqual([result.total, result.correct, result.wrong, result.annulled, result.blank], [90, 1, 1, 1, 87]);
    assert.equal(result.items.find((i) => i.number === annulled.number).status, 'annulled');
    assert.equal(result.byArea.CN.total + result.byArea.MT.total, 90);
    assert.equal(enem.check('2023-2-7', {}, { area: 'MT' }).total, 45);
    assert.throws(() => enem.check('1999-1-1', {}), /não encontrado/);
    enem.close();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('banco do ENEM é refeito quando os dados mudam (Atlas atualizado), e só nesse caso', () => {
  const dir = tempDir('atlas-enem-'); const copy = tempDir('atlas-enem-dados-');
  try {
    fs.cpSync(ENEM_DATA_DIR, copy, { recursive: true });
    const first = openEnemStore({ dataDir: dir, enemDataDir: copy });
    const version = first.dataVersion; first.close();
    const same = openEnemStore({ dataDir: dir, enemDataDir: copy });
    assert.equal(same.dataVersion, version); same.close();
    const file = path.join(copy, 'redacao.json');
    const essays = JSON.parse(fs.readFileSync(file, 'utf8'));
    essays.temas = essays.temas.filter((t) => t.year !== 2020);
    fs.writeFileSync(file, JSON.stringify(essays));
    const updated = openEnemStore({ dataDir: dir, enemDataDir: copy });
    assert.notEqual(updated.dataVersion, version);
    assert.equal(updated.essays().length, 5);
    updated.close();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(copy, { recursive: true, force: true }); }
});

test('o servidor abre o banco do ENEM junto com o Atlas', async () => {
  const dir = tempDir('atlas-enem-app-');
  const app = createApp({ dataDir: dir, pin: '123456', securePort: 0 });
  try {
    assert.equal(app.enem.years().length, 6);
    assert.equal(app.enem.exam('2023-1-1').color, 'AZUL');
  } finally { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
