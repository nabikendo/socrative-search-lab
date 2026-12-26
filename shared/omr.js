// Correção de prova em papel pela câmera (leitura óptica de marcas).
// A folha de respostas tem quatro quadrados pretos nos cantos, uma faixa com o número do aluno e as bolinhas A–E.
// A foto pode estar torta, em perspectiva ou de cabeça para baixo: os quadrados dos cantos dizem onde está cada
// bolinha. Tudo aqui é cálculo puro (sem navegador), para os testes usarem as mesmas regras do painel.

export const PAGE = { width: 210, height: 297 }; // A4, em milímetros
export const MARKER = { size: 10, centers: [[14, 14], [196, 14], [14, 283], [196, 283]] }; // sup. esq., sup. dir., inf. esq., inf. dir.
export const ID = { y: 60, x0: 48, step: 8, size: 5, dataBits: 11 }; // [1, 0, 11 bits do número, paridade]
export const MAX_NUMBER = 2 ** ID.dataBits - 1;
export const ROWS_PER_COLUMN = 24;
export const MAX_QUESTIONS = ROWS_PER_COLUMN * 2;
export const LETTERS = 'ABCDE';
const BUBBLE = { r: 2.6, step: 9, rowHeight: 7.6, y0: 94, columns: [{ label: 24, first: 38 }, { label: 114, first: 128 }] };

// Posição (mm) da bolinha da alternativa `option` da questão `index` (as duas começam em 0).
export function bubbleCenter(index, option) {
  const column = BUBBLE.columns[Math.floor(index / ROWS_PER_COLUMN)];
  const row = index % ROWS_PER_COLUMN;
  return { x: column.first + option * BUBBLE.step, y: BUBBLE.y0 + row * BUBBLE.rowHeight, r: BUBBLE.r };
}
export function questionLabel(index) {
  const column = BUBBLE.columns[Math.floor(index / ROWS_PER_COLUMN)];
  return { x: column.label, y: BUBBLE.y0 + (index % ROWS_PER_COLUMN) * BUBBLE.rowHeight };
}
export const columnHeaderY = BUBBLE.y0 - 7;

export function idBits(number) {
  const value = Number(number);
  if (!Number.isInteger(value) || value < 0 || value > MAX_NUMBER) throw new RangeError(`Número do aluno fora do intervalo 0–${MAX_NUMBER}.`);
  const data = Array.from({ length: ID.dataBits }, (_, i) => (value >> (ID.dataBits - 1 - i)) & 1);
  return [1, 0, ...data, data.reduce((sum, bit) => sum ^ bit, 0)];
}
export function idCell(i) { return { x: ID.x0 + i * ID.step, y: ID.y, size: ID.size }; }
export function decodeId(bits) {
  if (bits.length !== ID.dataBits + 3 || bits[0] !== 1 || bits[1] !== 0) return null;
  const data = bits.slice(2, 2 + ID.dataBits);
  if (data.reduce((sum, bit) => sum ^ bit, 0) !== bits.at(-1)) return null;
  return data.reduce((value, bit) => value * 2 + bit, 0);
}
// Versão da prova (A a D), na mesma faixa, depois do número: 3 bits e paridade. Sem nenhuma marca, a folha não tem versão
// (é o caso das folhas impressas até a 1.9.0).
export const VERSION = { x0: 160, step: 8, bits: 3 };
export function versionBits(version) {
  const value = version ? 'ABCD'.indexOf(version) + 1 : 0;
  if (version && !value) throw new RangeError('Versão inválida: use A, B, C ou D.');
  const data = Array.from({ length: VERSION.bits }, (_, i) => (value >> (VERSION.bits - 1 - i)) & 1);
  return [...data, data.reduce((sum, bit) => sum ^ bit, 0)];
}
export function versionCell(i) { return { x: VERSION.x0 + i * VERSION.step, y: ID.y, size: ID.size }; }
// 'A' a 'D', '' para folha sem versão, ou null quando a marca não pôde ser lida.
export function decodeVersion(bits) {
  const data = bits.slice(0, VERSION.bits);
  if (bits.length !== VERSION.bits + 1 || data.reduce((sum, bit) => sum ^ bit, 0) !== bits.at(-1)) return null;
  const value = data.reduce((sum, bit) => sum * 2 + bit, 0);
  return value === 0 ? '' : 'ABCD'[value - 1] ?? null;
}

