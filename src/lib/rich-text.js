// Mostra enunciados e alternativas com fórmulas (KaTeX, sem Internet), tabelas e gráficos simples.
// O KaTeX só é baixado pelo aparelho quando a prova tem alguma fórmula: provas sem fórmula continuam leves.
// Tudo é montado com elementos (sem innerHTML do texto do professor): nada do enunciado vira código.
import { h } from './dom.js';
import { splitMath, hasMath, parseBlocks, chartSummary } from '../../shared/rich-text.js';

let loading = null;
function loadKatex() {
  loading ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')])
    .then(async ([module]) => { await import('katex/contrib/mhchem'); return module.default; })
    .catch((error) => { loading = null; throw error; });
  return loading;
}

function renderInto(span, tex, display) {
  loadKatex().then((katex) => {
    katex.render(tex, span, {
      displayMode: display, throwOnError: false, trust: false, strict: 'ignore', output: 'htmlAndMathml', maxSize: 20, maxExpand: 300,
    });
    span.classList.remove('math-pending');
  }).catch(() => { /* sem o KaTeX, a fórmula fica como texto (o LaTeX continua legível) */ });
}

// Só texto e fórmulas (células de tabela, rótulos, alternativas).
function fillInline(el, text) {
  const parts = splitMath(text);
  for (const [i, part] of parts.entries()) {
    if (part.type === 'text') {
      // A fórmula em destaque já fica numa linha própria: a quebra digitada ao lado dela viraria uma linha vazia.
      let value = part.value;
      if (parts[i - 1]?.display) value = value.replace(/^\n/, '');
      if (parts[i + 1]?.display) value = value.replace(/\n$/, '');
      el.append(document.createTextNode(value));
      continue;
    }
    const span = document.createElement(part.display ? 'div' : 'span');
    span.className = `math math-pending${part.display ? ' math-display' : ''}`;
    span.textContent = part.value;
    el.append(span);
    renderInto(span, part.value, part.display);
  }
  return el;
}

// richText('Calcule $x^2$', { class: 'q-text' }, 'div') → elemento com texto, fórmulas, tabelas e gráficos.
export function richText(text, attrs = {}, tag = 'span') {
  return fillRichText(h(tag, attrs), text);
}

export function fillRichText(el, text) {
  el.replaceChildren();
  const blocks = parseBlocks(text);
  if (blocks.every((block) => block.type === 'text')) return fillInline(el, text);
  for (const block of blocks) {
    if (block.type === 'text') el.append(fillInline(h('div', { class: 'rich-par' }), block.value));
    else if (block.type === 'table') el.append(table(block));
    else el.append(chart(block));
  }
  return el;
}

function table({ rows }) {
  const [head, ...body] = rows;
  return h('div', { class: 'rich-table-wrap', role: 'region', tabindex: '0', 'aria-label': 'Tabela' },
    h('table', { class: 'rich-table' },
      h('thead', {}, h('tr', {}, head.map((cell) => fillInline(h('th', { scope: 'col' }), cell)))),
      h('tbody', {}, body.map((row) => h('tr', {}, row.map((cell) => fillInline(h('td'), cell)))))));
}

const fmt = (value) => String(Math.round(value * 1000) / 1000).replace('.', ',');
const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...children) => {
  const el = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) if (value != null) el.setAttribute(key, String(value));
  for (const child of children.flat(Infinity)) if (child != null) el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  return el;
};
// Escala "redonda" para o eixo: 0, 5, 10, 15… em vez de 0, 4,37…
function niceMax(max) {
  if (max <= 0) return 1;
  const step = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 2.5, 5, 10].map((m) => m * step).find((value) => value >= max) ?? 10 * step;
}

function chart(block) {
  const figure = h('figure', { class: `rich-chart chart-${block.kind}`, role: 'img', 'aria-label': chartSummary(block) });
  if (block.title) figure.append(fillInline(h('figcaption', { class: 'rich-chart-title' }), block.title));
  if (block.kind === 'pizza' && block.points.every((point) => point.value >= 0) && block.points.some((point) => point.value > 0)) figure.append(...pie(block.points));
  else if (block.kind === 'linhas') figure.append(lines(block.points));
  else figure.append(bars(block.points));
  return figure;
}

