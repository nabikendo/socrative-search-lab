// Leitura da lista de estudantes de uma turma no SGE (SEDUC-TO), a partir da página "Estudantes" aberta
// na janela do SGE dentro do Atlas. Não depende do endereço nem do layout exato da página: procura, entre
// as tabelas da página, a que tem a coluna de nome dos estudantes e, se houver, a de número de chamada.

const plain = (text) => String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const NAME_HEADER = /^(nome( do (estudante|aluno|discente))?|estudantes?|alunos?|discentes?|nome completo)$/;
const NUMBER_HEADER = /^(n|no|n[o°º.]|n[o°º.] ?(de )?chamada|numero|num\.?|ordem|chamada|#|seq\.?|sequencia)$/;
const STATUS_HEADER = /^(situacao|status|situacao (do )?(estudante|aluno|matricula))$/;
const INACTIVE = /transferid|remanejad|desistent|cancelad|abandon|evadid|falecid|inativ|desligad/;

const looksLikeName = (text) => {
  const t = String(text ?? '').trim();
  return t.length >= 6 && t.length <= 120 && /^[\p{L}][\p{L}' .-]+$/u.test(t) && t.split(/\s+/).length >= 2;
};
// Para adivinhar a coluna sem cabeçalho: nome de pessoa tem cada palavra com inicial maiúscula
// (menos de, da, do, dos, das, e), como "Ana Clara de Souza" ou "ANA CLARA DE SOUZA".
const CONNECTORS = new Set(['de', 'da', 'do', 'dos', 'das', 'e', 'di', 'du', 'del']);
const looksLikePersonName = (text) => looksLikeName(text) && String(text).trim().split(/\s+/).every((w) => CONNECTORS.has(w.toLowerCase()) || /^\p{Lu}/u.test(w));
const looksLikeNumber = (text) => /^\d{1,3}$/.test(String(text ?? '').trim());

function pickColumns(table) {
  const headers = table.headers.map(plain);
  let name = headers.findIndex((h) => NAME_HEADER.test(h));
  let number = headers.findIndex((h) => NUMBER_HEADER.test(h));
  const status = headers.findIndex((h) => STATUS_HEADER.test(h));
  const width = Math.max(headers.length, ...table.rows.map((r) => r.length));
  const share = (col, test) => (table.rows.length ? table.rows.filter((r) => test(r[col])).length / table.rows.length : 0);
  // sem cabeçalho reconhecível: a coluna em que quase tudo parece nome de pessoa / número pequeno
  if (name < 0) {
    const scores = Array.from({ length: width }, (_, c) => share(c, looksLikePersonName));
    const best = scores.indexOf(Math.max(...scores));
    if (scores[best] >= 0.6) name = best;
  }
  if (number < 0) {
    const scores = Array.from({ length: width }, (_, c) => (c === name ? 0 : share(c, looksLikeNumber)));
    const best = scores.indexOf(Math.max(...scores, 0));
    if (best >= 0 && scores[best] >= 0.8) number = best;
  }
  return { name, number, status };
}

function className(page) {
  const fromSelect = (page.selects || []).find((s) => /turma/i.test(s.label || '') && s.selected && !/selecione|escolha/i.test(s.selected))?.selected;
  if (fromSelect) return fromSelect.trim();
  for (const text of [...(page.headings || []), page.title || '']) {
    const match = String(text).match(/turma[:\s-]+(.{2,80})/i);
    if (match) return match[1].replace(/\s+[|·].*$/, '').trim();
  }
  return '';
}

// page: { title, headings: [texto], selects: [{ label, selected }], tables: [{ headers: [texto], rows: [[texto]], total }] }
// Devolve { className, rows: [{ number, name }], skipped, numbered, partial } ou lança erro com um diagnóstico
// que mostra só a estrutura da página (cabeçalhos e quantidade de linhas), nunca nomes de estudantes.
export function rosterFromPage(page) {
  const tables = (page?.tables || []).filter((t) => t.rows.length);
  const candidates = tables.map((table) => ({ table, cols: pickColumns(table) })).filter((c) => c.cols.name >= 0)
    .map((c) => ({ ...c, names: c.table.rows.filter((r) => looksLikeName(r[c.cols.name])).length }))
    .sort((a, b) => b.names - a.names);
  const best = candidates[0];
  if (!best || best.names === 0) {
    const error = new Error('Não encontrei a lista de estudantes nesta página do SGE. Abra a turma em “Escolha a turma → Estudantes” e tente de novo.');
    error.code = 'sge_roster_not_found';
    error.diagnostic = describePage(page);
    throw error;
  }
  const { table, cols } = best;
  const rows = []; let skipped = 0;
  table.rows.forEach((row) => {
    const name = String(row[cols.name] ?? '').replace(/\s+/g, ' ').trim();
    if (!looksLikeName(name)) return;
    const situation = plain(cols.status >= 0 ? row[cols.status] : row.join(' '));
    if (INACTIVE.test(situation)) { skipped++; return; }
    rows.push({ number: cols.number >= 0 ? String(Number(String(row[cols.number]).trim()) || '').trim() : '', name });
  });
  const numbered = cols.number < 0 || rows.some((r) => !r.number);
  if (numbered) rows.forEach((r, i) => { r.number = String(i + 1); });
  return {
    className: className(page), rows, skipped, numbered,
    partial: Number.isFinite(table.total) && table.total > table.rows.length ? { shown: table.rows.length, total: table.total } : null,
  };
}

export function describePage(page) {
  const tables = (page?.tables || []).map((t, i) => `tabela ${i + 1}: ${t.rows.length} linha(s); colunas: ${t.headers.length ? t.headers.map((h) => `“${String(h).slice(0, 30)}”`).join(', ') : 'sem cabeçalho'}`);
  return [`página: ${String(page?.path || '').slice(0, 80) || 'desconhecida'}`, tables.length ? tables.join(' | ') : 'nenhuma tabela encontrada'].join(' — ');
}

// Roda dentro da página do SGE (na janela do Atlas). Coleta só o necessário: título, cabeçalhos, turmas
// escolhidas e as tabelas. Em tabelas paginadas (DataTables), lê todas as linhas carregadas, não só a página atual.
export function collectSgePage() {
  const text = (el) => (el?.innerText ?? el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  // tabelas marcadas como antigas (turma anterior, na importação de todas as turmas) ficam de fora
  const tables = [...document.querySelectorAll('table:not([data-atlas-old])')].map((table) => {
    const headerRow = table.tHead?.rows[table.tHead.rows.length - 1] || [...table.rows].find((r) => r.querySelector('th'));
    const headers = headerRow ? [...headerRow.cells].map(text) : [];
    let bodyRows = [...(table.tBodies[0]?.rows || table.rows)].filter((r) => r !== headerRow && !r.querySelector('th'));
    let total = null;
    const jq = window.jQuery;
    try {
      if (jq?.fn?.dataTable?.isDataTable?.(table)) {
        const api = jq(table).DataTable();
        bodyRows = api.rows({ search: 'none' }).nodes().toArray();
        total = api.page.info?.().recordsTotal ?? null;
      }
    } catch { /* sem DataTables: fica com as linhas visíveis */ }
    const info = table.closest('div')?.parentElement?.innerText?.match(/(?:mostrando|exibindo)\s+\d+\s+(?:a|até)\s+\d+\s+de\s+(\d+)/i);
    if (total === null && info) total = Number(info[1]);
    return { headers, rows: bodyRows.map((r) => [...r.cells].map(text)), total };
  });
  const selects = [...document.querySelectorAll('select')].map((s) => ({
    label: text(s.labels?.[0]) || s.getAttribute('aria-label') || s.name || s.id || '',
    selected: s.selectedIndex >= 0 ? text(s.options[s.selectedIndex]) : '',
  }));
  const headings = [...document.querySelectorAll('h1,h2,h3,h4,.breadcrumb,.page-title,.card-title,legend')].map(text).filter(Boolean).slice(0, 20);
  return { title: document.title, path: location.pathname, headings, selects, tables };
}
