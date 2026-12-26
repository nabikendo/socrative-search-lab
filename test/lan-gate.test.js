import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.mjs';

// No celular, o Atlas abre atendendo só o próprio aparelho; "Ligar o Atlas" deixa os alunos entrarem.
const KEY = 'chave-do-aplicativo';
// 127.0.0.2 faz o papel de um aparelho da rede: para o servidor, "este aparelho" é só 127.0.0.1
function ask(port, { from = '127.0.0.1', method = 'GET', url = '/', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, localAddress: from, method, path: url, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers } }, (res) => {
      let text = ''; res.setEncoding('utf8'); res.on('data', (part) => { text += part; }); res.on('end', () => resolve({ status: res.statusCode, text, headers: res.headers })); res.on('error', reject);
    });
    req.on('error', reject); req.end(body && JSON.stringify(body));
  });
}
async function open(options) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-porta-'));
  const app = createApp({ dataDir, pin: '123456', securePort: false, exportDir: null, ...options });
  await new Promise((resolve) => app.server.listen(0, '0.0.0.0', resolve));
  return { port: app.server.address().port, async [Symbol.asyncDispose]() { await app.close(); fs.rmSync(dataDir, { recursive: true, force: true }); } };
}
const lan = (port, value, headers = { 'x-atlas-app': KEY }, from) => ask(port, { from, method: 'POST', url: '/api/app/lan', headers, body: { open: value } });

test('no celular, antes de ligar, só o próprio aparelho é atendido', async () => {
  await using app = await open({ lan: false, appKey: KEY });
  assert.equal((await ask(app.port, { url: '/api/health' })).status, 200);
  const page = await ask(app.port, { from: '127.0.0.2', url: '/prova' });
  assert.equal(page.status, 503);
  assert.match(page.text, /O Atlas ainda não foi ligado/);
  for (const request of [{ url: '/api/health' }, { url: '/professor' }, { url: '/api/open-exam' }, { url: '/diag/http' }, { url: '/assets/x.js' }, { method: 'POST', url: '/prova', body: {} },
    { method: 'POST', url: '/api/auth/login', body: { pin: '123456' } }]) {
    await assert.rejects(ask(app.port, { from: '127.0.0.2', ...request }), /ECONNRESET|socket hang up/, request.url);
  }
});

test('Ligar abre para a rede, Desligar fecha e derruba quem estava conectado', async () => {
  await using app = await open({ lan: false, appKey: KEY });
  assert.deepEqual(JSON.parse((await lan(app.port, true)).text), { open: true });
  assert.equal((await ask(app.port, { from: '127.0.0.2', url: '/api/health' })).status, 200);
  const agent = new http.Agent({ keepAlive: true });
  const dropped = new Promise((resolve) => {
    http.get({ host: '127.0.0.1', port: app.port, localAddress: '127.0.0.2', path: '/api/health', agent }, (res) => { res.resume(); res.socket.once('close', resolve); });
  });
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual(JSON.parse((await lan(app.port, false)).text), { open: false });
  await dropped;
  agent.destroy();
  await assert.rejects(ask(app.port, { from: '127.0.0.2', url: '/api/health' }));
  assert.equal((await ask(app.port, { url: '/api/health' })).status, 200, 'o painel do celular continua');
});

test('só o aplicativo, no próprio aparelho e com a chave, abre a porta', async () => {
  await using app = await open({ lan: false, appKey: KEY });
  assert.equal((await lan(app.port, true, {})).status, 403);
  assert.equal((await lan(app.port, true, { 'x-atlas-app': 'outra' })).status, 403);
  assert.equal((await ask(app.port, { method: 'POST', url: '/api/app/lan', headers: { 'x-atlas-app': KEY }, body: { open: 'sim' } })).status, 400);
  await assert.rejects(ask(app.port, { from: '127.0.0.2', url: '/api/health' }));
  await lan(app.port, true);
  assert.equal((await lan(app.port, false, { 'x-atlas-app': KEY }, '127.0.0.2')).status, 403, 'nem com a chave, de fora');
  assert.equal((await ask(app.port, { from: '127.0.0.2', url: '/api/health' })).status, 200);
});

test('no computador a porta já nasce aberta, e ninguém consegue fechar', async () => {
  await using app = await open({});
  assert.equal((await ask(app.port, { from: '127.0.0.2', url: '/api/health' })).status, 200);
  assert.equal((await lan(app.port, false, { 'x-atlas-app': '' })).status, 403);
  assert.equal((await ask(app.port, { from: '127.0.0.2', url: '/api/health' })).status, 200);
});
