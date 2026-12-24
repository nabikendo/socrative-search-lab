// Envia as notas da prova para a planilha Google da turma, por um script que o professor instala na própria planilha
// (lib/planilha.gs). O Atlas não pede a conta do Google: guarda só o endereço do script e a chave que ele mesmo criou.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { guessTab, planGrades } from '../shared/sheet-grades.js';

const FILE = 'sheet-settings.json';
const SCRIPT_URL = /^https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+|macros)\/s\/[\w-]{20,200}\/exec$/;
const DEFAULTS = { column: 'Prov.', scale: 3 };

const MESSAGES = {
  key: 'O código colado na planilha é de outro Atlas. Copie o código de novo, cole no Apps Script e faça uma nova implantação.',
  active: 'O código não conseguiu abrir a planilha onde está. Confira se você o colou por Extensões › Apps Script, dentro da planilha das turmas. Se já estava lá, use a opção de copiar e colar.',
  tab: 'Não achei nesta aba o cabeçalho com Nº, Aluno e a coluna da nota.',
  changed: 'A planilha mudou enquanto você conferia. Nada foi gravado: confira de novo e envie.',
  formula: 'A coluna da nota tem fórmula em um dos alunos. Nada foi gravado, para não apagar a fórmula.',
};

export function openSheetSettings(dataDir, { secretBox } = {}) {
  const file = path.join(dataDir, FILE);
  const read = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch { return {}; } };
  const write = (data) => {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(data, null, 2), { mode: 0o600 });
    fs.renameSync(`${file}.tmp`, file);
  };
  const secretOf = (data) => { try { return data.keyEnc ? String(secretBox?.decrypt(data.keyEnc) ?? '') : data.key || ''; } catch { return ''; } };
  return {
    get() { const data = read(); return { ...DEFAULTS, ...data, key: secretOf(data) }; },
    // A chave nasce na primeira vez que o código é mostrado e fica a mesma até desligar a planilha.
    key() {
      const data = read();
      const saved = secretOf(data);
      if (saved) return saved;
      const key = crypto.randomBytes(24).toString('base64url');
      delete data.key; delete data.keyEnc;
      write({ ...data, ...(secretBox ? { keyEnc: secretBox.encrypt(key) } : { key }) });
      return key;
    },
    save(changes) { write({ ...read(), ...changes }); },
    clear() { fs.rmSync(file, { force: true }); },
  };
}

