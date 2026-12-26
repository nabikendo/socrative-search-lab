import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerSheetSvg, sheetProblem } from '../shared/answer-sheet.js';
import { MARKER, PAGE, VERSION, decodeVersion, versionBits, versionCell, idBits, idCell, decodeId, bubbleCenter, readSheet, homography, project, decide, MAX_NUMBER } from '../shared/omr.js';

// Gera uma "foto" sintética da folha de respostas: desenha a folha (5 px/mm) e a projeta em perspectiva,
// com luz desigual e ruído, como uma foto de celular tirada de mão.
function photo({ number, marks, questions, options = 5, rotate = 0, tilt = 1, light = true, seed = 7, pencil = 50, blur = false, drawPage = null }) {
  const s = 5;
  const pw = PAGE.width * s; const ph = PAGE.height * s;
  const page = new Uint8Array(pw * ph).fill(245);
  const rect = (x, y, w, h, v) => { for (let j = Math.round(y * s); j < Math.round((y + h) * s); j++) for (let i = Math.round(x * s); i < Math.round((x + w) * s); i++) if (i >= 0 && j >= 0 && i < pw && j < ph) page[j * pw + i] = v; };
  const disk = (cx, cy, r, v, inner = 0) => {
    for (let j = Math.floor((cy - r) * s); j <= Math.ceil((cy + r) * s); j++) for (let i = Math.floor((cx - r) * s); i <= Math.ceil((cx + r) * s); i++) {
      const d = Math.hypot(i / s - cx, j / s - cy);
      if (d <= r && d >= inner && i >= 0 && j >= 0 && i < pw && j < ph) page[j * pw + i] = v;
    }
  };
  if (drawPage) drawPage({ rect, disk });
  else {
    for (const [x, y] of MARKER.centers) rect(x - MARKER.size / 2, y - MARKER.size / 2, MARKER.size, MARKER.size, 20);
    idBits(number).forEach((bit, i) => { const c = idCell(i); if (bit) rect(c.x - c.size / 2, c.y - c.size / 2, c.size, c.size, 25); });
    rect(20, 25, 150, 4, 60); // "texto" do cabeçalho
  }
  for (let q = 0; q < questions; q++) {
    if (!drawPage) for (let o = 0; o < options; o++) { const c = bubbleCenter(q, o); disk(c.x, c.y, c.r, 120, c.r - 0.3); }
    for (const o of [marks[q]].flat()) if (o !== null && o !== undefined) { const c = bubbleCenter(q, o); disk(c.x, c.y, c.r * 0.92, pencil); }
  }
  // foto 1200 x 1600 com a folha em perspectiva
  const W = rotate % 2 ? 1600 : 1200; const H = rotate % 2 ? 1200 : 1600;
  const corners = [[150, 110], [1060 + 30 * tilt, 160], [90, 1500], [1110, 1440 - 40 * tilt]]; // retrato
  const rotated = corners.map(([x, y]) => [[x, y], [1600 - y, x], [1200 - x, 1600 - y], [y, 1200 - x]][rotate]);
  const h = homography(rotated, [[0, 0], [pw, 0], [0, ph], [pw, ph]]);
  const out = new Uint8Array(W * H);
  let r = seed;
  const noise = () => { r = (r * 1103515245 + 12345) & 0x7fffffff; return (r % 21) - 10; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [u, v] = project(h, x, y);
    const base = u >= 0 && v >= 0 && u < pw && v < ph ? page[Math.floor(v) * pw + Math.floor(u)] : 70;
    const shade = light ? 0.6 + 0.4 * (x / W) : 1; // um lado da folha bem mais escuro
    out[y * W + x] = Math.max(0, Math.min(255, Math.round(base * shade + noise())));
  }
  if (blur) { // foto um pouco tremida: média 5 x 5
    const copy = Uint8Array.from(out);
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      let sum = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) sum += copy[(y + j) * W + x + i];
      out[y * W + x] = Math.round(sum / 25);
    }
  }
  return { gray: out, width: W, height: H };
}

