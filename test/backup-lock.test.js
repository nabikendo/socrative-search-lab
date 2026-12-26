import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.mjs';
import { openStore } from '../lib/store.mjs';
import { createSafetyBackup } from '../lib/maintenance.mjs';
import { openBackupLock, BackupLockError, isProtected } from '../lib/backup-lock.mjs';
import { createProfileManager, ProfileError } from '../desktop/profiles.mjs';

const SENHA = 'coração-2026';
const temp = [];
const tmp = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-senha-')); temp.push(dir); return dir; };
afterEach(() => { for (const dir of temp.splice(0)) fs.rmSync(dir, { recursive: true, force: true }); });
const code = (c) => (e) => e instanceof BackupLockError && e.code === c;
const sample = { format: 'atlas-backup', version: 1, createdAt: '2026-12-26T00:00:00.000Z', db: 'Estudante Fictício', documents: {} };
const header = (password) => ({ 'x-atlas-senha': Buffer.from(password, 'utf8').toString('base64url') });

async function serve(options = {}) {
  const dir = tmp();
  const app = createApp({ dataDir: dir, pin: '123456', securePort: false, ...options });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  let cookie = '';
  const call = async (url, { method = 'GET', body, raw, headers = {} } = {}) => {
    const res = await fetch(base + url, { method, headers: { cookie, connection: 'close', ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: raw ?? (body && JSON.stringify(body)) });
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = null; }
    return { status: res.status, text, data, res };
  };
  const login = await call('/api/auth/login', { method: 'POST', body: { pin: '123456' } });
  if (login.status !== 200) { await app.close(); throw new Error(login.text); }
  cookie = login.res.headers.get('set-cookie').split(';')[0];
  return { app, dir, call };
}

test('sem senha, a cópia sai como sempre; com senha, sai cifrada e só abre com ela', async () => {
  const dir = tmp(); const lock = openBackupLock(dir);
  assert.deepEqual(lock.status(), { enabled: false, locked: false, minLength: 8 });
  assert.equal(lock.pack(sample), JSON.stringify(sample));
  await assert.rejects(lock.set('curta'), code('weak_password'));
  await assert.rejects(lock.set(undefined), code('weak_password'));
  assert.equal(lock.status().enabled, false);

  await lock.set(SENHA);
  const text = lock.pack(sample); const file = JSON.parse(text);
  assert.ok(isProtected(file));
  assert.doesNotMatch(text, /Fictício|"db"|"documents"/);
  assert.doesNotMatch(fs.readFileSync(path.join(dir, 'backup-password.json'), 'utf8'), new RegExp(SENHA));
  assert.deepEqual(await lock.unpack(file), sample, 'neste Atlas, abre sem perguntar');
  assert.notEqual(JSON.parse(lock.pack(sample)).iv, file.iv, 'cada arquivo usa um número novo');

  const other = openBackupLock(tmp()); // outro computador
  await assert.rejects(other.unpack(file), code('backup_password_required'));
  await assert.rejects(other.unpack(file, 'outra-senha'), code('backup_password_wrong'));
  assert.deepEqual(await other.unpack(file, SENHA), sample);
  assert.deepEqual(await other.unpack(file, SENHA.normalize('NFD')), sample, 'acento digitado de outro jeito é a mesma senha');
  assert.deepEqual(await other.unpack(sample), sample, 'cópias antigas, sem senha, continuam abrindo');
});

test('trocar a senha não invalida as cópias antigas; desligar volta ao arquivo aberto', async () => {
  const lock = openBackupLock(tmp());
  await lock.set(SENHA); const old = JSON.parse(lock.pack(sample));
  await lock.set('senha-nova-1');
  await assert.rejects(lock.unpack(old), code('backup_password_required'));
  assert.deepEqual(await lock.unpack(old, SENHA), sample);
  lock.clear();
  assert.equal(lock.pack(sample), JSON.stringify(sample));
  assert.deepEqual(await lock.unpack(old, SENHA), sample);
});

