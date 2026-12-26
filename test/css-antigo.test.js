import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Celulares sem atualização usam um navegador interno antigo (Chrome 111 a 113). Nele, color-mix com var() dentro de
// box-shadow ou do atalho border sai na cor do texto: os cartões ganham um contorno preto. Numa variável, funciona.
const folder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src/styles');

test('sombras e bordas não misturam cores direto na regra', () => {
  for (const file of fs.readdirSync(folder).filter((name) => name.endsWith('.css'))) {
    const css = fs.readFileSync(path.join(folder, file), 'utf8');
    const found = css.match(/(?<![a-z-])(box-shadow|border(-(top|right|bottom|left))?): [^;}]*color-mix\([^;}]*var\(/g);
    assert.equal(found, null, `${file}: ponha a mistura numa variável (--edge)`);
  }
});
