// Texto rico das questões: fórmulas em LaTeX dentro do enunciado e das alternativas.
//   $x^2 + 1$          fórmula na linha
//   $$\frac{a}{b}$$    fórmula em destaque (linha própria); também \( … \) e \[ … \]
//   $\ce{H2SO4}$       fórmula química (extensão mhchem)
//   \$                 cifrão comum
// O cifrão de dinheiro não vira fórmula: "R$ 5,00", "R$5" e "US$ 10" continuam texto, porque um $ colado
// numa letra ou num número não abre fórmula, e um $ seguido de espaço também não (regra do Pandoc).
// Este arquivo não depende do navegador: o servidor e os testes usam as mesmas regras.

const MAX_INLINE = 600;

export function splitMath(input) {
  const text = String(input ?? '');
  const parts = [];
  let buffer = '';
  const flush = () => { if (buffer) { parts.push({ type: 'text', value: buffer }); buffer = ''; } };
  const math = (value, display) => { flush(); parts.push({ type: 'math', value: value.trim(), display }); };

  for (let i = 0; i < text.length;) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '\\' && next === '$') { buffer += '$'; i += 2; continue; }
    if (char === '\\' && (next === '(' || next === '[')) {
      const close = next === '(' ? '\\)' : '\\]';
      const end = text.indexOf(close, i + 2);
      if (end > i + 2) { math(text.slice(i + 2, end), next === '['); i = end + 2; continue; }
    }
    if (char === '$' && next === '$') {
      const end = text.indexOf('$$', i + 2);
      if (end > i + 2) { math(text.slice(i + 2, end), true); i = end + 2; continue; }
    }
    if (char === '$' && next && !/\s/.test(next) && !/[\p{L}\p{N}]/u.test(text[i - 1] ?? '')) {
      let close = -1;
      for (let j = i + 1; j < text.length && j - i <= MAX_INLINE; j++) {
        if (text[j] === '\\') { j++; continue; }
        if (text[j] === '\n' && text[j + 1] === '\n') break; // fórmula na linha não atravessa parágrafo
        if (text[j] === '$') {
          if (!/\s/.test(text[j - 1]) && !/\d/.test(text[j + 1] ?? '')) close = j;
          break;
        }
      }
      if (close > i + 1) { math(text.slice(i + 1, close), false); i = close + 1; continue; }
    }
    buffer += char;
    i++;
  }
  flush();
  return parts;
}

export const hasMath = (text) => splitMath(text).some((part) => part.type === 'math');

// Versão só-texto (planilhas, PDF do servidor, buscas): tira os delimitadores e deixa o LaTeX legível.
export function plainMath(text) {
  return splitMath(text).map((part) => part.type === 'text' ? part.value
    : part.value.replace(/\\ce\{([^{}]*)\}/g, '$1').replace(/\\(?:text|mathrm)\{([^{}]*)\}/g, '$1')).join('');
}
