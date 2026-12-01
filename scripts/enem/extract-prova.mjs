#!/usr/bin/env node
// Extrai as questões de um caderno de prova do ENEM (PDF oficial do INEP) para o formato do Atlas.
//
//   node scripts/enem/extract-prova.mjs <prova.pdf> <ano> <dia> <caderno> <cor> <pasta de saída>
//
// Gera <pasta>/provas/<ano>-<dia>-<caderno>.json e as figuras em <pasta>/figuras/<ano>-<dia>-<caderno>/
// (no Atlas, <pasta> é lib/enem-data).
// Requer pdftoppm (poppler-utils), convert (ImageMagick) e cwebp (webp) apenas nesta preparação dos dados.
//
// Como funciona: o texto sai da posição de cada palavra (páginas em duas colunas ou em coluna única, conforme
// o fio vertical que separa as colunas). Figuras, gráficos, tabelas e linhas com fórmulas (raízes, frações,
// expoentes) são recortados da página como imagem, para o aluno ver exatamente o que está na prova oficial;
// o texto dessas partes fica guardado como descrição, para busca e leitores de tela.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { openPdf, readPage } from './pdf-layout.mjs';
import { areaOf } from '../../shared/enem-import.js';

const SKIP_PAGE = /PROPOSTA DE REDAÇÃO|INSTRUÇÕES PARA A REDAÇÃO|Transcreva a sua Redação|LEIA ATENTAMENTE AS INSTRUÇÕES/;
const SECTION = /^(LINGUAGENS, CÓDIGOS|CIÊNCIAS HUMANAS|CIÊNCIAS DA NATUREZA|MATEMÁTICA E SUAS|Questões de \d+ a \d+)/;
const HEADING = /^QUESTÃO\s+(\d{1,3})$/;
const RENDER_DPI = 150;
const SOURCE_SIZE = 7.5;

const center = (box) => (box.y0 + box.y1) / 2;
const unique = (items) => [...items].sort((a, b) => a.x0 - b.x0)
  .filter((it, i, all) => !(i && it.str === all[i - 1].str && Math.abs(it.x0 - all[i - 1].x0) < 0.5 && Math.abs(it.y1 - all[i - 1].y1) < 0.5));

function joinItems(items) {
  let text = '';
  let lastX = null;
  for (const item of unique(items)) {
    if (lastX !== null && item.x0 - lastX > 1.2 && !/\s$/.test(text) && !/^\s/.test(item.str)) text += ' ';
    text += item.shown ?? item.str;
    lastX = item.x1;
  }
  return text.replace(/\s+/g, ' ').trim();
}

// Linhas em que cada palavra é um trecho separado e o PDF partiu palavras pelo espaçamento de letras da
// justificação ("mast r o" = "mastro", "fo i" = "foi"). Só age quando há letras soltas que não são palavras
// de uma letra (a, e, o, y…), para não colar frases normais como "aborda o tema".
const ONE_LETTER_WORDS = new Set([...'aeouyàáâãéêóôúAEOUYÀÁÂÃÉÊÓÔÚ']);
function fixLetterSpacing(line) {
  const items = unique(line.items);
  if (items.length < 4) return;
  const gaps = items.slice(1).map((it, i) => it.x0 - items[i].x1);
  if (!gaps.every((g) => g > 1.5)) return;
  const broken = items.filter((it) => {
    const parts = it.str.trim().split(/\s+/);
    return parts.length > 1 && parts.some((p) => p.length === 1 && !ONE_LETTER_WORDS.has(p) && /\p{L}/u.test(p));
  });
  if (broken.length < 2) return;
  for (const item of line.items) {
    const parts = item.str.trim().split(/\s+/);
    if (parts.length > 1 && parts.some((p) => p.length <= 2)) item.str = parts.join('');
  }
}

const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋', '−': '₋', '–': '₋', '=': '₌', '(': '₍', ')': '₎' };
const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '−': '⁻', '–': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', n: 'ⁿ', i: 'ⁱ' };
const script = (text, table) => ([...text.trim()].every((c) => table[c]) ? [...text.trim()].map((c) => table[c]).join('') : null);

