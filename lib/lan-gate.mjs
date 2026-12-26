import crypto from 'node:crypto';
import { clientIp, isLoopback } from './security.mjs';

// Porta da sala. No aplicativo do celular, o Atlas abre atendendo só o próprio aparelho: o professor prepara tudo e,
// quando toca em "Ligar o Atlas", os alunos passam a entrar pelo Wi-Fi. No computador, a porta fica sempre aberta.
// Quem abre e fecha é o aplicativo, com uma chave que só ele e este servidor conhecem.
const WAITING = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta http-equiv="refresh" content="5"><title>Aguarde o professor</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:17px/1.45 system-ui,sans-serif;background:Canvas;color:CanvasText}main{max-width:420px;padding:24px;text-align:center}h1{font-size:26px;line-height:1.2;margin:0 0 8px}p{margin:0;opacity:.75}</style></head>
<body><main><h1>O Atlas ainda não foi ligado</h1><p>Peça ao professor para tocar em “Ligar o Atlas”. Esta página abre sozinha quando ele ligar.</p></main></body></html>`;
const PAGES = new Set(['/', '/prova', '/quiz']);

export function createLanGate({ open = true, key = '' } = {}) {
  const sockets = new Set();
  const outside = (socket) => !isLoopback(clientIp({ socket }));
  return {
    isOpen: () => open,
    /** Chave certa? Sem chave configurada (computador), ninguém abre nem fecha por aqui. */
    allows(sent) {
      const hash = (value) => crypto.createHash('sha256').update(String(value)).digest();
      return !!key && crypto.timingSafeEqual(hash(sent ?? ''), hash(key));
    },
    set(next) {
      open = !!next;
      // fechou: quem estava conectado de fora cai na hora, como quando o Atlas era desligado
      if (!open) for (const socket of sockets) if (outside(socket)) socket.destroy();
      return open;
    },
    watch(server) {
      server.on('connection', (socket) => { sockets.add(socket); socket.once('close', () => sockets.delete(socket)); });
    },
    /** Fechada, só este aparelho é atendido. Quem abre a página da prova vê um aviso; o resto fica sem resposta. */
    refuse(req, res, pathname) {
      if (open || !outside(req.socket)) return false;
      if (req.method === 'GET' && PAGES.has(pathname)) {
        res.writeHead(503, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', connection: 'close', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" });
        res.end(WAITING);
      } else req.socket.destroy();
      return true;
    },
  };
}