test('arquivo alterado ou forjado é recusado', async () => {
  const lock = openBackupLock(tmp()); await lock.set(SENHA);
  const file = JSON.parse(lock.pack(sample)); const other = openBackupLock(tmp());
  const flip = Buffer.from(file.data, 'base64'); flip[10] ^= 1;
  for (const change of [{ data: flip.toString('base64') }, { createdAt: '2020-01-01T00:00:00.000Z' }]) await assert.rejects(other.unpack({ ...file, ...change }, SENHA), code('backup_password_wrong'));
  for (const change of [{ version: 2 }, { kdf: null }, { kdf: { N: 2 ** 24, r: 8, p: 1 } }, { kdf: { N: 1, r: 8, p: 1 } }, { kdf: { ...file.kdf, p: 99 } }, { salt: 'YQ==' }, { iv: '' }, { tag: 'YQ==' }, { data: 5 }]) await assert.rejects(other.unpack({ ...file, ...change }, SENHA), code('invalid_backup'));
});

test('com o cofre do sistema, a chave fica cifrada; sem ele, nada sai aberto', async () => {
  const dir = tmp();
  const secretBox = { encrypt: (t) => Buffer.from(`cofre:${t}`).toString('base64'), decrypt: (d) => Buffer.from(d, 'base64').toString().replace(/^cofre:/, '') };
  const lock = openBackupLock(dir, { secretBox }); await lock.set(SENHA);
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'backup-password.json'), 'utf8'));
  assert.ok(saved.keyEnc); assert.equal(saved.key, undefined);
  const file = JSON.parse(lock.pack(sample));
  for (const broken of [openBackupLock(dir), openBackupLock(dir, { secretBox: { encrypt: secretBox.encrypt, decrypt: () => { throw new Error('cofre trocado'); } } })]) {
    assert.deepEqual(broken.status(), { enabled: true, locked: true, minLength: 8 });
    assert.throws(() => broken.pack(sample), code('backup_password_locked'));
    assert.deepEqual(await broken.unpack(file, SENHA), sample, 'a senha digitada continua abrindo');
  }
  fs.writeFileSync(path.join(dir, 'backup-password.json'), '{quebrado');
  assert.throws(() => lock.pack(sample), code('backup_password_locked'), 'arquivo danificado não desliga a senha');
});

test('servidor: baixar, conferir e restaurar com senha', async () => {
  const { app, dir, call } = await serve(); await using _ = app;
  const anon = await fetch(`http://127.0.0.1:${app.server.address().port}/api/backups/password`, { headers: { connection: 'close' } });
  assert.equal(anon.status, 401);
  const exam = (await call('/api/exams', { method: 'POST', body: { title: 'Prova guardada', questions: [{ type: 'text', text: 'Livre' }] } })).data.exam;
  assert.equal((await call('/api/backups/password', { method: 'POST', body: { password: '123' } })).status, 422);
  const on = await call('/api/backups/password', { method: 'POST', body: { password: SENHA } });
  assert.deepEqual([on.status, on.data.enabled, on.data.locked], [200, true, false]);

  const file = await call('/api/backup');
  assert.equal(file.status, 200); assert.equal(file.data.format, 'atlas-backup-protegido');
  await call(`/api/exams/${exam.id}`, { method: 'DELETE' });

  // Outro computador, sem a senha salva.
  const other = await serve(); await using __ = other.app;
  const need = await other.call('/api/restore/verify', { method: 'POST', raw: file.text });
  assert.deepEqual([need.status, need.data.error], [422, 'backup_password_required']);
  const wrong = await other.call('/api/restore', { method: 'POST', raw: file.text, headers: header('errada-123') });
  assert.deepEqual([wrong.status, wrong.data.error], [422, 'backup_password_wrong']);
  assert.equal((await other.call('/api/exams')).data.exams.some((e) => e.id === exam.id), false);
  assert.equal((await other.call('/api/restore/verify', { method: 'POST', raw: file.text, headers: header(SENHA) })).data.valid, true);
  assert.equal((await other.call(`/api/restore/selective?exam=${exam.id}`, { method: 'POST', raw: file.text, headers: header(SENHA) })).status, 200);
  assert.ok((await other.call('/api/exams')).data.exams.some((e) => e.id === exam.id));

  // No mesmo Atlas não pergunta; e restaurar não desliga a senha.
  assert.equal((await call('/api/restore', { method: 'POST', raw: file.text })).status, 200);
  assert.ok((await call('/api/exams')).data.exams.some((e) => e.id === exam.id));
  assert.equal((await call('/api/backups/password')).data.enabled, true);

  // A cópia de segurança baixada pelas Configurações também sai com senha.
  const safety = createSafetyBackup(app.store, 'teste');
  assert.equal((await call(`/api/maintenance/backups/${safety.name}`)).data.format, 'atlas-backup-protegido');

  fs.writeFileSync(path.join(dir, 'backup-password.json'), '{}');
  const locked = await call('/api/backup');
  assert.deepEqual([locked.status, locked.data.error], [409, 'backup_password_locked']);
  assert.equal((await call('/api/backups/password', { method: 'DELETE' })).data.enabled, false);
  assert.equal((await call('/api/backup')).data.format, 'atlas-backup');
});