// ---------- geometria: homografia de 4 pontos ----------
export function homography(from, to) {
  // resolve h (8 incógnitas) em: u = (h0 x + h1 y + h2) / (h6 x + h7 y + 1), v = (h3 x + h4 y + h5) / (h6 x + h7 y + 1)
  const a = []; const b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i]; const [u, v] = to[i];
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  const h = solve(a, b);
  if (!h) return null;
  return [...h, 1];
}
export function project(h, x, y) {
  const w = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
}
function solve(a, b) {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    if (Math.abs(m[pivot][col]) < 1e-12) return null;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = m[r][col] / m[col][col];
      for (let c = col; c <= n; c++) m[r][c] -= f * m[col][c];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

// ---------- imagem: tons de cinza → marcas escuras ----------
// Limiar adaptativo (média local): sombra da mão ou luz de um lado só não apagam as marcas.
export function darkMap(gray, width, height, { window = Math.round(Math.max(width, height) / 10), bias = 14 } = {}) {
  const w1 = width + 1;
  const sum = new Float64Array(w1 * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += gray[y * width + x];
      sum[(y + 1) * w1 + x + 1] = sum[y * w1 + x + 1] + row;
    }
  }
  const half = Math.max(4, Math.floor(window / 2));
  const dark = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - half); const y1 = Math.min(height, y + half + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - half); const x1 = Math.min(width, x + half + 1);
      const area = (x1 - x0) * (y1 - y0);
      const mean = (sum[y1 * w1 + x1] - sum[y0 * w1 + x1] - sum[y1 * w1 + x0] + sum[y0 * w1 + x0]) / area;
      dark[y * width + x] = gray[y * width + x] < Math.min(mean - bias, 200) ? 1 : 0;
    }
  }
  return dark;
}

// Manchas escuras ligadas (componentes conexos), com caixa e área.
function blobs(dark, width, height) {
  const label = new Int32Array(width * height);
  const out = [];
  const stack = [];
  for (let start = 0; start < dark.length; start++) {
    if (!dark[start] || label[start]) continue;
    const id = out.length + 1;
    let minX = width; let minY = height; let maxX = 0; let maxY = 0; let area = 0; let sx = 0; let sy = 0;
    label[start] = id; stack.push(start);
    while (stack.length) {
      const p = stack.pop();
      const x = p % width; const y = (p - x) / width;
      area++; sx += x; sy += y;
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (x > 0 && dark[p - 1] && !label[p - 1]) { label[p - 1] = id; stack.push(p - 1); }
      if (x < width - 1 && dark[p + 1] && !label[p + 1]) { label[p + 1] = id; stack.push(p + 1); }
      if (y > 0 && dark[p - width] && !label[p - width]) { label[p - width] = id; stack.push(p - width); }
      if (y < height - 1 && dark[p + width] && !label[p + width]) { label[p + width] = id; stack.push(p + width); }
    }
    out.push({ minX, minY, maxX, maxY, area, cx: sx / area, cy: sy / area });
  }
  return out;
}

