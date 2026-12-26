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
    : part.value.replace(/\\ce\{([^{}]*)\}/g, '$1').replace(/\\(?:text|mathrm)\{([^{}]*)\}/g, '$1').replace(/\\Delta\b\s*/g, 'Δ').replace(/\\,/g, ' ').replace(/\{,\}/g, ',')).join('');
}

// ---------- Tabelas e gráficos dentro do enunciado ----------
// Tabela: linhas que começam com "|"; a primeira é o cabeçalho (a linha "|---|---|" é opcional).
//   | Substância | Fusão (°C) |
//   | Água       | 0          |
// Gráfico: bloco entre [gráfico de barras: título] e [/gráfico], uma linha "rótulo: valor" por item.
//   Tipos: barras, colunas (o mesmo que barras), linhas, pizza (ou setores).
const CHART_OPEN = /^\s*\[\s*gr[aá]fico(?:\s+de)?\s+(barras|colunas|linhas|pizza|setores)\s*(?::\s*(.*?))?\s*\]\s*$/i;
const CHART_CLOSE = /^\s*\[\s*\/\s*gr[aá]fico\s*\]\s*$/i;
const TABLE_LINE = /^\s*\|.*\|\s*$/;
const TABLE_RULE = /^\s*\|?(\s*:?-{2,}:?\s*\|)+\s*:?-*:?\s*\|?\s*$/;
export const MAX_CHART_POINTS = 24;
export const MAX_TABLE_ROWS = 40;

const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
const toNumber = (raw) => {
  const text = String(raw).trim().replace(/\s/g, '');
  // 1.234,5 (Brasil) ou 1234.5: vírgula decimal quando houver
  const normalized = /,\d+$/.test(text) ? text.replace(/\./g, '').replace(',', '.') : text.replace(/,/g, '');
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
};

export function parseBlocks(input) {
  const lines = String(input ?? '').split('\n');
  const blocks = [];
  let text = [];
  const flushText = () => { if (text.length) { blocks.push({ type: 'text', value: text.join('\n') }); text = []; } };
  for (let i = 0; i < lines.length; i++) {
    const open = lines[i].match(CHART_OPEN);
    if (open) {
      const end = lines.findIndex((line, j) => j > i && CHART_CLOSE.test(line));
      if (end > i) {
        const points = [];
        for (const line of lines.slice(i + 1, end)) {
          const match = line.match(/^\s*(.+?)\s*[:=]\s*(-?[\d.,\s]+)\s*$/);
          const value = match ? toNumber(match[2]) : null;
          if (match && value !== null) points.push({ label: match[1].slice(0, 40), value });
        }
        if (points.length >= 1 && points.length <= MAX_CHART_POINTS) {
          flushText();
          const kind = { colunas: 'barras', setores: 'pizza' }[open[1].toLowerCase()] ?? open[1].toLowerCase();
          blocks.push({ type: 'chart', kind, title: (open[2] || '').slice(0, 120), points });
          i = end;
          continue;
        }
      }
    }
    if (TABLE_LINE.test(lines[i]) && i + 1 < lines.length && TABLE_LINE.test(lines[i + 1])) {
      let j = i;
      const rows = [];
      while (j < lines.length && TABLE_LINE.test(lines[j]) && rows.length <= MAX_TABLE_ROWS) {
        if (!TABLE_RULE.test(lines[j])) rows.push(cells(lines[j]));
        j++;
      }
      if (rows.length >= 2) {
        flushText();
        const width = Math.max(...rows.map((row) => row.length));
        blocks.push({ type: 'table', rows: rows.map((row) => [...row, ...Array(width - row.length).fill('')]) });
        i = j - 1;
        continue;
      }
    }
    text.push(lines[i]);
  }
  flushText();
  // tira linhas vazias nas bordas de cada texto (o bloco já separa)
  return blocks.map((block) => block.type === 'text' ? { ...block, value: block.value.replace(/^\n+|\n+$/g, '') } : block)
    .filter((block) => block.type !== 'text' || block.value !== '');
}

export const hasBlocks = (text) => parseBlocks(text).some((block) => block.type !== 'text');

const formatNumber = (value) => String(value).replace('.', ',');
const KIND_NAMES = { barras: 'barras', linhas: 'linhas', pizza: 'pizza' };
export function chartSummary(chart) {
  const total = chart.points.reduce((sum, point) => sum + point.value, 0);
  const items = chart.points.map((point) => `${plainMath(point.label)}: ${formatNumber(point.value)}${chart.kind === 'pizza' && total ? ` (${formatNumber(Math.round(point.value / total * 1000) / 10)}%)` : ''}`);
  return `Gráfico de ${KIND_NAMES[chart.kind]}${chart.title ? ` — ${plainMath(chart.title)}` : ''}. ${items.join('; ')}.`;
}

// Texto corrido para voz, planilhas e PDF do servidor: tabela em linhas "a | b" e gráfico como lista de valores.
export function plainRich(text) {
  return parseBlocks(text).map((block) => {
    if (block.type === 'text') return plainMath(block.value);
    if (block.type === 'table') return block.rows.map((row) => row.map(plainMath).join(' | ')).join('\n');
    return chartSummary(block);
  }).join('\n');
}