test('cópia de cada prova: com senha, sai cifrada e sem a planilha aberta ao lado', async () => {
  const exportDir = tmp();
  const { app, call } = await serve({ exportDir }); await using _ = app;
  const run = async (title) => {
    const { exam } = (await call('/api/exams', { method: 'POST', body: { title, questions: [{ type: 'text', text: 'Livre' }] } })).data;
    assert.equal((await call(`/api/exams/${exam.id}/open`, { method: 'POST', body: {} })).status, 200);
    assert.equal((await call(`/api/exams/${exam.id}/close`, { method: 'POST', body: {} })).status, 200);
    return fs.readdirSync(exportDir).filter((name) => name.startsWith(title));
  };
  assert.deepEqual((await run('Aberta')).map((f) => path.extname(f)).sort(), ['.atlas', '.csv']);
  await call('/api/backups/password', { method: 'POST', body: { password: SENHA } });
  const files = await run('Fechada');
  assert.deepEqual(files.map((f) => path.extname(f)), ['.atlas']);
  assert.ok(isProtected(JSON.parse(fs.readFileSync(path.join(exportDir, files[0]), 'utf8'))));
});

test('perfil excluído: a cópia sai com a senha do perfil, e sem a chave o perfil não é apagado', async () => {
  const userDataDir = tmp(); const documentsDir = tmp();
  const manager = createProfileManager({ userDataDir, documentsDir });
  const { id } = manager.create('Marina', '123456'); const dir = manager.dataDirOf(id);
  openStore(dir).close();
  await openBackupLock(dir).set(SENHA);
  const good = fs.readFileSync(path.join(dir, 'backup-password.json'));
  fs.writeFileSync(path.join(dir, 'backup-password.json'), '{}');
  assert.throws(() => manager.remove(id), (e) => e instanceof ProfileError && e.code === 'backup_password_locked');
  assert.ok(fs.existsSync(path.join(dir, 'atlas.sqlite')));
  assert.deepEqual(fs.readdirSync(path.join(documentsDir, 'Atlas', 'PerfisExcluidos')), []);

  fs.writeFileSync(path.join(dir, 'backup-password.json'), good);
  const result = manager.remove(id);
  assert.equal(result.backupProtected, true);
  const file = JSON.parse(fs.readFileSync(result.backupFile, 'utf8'));
  const store = openStore(tmp());
  try { assert.equal(store.verifyBackup(await openBackupLock(tmp()).unpack(file, SENHA)).valid, true); } finally { store.close(); }
});
