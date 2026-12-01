#!/usr/bin/env node
// Extrai o tema oficial da redação de cada ano do caderno do 1º dia (PDF do INEP) e gera lib/enem-data/redacao.json.
//
//   node scripts/enem/build-redacao.mjs <pasta com os PDFs> [arquivo de saída]
//
// Usa os arquivos AAAA_PV_impresso_D1_CD1.pdf. Quando o PDF não tem texto legível (fontes sem tabela de
// caracteres, como em 2021), a página da proposta é lida por OCR com o tesseract (pacote tesseract-ocr-por).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const THEME = /sobre o tema\s*[“"](.+?)[”"]/;
const flat = (text) => text.replace(/\s+/g, ' ');

function proposalPage(file) {
  const pages = execFileSync('pdftotext', [file, '-'], { encoding: 'utf8' }).split('\f');
  return pages.findIndex((p) => /PROPOSTA DE REDAÇÃO/.test(p)) + 1;
}

export function readTheme(file) {
  const page = proposalPage(file);
  if (page < 1) throw new Error(`${path.basename(file)}: página da proposta de redação não encontrada.`);
  const text = flat(execFileSync('pdftotext', ['-f', String(page), '-l', String(page), file, '-'], { encoding: 'utf8' }));
  let theme = text.match(THEME)?.[1];
  let method = 'texto do PDF';
  if (!theme) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'enem-red-'));
    execFileSync('pdftoppm', ['-f', String(page), '-l', String(page), '-r', '200', '-png', '-singlefile', file, path.join(tmp, 'p')]);
    theme = flat(execFileSync('tesseract', [path.join(tmp, 'p.png'), '-', '-l', 'por'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })).match(THEME)?.[1];
    fs.rmSync(tmp, { recursive: true, force: true });
    method = 'OCR da página oficial';
  }
  if (!theme) throw new Error(`${path.basename(file)}: tema não encontrado.`);
  return { theme: theme.trim(), page, method };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, out = 'lib/enem-data/redacao.json'] = process.argv.slice(2);
  if (!dir) { console.error('Uso: build-redacao.mjs <pasta com os PDFs> [saída]'); process.exit(2); }
  const temas = [];
  for (const name of fs.readdirSync(dir).filter((f) => /^\d{4}_PV_impresso_D1_CD1\.pdf$/i.test(f)).sort()) {
    const { theme, page, method } = readTheme(path.join(dir, name));
    temas.push({ year: Number(name.slice(0, 4)), theme, page, method, source: `https://download.inep.gov.br/enem/provas_e_gabaritos/${name}` });
  }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ fonte: 'INEP/MEC — proposta de redação do caderno do 1º dia (aplicação regular, impresso)', temas }, null, 1) + '\n');
  console.log(temas.map((t) => `${t.year}: ${t.theme} (${t.method})`).join('\n'));
}
