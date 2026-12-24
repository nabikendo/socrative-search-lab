// Capturas de tela das telas do Atlas, para conferir o visual sem abrir o aplicativo.
// Uso (precisa de "npm run build" antes e do Chrome instalado):
//   npm i --no-save playwright-core && CHROME=/usr/bin/google-chrome node scripts/capturas.mjs capturas
// Roda o servidor num banco temporário, liga o modo de teste (dados fictícios) e salva PNGs na pasta indicada.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { answerSheetSvg } from '../shared/answer-sheet.js';
import { bubbleCenter } from '../shared/omr.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(process.argv[2] || 'capturas');
const port = Number(process.env.CAPTURAS_PORT || 8099);
const base = `http://localhost:${port}`;
fs.mkdirSync(out, { recursive: true });

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-capturas-'));
const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(root, 'server.mjs')], {
  cwd: root,
  env: { ...process.env, PORT: String(port), ATLAS_DATA_DIR: dataDir, ATLAS_PIN: '246810', ATLAS_HTTPS_PORT: String(port + 400), ATLAS_EXPORT_DIR: path.join(dataDir, 'copias') },
  stdio: ['ignore', 'inherit', 'inherit'],
});

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${base}/api/health`)).ok) return; } catch { /* ainda subindo */ }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('O servidor não respondeu.');
}

const VIEWPORTS = {
  celular: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  computador: { viewport: { width: 1280, height: 820 }, deviceScaleFactor: 1 },
};
const TABS = ['inicio', 'turma', 'prova', 'banco', 'enem', 'descritores', 'resultados', 'ajuda', 'configuracoes'];

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
// JPEG (padrão) deixa as imagens pequenas; CAPTURAS_FORMATO=png para imagens sem perda.
const format = process.env.CAPTURAS_FORMATO === 'png' ? 'png' : 'jpeg';
const shot = (page, name, full = true) => page.screenshot({ path: path.join(out, `${name}.${format === 'png' ? 'png' : 'jpg'}`), fullPage: full, animations: 'disabled', type: format, ...(format === 'jpeg' ? { quality: 62 } : {}) });
const settle = (page) => page.waitForTimeout(700);

try {
  await waitForServer();

  // Professor: entra sozinho (este computador), marca as boas-vindas como vistas e liga o modo de teste.
  const setup = await browser.newContext();
  const admin = await setup.newPage();
  await admin.goto(`${base}/professor`);
  await admin.waitForSelector('#app:not([hidden])');
  await admin.evaluate(async () => {
    const send = (url, method, body) => fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    await send('/api/teacher-settings', 'PUT', { welcomeSeen: true });
    await send('/api/test-mode', 'POST', { action: 'enable' });
  });
  const { exams } = await admin.evaluate(() => fetch('/api/exams').then((r) => r.json()));
  const base0 = exams.find((exam) => exam.status === 'draft') || exams[0];
  // Prova de exemplo com fórmulas, tabela e gráfico: mostra o texto rico na tela do aluno e no editor.
  const sample = await admin.evaluate(async (classId) => {
    const questions = [
      { id: 'q1', type: 'choice', text: 'Qual é a massa molar do $\\ce{H2SO4}$? Use $H = 1$, $S = 32$ e $O = 16$ (em $g\\,mol^{-1}$).', options: ['$49$', '$98$', '$96$', '$100$'], correct: '$98$', weight: 1 },
      { id: 'q2', type: 'choice', text: 'As raízes de $x^2 - 5x + 6 = 0$ são:\n$$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$', options: ['$2$ e $3$', '$-2$ e $-3$', '$1$ e $6$', '$-1$ e $-6$'], correct: '$2$ e $3$', weight: 1 },
      { id: 'q4', type: 'choice', text: 'Observe a tabela e o gráfico:\n| Substância | Fusão (°C) | Ebulição (°C) |\n| Água | 0 | 100 |\n| Etanol | -114 | 78 |\n[gráfico de barras: Ebulição (°C)]\nÁgua: 100\nEtanol: 78\nAcetona: 56\n[/gráfico]\nQual tem a menor temperatura de ebulição?', options: ['Água', 'Etanol', 'Acetona', 'Todas iguais'], correct: 'Acetona', weight: 1 },
      { id: 'q5', type: 'choice', text: '[gráfico de pizza: Composição do ar]\nNitrogênio: 78\nOxigênio: 21\nOutros: 1\n[/gráfico]\n[gráfico de linhas: Temperatura (°C)]\n0 min: 20\n2 min: 45\n4 min: 80\n6 min: 100\n8 min: 100\n[/gráfico]\nO gás mais abundante é:', options: ['Oxigênio', 'Nitrogênio', 'Argônio', 'Gás carbônico'], correct: 'Nitrogênio', weight: 1 },
      { id: 'q3', type: 'text', text: 'Balanceie a reação $\\ce{H2 + O2 -> H2O}$ e explique. Um kit custa R$ 12,50.', weight: 2 },
    ];
    const response = await fetch('/api/exams', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: '[TESTE] Fórmulas e química', classId, questions }) });
    return (await response.json()).exam;
  }, base0.classId);
  const draft = sample?.id ? sample : base0;
  const { code } = await admin.evaluate((id) => fetch(`/api/exams/${id}/open`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then((r) => r.json()), draft.id);
  const roster = draft.classId
    ? (await admin.evaluate((id) => fetch(`/api/classes/${id}/roster`).then((r) => r.json()), draft.classId)).roster
    : (await admin.evaluate(() => fetch('/api/roster').then((r) => r.json()))).roster;
  const numbers = roster.map((student) => student.number);
  if (!numbers.length) throw new Error('A turma de teste não tem alunos.');
  let nextStudent = 1; // o 1º aluno da turma de teste tem adaptação: as capturas gerais usam os outros
  const cookies = await setup.cookies();
  await setup.close();

  for (const [device, options] of Object.entries(VIEWPORTS)) {
    for (const scheme of ['light', 'dark']) {
      const context = await browser.newContext({ ...options, colorScheme: scheme, locale: 'pt-BR', timezoneId: 'America/Fortaleza' });
      await context.addCookies(cookies);
      const page = await context.newPage();
      await page.goto(`${base}/professor#inicio`);
      await page.waitForSelector('#app:not([hidden])');
      await settle(page);
      const tabs = scheme === 'light' ? TABS : ['inicio', 'prova', 'resultados', 'configuracoes'];
      for (const tab of tabs) {
        await page.evaluate((name) => globalThis.dispatchEvent(new CustomEvent('atlas:goto', { detail: name })), tab);
        await settle(page);
        await shot(page, `${device}-${scheme}-professor-${tab}`, device === 'computador');
        if (device === 'celular' && scheme === 'light') await shot(page, `${device}-${scheme}-professor-${tab}-inteira`);
      }
      // menu "Mais" do celular, quando existir
      if (device === 'celular' && await page.locator('#more-open').isVisible().catch(() => false)) {
        await page.locator('#more-open').click();
        await settle(page);
        await shot(page, `${device}-${scheme}-professor-mais`, false);
      }
      await page.goto(`${base}/projetor?exam=${encodeURIComponent(draft.id)}`);
      await settle(page);
      await shot(page, `${device}-${scheme}-projetor`, false);
      await page.goto(`${base}/teste`);
      await settle(page);
      await shot(page, `${device}-${scheme}-teste`, false);

      // Aluno: entra na prova aberta com o primeiro número que existir na lista.
      const student = await browser.newContext({ ...options, colorScheme: scheme, locale: 'pt-BR' });
      const exam = await student.newPage();
      await exam.goto(`${base}/prova`);
      await exam.waitForSelector('#join:not([hidden])');
      await exam.waitForSelector('#join-button:not([disabled])');
      await settle(exam);
      await shot(exam, `${device}-${scheme}-aluno-entrada`, false);
      await exam.fill('#code', code);
      await exam.fill('#number', String(numbers[nextStudent++ % numbers.length]));
      await exam.click('#join-button');
      await exam.waitForSelector('#confirm:not([hidden])');
      await shot(exam, `${device}-${scheme}-aluno-confirmar`, false);
      await exam.click('#confirm-yes');
      await exam.waitForSelector('#exam:not([hidden])');
      await settle(exam);
      await shot(exam, `${device}-${scheme}-aluno-prova`, false);
      await exam.locator('#q-card input[type=radio]').first().check({ force: true }).catch(() => {});
      await settle(exam);
      await shot(exam, `${device}-${scheme}-aluno-prova-respondida`, device === 'celular');
      for (const step of [2, 3, 4]) {
        if (!(await exam.locator('#q-card .q-nav .btn:not(.secondary):not(.quiet)').count())) break;
        await exam.locator('#q-card .q-nav .btn:not(.secondary):not(.quiet)').first().click();
        await settle(exam);
        await shot(exam, `${device}-${scheme}-aluno-questao-${step + 1}`, device === 'celular');
      }
      // Cartão com QR por aluno: o link já traz código e número e para em "Você é …?"
      const cardPage = await student.newPage();
      await cardPage.goto(`${base}/prova#c=${code}&n=${encodeURIComponent(numbers[nextStudent++ % numbers.length])}`);
      await cardPage.waitForSelector('#confirm:not([hidden])', { timeout: 10000 }).catch(() => {});
      await settle(cardPage);
      await shot(cardPage, `${device}-${scheme}-aluno-cartao-qr`, false);
      await student.close();
      await context.close();
    }
  }
  // Prova de recuperação: abre a prova encerrada do modo de teste, confere a lista e cria o rascunho.
  for (const [device, options] of Object.entries(VIEWPORTS)) {
    const context = await browser.newContext({ ...options, colorScheme: device === 'celular' ? 'dark' : 'light', locale: 'pt-BR', timezoneId: 'America/Fortaleza' });
    await context.addCookies(cookies);
    const page = await context.newPage();
    await page.goto(`${base}/professor#inicio`);
    await page.waitForSelector('#app:not([hidden])');
    await page.evaluate((id) => {
      globalThis.sessionStorage.setItem('atlas.resultsExam', id);
      globalThis.dispatchEvent(new CustomEvent('atlas:goto', { detail: 'resultados' }));
    }, exams.find((exam) => exam.status === 'closed').id);
    const card = page.locator('details.recovery');
    await card.locator('summary').click();
    await settle(page);
    await card.locator('input[type=checkbox]:not(:checked)').first().check();
    await page.waitForTimeout(4500); // a tela se atualiza a cada 4 s: a escolha precisa continuar lá
    await card.scrollIntoViewIfNeeded();
    await shot(page, `${device}-recuperacao-escolha`, device === 'computador');
    const label = await card.locator('button').textContent();
    await card.locator('button').click();
    await page.waitForFunction(() => globalThis.document.querySelector('#tab-prova input[placeholder^="Ex.: Ligações"]')?.value.startsWith('Recuperação'), null, { timeout: 10000 });
    await settle(page);
    await shot(page, `${device}-recuperacao-rascunho`, device === 'computador');
    console.log(`Prova de recuperação (${device}): ${label}`);
    await context.close();
  }
  // Correção pela câmera: a folha impressa e uma "foto" dela (torta, com marcas) lida no painel de verdade.
  {
    const sheetStudent = roster.at(-1);
    const svg = answerSheetSvg({ title: draft.title, className: 'Turma de teste', student: sheetStudent, questions: draft.questions });
    const marks = draft.questions.map((q, i) => (q.type === 'choice' ? bubbleCenter(i, [1, 0, 2, 1][i % 4]) : null)).filter(Boolean);
    const paper = await browser.newPage({ viewport: { width: 794, height: 1123 } });
    await paper.setContent(`<body style="margin:0;background:#fff">${svg.replace('width="210mm" height="297mm"', 'width="794" height="1123"')}</body>`);
    await shot(paper, 'folha-de-respostas', false);
    const photo = await paper.evaluate(async ({ svg, marks }) => {
      const image = new globalThis.Image();
      image.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      await image.decode();
      const canvas = globalThis.document.createElement('canvas'); canvas.width = 1200; canvas.height = 1600;
      const c = canvas.getContext('2d');
      c.fillStyle = '#6b6258'; c.fillRect(0, 0, 1200, 1600); // mesa
      c.translate(600, 800); c.rotate(-0.06); c.translate(-525, -742);
      const s = 5; // 5 px por mm
      c.drawImage(image, 0, 0, 210 * s, 297 * s);
      c.fillStyle = '#1d1d24';
      for (const m of marks) { c.beginPath(); c.arc(m.x * s, m.y * s, m.r * s * 0.9, 0, Math.PI * 2); c.fill(); }
      c.setTransform(1, 0, 0, 1, 0, 0);
      const light = c.createLinearGradient(0, 0, 1200, 0); light.addColorStop(0, 'rgba(0,0,0,.28)'); light.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = light; c.fillRect(0, 0, 1200, 1600); // sombra de um lado, como foto de celular
      return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
    }, { svg, marks });
    fs.writeFileSync(path.join(out, 'folha-foto.jpg'), Buffer.from(photo, 'base64'));
    await paper.close();
    for (const [device, options] of Object.entries(VIEWPORTS)) {
      const context = await browser.newContext({ ...options, colorScheme: 'light', locale: 'pt-BR', timezoneId: 'America/Fortaleza' });
      await context.addCookies(cookies);
      const page = await context.newPage();
      await page.goto(`${base}/professor#inicio`);
      await page.waitForSelector('#app:not([hidden])');
      await page.evaluate(() => globalThis.dispatchEvent(new CustomEvent('atlas:goto', { detail: 'resultados' })));
      await settle(page);
      await page.getByRole('button', { name: 'Corrigir folhas pela câmera' }).first().click();
      await page.waitForSelector('dialog.paper-dialog[open]');
      await page.setInputFiles('dialog.paper-dialog input[type=file]', { name: 'folha.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(photo, 'base64') });
      await page.waitForSelector('dialog.paper-dialog .paper-card :is(select, .notice)', { timeout: 20000 });
      await settle(page);
      await shot(page, `${device}-light-correcao-camera-lida`, false);
      const read = await page.$$eval('dialog.paper-dialog .paper-card select', (selects) => selects.map((select) => select.selectedOptions[0]?.textContent));
      console.log(`Correção pela câmera (${device}): ${read.join(' ') || 'folha não lida'}`);
      if (device === 'celular') {
        await page.getByRole('button', { name: 'Salvar' }).click();
        await page.waitForSelector('dialog.paper-dialog .notice.ok', { timeout: 10000 });
        await shot(page, `${device}-light-correcao-camera-salva`, false);
        await page.getByRole('button', { name: 'Fechar' }).click();
        await settle(page);
        await shot(page, `${device}-light-resultados-com-papel`, false);
      }
      await context.close();
    }
  }
  // Notas na planilha: a janela de ligação de verdade e a prévia com uma planilha fictícia.
  for (const [device, options] of Object.entries(VIEWPORTS)) {
    const context = await browser.newContext({ ...options, colorScheme: 'light', locale: 'pt-BR' });
    await context.addCookies(cookies);
    const page = await context.newPage();
    const open = async () => {
      await page.goto(`${base}/professor#inicio`);
      await page.waitForSelector('#app:not([hidden])');
      await page.evaluate(() => globalThis.dispatchEvent(new CustomEvent('atlas:goto', { detail: 'resultados' })));
      await settle(page);
      await page.getByRole('button', { name: 'Notas na planilha' }).click();
      await page.waitForSelector('dialog.sheet-dialog[open]');
      await settle(page);
    };
    await open();
    await shot(page, `${device}-light-planilha-ligar`, false);
    await page.getByRole('button', { name: 'Fechar' }).click();
    const connected = { connected: true, title: 'Planilha de teste', column: 'Prov.', scale: 3 };
    await page.route('**/api/sheet', (route) => route.fulfill({ json: connected }));
    await page.route('**/api/exams/*/sheet*', (route) => route.fulfill({ json: { ...connected, tabs: ['TESTE - 11.01', 'TESTE - 11.02'], tab: 'TESTE - 11.01',
      items: [{ number: '1', name: 'Aluno Fictício Um', before: 0, grade: 2.4, state: 'new' }, { number: '2', name: 'Aluno Fictício Dois', before: 1.5, grade: 2.1, state: 'change' }, { number: '3', name: 'Aluno Fictício Três', before: 3, grade: 3, state: 'same' }],
      skipped: [{ number: '4', name: 'Aluno Fictício Quatro', why: 'falta corrigir questão' }], absent: [{ number: '9', name: 'Aluno Fictício Nove' }] } }));
    await open();
    await shot(page, `${device}-light-planilha-previa`, false);
    await context.close();
  }
  // Prova adaptada: a janela do professor, a tela do aluno, as folhas ampliadas e o encerramento com tempo extra.
  {
    const [demoStudent, adapted, nextOnDevice] = [roster[0], roster.at(-2), roster.at(-3)]; // o 1º da turma de teste já tem adaptação
    const context = await browser.newContext({ ...VIEWPORTS.computador, colorScheme: 'light', locale: 'pt-BR', timezoneId: 'America/Fortaleza' });
    await context.addCookies(cookies);
    await context.addInitScript(() => { globalThis.print = () => {}; });
    const page = await context.newPage();
    await page.goto(`${base}/professor#inicio`);
    await page.waitForSelector('#app:not([hidden])');
    const goto = async (tab) => { await page.evaluate((name) => globalThis.dispatchEvent(new CustomEvent('atlas:goto', { detail: name })), tab); await settle(page); };
    await goto('turma');
    await page.getByLabel(`Ações de ${adapted.name}`, { exact: true }).click();
    await page.locator('details.kebab[open]').getByText('Adaptações').click();
    await page.waitForSelector('dialog.accommodation-dialog[open]');
    await page.locator('.accommodation-dialog input[type=number]').fill('20');
    await page.locator('.accommodation-dialog input[type=checkbox]').first().check();
    await settle(page);
    await shot(page, 'adaptada-professor-janela', false);
    await page.locator('.accommodation-dialog').getByRole('button', { name: 'Salvar' }).click();
    await page.waitForSelector('dialog.accommodation-dialog', { state: 'detached' });

    const enter = async (device, student) => {
      const tab = await device.newPage();
      await tab.goto(`${base}/prova#c=${code}&n=${encodeURIComponent(student.number)}`);
      await tab.waitForSelector('#confirm:not([hidden])');
      await tab.click('#confirm-yes');
      await tab.waitForSelector('#exam:not([hidden])');
      await settle(tab);
      return tab;
    };
    const fontOf = (tab) => tab.$eval('#q-text', (el) => globalThis.getComputedStyle(el).fontSize);
    const newDevice = (options) => browser.newContext({ ...options, colorScheme: 'light', locale: 'pt-BR' });
    // Mesmo celular, um aluno depois do outro: o segundo abre a prova no tamanho padrão.
    const phone = await newDevice(VIEWPORTS.celular);
    const first = await enter(phone, adapted);
    await first.getByLabel('Aumentar a letra').click();
    await shot(first, 'adaptada-celular-aluno', false);
    await first.getByLabel('Questão 4', { exact: true }).click();
    await settle(first);
    await shot(first, 'adaptada-celular-aluno-grafico', true);
    console.log(`Letra com adaptação, depois de um toque em A+: ${await fontOf(first)}`);
    await first.locator('#submit').click();
    await first.locator('#submit-confirm').click();
    await first.waitForSelector('#done:not([hidden])');
    await first.close();
    const second = await enter(phone, nextOnDevice);
    console.log(`Letra do aluno seguinte no mesmo aparelho: ${await fontOf(second)}`);
    await shot(second, 'adaptada-celular-aluno-seguinte', false);

    // Impressão: a mesma prova normal e ampliada, e a folha de respostas ampliada.
    await goto('prova');
    for (const [name, label] of [['normal', 'Imprimir prova'], ['ampliada', 'Imprimir com letra maior'], ['folha', 'Imprimir folhas de resposta']]) {
      await page.getByText('Mais ações').click();
      await page.getByRole('button', { name: label, exact: true }).click();
      await page.waitForSelector('#print-sheet', { state: 'attached' });
      await page.emulateMedia({ media: 'print' });
      await settle(page);
      const target = name === 'folha' ? page.locator('.print-answer-sheet').nth(roster.length - 2) : page.locator('.print-copy').first();
      await target.screenshot({ path: path.join(out, `adaptada-papel-${name}.jpg`), type: 'jpeg', quality: 62 });
      console.log(`Impressão ${name}: ${await page.locator('.print-copy, .print-answer-sheet').count()} cópia(s)`);
      await page.evaluate(() => globalThis.dispatchEvent(new Event('afterprint')));
      await page.emulateMedia({ media: 'screen' });
    }

    // Encerrar mantendo o tempo extra: só quem tem continua, com o cronômetro; os demais e o projetor veem "encerrada".
    const laptop = await newDevice(VIEWPORTS.computador);
    const extra = await enter(laptop, demoStudent);
    await page.getByRole('button', { name: 'Encerrar prova' }).click();
    await page.waitForSelector('dialog.ask-dialog[open]');
    await settle(page);
    await shot(page, 'adaptada-professor-encerrar', false);
    await page.getByRole('button', { name: 'Manter o tempo extra' }).click();
    await extra.waitForSelector('#hud-time:not([hidden])', { timeout: 15000 });
    await second.waitForSelector('#banner:not([hidden])', { timeout: 15000 });
    await settle(page);
    await shot(page, 'adaptada-professor-depois', false);
    await shot(extra, 'adaptada-computador-tempo-extra', false);
    await shot(second, 'adaptada-celular-colega-encerrada', false);
    console.log(`Com tempo extra: ${await extra.textContent('#hud-time')} · colega: ${await second.textContent('#banner')}`);
    await page.goto(`${base}/projetor?exam=${encodeURIComponent(draft.id)}`);
    await settle(page);
    await shot(page, 'adaptada-projetor-depois', false);
    for (const item of [phone, laptop, context]) await item.close();
  }
  console.log(`Capturas salvas em ${out}`);
  // Questões prontas: pelo painel, do Banco até a prova salva; depois, a tela do aluno com equação, tabela e gráfico.
  {
    const context = await browser.newContext({ ...VIEWPORTS.computador, locale: 'pt-BR', timezoneId: 'America/Fortaleza' });
    await context.addCookies(cookies);
    const page = await context.newPage();
    await page.goto(`${base}/professor#inicio`);
    await page.waitForSelector('#app:not([hidden])');
    const goto = async (name) => { await page.evaluate((tab) => globalThis.dispatchEvent(new CustomEvent('atlas:goto', { detail: tab })), name); await settle(page); };
    const topicos = ['Cinética química', 'Equilíbrio químico', 'Eletroquímica'];
    await goto('banco');
    await page.getByRole('button', { name: 'Questões prontas' }).click();
    await page.waitForSelector('dialog.atlas-bank-editor[open]');
    await settle(page);
    await shot(page, 'banco-prontas-escolher', false);
    await page.getByRole('button', { name: 'Adicionar ao Banco' }).click();
    await page.waitForSelector('dialog.atlas-bank-editor', { state: 'detached' });
    await settle(page);
    for (const [i, topico] of topicos.entries()) {
      await page.locator('#tab-banco .topic-chips button', { hasText: topico }).click();
      await settle(page);
      await shot(page, `banco-prontas-tema-${i + 1}`);
      await page.locator('#tab-banco .topic-chips button', { hasText: topico }).click();
    }
    // Marca duas de cada tema e leva todas juntas para uma prova nova.
    for (const topico of topicos) {
      await page.locator('#tab-banco .topic-chips button', { hasText: topico }).click();
      for (const n of [1, 2]) await page.locator('#tab-banco .atlas-bank-pick input').nth(n).check();
      await page.locator('#tab-banco .topic-chips button', { hasText: topico }).click();
    }
    await settle(page);
    await shot(page, 'banco-prontas-selecionadas', false);
    await page.locator('#bank-selection').getByRole('button', { name: 'Adicionar à prova' }).click();
    await settle(page);
    const inEditor = await page.locator('#tab-prova textarea').count();
    console.log(`Questões prontas no editor da prova: ${inEditor} campos de texto`);
    await shot(page, 'banco-prontas-na-prova');

    // Prova só com as questões prontas que têm tabela ou gráfico, vista pelo aluno no celular.
    const { questions: bank } = await page.evaluate(() => fetch('/api/question-bank').then((r) => r.json()));
    const visual = bank.filter((q) => /^qui2-/.test(q.id) && /\[gráfico|^\|/m.test(q.text));
    const opened = await page.evaluate(async ({ classId, questions }) => {
      const post = (url, body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
      const { exam } = await post('/api/exams', { title: '[TESTE] Química 2ª série', classId, questions });
      return post(`/api/exams/${exam.id}/open`, {});
    }, { classId: draft.classId, questions: visual });
    const student = await browser.newContext({ ...VIEWPORTS.celular, locale: 'pt-BR' });
    const exam = await student.newPage();
    await exam.goto(`${base}/prova#c=${opened.code}&n=${encodeURIComponent(numbers[0])}`);
    await exam.waitForSelector('#confirm:not([hidden])');
    await exam.click('#confirm-yes');
    await exam.waitForSelector('#exam:not([hidden])');
    for (let i = 0; i < visual.length; i++) {
      await settle(exam);
      await shot(exam, `aluno-quimica-${visual[i].id}`);
      if (i < visual.length - 1) await exam.locator('#q-card .q-nav .btn:not(.secondary):not(.quiet)').first().click();
    }
    await student.close();
    await context.close();
    const phone = await browser.newContext({ ...VIEWPORTS.celular, locale: 'pt-BR' });
    await phone.addCookies(cookies);
    const small = await phone.newPage();
    await small.goto(`${base}/professor#inicio`);
    await small.waitForSelector('#app:not([hidden])');
    await small.evaluate(() => globalThis.dispatchEvent(new CustomEvent('atlas:goto', { detail: 'banco' })));
    await settle(small);
    await small.locator('#tab-banco .atlas-bank-pick input').first().check();
    await settle(small);
    await shot(small, 'celular-banco-selecionada', false);
    await phone.close();
  }
} finally {
  await browser.close();
  server.kill();
  fs.rmSync(dataDir, { recursive: true, force: true });
}
