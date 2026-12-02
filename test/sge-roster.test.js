import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rosterFromPage, describePage } from '../shared/sge-roster.js';

// Páginas fictícias no formato que o leitor recebe da janela do SGE. Nomes inventados.
const page = (tables, extra = {}) => ({ title: 'SGE', path: '/Turma/Estudantes', headings: [], selects: [], tables, ...extra });

test('SGE: lê número, nome e turma da tabela de estudantes, ignorando outras tabelas da página', () => {
  const result = rosterFromPage(page([
    { headers: ['Disciplina', 'Carga horária'], rows: [['Química', '80'], ['Física', '80']] },
    { headers: ['Nº', 'Nome do Estudante', 'Matrícula', 'Situação'], rows: [
      ['1', 'ANA CLARA EXEMPLO', '2024001', 'Matriculado'],
      ['2', 'Bruno Ficticio Souza', '2024002', 'Matriculado'],
      ['03', 'Carla  Teste Lima', '2024003', 'Matriculado'],
    ] },
  ], { selects: [{ label: 'Turma', selected: '13.01 - 1ª Série - Matutino' }] }));
  assert.equal(result.className, '13.01 - 1ª Série - Matutino');
  assert.deepEqual(result.rows, [{ number: '1', name: 'ANA CLARA EXEMPLO' }, { number: '2', name: 'Bruno Ficticio Souza' }, { number: '3', name: 'Carla Teste Lima' }]);
  assert.equal(result.numbered, false);
  assert.equal(result.skipped, 0);
});

test('SGE: transferidos e remanejados ficam de fora; sem coluna de número, usa a ordem da lista', () => {
  const result = rosterFromPage(page([{ headers: ['Estudante', 'Situação'], rows: [
    ['Diego Exemplo Alves', 'Cursando'], ['Elisa Ficticia Rocha', 'Transferido(a)'], ['Fabio Teste Nunes', 'Cursando'], ['Gabi Exemplo Melo', 'REMANEJADO'],
  ] }], { headings: ['Turma: 13.02 - 1ª Série B'] }));
  assert.deepEqual(result.rows, [{ number: '1', name: 'Diego Exemplo Alves' }, { number: '2', name: 'Fabio Teste Nunes' }]);
  assert.equal(result.skipped, 2);
  assert.equal(result.numbered, true);
  assert.equal(result.className, '13.02 - 1ª Série B');
});

test('SGE: sem cabeçalho reconhecível, acha as colunas pelo conteúdo e avisa quando a lista está paginada', () => {
  const rows = Array.from({ length: 10 }, (_, i) => [String(i + 1), `Estudante Ficticio ${'ABCDEFGHIJ'[i]}lves`, 'ver']);
  const result = rosterFromPage(page([{ headers: [], rows, total: 34 }]));
  assert.equal(result.rows.length, 10);
  assert.equal(result.rows[9].number, '10');
  assert.deepEqual(result.partial, { shown: 10, total: 34 });
});

test('SGE: página sem lista dá erro com diagnóstico que não inclui nomes', () => {
  const p = page([{ headers: ['Data', 'Conteúdo'], rows: [['01/12', 'Ligações químicas']] }], { path: '/Diario/Conteudo' });
  assert.throws(() => rosterFromPage(p), (error) => error.code === 'sge_roster_not_found' && /Diario\/Conteudo/.test(error.diagnostic) && /“Data”, “Conteúdo”/.test(error.diagnostic));
  assert.doesNotMatch(describePage(page([{ headers: ['Nome'], rows: [['Maria Ficticia Silva']] }])), /Maria/);
});

test('SGE: rotas só existem no Atlas instalado e só respondem no computador do professor', async () => {
  const { createApp } = await import('../server.mjs');
  const fs = await import('node:fs'); const os = await import('node:os'); const path = await import('node:path');
  const calls = [];
  const fakeSge = { isOpen: () => calls.includes('open'), open: () => calls.push('open'), read: async () => ({ title: 'SGE', path: '/Turma/Estudantes', headings: [], selects: [], tables: [] }) };
  for (const [sge, expected] of [[undefined, false], [fakeSge, true]]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-sge-'));
    const app = createApp({ dataDir: dir, pin: '123456', securePort: 0, sge });
    await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${app.server.address().port}`;
    try {
      const cookie = (await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: '123456' }) })).headers.get('set-cookie').split(';')[0];
      const call = (url, method = 'GET') => fetch(base + url, { method, headers: { cookie } });
      assert.equal((await fetch(base + '/api/sge/status')).status, 401, 'só o professor');
      assert.equal((await (await call('/api/sge/status')).json()).available, expected);
      const opened = await call('/api/sge/open', 'POST');
      assert.equal(opened.status, expected ? 200 : 404);
      if (expected) {
        assert.deepEqual(calls, ['open']);
        const read = await (await call('/api/sge/read', 'POST')).json();
        assert.equal(read.page.path, '/Turma/Estudantes');
      }
    } finally { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  }
});