export function registerSheetRoutes({ route, readJson, HttpError, limit, settings, needExam, resultsFor, realOnly, addAudit, fetchImpl = fetch }) {
  const fail = (code, message) => new HttpError(422, code, message);
  const template = fs.readFileSync(new URL('./planilha.gs', import.meta.url), 'utf8');

  async function ask(config, payload) {
    let text;
    try {
      const response = await fetchImpl(config.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...payload, key: config.key, column: config.column }), signal: AbortSignal.timeout(45_000) });
      text = await response.text();
    } catch { throw fail('sheet_offline', payload.action === 'write' ? 'A conexão caiu durante o envio. Abra esta janela de novo para ver o que já está na planilha.' : 'Não consegui falar com a planilha. Confira a Internet e tente de novo.'); }
    let data;
    try { data = JSON.parse(text); } catch { data = null; }
    if (data?.atlas !== 1) throw fail('sheet_unreachable', 'O endereço respondeu, mas não é o código do Atlas. Na implantação, escolha “Executar como: Eu” e “Quem pode acessar: Qualquer pessoa”.');
    if (!data.ok) throw fail(`sheet_${data.code}`, MESSAGES[data.code] || `A planilha respondeu com erro: ${String(data.message || data.code).slice(0, 200)}`);
    return data;
  }
  const connected = () => { const config = settings.get(); if (!config.url || !config.key) throw fail('sheet_not_connected', 'Ligue o Atlas à sua planilha primeiro.'); return config; };
  const publicView = () => { const { url, key, column, scale, title } = settings.get(); return { connected: !!(url && key), title: title || '', column, scale }; };
  const classOf = (results) => results.find((r) => r.className)?.className || '';
  const plan = async (config, results, tab) => planGrades(results, (await ask(config, { action: 'read', tab })).rows, config.scale);

  route('GET', '/api/sheet', { admin: true }, () => publicView());
  route('GET', '/api/sheet/script', { admin: true }, () => ({ script: template.replace('__CHAVE__', settings.key()) }));
  route('PUT', '/api/sheet', { admin: true }, async ({ req }) => {
    limit(req, 'sheet', 30);
    const input = await readJson(req);
    const config = { ...settings.get(), key: settings.key() };
    if (input.url !== undefined) config.url = String(input.url).trim();
    config.column = String(input.column ?? config.column).trim();
    config.scale = Number(String(input.scale ?? config.scale).replace(',', '.'));
    if (!SCRIPT_URL.test(config.url || '')) throw fail('sheet_url', 'Cole o endereço do app da Web. Ele começa com https://script.google.com/ e termina com /exec.');
    if (!config.column || config.column.length > 60) throw fail('sheet_column', 'Escreva o título da coluna da nota, como aparece na planilha.');
    if (!(config.scale > 0 && config.scale <= 1000)) throw fail('sheet_scale', 'A nota máxima precisa ser um número maior que zero.');
    const { title, tabs } = await ask(config, { action: 'tabs' });
    if (!tabs.length) throw fail('sheet_no_tabs', `Nenhuma aba de “${title}” tem o cabeçalho com Nº, Aluno e ${config.column}`);
    settings.save({ url: config.url, column: config.column, scale: config.scale, title });
    return publicView();
  });
  route('DELETE', '/api/sheet', { admin: true }, () => { settings.clear(); return publicView(); });

  // Prévia: mostra o que mudaria. Não grava nada.
  route('GET', '/api/exams/:id/sheet', { admin: true }, async ({ req, params, url }) => {
    realOnly(); limit(req, 'sheet', 30);
    const results = resultsFor(needExam(params.id));
    const config = connected();
    const className = classOf(results);
    const { tabs } = await ask(config, { action: 'tabs' });
    const wanted = url.searchParams.get('tab') || config.tabs?.[className];
    const tab = tabs.includes(wanted) ? wanted : guessTab(className, tabs);
    return { ...publicView(), tabs, tab, ...(tab ? await plan(config, results, tab) : { items: [], skipped: [], absent: [] }) };
  });

  // Grava só os alunos que o professor deixou marcados, e só se a célula ainda está como ele viu.
  route('POST', '/api/exams/:id/sheet', { admin: true }, async ({ req, params }) => {
    realOnly(); limit(req, 'sheet', 30);
    const input = await readJson(req);
    const exam = needExam(params.id);
    const results = resultsFor(exam);
    const config = connected();
    const tab = String(input.tab || '');
    const chosen = new Map((Array.isArray(input.items) ? input.items : []).map((item) => [String(item?.number), item]));
    const { items } = await plan(config, results, tab);
    const send = items.filter((item) => chosen.has(item.number));
    if (!send.length) throw fail('sheet_empty', 'Escolha ao menos um aluno.');
    if (send.length !== chosen.size || send.some((item) => String(chosen.get(item.number).before) !== String(item.before) || chosen.get(item.number).grade !== item.grade)) throw fail('sheet_changed', MESSAGES.changed);
    const { written } = await ask(config, { action: 'write', tab, items: send.map(({ row, sheetName, before, grade }) => ({ row, sheetName, before, grade })) });
    const className = classOf(results);
    if (className) settings.save({ tabs: { ...config.tabs, [className]: tab } });
    addAudit('grades_sent_to_sheet', exam.id, `${written} nota(s) na aba ${tab}`);
    return { written, tab };
  });
}
