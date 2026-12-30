// Lente do Liquid Glass: perto do contorno, a barra mostra o que está mais para dentro, como a quina de um vidro grosso.
// O CSS já deixa a barra translúcida; a lente entra por cima só onde o navegador sabe curvar o fundo (Chrome, Edge e o
// WebView do Android). Mesmas medidas do EducLib.
import { h } from './dom.js';

const EDGE = 22; // largura da faixa que curva, em pixels
const BEND = 26; // o quanto a imagem anda bem na borda
const SVG = 'http://www.w3.org/2000/svg';
let count = 0;

const bendsBackdrop = () => Number(/Chrom(?:e|ium)\/(\d+)/.exec(navigator.userAgent)?.[1] || 0) >= 111;

/** Quanto a imagem anda em cada ponto de uma cápsula (ou caixa de cantos redondos): [x, y], de -1 a 1. */
export function bendAt(x, y, width, height, radius, edge = EDGE) {
  const px = x - width / 2; const py = y - height / 2;
  const qx = Math.abs(px) - width / 2 + radius; const qy = Math.abs(py) - height / 2 + radius;
  const cx = Math.max(qx, 0); const cy = Math.max(qy, 0);
  const inside = radius - Math.hypot(cx, cy) - Math.min(Math.max(qx, qy), 0);
  if (inside >= edge) return [0, 0];
  const t = 1 - Math.max(inside, 0) / edge;
  const pull = 1 - Math.sqrt(Math.max(1 - t * t, 0));
  let nx = cx; let ny = cy;
  if (!nx && !ny) { if (qx > qy) nx = 1; else ny = 1; }
  const size = Math.hypot(nx, ny);
  return [-Math.sign(px) * (nx / size) * pull, -Math.sign(py) * (ny / size) * pull];
}

function drawMap(width, height, radius, rim) {
  const canvas = h('canvas', { width, height });
  const context = canvas.getContext('2d');
  const image = context.createImageData(width, height);
  const edge = Math.min(rim, Math.min(width, height) / 2);
  for (let y = 0, at = 0; y < height; y += 1) for (let x = 0; x < width; x += 1, at += 4) {
    const [dx, dy] = bendAt(x + 0.5, y + 0.5, width, height, radius, edge);
    image.data[at] = Math.round(127.5 + dx * 127.5); image.data[at + 1] = Math.round(127.5 + dy * 127.5); image.data[at + 2] = 128; image.data[at + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

/** Põe a lente em uma peça flutuante. Sem suporte, ela continua sendo vidro, só que liso. `edge` e `bend`: largura e força da curva. */
export function lens(el, { edge: rim = EDGE, bend = BEND } = {}) {
  if (!el || !bendsBackdrop() || typeof ResizeObserver !== 'function') return;
  const id = `lens-${count += 1}`;
  const make = (name, attributes) => { const node = document.createElementNS(SVG, name); for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value); return node; };
  const map = make('feImage', { result: 'map', x: 0, y: 0, preserveAspectRatio: 'none' });
  const filter = make('filter', { id, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', x: 0, y: 0, 'color-interpolation-filters': 'sRGB' });
  filter.append(map, make('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale: bend * 2, xChannelSelector: 'R', yChannelSelector: 'G' }));
  const svg = make('svg', { width: 0, height: 0, 'aria-hidden': 'true', class: 'lens-defs' });
  svg.append(filter);
  document.body.append(svg);
  let last = '';
  new ResizeObserver(() => {
    const width = Math.round(el.offsetWidth); const height = Math.round(el.offsetHeight);
    // só na cápsula do celular e nas barras flutuantes: a barra lateral do computador não tem nada passando por baixo
    const fits = document.documentElement.dataset.style !== 'material' && width > 0 && height > 0 && height <= 120;
    if (!fits) { last = ''; el.style.removeProperty('--lens'); return; }
    const key = `${width}x${height}`;
    if (key === last) return;
    last = key;
    const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, height / 2, width / 2);
    for (const node of [filter, map]) { node.setAttribute('width', width); node.setAttribute('height', height); }
    map.setAttribute('href', drawMap(width, height, radius, rim));
    el.style.setProperty('--lens', `url(#${id})`);
  }).observe(el);
}