// Barras horizontais em HTML: o texto fica legível em qualquer largura de tela.
function bars(points) {
  const low = Math.min(0, ...points.map((point) => point.value));
  const high = Math.max(0, ...points.map((point) => point.value));
  const span = (high - low) || 1;
  const zero = (0 - low) / span * 100;
  return h('div', { class: 'chart-bars', 'aria-hidden': 'true' }, points.map((point) => {
    const start = (Math.min(0, point.value) - low) / span * 100;
    const width = Math.abs(point.value) / span * 100;
    return h('div', { class: 'chart-bar-row' },
      fillInline(h('span', { class: 'chart-bar-label' }), point.label),
      h('span', { class: 'chart-bar-track' },
        low < 0 ? h('span', { class: 'chart-zero', style: `left:${zero}%` }) : null,
        h('span', { class: 'chart-bar', style: `left:${start}%;width:${Math.max(width, 0.6)}%` })),
      h('span', { class: 'chart-bar-value' }, fmt(point.value)));
  }));
}

function lines(points) {
  const width = 420; const height = 240; const left = 40; const right = 30; const top = 16; const bottom = 40;
  const low = Math.min(0, ...points.map((point) => point.value));
  const high = niceMax(Math.max(...points.map((point) => point.value)));
  const x = (i) => left + (points.length === 1 ? (width - left - right) / 2 : i * (width - left - right) / (points.length - 1));
  const y = (value) => top + (high - value) / ((high - low) || 1) * (height - top - bottom);
  const ticks = [0, 1, 2, 3, 4].map((i) => low + (high - low) * i / 4);
  const every = Math.ceil(points.length / 7); // no máximo ~7 rótulos no eixo, para não encavalar
  return svg('svg', { class: 'chart-lines', viewBox: `0 0 ${width} ${height}`, 'aria-hidden': 'true', preserveAspectRatio: 'xMidYMid meet' },
    ticks.map((tick) => [
      svg('line', { class: 'chart-grid', x1: left, x2: width - right, y1: y(tick), y2: y(tick) }),
      svg('text', { class: 'chart-axis', x: left - 6, y: y(tick) + 4, 'text-anchor': 'end' }, fmt(tick)),
    ]),
    svg('polyline', { class: 'chart-line', points: points.map((point, i) => `${x(i)},${y(point.value)}`).join(' ') }),
    points.map((point, i) => svg('circle', { class: 'chart-dot', cx: x(i), cy: y(point.value), r: 4 })),
    points.map((point, i) => i % every === 0 || i === points.length - 1
      ? svg('text', { class: 'chart-axis', x: x(i), y: height - bottom + 18, 'text-anchor': 'middle' }, point.label.length > 10 ? point.label.slice(0, 9) + '…' : point.label)
      : null));
}

function pie(points) {
  const total = points.reduce((sum, point) => sum + point.value, 0);
  const radius = 80; const inner = 46; const center = 100;
  let angle = -Math.PI / 2;
  const arc = (from, to, r) => [center + r * Math.cos(from), center + r * Math.sin(from), center + r * Math.cos(to), center + r * Math.sin(to)];
  const slices = points.map((point, i) => {
    const share = point.value / total;
    const from = angle; const to = angle + share * Math.PI * 2; angle = to;
    if (share <= 0) return null;
    if (share >= 0.9999) return svg('circle', { class: `chart-ring tone-${i % 8}`, cx: center, cy: center, r: (radius + inner) / 2, fill: 'none', 'stroke-width': radius - inner });
    const [x1, y1, x2, y2] = arc(from, to, radius);
    const [x3, y3, x4, y4] = arc(to, from, inner);
    const large = to - from > Math.PI ? 1 : 0;
    return svg('path', { class: `chart-slice tone-${i % 8}`, d: `M${x1},${y1} A${radius},${radius} 0 ${large} 1 ${x2},${y2} L${x3},${y3} A${inner},${inner} 0 ${large} 0 ${x4},${y4} Z` });
  });
  return [
    svg('svg', { class: 'chart-pie', viewBox: '0 0 200 200', 'aria-hidden': 'true' }, slices),
    h('ul', { class: 'chart-legend', 'aria-hidden': 'true' }, points.map((point, i) => h('li', {},
      h('span', { class: `chart-swatch tone-${i % 8}` }),
      fillInline(h('span', { class: 'chart-legend-label' }), point.label),
      h('span', { class: 'chart-legend-value' }, `${fmt(point.value)} · ${fmt(Math.round(point.value / total * 1000) / 10)}%`)))),
  ];
}

// Espera as fórmulas já pedidas ficarem prontas (antes de imprimir, por exemplo).
export async function mathReady() {
  if (!loading) return;
  try { await loading; } catch { return; }
  await new Promise((resolve) => setTimeout(resolve, 30));
}

export const hasRich = (text) => hasMath(text) || parseBlocks(text).some((block) => block.type !== 'text');
export { hasMath };
