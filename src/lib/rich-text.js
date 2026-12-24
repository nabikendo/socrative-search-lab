// Mostra enunciados e alternativas com fórmulas (KaTeX, sem Internet). O KaTeX só é baixado pelo aparelho
// quando a prova tem alguma fórmula: provas sem fórmula continuam leves para a rede da sala.
import { h } from './dom.js';
import { splitMath, hasMath } from '../../shared/rich-text.js';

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

// richText('Calcule $x^2$', { class: 'q-text' }) → elemento com texto e fórmulas.
export function richText(text, attrs = {}, tag = 'span') {
  const el = h(tag, attrs);
  fillRichText(el, text);
  return el;
}

export function fillRichText(el, text) {
  el.replaceChildren();
  for (const part of splitMath(text)) {
    if (part.type === 'text') { el.append(document.createTextNode(part.value)); continue; }
    const span = document.createElement(part.display ? 'div' : 'span');
    span.className = `math math-pending${part.display ? ' math-display' : ''}`;
    span.textContent = part.value;
    el.append(span);
    renderInto(span, part.value, part.display);
  }
  return el;
}

export { hasMath };

// Espera as fórmulas já pedidas ficarem prontas (antes de imprimir, por exemplo).
export async function mathReady() {
  if (!loading) return;
  try { await loading; } catch { return; }
  await new Promise((resolve) => setTimeout(resolve, 30));
}