function measure(line) {
  line.y0 = Math.min(...line.items.map((i) => i.y0)); line.y1 = Math.max(...line.items.map((i) => i.y1));
  line.x0 = Math.min(...line.items.map((i) => i.x0)); line.x1 = Math.max(...line.items.map((i) => i.x1));
  line.size = Math.max(...line.items.map((i) => i.size));
  return line;
}

// Índices e expoentes (letra menor, fora da linha de base) viram caracteres Unicode: Hg₂(NO₃)₂, mol⁻¹.
// Frações empilhadas e o que não tem caractere equivalente marcam a linha como fórmula (vira recorte).
function classifyScripts(line) {
  const big = line.items.filter((i) => i.size >= line.size * 0.9);
  const weight = new Map();
  for (const it of big) { const key = Math.round(it.y1 * 2) / 2; weight.set(key, (weight.get(key) || 0) + it.str.length); }
  const base = [...weight.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? line.y1;
  for (const it of line.items) {
    const offset = it.y1 - base;
    if (Math.abs(offset) <= 0.9) continue;
    if (it.size < line.size * 0.85) {
      const shown = script(it.str, offset > 0 ? SUB : SUP);
      if (shown) it.shown = shown; else line.formula = true;
    } else line.formula = true;
  }
}

function toLines(items) {
  let lines = [];
  for (const item of [...items].sort((a, b) => a.y1 - b.y1 || a.x0 - b.x0)) {
    const line = lines.find((l) => Math.abs(l.y1 - item.y1) <= 2.2);
    if (line) line.items.push({ ...item });
    else lines.push({ items: [{ ...item }], y1: item.y1 });
  }
  lines.forEach(measure);
  // Partes de uma mesma linha visual em alturas diferentes (índices, frações) se sobrepõem: viram uma linha.
  lines.sort((a, b) => a.y0 - b.y0);
  for (let i = 1; i < lines.length; i++) {
    const a = lines[i - 1]; const b = lines[i];
    const overlap = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 1 && Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > -4;
    // sem encadear: uma fração ocupa no máximo ~2,5 linhas, e duas alternativas nunca viram uma linha só
    const fits = Math.max(a.y1, b.y1) - Math.min(a.y0, b.y0) <= 2.6 * Math.max(a.size, b.size);
    // só junta se uma das duas for estreita (numerador, denominador) ou só de letras menores (índices):
    // duas linhas inteiras de texto que se tocam por causa de um índice continuam separadas
    const narrow = Math.min(a.x1 - a.x0, b.x1 - b.x0) < 0.5 * Math.max(a.x1 - a.x0, b.x1 - b.x0);
    const smaller = (x, y) => x.items.every((it) => it.size < y.size * 0.85); // linha só de índices/expoentes
    if (overlap && fits && (narrow || smaller(a, b) || smaller(b, a)) && !(markersOf(a).length && markersOf(b).length)) {
      a.items.push(...b.items); measure(a); lines.splice(i, 1); i--;
    }
  }
  // Grandes vazios na mesma altura separam conteúdos diferentes (rótulos de dois gráficos lado a lado).
  lines = lines.flatMap((line) => {
    const sorted = [...line.items].sort((a, b) => a.x0 - b.x0);
    const out = [{ items: [sorted[0]] }];
    for (let k = 1; k < sorted.length; k++) {
      if (sorted[k].x0 - Math.max(...out.at(-1).items.map((i) => i.x1)) > 30) out.push({ items: [] });
      out.at(-1).items.push(sorted[k]);
    }
    return out.map(measure);
  });
  for (const line of lines) { classifyScripts(line); fixLetterSpacing(line); line.text = joinItems(line.items); }
  return lines.sort((a, b) => a.y0 - b.y0);
}

// Junta desenhos que se tocam numa figura só. `band` impede juntar desenhos de alternativas diferentes
// (frações de alternativas vizinhas vêm em caixas quase coladas).
function mergeBoxes(boxes, band = () => -1, gap = 3) {
  const zones = boxes.map((b) => ({ x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, images: b.kind === 'image' ? 1 : 0, paths: b.kind === 'path' ? 1 : 0, band: band(b) }));
  for (let changed = true; changed;) {
    changed = false;
    for (let i = 0; i < zones.length && !changed; i++) for (let j = i + 1; j < zones.length && !changed; j++) {
      const a = zones[i]; const b = zones[j];
      const sameBand = a.band === b.band || a.band < 0 || b.band < 0;
      if (sameBand && b.x0 <= a.x1 + gap && b.x1 >= a.x0 - gap && b.y0 <= a.y1 + gap && b.y1 >= a.y0 - gap) {
        zones[i] = { x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1), images: a.images + b.images, paths: a.paths + b.paths, band: Math.max(a.band, b.band) };
        zones.splice(j, 1); changed = true;
      }
    }
  }
  return zones;
}

