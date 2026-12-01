// Leitura do gabarito oficial do ENEM (PDF do INEP) a partir das palavras e da posição delas na página.
// A mesma função serve para gerar os dados embutidos (scripts/enem) e para importar gabaritos no Atlas.

export const ENEM_COLORS = ['AZUL', 'AMARELO', 'BRANCO', 'ROSA', 'CINZA', 'VERDE'];
export const ENEM_AREAS = {
  LC: 'Linguagens, Códigos e suas Tecnologias',
  CH: 'Ciências Humanas e suas Tecnologias',
  CN: 'Ciências da Natureza e suas Tecnologias',
  MT: 'Matemática e suas Tecnologias',
};
export const FOREIGN_LANGUAGES = ['ingles', 'espanhol'];

export class EnemImportError extends Error {
  constructor(message) { super(message); this.code = 'enem_import'; }
}

const strip = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '');

export function areaOf(day, number) {
  if (day === 1) return number <= 45 ? 'LC' : 'CH';
  return number <= 135 ? 'CN' : 'MT';
}

export function parseAnswerKeyHeader(text) {
  const plain = strip(text);
  const year = Number(plain.match(/Gabarito\s+(20\d{2})/i)?.[1] || plain.match(/\b(20\d{2})\b/)?.[1]);
  const day = Number(plain.match(/([12])\s*(?:dia\s*[ºo°]|[ºo°]\s*dia)/i)?.[1]);
  const booklet = Number(plain.match(/CADERNO\s+(\d{1,2})/i)?.[1]);
  const color = ENEM_COLORS.find((c) => new RegExp(`\\b${c}\\b`, 'i').test(plain)) || null;
  return { year: year || null, day: day || null, booklet: booklet || null, color };
}

const LETTER = /^[A-E]$/;
const ANNULLED = /^(anulad[ao]s?|\*)$/i;

// Junta pedaços que se encostam na mesma linha: alguns PDFs do INEP partem "121" em "12" + "1".
function joinTouching(items) {
  const sorted = [...items].sort((a, b) => (Math.abs(a.y1 - b.y1) > 2 ? a.y1 - b.y1 : a.x0 - b.x0));
  const out = [];
  for (const item of sorted) {
    const last = out.at(-1);
    if (last && Math.abs(last.y1 - item.y1) <= 2 && item.x0 - last.x1 < 1.5 && item.x0 >= last.x0 && !/\s$/.test(last.str) && !/^\s/.test(item.str)) {
      out[out.length - 1] = { ...last, str: last.str + item.str, x1: Math.max(last.x1, item.x1) };
    } else out.push({ ...item });
  }
  return out;
}

// Quebra itens de texto com várias palavras em palavras, estimando a posição de cada uma.
function wordsOf(items) {
  const words = [];
  for (const item of joinTouching(items)) {
    const parts = item.str.split(/(\s+)/);
    const charWidth = (item.x1 - item.x0) / Math.max(1, item.str.length);
    let offset = 0;
    for (const part of parts) {
      if (part.trim()) words.push({ str: part, x0: item.x0 + offset * charWidth, x1: item.x0 + (offset + part.length) * charWidth, yc: (item.y0 + item.y1) / 2 });
      offset += part.length;
    }
  }
  return words;
}

// items: [{ str, x0, x1, y0, y1 }] de cada página do PDF do gabarito (pdf.js ou scripts/enem/pdf-layout.mjs).
// Cada número de questão casa com as letras à direita na mesma altura, até a próxima coluna de números.
// Devolve { year, day, booklet, color, answers: [{ number, language, answer, annulled }] }.
export function parseAnswerKey(items, { day } = {}) {
  const text = items.map((item) => item.str).join(' ');
  const header = parseAnswerKeyHeader(text);
  const annulled = new Set();
  for (const match of strip(text).matchAll(/Questao\s+(\d{1,3})\s+Anulad[ao]/gi)) annulled.add(Number(match[1]));
  const words = wordsOf(items);
  const sameRow = (a, b) => Math.abs(a.yc - b.yc) <= 3.5;
  const numbers = words.filter((w) => /^\d{1,3}$/.test(w.str) && Number(w.str) >= 1 && Number(w.str) <= 180);
  const marks = words.filter((w) => LETTER.test(w.str) || ANNULLED.test(w.str));
  // Só conta como questão o número que tem letra (ou marca de anulada) à direita na mesma linha:
  // assim "1º dia" e "CADERNO 1" do cabeçalho não viram a questão 1.
  const found = new Map();
  for (const n of numbers) {
    const number = Number(n.str);
    if (found.has(number)) continue;
    const nextColumn = Math.min(...numbers.filter((m) => m !== n && sameRow(m, n) && m.x0 > n.x1).map((m) => m.x0), Infinity);
    const answers = marks.filter((m) => sameRow(m, n) && m.x0 > n.x1 && m.x0 < nextColumn).sort((a, b) => a.x0 - b.x0).slice(0, 2).map((m) => m.str);
    if (answers.length) found.set(number, answers);
  }
  const secondDay = [...found.keys()].filter((n) => n > 90).length;
  const theDay = day || (secondDay > found.size / 2 ? 2 : found.size ? 1 : null);
  if (theDay !== 1 && theDay !== 2) throw new EnemImportError('Não encontrei as questões do gabarito neste arquivo.');
  const [first, last] = theDay === 1 ? [1, 90] : [91, 180];
  const rows = [];
  for (let number = first; number <= last; number++) {
    const answers = found.get(number) || [];
    const isForeign = theDay === 1 && number <= 5;
    if (!answers.length && !annulled.has(number)) throw new EnemImportError(`A questão ${number} não aparece no gabarito.`);
    if (isForeign && answers.length !== 2 && !annulled.has(number)) throw new EnemImportError(`A questão ${number} deveria ter respostas de inglês e de espanhol.`);
    (isForeign ? FOREIGN_LANGUAGES : [null]).forEach((language, index) => {
      const raw = answers[index] ?? answers[0] ?? '';
      const isAnnulled = annulled.has(number) || ANNULLED.test(raw);
      rows.push({ number, language, answer: isAnnulled ? null : raw, annulled: isAnnulled });
    });
  }
  return { ...header, day: theDay, answers: rows };
}

// Confere um gabarito já lido: quantidade de questões e letras válidas.
export function validateAnswerKey(key) {
  const expected = key.day === 1 ? 95 : 90;
  if (key.answers.length !== expected) throw new EnemImportError(`Esperava ${expected} respostas e encontrei ${key.answers.length}.`);
  for (const row of key.answers) {
    if (!row.annulled && !LETTER.test(row.answer || '')) throw new EnemImportError(`Resposta inválida na questão ${row.number}.`);
  }
  return true;
}
