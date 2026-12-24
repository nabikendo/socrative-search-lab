import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createApp } from '../server.mjs';
import { gradeColumn, gradesFrom, guessTab, matchRows, planGrades, toGrade } from '../shared/sheet-grades.js';

// Planilha de mentira com o mesmo desenho da planilha do professor: título, atividades, datas, cabeçalho na linha 4.
function fakeSpreadsheet(tabs) {
  const sheet = (name, cells) => ({
    getName: () => name,
    getLastRow: () => cells.length,
    getLastColumn: () => Math.max(0, ...cells.map((row) => row.length)),
    getRange: (row, col, rows = 1, cols = 1) => {
      const slice = () => Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => cells[row - 1 + r]?.[col - 1 + c] ?? ''));
      return {
        getValues: () => slice().map((line) => line.map((v) => (String(v).startsWith('=') ? 7 : v))),
        getDisplayValues: () => slice().map((line) => line.map(String)),
        getFormula: () => (String(slice()[0][0]).startsWith('=') ? slice()[0][0] : ''),
        setValue: (value) => { cells[row - 1][col - 1] = value; },
      };
    },
  });
  const sheets = Object.entries(tabs).map(([name, cells]) => sheet(name, cells));
  return { getName: () => 'Planilha fictícia', getSheets: () => sheets, getSheetByName: (name) => sheets.find((s) => s.getName() === name) ?? null };
}
const classTab = (title, students) => [
  [title, '', 'VISTOS'], ['Atividade:', '', 'Resumo'], ['Data:', '', '01/12'],
  ['Nº', 'Aluno', 'V1', 'Cad.', 'Prov.', 'Média'],
  ...students.map(([number, name, value]) => [number, name, true, 7, value, '=D5+E5']),
];

// Roda o código que o professor cola (lib/planilha.gs) contra a planilha de mentira.
function runScript(script, spreadsheet, body) {
  const context = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => spreadsheet, flush() {} },
    LockService: { getDocumentLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (text) => ({ setMimeType: () => text }) },
  });
  vm.runInContext(script, context);
  return context.doPost({ postData: { contents: body } });
}