// Desenhos pequenos a até 15 pt de uma figura grande (setas, rótulos com moldura) fazem parte dela.
function absorbNearby(zones, reach = 15) {
  const big = (z) => (z.x1 - z.x0) * (z.y1 - z.y0) > 2000;
  for (let changed = true; changed;) {
    changed = false;
    for (const a of zones.filter(big)) {
      for (const b of zones) {
        if (b === a || (a.band >= 0 && b.band >= 0 && a.band !== b.band)) continue;
        if (b.x0 <= a.x1 + reach && b.x1 >= a.x0 - reach && b.y0 <= a.y1 + reach && b.y1 >= a.y0 - reach) {
          Object.assign(a, { x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1), images: a.images + b.images, paths: a.paths + b.paths, band: Math.max(a.band, b.band) });
          zones.splice(zones.indexOf(b), 1); changed = true; break;
        }
      }
      if (changed) break;
    }
  }
  return zones;
}

// Grupos de leitura de uma página: sem o fio vertical central, a página é coluna única; com ele, a faixa
// coberta pelo fio tem duas colunas e o que estiver acima ou abaixo dela ocupa a largura toda.
function readingGroups(page) {
  const { width } = page;
  const mid = width / 2;
  const rules = page.graphics.filter((g) => g.x1 - g.x0 < 3 && g.y1 - g.y0 > 150 && Math.abs((g.x0 + g.x1) / 2 - mid) < 20);
  if (!rules.length) return [{ key: 0, x0: 0, x1: width, has: () => true }];
  const top = Math.min(...rules.map((r) => r.y0)); const bottom = Math.max(...rules.map((r) => r.y1));
  const inBand = (box) => center(box) >= top - 2 && center(box) <= bottom + 2;
  const xc = (box) => (box.x0 + box.x1) / 2;
  return [
    { key: 0, x0: 0, x1: width, has: (box) => center(box) < top - 2 },
    { key: 1, x0: 0, x1: mid, has: (box) => inBand(box) && xc(box) < mid },
    { key: 2, x0: mid, x1: width, has: (box) => inBand(box) && xc(box) >= mid },
    { key: 3, x0: 0, x1: width, has: (box) => center(box) > bottom + 2 },
  ];
}

