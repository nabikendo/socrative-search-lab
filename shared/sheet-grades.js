// Notas da prova na planilha da turma: cálculo da nota e casamento aluno do Atlas ↔ linha da planilha.
// Usado pelo servidor (envio para o Google) e pelo painel (copiar a coluna de notas).

const plain = (value) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const CONNECTIVES = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);
const words = (name) => plain(name).split(' ').filter((word) => word && !CONNECTIVES.has(word));

// Nota na escala da planilha, com uma casa decimal (é como as colunas de nota costumam estar).
export const toGrade = (score, max, scale) => Math.round((score / max) * scale * 10 + 1e-9) / 10;

// Só tem nota quem entregou e já está todo corrigido. Os outros saem com o motivo, nunca com zero.
export function gradesFrom(results, scale) {
  return results.map((r) => {
    const why = !r.max ? 'prova sem nota no Atlas' : r.status !== 'submitted' ? 'ainda não entregou' : r.pending ? 'falta corrigir questão' : '';
    return { number: String(r.number), name: r.name, grade: why ? null : toGrade(r.score, r.max, scale), why };
  });
}

// Mesmo número só vale como o mesmo aluno se o nome também combinar (a lista pode ter sido renumerada).
function similar(a, b) {
  const [x, y] = [words(a), words(b)];
  if (!x.length || !y.length || x[0] !== y[0]) return false;
  return x.length === 1 || y.length === 1 || x.slice(1).some((word) => y.includes(word, 1));
}

// rows: [{ number, name, ... }] na ordem da planilha. Devolve um Map linha → nota do Atlas.
export function matchRows(grades, rows) {
  const matched = new Map();
  const free = new Set(grades);
  const take = (row, grade) => { if (grade) { matched.set(row, grade); free.delete(grade); } };
  const same = (row, grade) => Number(row.number) === Number(grade.number);
  for (const row of rows) {
    const equal = [...free].filter((grade) => plain(grade.name) === plain(row.name));
    take(row, equal.find((grade) => same(row, grade)) ?? (equal.length === 1 && rows.filter((other) => plain(other.name) === plain(row.name)).length === 1 ? equal[0] : null));
  }
  for (const row of rows) if (!matched.has(row)) take(row, [...free].find((grade) => same(row, grade) && similar(grade.name, row.name)));
  return { matched, unmatched: [...free] };
}

const asNumber = (value) => {
  if (typeof value === 'number') return value;
  const text = String(value ?? '').trim().replace(',', '.');
  return text === '' ? null : Number(text);
};

// O que vai mudar na planilha. state: 'new' (vazia ou zero), 'same' (já está certa) ou 'change' (troca uma nota que já existe).
export function planGrades(results, rows, scale) {
  const { matched, unmatched } = matchRows(gradesFrom(results, scale), rows);
  const items = [];
  const skipped = unmatched.map(({ number, name, grade, why }) => ({ number, name, why: grade === null ? why : 'não achei este aluno na aba' }));
  for (const [row, { number, name, grade, why }] of matched) {
    if (grade === null) { skipped.push({ number, name, why }); continue; }
    const current = asNumber(row.value);
    items.push({ number, name, row: row.row, sheetName: row.name, before: row.value ?? '', grade, state: current === grade ? 'same' : !current && !Number.isNaN(current) ? 'new' : 'change' });
  }
  return { items, skipped, absent: rows.filter((row) => !matched.has(row)).map(({ number, name }) => ({ number, name })) };
}

// "33.02 - ENSINO MÉDIO" combina com a aba "QUI - 33.02". Sem código, vale a aba com o nome da turma.
export function guessTab(className, tabs) {
  const code = String(className ?? '').match(/\d{1,2}\.\d{2}/)?.[0];
  if (code) return tabs.find((tab) => new RegExp(`(^|\\D)${code.replace('.', '\\.')}(\\D|$)`).test(tab)) ?? '';
  return tabs.find((tab) => plain(className) && ` ${plain(tab)} `.includes(` ${plain(className)} `)) ?? '';
}

// Colunas Nº e Aluno copiadas da planilha → coluna de notas na mesma ordem, uma linha para cada linha colada.
export function gradeColumn(results, pasted, scale) {
  const lines = String(pasted ?? '').replace(/\r/g, '').replace(/\n+$/, '').split('\n').map((line) => line.split(/[\t;]/));
  const rows = lines.map(([number, name]) => ({ number: String(number ?? '').trim(), name: String(name ?? '').trim() }));
  const students = rows.filter((row) => /^\d{1,4}$/.test(row.number) && row.name);
  const { matched } = matchRows(gradesFrom(results, scale), students);
  const cells = rows.map((row) => { const grade = matched.get(row)?.grade; return grade == null ? '' : String(grade).replace('.', ','); });
  return { text: cells.join('\n'), filled: cells.filter(Boolean).length, students: students.length };
}
