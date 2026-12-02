import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openStore } from '../lib/store.mjs';
import { createSgeImporter, matchClass } from '../lib/sge-import.mjs';

const page = (rows) => ({ title: 'SGE', path: '/', headings: [], selects: [], tables: [{ headers: ['Nº', 'Nome do estudante', 'Situação'], rows, total: null }] });
const nameRows = (names) => names.map((n, i) => [String(i + 1), n, 'Matriculado']);

function fakeSge(classes, pages, { loginAfter = 2 } = {}) {
  let calls = 0; let open = false; let closed = 0;
  return {
    closed: () => closed,
    isOpen: () => open,
    open() { open = true; },
    close() { open = false; closed++; },
    async listClasses() { calls++; return calls > loginAfter ? classes : []; },
    async readClass(value) { if (!pages[value]) throw new Error('falhou'); return pages[value]; },
  };
}
async function until(fn) { for (let i = 0; i < 200; i++) { const v = fn(); if (v) return v; await new Promise((r) => setTimeout(r, 5)); } throw new Error('tempo esgotado'); }
const tmpStore = () => openStore(fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-sge-')));

test('importa todas as turmas depois do login: cria, atualiza, mantém e relata erros', async () => {
  const store = tmpStore();
  store.saveClass('13.01', [{ number: '1', name: 'Ana Clara Souza' }]);
  store.saveClass('13.03 - ENSINO MÉDIO', nameRows(['Bia Lima Costa', 'Caio Rocha Dias']).map(([number, name]) => ({ number, name })));
  const sge = fakeSge([
    { value: 'a', name: '13.01 - ENSINO MÉDIO - MATUTINO' },
    { value: 'b', name: '13.02 - ENSINO MÉDIO - MATUTINO' },
    { value: 'b2', name: '13.02 - ENSINO MÉDIO - MATUTINO' }, // repetida no seletor
    { value: 'c', name: '13.03 - ENSINO MÉDIO' },
    { value: 'd', name: '33.03 - ENSINO MÉDIO' },
  ], {
    a: page([...nameRows(['Ana Clara Souza', 'Davi Nunes Reis']), ['3', 'Eva Melo Luz', 'Transferido']]),
    b: page(nameRows(['Fábio Alves Cruz', 'Gil Pires Mota'])),
    c: page(nameRows(['Bia Lima Costa', 'Caio Rocha Dias'])),
    d: page([['Nenhum registro encontrado']]),
  });
  let backups = 0;
  const importer = createSgeImporter({ sge, store, safetyBackup: () => ({ name: `b${++backups}` }), sleep: () => new Promise((r) => setTimeout(r, 1)) });
  assert.equal(importer.start().phase, 'login');
  const job = await until(() => { const s = importer.status(); return s.phase === 'done' ? s : null; });
  const by = Object.fromEntries(job.results.map((r) => [r.name, r]));
  assert.equal(job.total, 4, 'a turma repetida no seletor é lida uma vez');
  assert.equal(by['13.01'].status, 'updated');
  assert.equal(by['13.01'].added, 1);
  assert.match(by['13.01'].notes.join(' '), /transferido/);
  assert.equal(by['13.02'].status, 'created', 'turma nova recebe o nome curto');
  assert.equal(by['13.03 - ENSINO MÉDIO'].status, 'unchanged');
  assert.equal(by['33.03'].status, 'error');
  assert.match(by['33.03'].message, /não mostrou estudantes/);
  assert.equal(backups, 1, 'uma cópia de segurança antes da primeira gravação');
  assert.equal(job.backup, 'b1');
  assert.equal(sge.closed(), 1, 'a janela do SGE fecha no fim (o login é apagado)');
  const names = store.listClasses().map((c) => c.name).sort();
  assert.deepEqual(names, ['13.01', '13.02', '13.03 - ENSINO MÉDIO']);
  const roster = store.classRoster(store.listClasses().find((c) => c.name === '13.01').id);
  assert.deepEqual(roster.map((r) => r.name), ['Ana Clara Souza', 'Davi Nunes Reis']);
});

test('sem mudanças em nenhuma turma não faz cópia de segurança', async () => {
  const store = tmpStore();
  store.saveClass('13.01', [{ number: '1', name: 'Ana Clara Souza' }]);
  const sge = fakeSge([{ value: 'a', name: '13.01' }], { a: page(nameRows(['Ana Clara Souza'])) }, { loginAfter: 0 });
  let backups = 0;
  const importer = createSgeImporter({ sge, store, safetyBackup: () => ({ name: `b${++backups}` }), sleep: () => Promise.resolve() });
  importer.start();
  const job = await until(() => { const s = importer.status(); return s.phase === 'done' ? s : null; });
  assert.equal(job.results[0].status, 'unchanged');
  assert.equal(backups, 0);
});

test('fechar a janela antes do login encerra com aviso; cancelar interrompe', async () => {
  const store = tmpStore();
  const sge = fakeSge([{ value: 'a', name: '13.01' }], {}, { loginAfter: 1e9 });
  const importer = createSgeImporter({ sge, store, sleep: () => new Promise((r) => setTimeout(r, 1)) });
  importer.start();
  sge.close();
  const job = await until(() => { const s = importer.status(); return s.phase === 'error' ? s : null; });
  assert.match(job.message, /fechada antes do login/);
  importer.start();
  assert.equal(importer.cancel().phase, 'cancelled');
  assert.equal(sge.isOpen(), false);
});

test('acha a turma salva pelo nome completo ou pelo código curto', () => {
  const classes = [{ id: '1', name: '13.01' }, { id: '2', name: '33.03 - Ensino Médio' }];
  assert.equal(matchClass(classes, '13.01 - ENSINO MÉDIO - MATUTINO').id, '1');
  assert.equal(matchClass(classes, '33.03 - ENSINO MEDIO').id, '2');
  assert.equal(matchClass(classes, '21.01 - ENSINO MÉDIO'), null);
});
