// Janela do SGE (SEDUC-TO) dentro do Atlas instalado, para importar a lista de estudantes de uma turma.
//
// O professor entra com o próprio usuário e senha no site do SGE: o Atlas não vê, não guarda e não envia
// a senha. A janela usa uma sessão só dela, em memória (sem "persist:"): cookies e login somem quando ela
// fecha. O Atlas apenas lê, a pedido do professor, as tabelas da página aberta (número, nome e situação).
import { BrowserWindow, session, shell } from 'electron';
import { collectSgePage, rosterFromPage } from '../shared/sge-roster.js';

export const SGE_URL = process.env.ATLAS_SGE_URL || 'https://sge.seduc.to.pontoid.com.br/Acesso/Entrar?ReturnUrl=%2f';
const PARTITION = 'atlas-sge';
const READ_TIMEOUT_MS = 15_000;

const failurePage = (detail) => `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><meta charset="utf-8"><title>SGE</title>
<body style="font:16px system-ui,sans-serif;max-width:560px;margin:60px auto;padding:0 20px;color:#222">
<h1 style="font-size:22px">Não consegui abrir o SGE</h1><p>Confira se este computador está conectado à Internet e tente de novo.
A importação pelo PDF do Diário de Classe continua disponível na aba Turma.</p><p style="color:#777;font-size:13px">${detail}</p></body>`)}`;

export function createSgeWindow() {
  let win = null;
  const origin = new URL(SGE_URL).origin;
  // Só endereços https (o SGE e páginas de login dele); um endereço de teste local é aceito apenas
  // quando definido em ATLAS_SGE_URL.
  const allowed = (url) => {
    try { const u = new URL(url); return u.protocol === 'https:' || (!!process.env.ATLAS_SGE_URL && u.origin === origin); }
    catch { return false; }
  };

  return {
    isOpen: () => !!win && !win.isDestroyed(),
    open() {
      if (win && !win.isDestroyed()) { win.show(); win.focus(); return; }
      win = new BrowserWindow({
        width: 1180, height: 820, title: 'SGE — entre com seu usuário', autoHideMenuBar: true,
        webPreferences: { partition: PARTITION, contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
      });
      win.webContents.setWindowOpenHandler(({ url }) => {
        if (allowed(url)) win.loadURL(url);
        else if (/^https?:/.test(url)) shell.openExternal(url);
        return { action: 'deny' };
      });
      win.webContents.on('will-navigate', (event, url) => { if (!allowed(url)) event.preventDefault(); });
      win.webContents.on('did-fail-load', (_event, code, description, url, isMainFrame) => {
        if (isMainFrame && code !== -3) win?.loadURL(failurePage(`${description} (${code})`)); // -3: navegação cancelada
      });
      win.on('closed', () => {
        win = null;
        session.fromPartition(PARTITION).clearStorageData().catch(() => {});
      });
      win.loadURL(SGE_URL).catch(() => {});
    },
    // Lê as tabelas da página aberta, inclusive dentro de quadros (iframes) do mesmo site.
    async read() {
      if (!win || win.isDestroyed()) throw Object.assign(new Error('A janela do SGE está fechada. Clique em “Abrir o SGE” e entre com seu usuário.'), { code: 'sge_closed' });
      const script = `(${collectSgePage.toString()})()`;
      const frames = win.webContents.mainFrame.framesInSubtree;
      const pages = await Promise.race([
        Promise.all(frames.map((frame) => frame.executeJavaScript(script).catch(() => null))),
        new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error('A página do SGE demorou para responder. Espere carregar e tente de novo.'), { code: 'sge_timeout' })), READ_TIMEOUT_MS)),
      ]);
      const [main, ...rest] = pages.filter(Boolean);
      if (!main) throw Object.assign(new Error('Não consegui ler a página do SGE. Espere carregar e tente de novo.'), { code: 'sge_unreadable' });
      return { ...main, tables: [...main.tables, ...rest.flatMap((p) => p.tables)] };
    },
    // ---- importação de todas as turmas (lib/sge-import.mjs) ----
    // Turmas do seletor "Escolha a turma" (#TurmaContextoId). Vazio enquanto o professor não entrou.
    async listClasses() {
      if (!win || win.isDestroyed() || win.webContents.isLoading()) return [];
      return (await run(`(${listClasses.toString()})()`)) || [];
    },
    // Troca a turma no SGE, abre "Estudantes" e devolve a página lida (mesmo formato de read()).
    async readClass(value) {
      if (!win || win.isDestroyed()) throw Object.assign(new Error('A janela do SGE foi fechada.'), { code: 'sge_closed' });
      const changed = await run(`(${selectClass.toString()})(${JSON.stringify(value)})`);
      if (changed === 'not_found') throw new Error('A turma não está mais no seletor do SGE.');
      if (changed === 'changed') { await sleep(1800); await idle(); }
      let opened = null;
      for (let i = 0; i < 12 && !opened?.ok; i++) { opened = await run(`(${openStudents.toString()})()`).catch(() => null); if (!opened?.ok) await sleep(700); }
      if (!opened?.ok) {
        const error = new Error('Não achei “Estudantes” no menu desta turma no SGE.');
        error.diagnostic = `ações do menu da turma: ${(opened?.actions || []).join(', ') || 'nenhuma'}`;
        throw error;
      }
      await idle();
      const end = Date.now() + READ_CLASS_TIMEOUT_MS;
      let last = null;
      while (Date.now() < end) {
        await sleep(800);
        const state = await run(`(${tableState.toString()})()`).catch(() => null);
        if (!state?.ready) continue;
        if (state.expanded) await sleep(1500); // pediu "mostrar todos" à tabela paginada
        last = await run(`(${collectSgePage.toString()})()`).catch(() => null);
        if (!last) continue;
        try { if (rosterFromPage(last).rows.length) return last; } catch { /* a tabela ainda está carregando */ }
      }
      if (last) return last; // rosterFromPage explica o que faltou
      throw new Error('A lista de estudantes desta turma não carregou no SGE.');
    },
    close() { if (win && !win.isDestroyed()) win.close(); },
  };

  async function run(script) { return win.webContents.mainFrame.executeJavaScript(script); }
  async function idle() {
    const end = Date.now() + 20_000;
    while (win && !win.isDestroyed() && win.webContents.isLoading() && Date.now() < end) await sleep(300);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const READ_CLASS_TIMEOUT_MS = 25_000;

// As funções abaixo rodam DENTRO da página do SGE (por isso não usam nada de fora delas).
/* global document, window, location, Event */
function listClasses() {
  if (/\/acesso\/entrar/i.test(location.pathname)) return [];
  const s = document.getElementById('TurmaContextoId');
  if (!s) return [];
  const text = (x) => String(x || '').replace(/\s+/g, ' ').trim();
  return [...s.options].filter((o) => o.value.trim() && !/^(selecione|escolha)/i.test(text(o.textContent)))
    .map((o) => ({ value: o.value, name: text(o.textContent) || text(o.getAttribute('data-turmadescricao')), school: text(o.getAttribute('data-escoladescricao')) }));
}

function selectClass(value) {
  const s = document.getElementById('TurmaContextoId');
  if (!s) return 'no_select';
  if (s.value === value) return 'same';
  if (![...s.options].some((o) => o.value === value)) return 'not_found';
  s.value = value;
  if (window.jQuery) window.jQuery(s).trigger('change'); else s.dispatchEvent(new Event('change', { bubbles: true }));
  return 'changed';
}

// Marca as tabelas antigas (para não ler a turma anterior) e abre a ação "Estudantes" do menu da turma,
// do mesmo jeito que o clique do professor (CarregarPaginaAjaxComLoading do próprio SGE).
function openStudents() {
  const norm = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const links = [...document.querySelectorAll('#div-contexto-acoes-turma a, #div-contexto-turma-visao-professor a, #div-contexto-acoes-turma button')];
  const score = (a) => {
    const t = norm(a.textContent); const action = norm(a.getAttribute('onclick') || a.getAttribute('href') || '');
    if (/^estudantes?$/.test(t)) return 3;
    if (/estudante|aluno/.test(t) && !/frequen|nota|chamada|ocorren|justific/.test(t)) return 2;
    if (/\/(estudante|aluno|matricula)/.test(action)) return 1;
    return 0;
  };
  const best = links.map((a) => [score(a), a]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0])[0]?.[1];
  if (!best) return { ok: false, actions: links.map((a) => norm(a.textContent)).filter(Boolean).slice(0, 30) };
  document.querySelectorAll('table').forEach((t) => t.setAttribute('data-atlas-old', '1'));
  const onclick = best.getAttribute('onclick') || '';
  const m = onclick.match(/CarregarPaginaAjaxComLoading\((['"])(.*?)\1/);
  if (m && typeof window.CarregarPaginaAjaxComLoading === 'function') { try { window.CarregarPaginaAjaxComLoading(m[2]); } catch { best.click(); } }
  else best.click();
  return { ok: true };
}

// A tabela nova chegou? Se for paginada (DataTables), pede para mostrar todos os registros.
function tableState() {
  const fresh = [...document.querySelectorAll('table:not([data-atlas-old])')].filter((t) => (t.tBodies[0]?.rows.length || 0) > 0);
  if (!fresh.length) return { ready: false };
  let expanded = false;
  const jq = window.jQuery;
  for (const t of fresh) {
    try {
      if (jq?.fn?.dataTable?.isDataTable?.(t)) { const api = jq(t).DataTable(); if (api.page.len() !== -1) { api.page.len(-1).draw(false); expanded = true; } }
    } catch { /* tabela simples */ }
  }
  return { ready: true, expanded };
}
