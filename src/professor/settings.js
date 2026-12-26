import { api } from '../lib/api.js';
import { deviceAppearance, isDeviceAppearance, setAppearance } from '../lib/theme.js';
import { h, clear } from '../lib/dom.js';
import { notice } from './settings-kit.js';

let root;
let panel;
let preferences;
let current = null; // null = página inicial das configurações (grade)
let navigation = 0; // descarta renderizações antigas quando o professor troca de seção rapidamente

const appearanceKeys = new Set(['theme', 'fontSize', 'highContrast', 'compact', 'presentation']);
const appearance = [
  ['theme', 'Tema', 'select', [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']]],
  ['fontSize', 'Tamanho da fonte', 'select', [['small', 'Pequena'], ['medium', 'Média'], ['large', 'Grande']]],
  ['highContrast', 'Alto contraste', 'checkbox'],
  ['compact', 'Modo compacto', 'checkbox'],
  ['presentation', 'Modo apresentação', 'checkbox']];
const examDefaults = [
  ['examMinutes', 'Tempo da prova, em minutos (vazio: sem tempo contado)', 'number'],
  ['shuffle', 'Embaralhar questões', 'checkbox'],
  ['showAnswerKey', 'Mostrar gabarito após envio', 'checkbox'],
  ['deliverySound', 'Som ao receber uma entrega, com a tela Prova ou Resultados aberta', 'checkbox']];

// Ícones simples (traço), no estilo dos Ajustes do iPhone: um quadradinho colorido por seção.
const ICONS = {
  appearance: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor"/>',
  exams: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M9 8h6M9 12h6M9 16h3.5"/>',
  profiles: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.7-3.7 3.4-5.6 7-5.6s6.3 1.9 7 5.6"/>',
  ai: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z"/>',
  security: '<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="m9 12 2 2 4-4"/>',
  network: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.6 16a5 5 0 0 1 6.8 0"/><circle cx="12" cy="19" r="1" fill="currentColor"/>',
  backup: '<path d="M7 18a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.4 1.6A3.8 3.8 0 0 1 17 18z"/><path d="M12 11v5m-2.5-2.5L12 11l2.5 2.5"/>',
  data: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>',
  test: '<path d="M9 3h6M10 3v6L5 18.5A1.7 1.7 0 0 0 6.5 21h11a1.7 1.7 0 0 0 1.5-2.5L14 9V3"/><path d="M7.5 15h9"/>',
  about: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
};
// [id, título, descrição curta, grupo, cor]
const sections = [
  ['appearance', 'Aparência', 'Tema, fonte e contraste', 'Geral', 'blue'],
  ['exams', 'Provas', 'Tempo, embaralhar e gabarito', 'Geral', 'violet'],
  ['profiles', 'Perfis', 'Um perfil por professor', 'Conta', 'teal'],
  ['ai', 'Inteligência artificial', 'Provedores e modelos', 'Conta', 'pink'],
  ['security', 'Segurança', 'PIN, modo da rede e HTTPS', 'Rede e segurança', 'green'],
  ['about', 'Rede e sobre', 'Endereço dos alunos e versão', 'Rede e segurança', 'blue'],
  ['backup', 'Backup e privacidade', 'Cópias, restauração e histórico', 'Dados', 'teal'],
  ['data', 'Limpeza', 'Apagar ou redefinir dados', 'Dados', 'yellow'],
  ['test', 'Modo de teste', 'Ensaiar com dados fictícios', 'Dados', 'violet'],
];
const ALIASES = { general: 'appearance' };

const status = (message) => { const el = root?.querySelector('#settings-status'); if (el) el.textContent = message; };

async function save(key, value) {
  const before = { ...preferences };
  preferences[key] = value;
  if (appearanceKeys.has(key)) setAppearance({ [key]: value });
  // no app Android, a aparência é deste aparelho: não muda o computador nem os outros
  if (isDeviceAppearance(key)) { status('Preferência salva neste aparelho.'); return; }
  try { preferences = await api('/api/teacher-settings', { method: 'PUT', body: { [key]: value } }); status('Preferência salva.'); }
  catch (error) { preferences = before; if (appearanceKeys.has(key)) setAppearance({ [key]: before[key] }); status('Erro ao salvar: ' + error.message); showSection(current); }
}
function setting([key, label, type, options]) {
  const input = document.createElement(type === 'select' ? 'select' : 'input');
  input.id = 'setting-' + key;
  if (type === 'select') for (const [value, name] of options) input.append(h('option', { value }, name));
  else input.type = type;
  if (type === 'checkbox') input.checked = !!preferences[key]; else input.value = type === 'number' ? preferences[key] || '' : String(preferences[key]);
  if (type === 'number') { input.min = '1'; input.inputMode = 'numeric'; input.placeholder = 'Sem tempo contado'; input.max = '480'; input.step = '1'; }
  input.addEventListener('change', () => {
    const value = type === 'checkbox' ? input.checked : type === 'number' ? Number(input.value) : input.value;
    save(key, value);
  });
  return h('label', { class: type === 'checkbox' ? 'setting-check' : '' }, ...(type === 'checkbox' ? [input, document.createTextNode(label)] : [h('span', {}, label), input]));
}
const group = (title, children) => h('section', { class: 'settings-group' }, h('h2', { class: 'headline' }, title), h('div', { class: 'list' }, ...children));

async function loadNetwork(node) {
  const { urls } = await api('/api/network');
  node.textContent = urls.join(' · ') || 'Nenhum endereço de rede detectado';
}
async function renderAbout(target) {
  const network = h('p', { id: 'settings-network', class: 'caption' }, 'Carregando endereço…');
  const version = h('p', { id: 'settings-version' }, 'Atlas …');
  clear(target,
    group('Rede', [network, h('button', { class: 'btn secondary', type: 'button', onclick: () => loadNetwork(network).then(() => status('Endereços atualizados. O QR da prova usa o endereço atual.')).catch((error) => status(error.message)) }, 'Atualizar endereço e QR')]),
    group('Sobre', [version,
      h('a', { href: 'https://github.com/nabikendo/socrative-search-lab/releases' }, 'Changelog / versões'),
      h('a', { href: 'https://github.com/nabikendo/socrative-search-lab' }, 'Repositório GitHub')]));
  api('/api/version').then((info) => { version.textContent = `Atlas ${info.version}${info.desktop ? ' · aplicativo para computador' : ''}`; }).catch(() => { version.textContent = 'Atlas'; });
  await loadNetwork(network).catch((error) => status(error.message));
}

// Seções pesadas são carregadas só quando abertas (o painel do professor continua leve).
const renderers = {
  appearance: async (target) => clear(target, group('Aparência', appearance.map(setting)),
    isDeviceAppearance('theme') && h('p', { class: 'caption' }, 'Tema, fonte, contraste e modo compacto valem só neste aparelho. Também ficam nos Ajustes do aplicativo.')),
  exams: async (target) => clear(target, group('Padrões das provas novas', examDefaults.map(setting))),
  about: renderAbout,
  profiles: async (target) => (await import('./settings-profiles.js')).render(target, { status }),
  ai: async (target) => (await import('./settings-ai.js')).render(target, { status }),
  security: async (target) => (await import('./settings-security.js')).render(target, { status }),
  backup: async (target) => (await import('./settings-backup.js')).render(target, { status }),
  data: async (target) => (await import('./settings-data.js')).render(target, { status }),
  test: async (target) => (await import('./settings-testmode.js')).render(target, { status }),
};

export function mount(el) { root = el; }
// Permite que outras telas (ex.: Ajuda) abram as Configurações direto numa seção.
export function selectSection(id) { const key = ALIASES[id] || id; if (renderers[key]) current = key; }

const iconOf = (id, tone) => { const box = h('span', { class: `settings-icon tone-${tone}`, 'aria-hidden': 'true' }); box.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[id]}</svg>`; return box; };

// Página inicial: grade de cartões, agrupados (Geral, Conta, Rede e segurança, Dados).
function renderHome() {
  current = null;
  const groups = [...new Set(sections.map((s) => s[3]))];
  clear(root, h('div', { class: 'stack settings-home' },
    h('p', { id: 'settings-status', role: 'status', class: 'caption' }, 'As alterações são salvas na hora.'),
    groups.map((name) => h('section', { class: 'stack-s' },
      h('h2', { class: 'group-label' }, name),
      h('div', { class: 'tile-grid' }, sections.filter((s) => s[3] === name).map(([id, label, desc, , tone]) =>
        h('button', { type: 'button', class: 'tile settings-tile', dataset: { section: id }, onclick: () => showSection(id) },
          iconOf(id, tone), h('span', { class: 'stack-xs' }, h('strong', { class: 'tile-title' }, label), h('span', { class: 'caption' }, desc)))))))));
}

async function showSection(id) {
  const key = ALIASES[id] || id;
  if (!renderers[key]) return renderHome();
  current = key;
  const ticket = ++navigation;
  const [, label, , , tone] = sections.find((s) => s[0] === key);
  panel = h('div', { class: 'stack-s settings-section', id: 'settings-panel', dataset: { section: key } }, h('p', { class: 'caption' }, 'Carregando…'));
  clear(root, h('div', { class: 'stack settings-detail' },
    h('div', { class: 'settings-crumb' },
      h('button', { type: 'button', class: 'btn quiet back', onclick: () => { status(''); renderHome(); } }, '‹ Configurações'),
      h('div', { class: 'row' }, iconOf(key, tone), h('h2', { class: 'title-m' }, label))),
    h('p', { id: 'settings-status', role: 'status', class: 'caption' }, ''),
    panel));
  window.scrollTo(0, 0);
  try { await renderers[key](panel); }
  catch (error) { if (ticket === navigation) clear(panel, notice(error.message, 'danger')); }
}

function render() { return current ? showSection(current) : renderHome(); }

export async function activate() {
  try {
    preferences = await api('/api/teacher-settings');
    // As preferências do servidor são a referência do perfil do professor; no app Android, vale antes o que foi escolhido no aparelho.
    preferences = { ...preferences, ...deviceAppearance() };
    setAppearance(Object.fromEntries([...appearanceKeys].map((key) => [key, preferences[key]])), { remember: false });
    await render();
  } catch (error) { clear(root, h('p', { class: 'error', role: 'alert' }, error.message)); }
}
// Ao sair da aba, a próxima visita começa pela grade.
export function deactivate() { current = null; }
