// Folha de respostas (SVG, em milímetros) da correção pela câmera. Fica em shared/ para os testes
// desenharem a mesma folha que o painel imprime e conferirem que a leitura acha tudo no lugar.
import { MARKER, PAGE, LETTERS, MAX_QUESTIONS, ROWS_PER_COLUMN, idBits, idCell, versionBits, versionCell, bubbleCenter, questionLabel, columnHeaderY } from './omr.js';

const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clip = (value, size) => { const text = String(value ?? ''); return text.length > size ? `${text.slice(0, size - 1)}…` : text; };

// O que a folha comporta: até 48 questões e até 5 alternativas nas de múltipla escolha.
export function sheetProblem(questions) {
  if (!questions.length) return 'Esta prova não tem questões.';
  if (questions.length > MAX_QUESTIONS) return `A folha de respostas comporta até ${MAX_QUESTIONS} questões. Esta prova tem ${questions.length}.`;
  if (!questions.some((q) => q.type === 'choice')) return 'A correção pela câmera lê só questões de múltipla escolha, e esta prova não tem nenhuma.';
  const wide = questions.findIndex((q) => q.type === 'choice' && q.options.length > LETTERS.length);
  if (wide >= 0) return `A questão ${wide + 1} tem mais de ${LETTERS.length} alternativas. A folha comporta de A a E.`;
  return '';
}

// Uma folha A4 em SVG, em milímetros. Os quadrados e a faixa do número seguem shared/omr.js.
// `questions`: na ordem em que foram impressas. `version`: letra da versão (A a D), escrita e marcada na faixa.
// `large`: textos maiores. Quadrados, faixa e bolinhas não saem do lugar, então a câmera lê do mesmo jeito.
export function answerSheetSvg({ title, className = '', student, questions, large = false, version = '' }) {
  const parts = [];
  const pick = (normal, big) => (large ? big : normal);
  for (const [x, y] of MARKER.centers) parts.push(`<rect x="${x - MARKER.size / 2}" y="${y - MARKER.size / 2}" width="${MARKER.size}" height="${MARKER.size}" fill="#000"/>`);
  parts.push(`<text x="26" y="24" font-size="3.4" fill="#444">Atlas · Folha de respostas</text>`);
  parts.push(`<text x="26" y="32" font-size="${pick(5, 6.4)}" font-weight="600">${esc(clip(title, pick(58, 44)))}</text>`);
  parts.push(`<text x="26" y="41" font-size="${pick(4.4, 6.4)}">${esc(clip(student.name, pick(48, 40)))}</text>`);
  parts.push(`<text x="26" y="${pick(48, 49.5)}" font-size="${pick(3.6, 5)}" fill="#333">Nº ${esc(student.number)}${className ? ` · ${esc(clip(className, 40))}` : ''}</text>`);
  idBits(student.number).forEach((bit, i) => {
    const cell = idCell(i);
    if (bit) parts.push(`<rect x="${cell.x - cell.size / 2}" y="${cell.y - cell.size / 2}" width="${cell.size}" height="${cell.size}" fill="#000"/>`);
  });
  if (version) {
    versionBits(version).forEach((bit, i) => {
      const cell = versionCell(i);
      if (bit) parts.push(`<rect x="${cell.x - cell.size / 2}" y="${cell.y - cell.size / 2}" width="${cell.size}" height="${cell.size}" fill="#000"/>`);
    });
    parts.push(`<text x="172" y="38" font-size="3.4" fill="#444" text-anchor="middle">Versão</text>`);
    parts.push(`<text x="172" y="50" font-size="13" font-weight="700" text-anchor="middle">${version}</text>`);
  }
  parts.push(`<text x="26" y="${idCell(0).y + 1.2}" font-size="2.6" fill="#666">Não rabisque</text>`);
  const used = Math.ceil(questions.length / ROWS_PER_COLUMN);
  for (let column = 0; column < used; column++) {
    const rows = questions.slice(column * ROWS_PER_COLUMN, (column + 1) * ROWS_PER_COLUMN);
    const widest = Math.max(0, ...rows.filter((q) => q.type === 'choice').map((q) => q.options.length));
    for (let option = 0; option < widest; option++) {
      const c = bubbleCenter(column * ROWS_PER_COLUMN, option);
      parts.push(`<text x="${c.x}" y="${columnHeaderY + 1}" font-size="${pick(3.2, 5)}" font-weight="600" text-anchor="middle">${LETTERS[option]}</text>`);
    }
  }
  questions.forEach((question, index) => {
    const label = questionLabel(index);
    parts.push(`<text x="${label.x + 8}" y="${label.y + pick(1.2, 1.8)}" font-size="${pick(3.4, 5)}" text-anchor="end">${index + 1}</text>`);
    if (question.type !== 'choice') {
      const c = bubbleCenter(index, 0);
      parts.push(`<text x="${c.x - c.r}" y="${c.y + pick(1, 1.4)}" font-size="${pick(2.8, 4)}" fill="${pick('#555', '#222')}">Responda na folha da prova</text>`);
      return;
    }
    for (let option = 0; option < question.options.length; option++) {
      const c = bubbleCenter(index, option);
      parts.push(`<circle cx="${c.x}" cy="${c.y}" r="${c.r}" fill="none" stroke="#555" stroke-width="0.3"/>`);
    }
  });
  parts.push(`<text x="${PAGE.width / 2}" y="277" font-size="${pick(3, 4.2)}" fill="#333" text-anchor="middle">Pinte a bolinha inteira com caneta preta ou lápis escuro. Uma letra por questão.</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PAGE.width} ${PAGE.height}" width="${PAGE.width}mm" height="${PAGE.height}mm" font-family="Helvetica, Arial, sans-serif" role="img" aria-label="Folha de respostas de ${esc(student.name)}">${parts.join('')}</svg>`;
}
