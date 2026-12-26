import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.mjs';
import { findClass, groupByClass, parseRosterTextDetailed } from '../shared/roster.js';

// O mesmo formato que o SGE Diário exporta (desktop-next/electron/listaTurmas.js e SgeListaTurmas.kt).
const SGE_DIARIO = '\uFEFFNúmero;Nome;Turma\r\n1;"Ana Clara Souza";"13.01"\r\n2;"Bia ""Bibi"" Lima";"13.01"\r\n;"Sem Número Alves";"13.01"\r\n1;"Caio Rocha Dias";"13.02"\r\n2;"Davi; Nunes";"13.02"\r\n';

test('lista do SGE Diário: o mesmo número em turmas diferentes é de alunos diferentes', () => {
  const { rows, duplicates, withoutNumber } = parseRosterTextDetailed(SGE_DIARIO);
  assert.deepEqual(rows.map((r) => [r.number, r.name, r.className]), [
    ['1', 'Ana Clara Souza', '13.01'], ['2', 'Bia "Bibi" Lima', '13.01'], ['1', 'Caio Rocha Dias', '13.02'], ['2', 'Davi; Nunes', '13.02'],
  ]);
  assert.deepEqual(duplicates, []);
  assert.equal(withoutNumber, 1, 'quem veio sem número é avisado, não some calado');
  assert.deepEqual(groupByClass(rows).map((g) => [g.name, g.roster.length]), [['13.01', 2], ['13.02', 2]]);
});

test('número repetido na mesma turma continua avisado, e fica o último', () => {
  const { rows, duplicates } = parseRosterTextDetailed('1;Ana Souza;13.01\n1;Bia Lima;13.01\n1;Caio Dias;13.02');
  assert.deepEqual(rows.map((r) => r.name), ['Bia Lima', 'Caio Dias']);
  assert.deepEqual(duplicates, [{ number: '1', count: 2 }]);
});

test('acha a turma já salva pelo nome ou pelo código, só quando não há dúvida', () => {
  const classes = [{ id: 'a', name: '13.01/EM.MAT-ANL' }, { id: 'b', name: '13.02 - ENSINO MÉDIO' }, { id: 'c', name: '13.03/EM.MAT' }, { id: 'd', name: '13.03/EM.NOT' }, { id: 'e', name: '9º Ano A' }];
  assert.equal(findClass(classes, '13.01')?.id, 'a');
  assert.equal(findClass(classes, '13.02')?.id, 'b');
  assert.equal(findClass(classes, '13.03'), null, 'duas turmas com o mesmo código: não escolhe por conta própria');
  assert.equal(findClass(classes, '13.03/em.not')?.id, 'd');
  assert.equal(findClass(classes, '9º ano a')?.id, 'e');
  assert.equal(findClass(classes, '13.1'), null);
});

test('importa várias turmas de um arquivo: prévia sem gravar, cópia de segurança e histórico mantido', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-turmas-'));
  const app = createApp({ dataDir: dir, pin: '123456' });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  t.after(async () => { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const post = async (url, body, cookie = '') => { const r = await fetch(base + url, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0] }; };
  const { cookie } = await post('/api/auth/login', { pin: '123456' });
  const get = async (url) => (await fetch(base + url, { headers: { cookie } })).json();
  const old = (await post('/api/classes', { name: '13.01/EM.MAT-ANL', roster: [{ number: '1', name: 'Ana Clara Souza' }, { number: '9', name: 'Saiu da Turma' }] }, cookie)).body.class;
  const ana = (await get(`/api/classes/${old.id}/roster`)).roster[0].id;
  const classes = groupByClass(parseRosterTextDetailed(SGE_DIARIO).rows);

  assert.equal((await post('/api/classes/import/preview', { classes })).status, 401);
  const preview = (await post('/api/classes/import/preview', { classes }, cookie)).body.classes;
  assert.deepEqual(preview.map((c) => [c.name, c.status, c.added.map((s) => s.number), c.removed.map((s) => s.name)]), [
    ['13.01/EM.MAT-ANL', 'updated', ['2'], ['Saiu da Turma']], ['13.02', 'created', ['1', '2'], []],
  ]);
  assert.equal((await get('/api/classes')).classes.length, 1, 'a prévia não grava nada');

  const done = (await post('/api/classes/import', { classes }, cookie)).body;
  assert.match(done.backup, /^atlas-antes-turmas-/);
  assert.deepEqual((await get('/api/classes')).classes.map((c) => [c.name, c.students]), [['13.01/EM.MAT-ANL', 2], ['13.02', 2]]);
  assert.equal((await get(`/api/classes/${old.id}/roster`)).roster[0].id, ana, 'a mesma aluna continua com o histórico dela');

  const again = (await post('/api/classes/import', { classes }, cookie)).body;
  assert.deepEqual([again.classes.map((c) => c.status), again.backup], [['unchanged', 'unchanged'], null], 'repetir o arquivo não muda nada');

  for (const [bad, message] of [[[], /Nenhuma turma/], [[{ name: '', roster: [{ number: '1', name: 'Ana Souza' }] }], /sem turma/], [[{ name: '13.04', roster: [] }], /sem alunos/],
    [[{ name: '13.01', roster: [{ number: '1', name: 'Ana Souza' }] }, { name: '13.01/EM.MAT-ANL', roster: [{ number: '1', name: 'Bia Lima' }] }], /correspondem à turma/]]) {
    const r = await post('/api/classes/import', { classes: bad }, cookie);
    assert.equal(r.status, 422); assert.match(JSON.stringify(r.body), message);
  }
});