test('número do aluno: guarda, 11 bits e paridade', () => {
  for (const number of [0, 1, 12, 40, 999, MAX_NUMBER]) assert.equal(decodeId(idBits(number)), number);
  const bits = idBits(12); bits[5] ^= 1;
  assert.equal(decodeId(bits), null, 'um bit errado é recusado');
  assert.throws(() => idBits(MAX_NUMBER + 1));
});

test('decide: marcada, em branco e duas marcadas', () => {
  assert.deepEqual(decide([0.02, 0.91, 0.05, 0, 0]), { status: 'ok', option: 1 });
  assert.deepEqual(decide([0.02, 0.1, 0.05, 0, 0]), { status: 'blank', option: null });
  assert.deepEqual(decide([0.88, 0.9, 0, 0, 0]), { status: 'multiple', option: null });
  assert.deepEqual(decide([0.45, 0.95, 0, 0, 0]), { status: 'ok', option: 1 }, 'marca apagada fraca perde para a marca forte');
});

test('lê a foto torta, com sombra de um lado: número e respostas', () => {
  const marks = [0, 1, 2, 3, 4, 1, null, 2, [0, 3], 4, 0, 2];
  const { gray, width, height } = photo({ number: 23, marks, questions: marks.length });
  const result = readSheet(gray, width, height, { questions: marks.length });
  assert.equal(result.ok, true, result.message);
  assert.equal(result.number, 23);
  assert.deepEqual(result.answers.map((a) => a.option), [0, 1, 2, 3, 4, 1, null, 2, null, 4, 0, 2]);
  assert.equal(result.answers[6].status, 'blank');
  assert.equal(result.answers[8].status, 'multiple');
});

test('lê a folha de cabeça para baixo e de lado, e as duas colunas (até 48 questões)', () => {
  const marks = Array.from({ length: 40 }, (_, i) => (i * 7) % 5);
  for (const rotate of [1, 2, 3]) {
    const { gray, width, height } = photo({ number: 37, marks, questions: 40, rotate, seed: rotate + 3 });
    const result = readSheet(gray, width, height, { questions: 40 });
    assert.equal(result.ok, true, `rotação ${rotate}: ${result.message}`);
    assert.equal(result.number, 37, `rotação ${rotate}`);
    assert.deepEqual(result.answers.map((a) => a.option), marks, `rotação ${rotate}`);
  }
});

test('foto sem a folha: avisa em vez de inventar respostas', () => {
  const width = 600; const height = 800;
  const gray = new Uint8Array(width * height).fill(200);
  const result = readSheet(gray, width, height, { questions: 5 });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'markers');
});

test('marca de lápis (cinza) e foto tremida ainda são lidas', () => {
  const marks = [3, 0, 4, 1, 2, null, 1];
  const { gray, width, height } = photo({ number: 8, marks, questions: marks.length, pencil: 140, blur: true, seed: 11 });
  const result = readSheet(gray, width, height, { questions: marks.length });
  assert.equal(result.ok, true, result.message);
  assert.equal(result.number, 8);
  assert.deepEqual(result.answers.map((a) => a.option), marks);
});