export function layoutPage(page, pageNumber) {
  const { width, height } = page;
  const top = 55; const bottom = height - 42;
  const items = page.items.filter((it) => it.y0 > top && it.y1 < bottom);
  // faixa decorativa ao lado do título "QUESTÃO nn": não é figura e não pode se juntar a uma figura vizinha
  const headings = page.items.filter((it) => HEADING.test(it.str.trim()));
  const besideHeading = (g) => g.y1 - g.y0 < 8 && headings.some((t) => g.y0 < t.y1 + 3 && g.y1 > t.y0 - 3);
  const graphics = page.graphics.filter((g) => {
    const w = g.x1 - g.x0; const h = g.y1 - g.y0;
    if (besideHeading(g)) return false;
    if (w * h > width * height * 0.5 || g.y1 < top || g.y0 > bottom) return false;
    if ((w < 3 && h > 150) || (h < 2.5 && w > 200)) return false; // fio entre colunas e fios de página
    return !(w < 1 && h < 1);
  });
  const entries = [];
  const groups = readingGroups(page);
  const taken = new Set();
  for (const group of groups) {
    const lines = toLines(items.filter((it) => !taken.has(it) && group.has(it) && taken.add(it)));
    const markers = lines.flatMap(markersOf);
    const band = (box) => {
      if (!markers.length) return -1;
      const nearest = markers.map((m, k) => ({ k, d: Math.abs(center(box) - m.yc), dx: box.x0 - m.x1 })).filter((m) => m.dx > -2 && m.dx < 200).sort((a, b) => a.d - b.d)[0];
      return nearest && nearest.d < 16 ? nearest.k : -1;
    };
    const zones = absorbNearby(mergeBoxes(graphics.filter((g) => group.has(g)), band));
    for (const zone of zones) {
      // A linha de uma alternativa nunca some dentro de um desenho (ex.: alternativa com raiz quadrada).
      // texto dentro da figura, ou rótulo curto colado nela (ex.: número de uma etapa de um diagrama)
      zone.lines = lines.filter((l) => !l.zone && !alternativeMarker(l) && center(l) >= zone.y0 - 1 && center(l) <= zone.y1 + 1
        && (Math.min(l.x1, zone.x1) - Math.max(l.x0, zone.x0) > 0.5 * (l.x1 - l.x0) || (l.x1 - l.x0 < 45 && l.x1 > zone.x0 - 15 && l.x0 < zone.x1 + 15 && zone.x1 - zone.x0 > 60)));
      // Desenho pequeno dentro de uma linha (seta de reação, sinal de raiz): a linha inteira vira recorte.
      // Os pedaços da linha dos dois lados do desenho (ex.: os dois membros de uma equação) voltam a ser uma linha.
      const small = !zone.images && (zone.y1 - zone.y0 < 14 || (zone.y1 - zone.y0 < 32 && zone.x1 - zone.x0 < 160));
      const row = small ? lines.filter((l) => !alternativeMarker(l) && center(l) >= zone.y0 - 2 && center(l) <= zone.y1 + 2 && l.x0 < zone.x1 + 40 && l.x1 > zone.x0 - 40) : [];
      if (row.length) {
        const [first, ...rest] = row;
        for (const other of rest) { first.items.push(...other.items); lines.splice(lines.indexOf(other), 1); }
        measure(first); first.text = joinItems(first.items); first.formula = true; zone.skip = true;
        continue;
      }
      zone.skip = (!zone.images && zone.paths <= 4 && zone.lines.length >= 2 && zone.x1 - zone.x0 > 60) // moldura em volta de texto
        || (!zone.images && zone.y1 - zone.y0 < 4) // fio ou sublinhado
        || (zone.x1 - zone.x0 < 12 && zone.y1 - zone.y0 < 12); // enfeite de fim de questão
      if (!zone.skip) for (const line of zone.lines) line.zone = zone;
    }
    // linha de fórmula colada numa figura (título ou legenda desenhados junto) faz parte dela
    for (const line of lines.filter((l) => l.formula && !l.zone && !alternativeMarker(l))) {
      const zone = zones.find((z) => !z.skip && line.y0 < z.y1 + 3 && line.y1 > z.y0 - 3 && Math.min(line.x1, z.x1) - Math.max(line.x0, z.x0) > 0);
      if (zone) { line.zone = zone; zone.lines.push(line); Object.assign(zone, { x0: Math.min(zone.x0, line.x0), x1: Math.max(zone.x1, line.x1), y0: Math.min(zone.y0, line.y0), y1: Math.max(zone.y1, line.y1) }); }
    }
    const prose = lines.filter((l) => l.size > SOURCE_SIZE && !l.zone);
    const xs0 = prose.map((l) => l.x0).sort((a, b) => a - b); const xs1 = prose.map((l) => l.x1).sort((a, b) => a - b);
    const colLeft = xs0.length ? xs0[Math.floor(xs0.length * 0.1)] : group.x0;
    const colRight = xs1.length ? xs1[Math.floor(xs1.length * 0.9)] : group.x1;
    const base = { page: pageNumber, group: group.key, colLeft, colRight };
    for (const line of lines) if (!line.zone) entries.push({ type: 'line', ...base, ...line });
    for (const zone of zones) if (!zone.skip) entries.push({ type: 'figure', ...base, ...zone, alt: zone.lines.map((l) => l.text).join(' ') });
  }
  return entries.sort((a, b) => a.group - b.group || a.y0 - b.y0);
}

