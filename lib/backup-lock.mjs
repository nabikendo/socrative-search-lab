import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { promisify } from 'node:util';

// Senha das cópias (.atlas). Com ela ligada, toda cópia que sai do Atlas (baixada, a de cada prova e a de perfil
// excluído) vai cifrada. A senha não é guardada: fica só a chave derivada dela, para as cópias automáticas saírem
// protegidas sem perguntar de novo. O banco deste computador não muda, por isso a chave ao lado dele não abre nada
// que já não estivesse aberto aqui; o que ela protege é o arquivo que vai para o pendrive ou para a nuvem.
const FILE = 'backup-password.json';
const FORMAT = 'atlas-backup-protegido';
const KDF = { N: 65_536, r: 8, p: 2 }; // scrypt com 64 MB, um dos perfis mínimos recomendados pela OWASP
const MAX_N = 262_144; // acima disso, um arquivo forjado gastaria a memória do computador
const MAX_BYTES = 500_000_000; // conteúdo aberto (um pouco abaixo do maior texto que o Node aceita)
export const MIN_PASSWORD = 8;

export class BackupLockError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const damaged = () => new BackupLockError('invalid_backup', 'Este arquivo não é um backup válido do Atlas.');

const scrypt = promisify(crypto.scrypt);
const derive = (password, salt, { N, r, p }) => scrypt(Buffer.from(String(password).normalize('NFKC'), 'utf8'), salt, 32, { N, r, p, maxmem: 256 * N * r });
// O cabeçalho entra na conferência: trocar qualquer campo dele faz a abertura falhar.
const header = ({ version, createdAt, kdf, salt }) => Buffer.from(JSON.stringify([FORMAT, version, createdAt, kdf.N, kdf.r, kdf.p, salt]), 'utf8');

export const isProtected = (input) => input?.format === FORMAT;

function seal(backup, { key, salt, kdf }) {
  const file = { format: FORMAT, version: 1, createdAt: backup.createdAt, kdf, salt };
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(header(file));
  const data = Buffer.concat([cipher.update(zlib.gzipSync(JSON.stringify(backup), { level: 1 })), cipher.final()]);
  return JSON.stringify({ ...file, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') });
}

function unseal(input, key) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(input.iv, 'base64'), { authTagLength: 16 });
  decipher.setAAD(header(input));
  decipher.setAuthTag(Buffer.from(input.tag, 'base64'));
  const packed = Buffer.concat([decipher.update(Buffer.from(input.data, 'base64')), decipher.final()]);
  return JSON.parse(zlib.gunzipSync(packed, { maxOutputLength: MAX_BYTES }).toString('utf8'));
}

function checkShape(input) {
  const { N, r, p } = input.kdf ?? {};
  const text = ['salt', 'iv', 'tag', 'data', 'createdAt'].every((name) => typeof input[name] === 'string');
  if (input.version !== 1 || !text || !Number.isInteger(N) || N < 16_384 || N > MAX_N || (N & (N - 1)) !== 0 || r !== 8 || !Number.isInteger(p) || p < 1 || p > 4
    || Buffer.from(input.salt, 'base64').length !== 16 || Buffer.from(input.iv, 'base64').length !== 12 || Buffer.from(input.tag, 'base64').length !== 16) throw damaged();
}

export function openBackupLock(dataDir, { secretBox } = {}) {
  const file = path.join(dataDir, FILE);
  const read = () => {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    try { return JSON.parse(text) ?? {}; } catch { return {}; } // danificado: continua ligado, mas pede a senha de novo
  };
  const secretOf = (data) => {
    try {
      const key = Buffer.from(data.keyEnc ? String(secretBox?.decrypt(data.keyEnc) ?? '') : String(data.key ?? ''), 'base64');
      return key.length === 32 && data.kdf && data.salt ? { key, salt: data.salt, kdf: data.kdf } : null;
    } catch { return null; }
  };

  return {
    // locked: a senha está ligada, mas a chave não abre aqui (cofre do sistema trocado, pasta levada para outro computador).
    status() { const data = read(); return { enabled: !!data, locked: !!data && !secretOf(data), minLength: MIN_PASSWORD }; },

    async set(password) {
      if (typeof password !== 'string' || password.length < MIN_PASSWORD) throw new BackupLockError('weak_password', `A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`);
      if (password.length > 200) throw new BackupLockError('weak_password', 'A senha pode ter até 200 caracteres.');
      const salt = crypto.randomBytes(16);
      const key = (await derive(password, salt, KDF)).toString('base64');
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(`${file}.tmp`, JSON.stringify({ salt: salt.toString('base64'), kdf: KDF, ...(secretBox ? { keyEnc: secretBox.encrypt(key) } : { key }) }), { mode: 0o600 });
      fs.renameSync(`${file}.tmp`, file);
    },
    clear() { fs.rmSync(file, { force: true }); },

    // Texto do arquivo .atlas. Com a senha ligada e a chave indisponível, recusa em vez de gravar sem proteção.
    pack(backup) {
      const data = read();
      if (!data) return JSON.stringify(backup);
      const secret = secretOf(data);
      if (!secret) throw new BackupLockError('backup_password_locked', 'O Atlas precisa da senha das cópias de novo. Digite-a em Configurações › Backup e privacidade.');
      return seal(backup, secret);
    },

    // Conteúdo de um arquivo .atlas, com ou sem senha. A cópia feita com a senha atual deste Atlas abre sem perguntar.
    async unpack(input, password) {
      if (!isProtected(input)) return input;
      checkShape(input);
      const saved = secretOf(read() ?? {});
      if (saved && saved.salt === input.salt) { try { return unseal(input, saved.key); } catch { /* tenta a senha digitada */ } }
      if (!password) throw new BackupLockError('backup_password_required', 'Esta cópia tem senha.');
      const key = await derive(password, Buffer.from(input.salt, 'base64'), input.kdf);
      try { return unseal(input, key); } catch { throw new BackupLockError('backup_password_wrong', 'A senha não confere, ou o arquivo está danificado.'); }
    },
  };
}