// Os quatro quadrados dos cantos: manchas quase quadradas e cheias, as mais extremas em cada direção.
export function findMarkers(dark, width, height) {
  const big = Math.max(width, height);
  const candidates = blobs(dark, width, height).filter((b) => {
    const w = b.maxX - b.minX + 1; const h = b.maxY - b.minY + 1;
    return w >= big * 0.01 && h >= big * 0.01 && w <= big * 0.12 && h <= big * 0.12
      && w / h > 0.6 && w / h < 1.65 && b.area / (w * h) > 0.8;
  });
  if (candidates.length < 4) return null;
  const pick = (score) => candidates.reduce((best, b) => (score(b) > score(best) ? b : best));
  const corners = [pick((b) => -(b.cx + b.cy)), pick((b) => b.cx - b.cy), pick((b) => b.cy - b.cx), pick((b) => b.cx + b.cy)];
  if (new Set(corners).size !== 4) return null;
  // os quatro precisam ter tamanho parecido (evita pegar uma bolinha pintada no lugar de um canto)
  const sizes = corners.map((b) => b.area);
  if (Math.max(...sizes) > Math.min(...sizes) * 3.5) return null;
  return corners.map((b) => [b.cx, b.cy]);
}

// Fração escura dentro de um círculo (mm) da folha.
function sampleDisk(dark, width, height, h, x, y, r) {
  let hits = 0; let total = 0;
  for (let i = -4; i <= 4; i++) {
    for (let j = -4; j <= 4; j++) {
      if (i * i + j * j > 16) continue;
      const [u, v] = project(h, x + (i * r) / 4, y + (j * r) / 4);
      const px = Math.round(u); const py = Math.round(v);
      total++;
      if (px >= 0 && py >= 0 && px < width && py < height && dark[py * width + px]) hits++;
    }
  }
  return hits / total;
}

// Rotações possíveis da folha na foto: qual canto da folha caiu em cada canto da imagem.
const ROTATIONS = [[0, 1, 2, 3], [2, 0, 3, 1], [3, 2, 1, 0], [1, 3, 0, 2]];

export const MARK_LEVEL = 0.42;
// Decide a resposta de uma questão a partir do quanto cada bolinha está pintada (0 a 1).
export function decide(levels) {
  const order = levels.map((level, option) => ({ level, option })).sort((a, b) => b.level - a.level);
  const [first, second] = order;
  if (!first || first.level < MARK_LEVEL) return { status: 'blank', option: null };
  if (second && second.level >= MARK_LEVEL && first.level - second.level < 0.3) return { status: 'multiple', option: null };
  return { status: 'ok', option: first.option };
}

// Lê uma folha. gray: tons de cinza (0 = preto, 255 = branco), linha por linha.
export function readSheet(gray, width, height, { questions, options = 5 } = {}) {
  if (!(questions > 0) || questions > MAX_QUESTIONS) throw new RangeError(`A folha comporta de 1 a ${MAX_QUESTIONS} questões.`);
  const dark = darkMap(gray, width, height);
  const markers = findMarkers(dark, width, height);
  if (!markers) return { ok: false, error: 'markers', message: 'Não achei os quatro quadrados pretos dos cantos. Fotografe a folha inteira, de cima, com boa luz.' };
  for (const rotation of ROTATIONS) {
    const sheetCorners = rotation.map((corner) => MARKER.centers[corner]);
    const h = homography(sheetCorners, markers);
    if (!h) continue;
    const bits = idBits(0).map((_, i) => { const cell = idCell(i); return sampleDisk(dark, width, height, h, cell.x, cell.y, cell.size * 0.35) > 0.5 ? 1 : 0; });
    const number = decodeId(bits);
    if (number === null) continue;
    const answers = Array.from({ length: questions }, (_, index) => {
      const levels = Array.from({ length: options }, (_, option) => {
        const c = bubbleCenter(index, option);
        return Math.round(sampleDisk(dark, width, height, h, c.x, c.y, c.r * 0.6) * 100) / 100;
      });
      return { index, levels, ...decide(levels) };
    });
    const version = decodeVersion(versionBits('').map((_, i) => { const cell = versionCell(i); return sampleDisk(dark, width, height, h, cell.x, cell.y, cell.size * 0.35) > 0.5 ? 1 : 0; }));
    return { ok: true, number, version, answers, markers };
  }
  return { ok: false, error: 'id', message: 'Achei a folha, mas não consegui ler o número do aluno. Fotografe de novo, sem cortar a parte de cima.' };
}