// Letra de alternativa: o PDF do INEP desenha a letra duas vezes no mesmo lugar (círculo e letra).
function markersOf(line) {
  const found = [];
  for (const it of line.items) {
    if (!/^[A-E]$/.test(it.str.trim()) || found.some((m) => m.letter === it.str.trim() && Math.abs(m.x0 - it.x0) < 0.5)) continue;
    const twin = line.items.some((o) => o !== it && o.str === it.str && Math.abs(o.x0 - it.x0) < 0.5 && Math.abs(o.y1 - it.y1) < 0.5);
    if (twin) found.push({ letter: it.str.trim(), x0: it.x0, x1: it.x1, y0: it.y0, y1: it.y1, yc: (it.y0 + it.y1) / 2 });
  }
  return found;
}
const alternativeMarker = (line) => markersOf(line)[0] || null;

// Escolhe as cinco letras (a última ocorrência de cada uma) e define a área de cada alternativa:
// na horizontal, até a próxima coluna de letras (alternativas em grade); na vertical, a partir da letra.
function findAlternatives(parts) {
  const all = parts.flatMap((part, index) => (part.type === 'line' ? markersOf(part).map((m) => ({ ...m, part, index, page: part.page, group: part.group })) : []));
  const chosen = ['A', 'B', 'C', 'D', 'E'].map((letter) => all.filter((m) => m.letter === letter).at(-1));
  if (chosen.some((m) => !m)) return null;
  for (const m of chosen) {
    const others = chosen.filter((o) => o.page === m.page && o.group === m.group && o.x0 > m.x0 + 15).map((o) => o.x0);
    m.left = m.x0 - 2;
    m.right = others.length ? Math.min(...others) - 2 : Infinity;
    m.column = chosen.filter((o) => o.page === m.page && o.group === m.group && Math.abs(o.x0 - m.x0) < 15).sort((a, b) => a.yc - b.yc);
  }
  return chosen;
}

// A qual alternativa pertence uma parte (linha ou figura) da questão; null = enunciado.
function ownerOf(part, alts) {
  const xc = (part.x0 + part.x1) / 2;
  const candidates = alts.filter((m) => m.page === part.page && m.group === part.group && xc >= m.left && xc < m.right);
  if (!candidates.length) return null;
  if (part.type === 'figure' || part.formula) {
    const hit = candidates.find((m) => m.yc >= part.y0 - 2 && m.yc <= part.y1 + 2);
    if (hit) return hit;
  }
  return candidates.filter((m) => m.y0 - 3 <= center(part)).sort((a, b) => b.yc - a.yc)[0] || null;
}