// Desenha a folha que o painel imprime (o SVG de shared/answer-sheet.js): quadrados, círculos e cada texto
// como uma faixa escura do tamanho das letras. Assim o teste pega texto encostado em bolinha ou quadrado.
function drawSvg(svg) {
  const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([a-z-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
  return ({ rect, disk }) => {
    for (const [tag] of svg.matchAll(/<rect [^>]*>/g)) { const a = attrs(tag); rect(+a.x, +a.y, +a.width, +a.height, 20); }
    for (const [tag] of svg.matchAll(/<circle [^>]*>/g)) { const a = attrs(tag); disk(+a.cx, +a.cy, +a.r, 110, +a.r - +a['stroke-width']); }
    for (const m of svg.matchAll(/<text ([^>]*)>([^<]*)<\/text>/g)) {
      const a = attrs(`<t ${m[1]}>`); const size = +a['font-size']; const width = m[2].length * size * 0.5;
      const x = a['text-anchor'] === 'middle' ? +a.x - width / 2 : a['text-anchor'] === 'end' ? +a.x - width : +a.x;
      rect(x, +a.y - size * 0.72, width, size * 0.72, 90);
    }
  };
}

test('a folha impressa pelo painel é lida com o número e as marcas certas', () => {
  const questions = [
    ...Array.from({ length: 30 }, (_, i) => ({ id: `q${i}`, type: 'choice', options: ['a', 'b', 'c', 'd', 'e'].slice(0, 3 + (i % 3)) })),
    { id: 'texto', type: 'text', options: [] },
  ];
  assert.equal(sheetProblem(questions), '');
  const svg = answerSheetSvg({ title: 'Prova de Química — 1º bimestre com um título bem comprido mesmo', className: '1ª série A', student: { name: 'Maria Eduarda dos Santos Oliveira', number: '27' }, questions });
  assert.match(svg, /viewBox="0 0 210 297"/);
  assert.equal((svg.match(/<circle /g) || []).length, questions.reduce((sum, q) => sum + q.options.length, 0));
  const marks = questions.map((q, i) => (q.type === 'choice' ? i % q.options.length : null));
  const image = photo({ number: 27, marks, questions: questions.length, drawPage: drawSvg(svg) });
  const result = readSheet(image.gray, image.width, image.height, { questions: questions.length });
  assert.equal(result.ok, true, result.message);
  assert.equal(result.number, 27);
  // A linha da questão dissertativa tem texto no lugar das bolinhas; o painel não usa essa linha.
  questions.forEach((q, i) => { if (q.type === 'choice') assert.equal(result.answers[i].option, marks[i], `questão ${i + 1}`); });
});

test('versão na folha: A a D são lidas, folha antiga fica sem versão e marca ruim não vira outra letra', () => {
  for (const version of ['', 'A', 'B', 'C', 'D']) assert.equal(decodeVersion(versionBits(version)), version);
  for (const version of ['A', 'B', 'C', 'D']) for (let i = 0; i <= VERSION.bits; i++) {
    const bits = versionBits(version); bits[i] ^= 1;
    assert.equal(decodeVersion(bits), null, `${version}: um quadrado errado é recusado`);
  }
  assert.throws(() => versionBits('E'));
  assert.ok(versionCell(VERSION.bits).x + versionCell(0).size / 2 < MARKER.centers[1][0] - MARKER.size / 2, 'não encosta no quadrado do canto');
  const questions = Array.from({ length: 12 }, (_, i) => ({ id: `q${i}`, type: 'choice', options: ['a', 'b', 'c', 'd', 'e'] }));
  const marks = questions.map((_, i) => (i * 3) % 5);
  for (const [version, rotate] of [['', 0], ['A', 0], ['B', 1], ['C', 2], ['D', 3]]) {
    const svg = answerSheetSvg({ title: 'Prova', className: '1ª A', student: { name: 'Ana', number: '31' }, questions, version });
    const image = photo({ number: 31, marks, questions: questions.length, rotate, blur: true, seed: 5 + rotate, drawPage: drawSvg(svg) });
    const result = readSheet(image.gray, image.width, image.height, { questions: questions.length });
    assert.equal(result.ok, true, result.message);
    assert.deepEqual([result.number, result.version], [31, version]);
    assert.deepEqual(result.answers.map((a) => a.option), marks);
  }
});

test('a folha recusa o que não cabe nela', () => {
  assert.match(sheetProblem([]), /não tem questões/);
  assert.match(sheetProblem([{ type: 'text', options: [] }]), /múltipla escolha/);
  assert.match(sheetProblem([{ type: 'choice', options: ['a', 'b', 'c', 'd', 'e', 'f'] }]), /questão 1/);
  assert.match(sheetProblem(Array.from({ length: 49 }, () => ({ type: 'choice', options: ['a', 'b'] }))), /48/);
  assert.match(answerSheetSvg({ title: '<b>&', student: { name: 'Ana "A"', number: '3' }, questions: [{ type: 'choice', options: ['x', 'y'] }] }), /&lt;b&gt;&amp;/);
});
