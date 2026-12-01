#!/usr/bin/env node
// Lê os gabaritos oficiais do ENEM (PDFs do INEP, um por caderno) e gera lib/enem-data/gabaritos.json.
//
//   node scripts/enem/build-gabaritos.mjs <pasta com os PDFs> [arquivo de saída]
//
// Os PDFs têm o nome oficial do INEP, ex.: 2023_GB_impresso_D1_CD1.pdf, baixados de
// https://download.inep.gov.br/enem/provas_e_gabaritos/. Cada gabarito é conferido (quantidade de questões,
// letras válidas) antes de ser gravado; um arquivo com problema interrompe a geração.
import fs from 'node:fs';
import path from 'node:path';
import { openPdf, readPage } from './pdf-layout.mjs';
import { parseAnswerKey, validateAnswerKey } from '../../shared/enem-import.js';

// Formato compacto: uma letra por questão, "*" para anulada; nas questões 1–5 do 1º dia, inglês e espanhol.
export function compactKey(key) {
  const letter = (row) => (row.annulled ? '*' : row.answer);
  const rows = key.answers;
  if (key.day === 1) {
    return {
      ingles: rows.filter((r) => r.language === 'ingles').map(letter).join(''),
      espanhol: rows.filter((r) => r.language === 'espanhol').map(letter).join(''),
      from: 6, answers: rows.filter((r) => !r.language).map(letter).join(''),
    };
  }
  return { from: 91, answers: rows.map(letter).join('') };
}

export async function readAnswerKeyPdf(file) {
  const doc = await openPdf(new Uint8Array(fs.readFileSync(file)));
  const items = [];
  for (let p = 1; p <= doc.numPages; p++) items.push(...(await readPage(doc, p)).items);
  const key = parseAnswerKey(items);
  validateAnswerKey(key);
  return key;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, out = 'lib/enem-data/gabaritos.json'] = process.argv.slice(2);
  if (!dir) { console.error('Uso: build-gabaritos.mjs <pasta com os PDFs> [saída]'); process.exit(2); }
  const keys = [];
  for (const name of fs.readdirSync(dir).filter((f) => /_GB_.*\.pdf$/i.test(f)).sort()) {
    const key = await readAnswerKeyPdf(path.join(dir, name));
    const expected = name.match(/^(\d{4})_GB_impresso_D(\d)_CD(\d+)\.pdf$/i);
    if (expected && (key.year !== Number(expected[1]) || key.day !== Number(expected[2]) || key.booklet !== Number(expected[3]))) {
      throw new Error(`${name}: o conteúdo (${key.year}, dia ${key.day}, caderno ${key.booklet}) não confere com o nome do arquivo.`);
    }
    keys.push({ id: `${key.year}-${key.day}-${key.booklet}`, year: key.year, day: key.day, booklet: key.booklet, color: key.color,
      source: `https://download.inep.gov.br/enem/provas_e_gabaritos/${name}`, ...compactKey(key) });
  }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ fonte: 'INEP/MEC — gabaritos oficiais do ENEM (aplicação regular, impresso)', gabaritos: keys }, null, 1) + '\n');
  console.log(`${keys.length} gabaritos gravados em ${out}`);
}