function paragraphs(parts, figure) {
  const blocks = [];
  let previous = null;
  for (const part of parts) {
    if (part.type === 'figure' || part.formula) {
      const last = blocks.at(-1);
      // linhas de fórmula seguidas viram um recorte só
      if (part.formula && last?.type === 'figure' && last.box && previous?.formula && previous.page === part.page && previous.group === part.group) {
        last.box.y1 = part.y1; last.alt = `${last.alt} ${part.text}`.trim();
      } else blocks.push({ type: 'figure', box: { ...part }, alt: part.alt ?? part.text ?? '' });
      previous = part;
      continue;
    }
    const kind = part.size <= SOURCE_SIZE ? 'source' : 'text';
    const current = blocks.at(-1);
    const continuing = previous && !previous.formula && previous.type === 'line' && current?.type === kind;
    const sameColumn = continuing && previous.page === part.page && previous.group === part.group && part.y0 - previous.y1 < part.size * 0.9;
    const nextColumn = continuing && kind === 'text' && (previous.page !== part.page || previous.group !== part.group);
    if (sameColumn || nextColumn) {
      // Mesmo parágrafo: junta com espaço quando a linha anterior encosta na margem (texto justificado) ou
      // quando a seguinte começa com minúscula; versos (linhas recuadas e alinhadas) mantêm a quebra.
      const verse = part.x0 > part.colLeft + 3 && Math.abs(part.x0 - previous.x0) < 1.5;
      const justified = Math.abs(previous.colRight - previous.x1) <= 2.5;
      const wraps = /^[a-zà-ú(“"]/.test(part.text) && previous.x1 > previous.colRight - 25;
      const soft = /^\[/.test(part.text) || (!verse && (justified || wraps));
      current.text += soft ? (/-$/.test(current.text) && /^[a-zà-ú]/.test(part.text) ? '' : ' ') + part.text : `\n${part.text}`;
    } else blocks.push({ type: kind, text: part.text });
    previous = part;
  }
  return blocks.map((b) => (b.type === 'figure' ? { type: 'figure', src: figure(b.box), alt: b.alt.replace(/\s+/g, ' ').trim() } : { ...b, text: b.text.trim() }));
}

export async function extractProva(file, { year, day, booklet, color }, outDir) {
  const doc = await openPdf(new Uint8Array(fs.readFileSync(file)));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'enem-pv-'));
  const id = `${year}-${day}-${booklet}`;
  const figureDir = path.join(outDir, 'figuras', id);
  fs.rmSync(figureDir, { recursive: true, force: true });
  fs.mkdirSync(figureDir, { recursive: true });
  const questions = [];
  let current = null;
  let language = null;
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await readPage(doc, p);
    if (p === 1 || SKIP_PAGE.test(page.items.map((i) => i.str).join(' '))) { current = null; continue; }
    for (const entry of layoutPage(page, p)) {
      if (entry.type === 'line' && SECTION.test(entry.text)) {
        if (/opção espanhol/i.test(entry.text)) language = 'espanhol';
        else if (/opção inglês/i.test(entry.text)) language = 'ingles';
        continue;
      }
      const heading = entry.type === 'line' && entry.text.match(HEADING);
      if (heading) {
        const number = Number(heading[1]);
        current = { number, language: day === 1 && number <= 5 ? language : null, page: p, parts: [] };
        questions.push(current);
      } else if (current) current.parts.push(entry);
    }
  }
  const rendered = new Map();
  const pagePng = (p) => {
    if (!rendered.has(p)) {
      const prefix = path.join(tmp, `p${p}`);
      execFileSync('pdftoppm', ['-f', String(p), '-l', String(p), '-r', String(RENDER_DPI), '-png', '-singlefile', file, prefix]);
      rendered.set(p, `${prefix}.png`);
    }
    return rendered.get(p);
  };
  let figures = 0;
  const regions = new Map(); // região de cada recorte na página: [página, x0, y0, x1, y1], para conferência
  const crop = (box, name) => {
    // linhas de fórmula: margem vertical mínima, para não pegar um pedaço das linhas vizinhas
    const scale = RENDER_DPI / 72; const pad = 2.5; const padY = box.type === 'line' ? 0.8 : pad;
    const x = Math.max(0, Math.floor((box.x0 - pad) * scale)); const y = Math.max(0, Math.floor((box.y0 - padY) * scale));
    const w = Math.ceil((box.x1 - box.x0 + pad * 2) * scale); const h = Math.ceil((box.y1 - box.y0 + padY * 2) * scale);
    const png = path.join(tmp, name.replace('.webp', '.png'));
    execFileSync('convert', [pagePng(box.page), '-crop', `${w}x${h}+${x}+${y}`, '+repage', png]);
    execFileSync('cwebp', ['-quiet', '-q', '80', '-m', '6', png, '-o', path.join(figureDir, name)]);
    figures++;
    regions.set(`${id}/${name}`, [box.page, ...[box.x0, box.y0, box.x1, box.y1].map((v) => Math.round(v))]);
    return `${id}/${name}`;
  };
  const out = [];
  for (const q of questions) {
    const key = `${String(q.number).padStart(3, '0')}${q.language ? `-${q.language}` : ''}`;
    const alts = findAlternatives(q.parts);
    const owners = new Map(q.parts.map((part) => [part, alts ? ownerOf(part, alts) : null]));
    if (alts) { // conteúdo depois da última letra, em outra coluna ou página, continua a alternativa E
      const last = Math.max(...alts.map((m) => m.index));
      for (const [k, part] of q.parts.entries()) if (k > last && !owners.get(part) && !alts.some((m) => m.page === part.page && m.group === part.group)) owners.set(part, alts[4]);
    }
    const statementParts = q.parts.filter((part) => !owners.get(part));
    if (process.env.ENEM_DEBUG === String(q.number)) for (const part of q.parts) console.error(part.type, part.y0.toFixed(1), part.y1.toFixed(1), part.x0.toFixed(1), part.x1.toFixed(1), '->', owners.get(part)?.letter ?? 'enunciado', (part.text ?? part.alt ?? '').slice(0, 30));
    let n = 0;
    const blocks = paragraphs(statementParts, (box) => crop(box, `q${key}-${++n}.webp`)).map((b) => (b.src ? { ...b, region: regions.get(b.src) } : b));
    const alternatives = (alts || []).map((a) => {
      const parts = q.parts.filter((part) => owners.get(part) === a);
      const lines = parts.filter((p) => p.type === 'line' && p.size > SOURCE_SIZE);
      let text = lines.map((l) => joinItems(l.items.filter((it) => !(it.str.trim() === a.letter && Math.abs(it.x0 - a.x0) < 0.5)))).join(' ').replace(/\s+/g, ' ').trim();
      const visual = parts.some((p) => p.type === 'figure' || p.formula);
      if (!visual) return { letter: a.letter, text };
      // em alternativas que são figuras, números soltos dos eixos não servem como descrição
      if (!/[A-Za-zÀ-ú]{2}/.test(text)) text = '';
      const box = { page: a.page, x0: a.x1 + 2, x1: Math.min(Math.max(...parts.map((p) => p.x1)), a.right), y0: Math.min(...parts.map((p) => p.y0)), y1: Math.max(...parts.map((p) => p.y1)) };
      const figure = crop(box, `q${key}-alt-${a.letter}.webp`);
      return { letter: a.letter, text, figure, region: regions.get(figure) };
    });
    out.push({
      number: q.number, language: q.language, area: areaOf(day, q.number), page: q.page, blocks, alternatives,
      ...(alts ? {} : { needsReview: 'alternativas não reconhecidas' }),
    });
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  const exam = { id, year, day, booklet, color, source: `https://download.inep.gov.br/enem/provas_e_gabaritos/${path.basename(file)}`, questions: out };
  fs.mkdirSync(path.join(outDir, 'provas'), { recursive: true });
  fs.writeFileSync(path.join(outDir, 'provas', `${id}.json`), JSON.stringify(exam, null, 1) + '\n');
  return { id, questions: out.length, figures, review: out.filter((q) => q.needsReview).map((q) => q.number) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [file, year, day, booklet, color, outDir] = process.argv.slice(2);
  if (!outDir) { console.error('Uso: extract-prova.mjs <prova.pdf> <ano> <dia> <caderno> <cor> <pasta>'); process.exit(2); }
  console.log(JSON.stringify(await extractProva(file, { year: Number(year), day: Number(day), booklet: Number(booklet), color: color.toUpperCase() }, outDir)));
}
