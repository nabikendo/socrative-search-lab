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
// Provas e Resultados abrem numa lista: o toque no nome do cartão abre a prova.
const openCard = async (page, tab, title) => { await page.locator(`#tab-${tab} .exam-card`).filter({ hasText: title }).first().locator('.exam-card-title').click(); await page.waitForSelector('#page-back:not([hidden])'); await settle(page); };

try {
  await waitForServer();

  // Professor: entra sozinho (este computador), marca as boas-vindas como vistas e liga o modo de teste.
  const setup = await browser.newContext();
  const admin = await setup.newPage();
  await admin.goto(`${base}/professor`);
  await admin.waitForSelector('#app:not([hidden])');
  // Primeira abertura: as boas-vindas cabem na tela do celular e na do computador, com o ícone do tamanho certo.
  for (const [name, size] of [['celular', { width: 390, height: 844 }], ['computador', { width: 1280, height: 800 }]]) {
    await admin.setViewportSize(size);
    await admin.waitForSelector('.welcome-dialog[open]');
    await settle(admin);
    await shot(admin, `${name}-boas-vindas`, false);
    const { icon, over } = await admin.evaluate(() => {
      const box = globalThis.document.querySelector('.welcome-dialog').getBoundingClientRect();
      const wide = [...globalThis.document.querySelectorAll('.welcome-dialog *')].filter((el) => el.getBoundingClientRect().right > box.right + 1);
      return { icon: globalThis.document.querySelector('.welcome-brand img').getBoundingClientRect().width, over: wide.length };
    });
    if (icon > 64 || over) throw new Error(`Boas-vindas (${name}): ícone com ${icon}px e ${over} item(ns) para fora da janela.`);
  }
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
        if (tab === 'prova' || tab === 'resultados') { await openCard(page, tab, draft.title); await shot(page, `${device}-${scheme}-professor-${tab}-aberta`, device === 'computador'); }
      }
      // o mesmo painel no estilo Material 3
      const setStyle = (style) => page.evaluate((value) => fetch('/api/teacher-settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ style: value }) }), style);
      await setStyle('material');
      await page.reload();
      await page.waitForSelector('#app:not([hidden])');
      for (const tab of ['inicio', 'turma', 'prova', 'resultados', 'configuracoes']) {
        await page.evaluate((name) => globalThis.dispatchEvent(new CustomEvent('atlas:goto', { detail: name })), tab);
        await settle(page);
        await shot(page, `${device}-${scheme}-material-${tab}`, false);
      }
      await setStyle('glass');
      // escolha do estilo e do ícone
      await page.goto(`${base}/teste`); // sai da página: só trocar o # não recarrega o painel
      await page.goto(`${base}/professor#configuracoes/appearance`);
      await page.waitForSelector('#setting-icon');
      await settle(page);
      await shot(page, `${device}-${scheme}-professor-aparencia`);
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
    await page.getByRole('tab', { name: 'Análise' }).click();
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
      await openCard(page, 'resultados', draft.title);
      await page.locator('#page-actions').getByLabel('Mais ações').click();
      await page.getByRole('button', { name: 'Corrigir folhas pela câmera' }).click();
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
      await openCard(page, 'resultados', draft.title);
      await page.locator('#tab-resultados').getByRole('tab', { name: 'Alunos' }).click(); // com a prova aberta, a tela começa na Presença
      await page.locator('#tab-resultados summary').filter({ hasText: 'Exportar' }).click();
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
    await page.locator('details[open]').getByText('Adaptações').click();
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
    await openCard(page, 'prova', draft.title);
    for (const [name, label] of [['normal', 'Imprimir prova'], ['ampliada', 'Imprimir com letra maior'], ['folha', 'Imprimir folhas de resposta']]) {
      await page.locator('#page-actions').getByLabel('Mais ações').click();
      await page.getByRole('button', { name: 'Prova no papel…' }).click();
      await page.waitForSelector('dialog.action-dialog[open]');
      if (name === 'normal') { await settle(page); await shot(page, 'computador-prova-no-papel', false); }
      await page.locator('dialog.action-dialog').getByRole('button', { name: label }).click();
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
  // Simulado do ENEM: áreas e tempo no editor, cronômetro do aluno e do projetor, acertos por área.
  {
    const open = async (device) => {
      const context = await browser.newContext({ ...VIEWPORTS[device], colorScheme: 'light', locale: 'pt-BR', timezoneId: 'America/Fortaleza' });
      await context.addCookies(cookies);
      const page = await context.newPage();
      await page.goto(`${base}/professor#inicio`);
      await page.waitForSelector('#app:not([hidden])');
      return page;
    };
    const goto = async (page, tab) => { await page.evaluate((name) => globalThis.dispatchEvent(new CustomEvent('atlas:goto', { detail: name })), tab); await settle(page); };
    const page = await open('computador');
    const mock = await page.evaluate(async (classId) => {
      const send = (url, body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
      const { exams } = await fetch('/api/exams').then((r) => r.json());
      for (const exam of exams.filter((item) => ['open', 'paused'].includes(item.status))) await send(`/api/exams/${exam.id}/close`, {});
      const q = (id, text, options, extra = {}) => ({ id, type: 'choice', text, options, correct: options[0], weight: 1, ...extra });
      const questions = [
        q('s1', 'No aviso “Desligue o celular durante a sessão”, a função principal da linguagem é:', ['convencer o leitor a agir', 'expressar emoção', 'explicar o próprio código', 'testar o canal'], { area: 'LC' }),
        q('s2', 'A abertura de uma estrada perto de uma vila costuma provocar, em primeiro lugar:', ['mais circulação de pessoas e produtos', 'fim da agricultura', 'queda da temperatura', 'isolamento da vila'], { area: 'CH' }),
        q('s3', 'Um comprimido efervescente se dissolve mais rápido quando é triturado porque aumenta:', ['a superfície de contato', 'a massa do comprimido', 'o volume de água', 'a pressão do ar'], { skill: 'ENEMCN-H24' }),
        q('s4', 'Uma solução tem 20 g de sal em 500 mL. A concentração, em g/L, é:', ['40', '10', '20', '100']),
        q('s5', 'Uma camisa de R$ 80,00 com 15% de desconto custa:', ['R$ 68,00', 'R$ 65,00', 'R$ 72,00', 'R$ 95,00'], { area: 'MT' }),
        q('s6', 'Uma torneira enche 12 litros em 4 minutos. Em 10 minutos, enche:', ['30 litros', '24 litros', '36 litros', '48 litros'], { area: 'MT' }),
      ];
      return (await send('/api/exams', { title: '[TESTE] Simulado do ENEM', classId, simulado: true, questions })).exam;
    }, draft.classId);
    await goto(page, 'prova');
    await openCard(page, 'prova', mock.title);
    await shot(page, 'simulado-professor-editor', false);
    await page.locator('#tab-prova summary').filter({ hasText: 'Opções' }).click();
    await settle(page);
    await page.locator('.simulado-options select').selectOption('CN');
    await page.getByRole('button', { name: /Mesmo ritmo/ }).click();
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await settle(page);
    await page.locator('.simulado-options').scrollIntoViewIfNeeded();
    await shot(page, 'simulado-professor-tempo', false);
    await page.getByRole('button', { name: 'Abrir para os alunos' }).click();
    await page.waitForSelector('dialog.ask-dialog[open]');
    await settle(page);
    await shot(page, 'simulado-professor-abrir', false);
    await page.locator('dialog.ask-dialog').getByRole('button', { name: 'Abrir para os alunos' }).click();
    await page.waitForSelector('.open-banner');
    await settle(page);
    await page.locator('.open-banner').evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'center' }));
    await settle(page);
    await shot(page, 'simulado-professor-aberta', false);
    const { exam } = await page.evaluate((id) => fetch(`/api/exams/${id}`).then((r) => r.json()), mock.id);
    console.log(`Simulado: ${exam.durationMinutes} min; áreas ${exam.questions.map((item) => item.area || item.skill).join(' ')}`);

    // Oito alunos respondem pela API (acertam quantidades diferentes); outro usa a tela, no celular.
    await page.evaluate(async ({ code, numbers, questions }) => {
      const send = (url, body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
      for (const [i, number] of numbers.entries()) {
        const { session } = await send('/api/session/start', { code, number, deviceId: `d-${String(i).padStart(32, '0')}` });
        const who = { sessionId: session.id, token: session.token };
        for (const [n, item] of questions.entries()) await send('/api/answer', { ...who, questionId: item.id, answer: item.options[(i * 5 + n * 3) % 7 < 4 ? 0 : 1] });
        await send('/api/session/submit', who);
      }
    }, { code: exam.accessCode, numbers: numbers.slice(1, 9), questions: exam.questions });
    const phone = await browser.newContext({ ...VIEWPORTS.celular, colorScheme: 'light', locale: 'pt-BR' });
    const student = await phone.newPage();
    await student.goto(`${base}/prova#c=${exam.accessCode}&n=${encodeURIComponent(numbers[9])}`);
    await student.waitForSelector('#confirm:not([hidden])');
    await student.click('#confirm-yes');
    await student.waitForSelector('#hud-time:not([hidden])', { timeout: 15000 });
    await student.locator('#q-card input[type=radio]').first().check({ force: true });
    await settle(student);
    await shot(student, 'simulado-celular-aluno', false);
    console.log(`Simulado, relógio do aluno: ${await student.textContent('#hud-time')}`);
    await page.goto(`${base}/projetor?exam=${encodeURIComponent(mock.id)}`);
    await page.waitForSelector('#clock:not([hidden])');
    await settle(page);
    await shot(page, 'simulado-projetor', false);
    await student.locator('#submit').click();
    await student.locator('#submit-confirm').click();
    await student.waitForSelector('#done:not([hidden])');

    for (const device of Object.keys(VIEWPORTS)) {
      const results = await open(device);
      await results.evaluate((id) => sessionStorage.setItem('atlas.resultsExam', id), mock.id);
      await goto(results, 'resultados');
      await results.setViewportSize({ width: VIEWPORTS[device].viewport.width, height: 1500 }); // o cartão inteiro numa imagem
      await results.getByRole('tab', { name: 'Análise' }).click();
      await results.locator('.area-insights').evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'center' }));
      await settle(results);
      await shot(results, `simulado-${device}-areas`, false);
      const clipped = await results.$eval('.area-table', (el) => el.scrollWidth - el.parentElement.clientWidth);
      console.log(`Simulado, tabela por área (${device}): ${clipped > 0 ? `${clipped}px fora da tela` : 'cabe inteira'}`);
      await results.setViewportSize(VIEWPORTS[device].viewport);
      if (device === 'celular') { await goto(results, 'prova'); await openCard(results, 'prova', mock.title); await results.locator('#tab-prova summary').filter({ hasText: 'Opções' }).click(); await results.locator('.simulado-options').scrollIntoViewIfNeeded(); await shot(results, 'simulado-celular-editor', false); }
      await results.context().close();
    }
    // Devolutiva do aluno, com os acertos por área.
    await page.evaluate(async (id) => {
      const send = (url, body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      await send(`/api/exams/${id}/close`, {});
      await send(`/api/exams/${id}/release`, { date: new Date(Date.now() - 1000).toISOString() });
    }, mock.id);
    await student.click('#review-button');
    await student.waitForSelector('#review-results .card');
    await settle(student);
    await shot(student, 'simulado-celular-devolutiva', false);
    await phone.close();
    await page.context().close();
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
    await page.locator('#tab-banco').getByLabel('Mais ações').click();
    await page.getByRole('button', { name: 'Questões prontas', exact: true }).click();
    await page.waitForSelector('dialog.atlas-bank-editor[open]');
    await settle(page);
    await shot(page, 'banco-prontas-escolher', false);
    // Há mais de um pacote na janela: este é o que tem os temas usados abaixo.
    await page.locator('dialog.atlas-bank-editor form', { hasText: topicos[0] }).getByRole('button', { name: 'Adicionar ao Banco' }).click();
    await page.waitForSelector('dialog.atlas-bank-editor', { state: 'detached' });
    await settle(page);
    // Os filtros ficam numa janela; com muitos assuntos, são uma lista, e com poucos, cápsulas.
    const byTopic = async (topico) => {
      await page.locator('#tab-banco .filter-open').click();
      const list = page.locator('.filter-dialog select[aria-label=Assunto]');
      if (await list.count()) await list.selectOption(topico);
      else await page.locator('.filter-dialog').getByRole('button', { name: topico, exact: true }).click();
      await page.locator('.filter-dialog').getByRole('button', { name: 'Pronto' }).click();
      await settle(page);
    };
    for (const [i, topico] of topicos.entries()) {
      await byTopic(topico);
      await shot(page, `banco-prontas-tema-${i + 1}`);
    }
    // Marca duas de cada tema e leva todas juntas para uma prova nova.
    for (const topico of topicos) {
      await byTopic(topico);
      for (const n of [1, 2]) await page.locator('#tab-banco .atlas-bank-pick input').nth(n).check();
    }
    await settle(page);
    await shot(page, 'banco-prontas-selecionadas', false);
    await page.locator('#bank-selection').getByRole('button', { name: 'Adicionar à prova' }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Nova prova', exact: true }).click(); // há rascunhos: o Atlas pergunta em qual prova entram
    await settle(page);
    const inEditor = await page.locator('#tab-prova [data-question]').count();
    console.log(`Questões prontas no editor da prova: ${inEditor}`);
    if (inEditor < 6) throw new Error('As questões prontas não chegaram ao editor da prova.');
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
