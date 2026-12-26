// Gera os ícones do Atlas (computador, Android e telas) a partir dos desenhos em build/icones/*.svg.
// Uso (só quando um desenho muda; os arquivos gerados ficam no repositório):
//   npm i --no-save playwright-core && CHROME=/usr/bin/google-chrome node scripts/icones.mjs
// Cada desenho tem três camadas: "fundo" (até a borda), "frente" (o objeto) e "mono" (só a silhueta, para o
// ícone temático do Android). O recorte arredondado e o brilho da borda são feitos aqui, iguais em todos.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { APP_ICONS, DEFAULT_ICON } from '../shared/app-icons.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...parts) => path.join(root, ...parts);
const write = (file, data) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); };

// Quadrado de cantos contínuos (superelipse), como os ícones do iPhone e do Mac.
const shape = (() => {
  const points = Array.from({ length: 120 }, (_, i) => {
    const angle = (i / 120) * Math.PI * 2;
    const axis = (value) => 512 + Math.sign(value) * Math.abs(value) ** (2 / 5) * 512;
    return `${axis(Math.cos(angle)).toFixed(1)} ${axis(Math.sin(angle)).toFixed(1)}`;
  });
  return `M${points.join('L')}Z`;
})();
const source = (id) => fs.readFileSync(at('build', 'icones', `${id}.svg`), 'utf8');
const inner = (svg) => svg.slice(svg.indexOf('>', svg.indexOf('<svg')) + 1, svg.lastIndexOf('</svg>')).trim();
const only = (svg, layer) => svg
  .replace(/<g id="(fundo|frente|mono)"( display="none")?/g, (_, name) => `<g id="${name}"${name === layer ? '' : ' display="none"'}`);
const framed = (svg, viewBox) => svg.replace(/viewBox="[^"]+"/, `viewBox="${viewBox}"`);
// O ícone pronto: recorte, fio escuro bem leve (para o fundo branco aparecer) e borda iluminada em cima e embaixo.
const finished = (id, viewBox = '0 0 1024 1024') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">
  <defs>
    <clipPath id="forma"><path d="${shape}"/></clipPath>
    <linearGradient id="luz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".85"/><stop offset=".3" stop-color="#ffffff" stop-opacity=".12"/><stop offset=".75" stop-color="#ffffff" stop-opacity=".08"/><stop offset="1" stop-color="#ffffff" stop-opacity=".55"/></linearGradient>
  </defs>
  <g clip-path="url(#forma)">
  ${inner(source(id)).replace(/<g id="mono"[\s\S]*?<\/g>\s*$/, '').trim()}
  <path d="${shape}" fill="none" stroke="#16204a" stroke-opacity=".16" stroke-width="6"/>
  <path d="${shape}" fill="none" stroke="url(#luz)" stroke-width="22"/>
  </g>
</svg>
`;

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
const page = await browser.newPage();
async function render(svg, size, type = 'png') {
  const url = await page.evaluate(async ({ svg, size, type }) => {
    const image = new globalThis.Image(size, size);
    image.src = `data:image/svg+xml;base64,${globalThis.btoa(unescape(encodeURIComponent(svg.replace('<svg ', `<svg width="${size}" height="${size}" `))))}`;
    await image.decode();
    const canvas = globalThis.document.createElement('canvas'); canvas.width = canvas.height = size;
    const context = canvas.getContext('2d'); context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, size, size);
    return canvas.toDataURL(`image/${type}`, type === 'webp' ? 0.92 : undefined);
  }, { svg, size, type });
  return Buffer.from(url.split(',')[1], 'base64');
}

const adaptive = (id) => `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_${id}_fundo" />
    <foreground android:drawable="@mipmap/ic_${id}_frente" />
    <monochrome android:drawable="@mipmap/ic_${id}_mono" />
</adaptive-icon>
`;
const res = (...parts) => at('android', 'app', 'src', 'main', 'res', ...parts);
for (const { id } of APP_ICONS) {
  // Nas páginas vai a imagem pronta: o desenho tem sombras e desfoques, pesados demais para o WebView de um celular simples.
  write(at('public', 'icones', `${id}.png`), await render(finished(id), 192));
  write(at('build', 'app-icons', `${id}.png`), await render(finished(id, '-56 -56 1136 1136'), 256));
  // Android: 108 dp de desenho, dos quais o aparelho mostra 72 no meio; por isso a folga em volta.
  write(res('mipmap-xxxhdpi', `ic_${id}_fundo.webp`), await render(framed(only(source(id), 'fundo'), '-256 -256 1536 1536'), 432, 'webp'));
  write(res('mipmap-xxxhdpi', `ic_${id}_frente.webp`), await render(framed(only(source(id), 'frente'), '-256 -256 1536 1536'), 432, 'webp'));
  write(res('mipmap-xxxhdpi', `ic_${id}_mono.webp`), await render(framed(only(source(id), 'mono'), '-352 -352 1728 1728'), 432, 'webp'));
  write(res('mipmap-anydpi-v26', `ic_${id}.xml`), adaptive(id));
}
write(res('mipmap-anydpi-v26', 'ic_launcher.xml'), adaptive(DEFAULT_ICON));
write(res('mipmap-anydpi-v26', 'ic_launcher_round.xml'), adaptive(DEFAULT_ICON));
write(at('build', 'icon.svg'), finished(DEFAULT_ICON, '-73 -73 1170 1170'));
write(at('build', 'icon.png'), await render(finished(DEFAULT_ICON, '-73 -73 1170 1170'), 1024));
for (const size of [16, 32, 48, 64, 128, 256, 512]) write(at('build', 'icons', `${size}x${size}.png`), await render(finished(DEFAULT_ICON, size < 48 ? '0 0 1024 1024' : '-56 -56 1136 1136'), size));
await browser.close();
console.log(`${APP_ICONS.length} ícones gerados.`);
