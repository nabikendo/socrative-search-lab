import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { networkInterfaces } from '../server.mjs';

// No celular, o Android pode esconder as interfaces de rede do Node: o app grava os endereços num arquivo.
test('endereços do arquivo do app entram na lista sem repetir', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-ips-'));
  const file = path.join(dir, 'enderecos.txt');
  fs.writeFileSync(file, '192.168.43.1\nlixo\n10.0.0.5\n');
  const previous = process.env.ATLAS_LAN_IPS_FILE;
  process.env.ATLAS_LAN_IPS_FILE = file;
  try {
    const list = Object.values(networkInterfaces()).flat().map((i) => i.address);
    assert.ok(list.includes('192.168.43.1'));
    assert.ok(list.includes('10.0.0.5'));
    assert.ok(!list.includes('lixo'));
    process.env.ATLAS_LAN_IPS_FILE = path.join(dir, 'nao-existe.txt');
    assert.doesNotThrow(() => networkInterfaces());
  } finally {
    if (previous === undefined) delete process.env.ATLAS_LAN_IPS_FILE; else process.env.ATLAS_LAN_IPS_FILE = previous;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
