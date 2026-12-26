// Leitura de listas de frequência (CSV, TXT, texto extraído de PDF).
// Usado pelo painel do professor e pelos testes.

const NOT_A_STUDENT = /estudante|presen[cç]a|faltas|di[aá]rio|governo|secretaria/i;

function splitDelimited(text, delimiter) {
  const cells = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { cells.push(cell); cell = ''; }
    else cell += ch;
  }
  cells.push(cell);
  return cells.map((c) => c.trim());
}

const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);

export function parseRosterTextDetailed(text) {
  const rows = [];
  let withoutNumber = 0;
  const source = String(text);
  // O Diário de Classe SEDUC-TO informa turma no cabeçalho, enquanto as
  // linhas da tabela trazem somente número e nome. Reaproveitamos a turma
  // do cabeçalho em cada aluno para a prévia e para a lista persistida.
  const classMatch = source.match(/\bTurma\s*:\s*([^\r\n|]+)/i);
  const headerClass = clean(classMatch?.[1]?.split(/\s{2,}/)[0]?.trim());
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.replace(/^\uFEFF/, '').trim();
    if (!line) continue;

    let number;
    let name;
    let className = headerClass;

    const delimited = line.match(/^(\d{1,3})\s*([;,\t])\s*(.*)$/);
    if (delimited) {
      number = delimited[1];
      const cells = splitDelimited(delimited[3], delimited[2]);
      name = cells[0];
      className = cells[1] || headerClass;
    } else if (/^[;,\t]\s*"?\p{L}/u.test(line)) {
      // Lista do SGE Diário: o SGE não informou o número deste aluno. Sem número não há como entrar na prova.
      if (!/nome|aluno|turma/i.test(line)) withoutNumber++;
      continue;
    } else {
      // Linha de PDF: "3 NOME DO ALUNO" com marcas de presença opcionais no fim.
      const plain = line.replace(/\s+/g, ' ').match(/^(\d{1,3}) (.+?)(?: [*FJ]\d*(?: \d+)*)?$/i);
      if (!plain) continue;
      number = plain[1];
      name = plain[2];
    }

    name = clean(name);
    if (!name || NOT_A_STUDENT.test(name) || /^(?:n[º°.]?\s*)?aluno$/i.test(name)) continue;
    rows.push({ number: String(Number(number)), name, className: clean(className) });
  }
  return { rows: dedupeByClass(rows), duplicates: repeatedNumbers(rows), withoutNumber };
}

export function parseRosterText(text) { return parseRosterTextDetailed(text).rows; }

// Linhas de planilha (XLSX): [número, nome, turma?], com ou sem cabeçalho.
export function parseRosterRows(rows, { byClass = false } = {}) {
  const out = [];
  for (const row of rows) {
    const number = String(row?.[0] ?? '').trim();
    const name = clean(row?.[1]);
    if (!/^\d{1,3}$/.test(number) || !name) continue;
    out.push({ number: String(Number(number)), name, className: clean(row?.[2]) });
  }
  return byClass ? dedupeByClass(out) : dedupeRoster(out);
}

export function dedupeRoster(rows) {
  return [...new Map(rows.map((row) => [row.number, row])).values()];
}

// O mesmo número em turmas diferentes é de alunos diferentes: um arquivo pode trazer várias turmas.
const classKey = (row) => JSON.stringify([clean(row.className).toLocaleLowerCase('pt-BR'), String(row.number)]);
export function dedupeByClass(rows) { return [...new Map(rows.map((row) => [classKey(row), row])).values()]; }

export function repeatedNumbers(rows) {
  const counts = new Map();
  for (const row of rows) { const key = classKey(row); counts.set(key, { number: String(row.number), count: (counts.get(key)?.count || 0) + 1 }); }
  return [...counts.values()].filter(({ count }) => count > 1);
}

// Turma já salva que corresponde ao nome do arquivo: o nome igual vem primeiro; depois o mesmo código
// ("13.01/EM.MAT-ANL" e "13.01 - ENSINO MÉDIO" são a 13.01), só quando uma única turma o tem.
const plain = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
const classCode = (name) => plain(String(name ?? '').split(/\/|\s+[-–|]\s+/)[0]);
export function findClass(classes, name) {
  const same = classes.find((c) => plain(c.name) === plain(name));
  if (same || !classCode(name)) return same || null;
  const matches = classes.filter((c) => classCode(c.name) === classCode(name));
  return matches.length === 1 ? matches[0] : null;
}

// Alunos separados por turma, na ordem do arquivo. Quem veio sem turma fica no grupo de nome vazio.
export function groupByClass(rows) {
  const groups = new Map();
  for (const row of rows) {
    const name = clean(row.className); const key = name.toLocaleLowerCase('pt-BR');
    if (!groups.has(key)) groups.set(key, { name, roster: [] });
    groups.get(key).roster.push({ number: String(row.number), name: row.name });
  }
  return [...groups.values()];
}

