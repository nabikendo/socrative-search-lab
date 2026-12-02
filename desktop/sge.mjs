// Janela do SGE (SEDUC-TO) dentro do Atlas instalado, para importar a lista de estudantes de uma turma.
//
// O professor entra com o próprio usuário e senha no site do SGE: o Atlas não vê, não guarda e não envia
// a senha. A janela usa uma sessão só dela, em memória (sem "persist:"): cookies e login somem quando ela
// fecha. O Atlas apenas lê, a pedido do professor, as tabelas da página aberta (número, nome e situação).
import { BrowserWindow, session, shell } from 'electron';
import { collectSgePage } from '../shared/sge-roster.js';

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
    close() { if (win && !win.isDestroyed()) win.close(); },
  };
}