let app, base, dir, admin, exam, tabs, script, offline;
const URL_OK = `https://script.google.com/macros/s/${'A'.repeat(40)}/exec`;
const call = async (url, { method = 'GET', body, cookie = admin } = {}) => {
  const res = await fetch(base + url, { method, headers: { connection: 'close', ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, cookie: res.headers.get('set-cookie')?.split(';')[0], data: await res.json() };
};
const column = (tab) => tabs[tab].slice(4).map((row) => row[4]);
const connect = () => call('/api/sheet', { method: 'PUT', body: { url: URL_OK, column: 'Prov.', scale: '3' } });

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-planilha-'));
  tabs = {
    'Resumo Geral': [['Visão geral'], [], [], ['Turma', 'Alunos']],
    'QUI - 11.01': classTab('QUI - 11.01', [[1, 'OUTRA PESSOA', 1]]),
    // faltam números, como numa lista com transferidos; o nº 9 mudou de número na planilha
    'QUI - 11.02': classTab('QUI - 11.02', [[1, 'ANA TESTE DA SILVA', 0], [2, 'BRUNO TESTE', 1.5], [4, 'CÉLIA TESTE', ''], [9, 'DAVI TESTE', ''], [12, 'EVA NOVA', 0.6]]),
  };
  app = createApp({ dataDir: dir, pin: '123456', securePort: 0, sheetFetch: async (url, options) => {
    assert.equal(url, URL_OK);
    if (offline) throw new TypeError('fetch failed');
    return new Response(runScript(script, fakeSpreadsheet(tabs), options.body));
  } });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${app.server.address().port}`;
  admin = (await call('/api/auth/login', { method: 'POST', cookie: '', body: { pin: '123456' } })).cookie;
  const turma = app.store.saveClass('11.02 - ENSINO MÉDIO - MATUTINO', [['1', 'Ana Teste da Silva'], ['2', 'Bruno Teste'], ['4', 'Celia Teste'], ['5', 'Davi Teste'], ['6', 'Fábio Teste']].map(([number, name]) => ({ number, name })));
  exam = app.store.saveExam({ title: 'Prova fictícia', classId: turma.id, questions: [1, 2, 3].map((n) => ({ type: 'choice', text: `Questão ${n}`, options: ['A', 'B'], correct: 'A', weight: 1 })) });
  app.store.openExam(exam.id);
  exam = app.store.getExam(exam.id);
  // acertos: Ana 3, Bruno 2, Célia 1, Davi 0; Fábio entra e não entrega
  for (const [number, right, submit] of [['1', 3, true], ['2', 2, true], ['4', 1, true], ['5', 0, true], ['6', 3, false]]) {
    const { session } = (await call('/api/session/start', { method: 'POST', cookie: '', body: { code: exam.accessCode, number, deviceId: `aparelho-${number}-abcdefgh` } })).data;
    for (const [i, q] of exam.questions.entries()) await call('/api/answer', { method: 'POST', cookie: '', body: { sessionId: session.id, token: session.token, questionId: q.id, answer: i < right ? 'A' : 'B' } });
    if (submit) assert.equal((await call('/api/session/submit', { method: 'POST', cookie: '', body: { sessionId: session.id, token: session.token } })).status, 200);
  }
});
after(async () => { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('nota na escala da planilha, com uma casa; sem entrega ou sem correção não vira zero', () => {
  assert.equal(toGrade(7, 10, 3), 2.1);
  assert.equal(toGrade(1, 3, 10), 3.3);
  const grades = gradesFrom([
    { number: '1', name: 'A', status: 'submitted', score: 5, max: 10, pending: 0 },
    { number: '2', name: 'B', status: 'active', score: 5, max: 10, pending: 0 },
    { number: '3', name: 'C', status: 'submitted', score: 5, max: 10, pending: 1 },
    { number: '4', name: 'D', status: 'submitted', score: 0, max: 0, pending: 0 },
  ], 3);
  assert.deepEqual(grades.map((g) => g.grade), [1.5, null, null, null]);
  assert.ok(grades.slice(1).every((g) => g.why));
});

test('casa pelo nome e só usa o número quando o nome também combina', () => {
  const grade = (number, name) => ({ number, name, grade: 1, why: '' });
  const rows = [{ number: '3', name: 'JOÃO TESTE' }, { number: '7', name: 'MARIA T. SOUZA' }, { number: '8', name: 'PEDRO TESTE' }];
  const { matched, unmatched } = matchRows([grade('1', 'João Teste'), grade('7', 'Maria Teste de Souza'), grade('8', 'Paulo Teste')], rows);
  assert.equal(matched.get(rows[0]).number, '1');
  assert.equal(matched.get(rows[1]).number, '7');
  assert.equal(matched.has(rows[2]), false, 'mesmo número, outra pessoa');
  assert.deepEqual(unmatched.map((g) => g.name), ['Paulo Teste']);
  // dois alunos com o mesmo nome: decide pelo número, nunca pela sorte
  const twins = [{ number: '1', name: 'ANA TESTE' }, { number: '2', name: 'ANA TESTE' }];
  assert.equal(matchRows([grade('5', 'Ana Teste')], twins).matched.size, 0);
  assert.equal(matchRows([grade('2', 'Ana Teste')], twins).matched.get(twins[1]).number, '2');
  const text = planGrades([{ number: '1', name: 'Rui', status: 'submitted', score: 6, max: 10, pending: 0 }], [{ row: 5, number: '1', name: 'RUI', value: '1,8' }], 3);
  assert.equal(text.items[0].state, 'same', 'nota digitada como texto com vírgula');
});

test('acha a aba pelo código da turma, sem confundir 1.02 com 11.02', () => {
  const list = ['Resumo', 'QUI - 11.01', 'QUI - 11.02', 'FIS - 11.02'];
  assert.equal(guessTab('11.02 - ENSINO MÉDIO', list), 'QUI - 11.02');
  assert.equal(guessTab('1.02', list), '');
  assert.equal(guessTab('2ª série B', ['Notas 2ª série B']), 'Notas 2ª série B');
  assert.equal(guessTab('', list), '');
});

test('copiar e colar: devolve uma linha para cada linha colada, com vírgula', () => {
  const results = [{ number: '1', name: 'Ana Teste', status: 'submitted', score: 7, max: 10, pending: 0 }, { number: '3', name: 'Rui Teste', status: 'submitted', score: 10, max: 10, pending: 0 }];
  const out = gradeColumn(results, 'Nº\tAluno\r\n1\tANA TESTE\r\n2\tEVA TESTE\r\n3\tRUI TESTE\r\n', 3);
  assert.deepEqual(out, { text: '\n2,1\n\n3', filled: 2, students: 3 });
});

test('ligar: exige professor, endereço do Google e uma aba com a coluna', async () => {
  assert.equal((await call('/api/sheet/script', { cookie: '' })).status, 401);
  assert.equal((await call(`/api/exams/${exam.id}/sheet`)).data.error, 'sheet_not_connected');
  script = (await call('/api/sheet/script')).data.script;
  assert.doesNotMatch(script, /__CHAVE__/);
  assert.equal((await call('/api/sheet/script')).data.script, script, 'copiar de novo não troca a chave');
  for (const url of ['http://script.google.com/macros/s/x/exec', 'https://exemplo.com/macros/s/abcdefghijklmnopqrstuvwxyz/exec', `${URL_OK}?a=1`, 'http://127.0.0.1/exec']) {
    assert.equal((await call('/api/sheet', { method: 'PUT', body: { url } })).data.error, 'sheet_url', url);
  }
  assert.equal((await call('/api/sheet', { method: 'PUT', body: { url: URL_OK, column: 'Não existe' } })).data.error, 'sheet_no_tabs');
  const { status, data } = await connect();
  assert.equal(status, 200);
  assert.deepEqual(data, { connected: true, title: 'Planilha fictícia', column: 'Prov.', scale: 3 });
  assert.doesNotMatch(JSON.stringify((await call('/api/sheet')).data), /script\.google|key/i, 'endereço e chave não voltam para a tela');
});

test('prévia mostra o que muda e não grava nada', async () => {
  const before = JSON.stringify(tabs);
  const { data } = await call(`/api/exams/${exam.id}/sheet`);
  assert.deepEqual(data.tabs, ['QUI - 11.01', 'QUI - 11.02'], 'aba sem a coluna da nota fica de fora');
  assert.equal(data.tab, 'QUI - 11.02');
  assert.deepEqual(data.items.map(({ number, grade, state }) => [number, grade, state]), [['1', 3, 'new'], ['2', 2, 'change'], ['4', 1, 'new'], ['5', 0, 'new']]);
  assert.deepEqual(data.skipped.map((s) => [s.number, s.why]), [['6', 'ainda não entregou']]);
  assert.deepEqual(data.absent.map((s) => s.number), ['12']);
  assert.equal(JSON.stringify(tabs), before);
});

test('envio grava só os marcados, só na coluna da nota, e registra no histórico', async () => {
  const before = structuredClone(tabs);
  const { items } = (await call(`/api/exams/${exam.id}/sheet`)).data;
  const pick = (numbers) => items.filter((i) => numbers.includes(i.number)).map(({ number, before: seen, grade }) => ({ number, before: seen, grade }));
  const sent = await call(`/api/exams/${exam.id}/sheet`, { method: 'POST', body: { tab: 'QUI - 11.02', items: pick(['1', '4', '5']) } });
  assert.deepEqual(sent.data, { written: 3, tab: 'QUI - 11.02' });
  assert.deepEqual(column('QUI - 11.02'), [3, 1.5, 1, 0, 0.6], 'nota que já existia e não foi marcada continua');
  before['QUI - 11.02'].slice(4).forEach((row, i) => { row[4] = column('QUI - 11.02')[i]; });
  assert.deepEqual(tabs, before, 'nenhuma outra célula mudou');
  assert.ok(app.store.listAudit(exam.id).some((entry) => entry.event === 'grades_sent_to_sheet' && /3 nota/.test(entry.detail)));
  const again = (await call(`/api/exams/${exam.id}/sheet`)).data.items;
  assert.equal(again.find((i) => i.number === '1').state, 'same');
});

test('planilha mexida, fórmula na coluna, chave errada e falta de Internet: nada é gravado', async () => {
  const path_ = `/api/exams/${exam.id}/sheet`;
  const { items } = (await call(path_)).data;
  const bruno = items.filter((i) => i.number === '2').map(({ number, before: seen, grade }) => ({ number, before: seen, grade }));
  const send = () => call(path_, { method: 'POST', body: { tab: 'QUI - 11.02', items: bruno } });
  const cell = tabs['QUI - 11.02'][5];
  cell[4] = 1.2;
  assert.equal((await send()).data.error, 'sheet_changed');
  assert.equal(cell[4], 1.2);
  cell[4] = '=1+6';
  bruno[0].before = 7;
  assert.equal((await send()).data.error, 'sheet_formula');
  assert.equal(cell[4], '=1+6');
  cell[4] = 1.5; bruno[0].before = 1.5;
  const good = script;
  script = script.replace(/ATLAS_CHAVE = '.*?'/, "ATLAS_CHAVE = 'outra'");
  assert.equal((await send()).data.error, 'sheet_key');
  script = 'function doPost() { return "<html>login</html>"; }';
  assert.equal((await send()).data.error, 'sheet_unreachable');
  for (const broken of ['() => null', '() => { throw new Error("indisponível"); }']) {
    script = `${good}\nSpreadsheetApp.getActiveSpreadsheet = ${broken};`;
    assert.equal((await send()).data.error, 'sheet_active');
  }
  script = good; offline = true;
  assert.equal((await send()).data.error, 'sheet_offline');
  offline = false;
  assert.equal(cell[4], 1.5);
  assert.equal((await send()).data.written, 1);
  assert.equal(cell[4], 2, 'marcada pelo professor, a nota antiga é trocada');
});

test('no modo de teste nada vai para a planilha; desligar esquece endereço e chave', async () => {
  app.store.closeExam(exam.id);
  assert.equal((await call('/api/test-mode', { method: 'POST', body: { action: 'enable' } })).status, 200);
  assert.equal((await call(`/api/exams/${exam.id}/sheet`)).data.error, 'test_mode_active');
  await call('/api/test-mode', { method: 'POST', body: { action: 'disable' } });
  assert.equal((await call('/api/sheet', { method: 'DELETE' })).data.connected, false);
  assert.equal(fs.existsSync(path.join(dir, 'sheet-settings.json')), false);
  assert.notEqual((await call('/api/sheet/script')).data.script, script, 'ligar de novo cria outra chave');
});
