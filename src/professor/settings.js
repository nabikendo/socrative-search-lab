import { api } from '../lib/api.js';
import { deviceAppearance, iconUrl, isDeviceAppearance, setAppearance } from '../lib/theme.js';
import { APP_ICONS } from '../../shared/app-icons.js';
import { h, clear } from '../lib/dom.js';
import { arrive } from '../lib/motion.js';
import { setHeader } from '../lib/screen.js';
import { notice } from './settings-kit.js';
import { onPhone, updateCard } from './phone.js';

let root;
let panel;
let preferences;
let current = null; // null = página inicial das configurações (lista)
let navigation = 0; // descarta renderizações antigas quando o professor troca de seção rapidamente

const appearanceKeys = new Set(['style', 'icon', 'theme', 'fontSize', 'highContrast', 'compact', 'presentation']);
const reading = [
  ['highContrast', 'Alto contraste', 'checkbox'],
  ['compact', 'Modo compacto', 'checkbox'],
  ['presentation', 'Modo apresentação', 'checkbox']];
const examDefaults = [
  ['examMinutes', 'Tempo da prova, em minutos (vazio: sem tempo contado)', 'number'],
  ['shuffle', 'Embaralhar questões', 'checkbox'],
  ['showAnswerKey', 'Mostrar gabarito após envio', 'checkbox']];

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
  sound: '<path d="M6.5 17V11a5.5 5.5 0 0 1 11 0v6l1.5 1.5H5z"/><path d="M10.2 21h3.6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.3a2.6 2.6 0 0 1 5 .9c0 1.8-2.5 2.2-2.5 3.8M12 17.2h.01"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"/>',
};
// [id, título, descrição curta, grupo, cor, valor atual (no lugar da descrição)]
const sections = [
  ['appearance', 'Aparência', 'Estilo, ícone, tema e letra', 'Geral', 'blue', () => (preferences.style === 'material' ? 'Material 3' : 'Liquid Glass')],
  ['exams', 'Provas', 'Tempo, embaralhar e gabarito', 'Geral', 'violet', () => (preferences.examMinutes ? `${preferences.examMinutes} min` : 'Sem tempo')],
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
// Escolha única com botões lado a lado (tema, tamanho da letra). As setas mudam a opção, como num grupo de rádio.
function radios(name, label, className, options) {
  const choose = (value) => { if (preferences[name] !== value) save(name, value); for (const item of box.children) mark(item); };
  const mark = (item) => { const on = item.dataset.value === preferences[name]; item.setAttribute('aria-checked', String(on)); item.tabIndex = on ? 0 : -1; };
  const box = h('div', { class: className, id: 'setting-' + name, role: 'radiogroup', 'aria-label': label }, options.map(([value, ...content]) =>
    h('button', { type: 'button', role: 'radio', dataset: { value }, onclick: () => choose(value) }, content)));
  box.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const items = [...box.children];
    const next = items[(items.findIndex((item) => item.dataset.value === preferences[name]) + step + items.length) % items.length];
    choose(next.dataset.value); next.focus();
  });
  for (const item of box.children) mark(item);
  return box;
}
// Miniatura desenhada em CSS: a barra flutuante de vidro ou a barra cheia do Material.
const stylePreview = (id) => h('span', { class: `style-preview ${id}`, 'aria-hidden': 'true' }, h('i', { class: 'card-a' }), h('i', { class: 'card-b' }), h('i', { class: 'bar' }, h('i'), h('i'), h('i')));
function renderAppearance(target) {
  const phoneApp = isDeviceAppearance('theme');
  const computer = globalThis.navigator?.userAgent.includes('Electron');
  clear(target,
    group('Estilo', [radios('style', 'Estilo', 'style-choice', [
      ['glass', stylePreview('glass'), h('strong', {}, 'Liquid Glass'), h('span', { class: 'caption' }, 'Barras de vidro, como no iPhone')],
      ['material', stylePreview('material'), h('strong', {}, 'Material 3'), h('span', { class: 'caption' }, 'Como no Android')]])]),
    group('Ícone do app', [radios('icon', 'Ícone do app', 'icon-choice', APP_ICONS.map(({ id, name }) => [id, h('img', { src: iconUrl(id), alt: '', width: 64, height: 64 }), h('span', {}, name)]))]),
    h('p', { class: 'caption settings-note' }, phoneApp ? 'O ícone do celular muda quando você sai do aplicativo. Se o atalho sumir, coloque de novo pela lista de aplicativos.'
      : computer ? 'Muda aqui e na janela do Atlas. O atalho da área de trabalho continua com o ícone Prova.' : 'Muda aqui e na aba do navegador.'),
    group('Tema', [radios('theme', 'Tema', 'segmented wide', [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']])]),
    group('Tamanho da letra', [radios('fontSize', 'Tamanho da letra', 'segmented wide', [['small', 'Pequena'], ['medium', 'Média'], ['large', 'Grande']])]),
    group('Leitura', reading.map(setting)),
    phoneApp && h('p', { class: 'caption settings-note' }, 'Só o modo apresentação vale também em outros aparelhos. O resto fica neste celular e aparece nos Ajustes do aplicativo.'));
}
const group = (title, children) => h('section', { class: 'settings-group' }, h('h2', { class: 'headline' }, title), h('div', { class: 'list' }, ...children));

async function loadNetwork(node) {
  const { urls } = await api('/api/network');
  node.textContent = urls.join(' · ') || 'Nenhum endereço de rede detectado';
}
async function renderAbout(target) {
  const network = h('p', { id: 'settings-network', class: 'caption' }, 'Carregando endereço…');
  const version = onPhone() ? updateCard({ always: true }) : h('p', { id: 'settings-version' }, 'Atlas …');
  clear(target,
    group('Rede', [network, h('button', { class: 'btn secondary', type: 'button', onclick: () => loadNetwork(network).then(() => status('Endereços atualizados. O QR da prova usa o endereço atual.')).catch((error) => status(error.message)) }, 'Atualizar endereço e QR')]),
    group('Sobre', [version,
      h('a', { href: 'https://github.com/nabikendo/socrative-search-lab/releases' }, 'Novidades de cada versão'),
      h('a', { href: 'https://github.com/nabikendo/socrative-search-lab' }, 'Código no GitHub')]));
  if (!onPhone()) api('/api/version').then((info) => { version.textContent = `Atlas ${info.version}${info.desktop ? ' · aplicativo para computador' : ''}`; }).catch(() => { version.textContent = 'Atlas'; });
  await loadNetwork(network).catch((error) => status(error.message));
}

// Seções pesadas são carregadas só quando abertas (o painel do professor continua leve).
const renderers = {
  appearance: async (target) => renderAppearance(target),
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
// Permite que outras telas (ex.: Ajuda) abram os Ajustes direto numa seção.
export function selectSection(id) { const key = ALIASES[id] || id; if (renderers[key]) current = key; }

const iconOf = (id, tone) => { const box = h('span', { class: `settings-icon tone-${tone}`, 'aria-hidden': 'true' }); box.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[id]}</svg>`; return box; };

const row = (id, label, desc, tone, run, { last = false, value } = {}) => h('button', { type: 'button', class: 'list-row clickable go settings-row', dataset: last ? {} : { section: id }, onclick: run },
  iconOf(id, tone), h('span', { class: 'grow' }, h('strong', { class: 'tile-title' }, label), !value && h('span', { class: 'caption' }, desc)), value && h('span', { class: 'row-value' }, value));
const switchRow = (key, icon, label, desc, tone) => h('label', { class: 'list-row settings-row' },
  iconOf(icon, tone), h('span', { class: 'grow' }, h('strong', { class: 'tile-title' }, label), h('span', { class: 'caption' }, desc)),
  h('input', { type: 'checkbox', class: 'switch', id: 'setting-' + key, checked: !!preferences[key], onchange: (event) => save(key, event.target.checked) }));
// Página inicial: lista agrupada, como nos Ajustes do celular.
function renderHome() {
  current = null;
  setHeader('configuracoes');
  const groups = [...new Set(sections.map((s) => s[3]))];
  clear(root, h('div', { class: 'settings-home' },
    h('p', { id: 'settings-status', role: 'status', class: 'sr-only' }, ''),
    groups.map((name) => h('section', {},
      h('h2', { class: 'group-label' }, name),
      h('div', { class: 'list' },
        sections.filter((s) => s[3] === name).map(([id, label, desc, , tone, value]) => row(id, label, desc, tone, () => { scroll = window.scrollY; showSection(id); arrive(root, { x: 28 }); }, { value: value?.() })),
        name === 'Geral' && switchRow('deliverySound', 'sound', 'Som de entrega', 'Toca em Provas e em Resultados', 'pink')))),
    h('section', {},
      h('h2', { class: 'group-label' }, 'Suporte'),
      h('div', { class: 'list' },
        row('help', 'Ajuda', 'Primeiros passos, conexão e dúvidas', 'blue', () => window.dispatchEvent(new CustomEvent('atlas:goto', { detail: 'ajuda' })), { last: true }),
        row('logout', 'Sair do painel', 'Pede para entrar de novo neste aparelho', 'gray', () => window.dispatchEvent(new CustomEvent('atlas:logout')), { last: true })))));
}
let scroll = 0; // onde a lista estava quando a seção foi aberta
function leaveSection() {
  navigation += 1;
  renderHome();
  window.scrollTo(0, scroll);
  arrive(root, { x: -28 });
}

async function showSection(id) {
  const key = ALIASES[id] || id;
  if (!renderers[key]) return renderHome();
  current = key;
  const ticket = ++navigation;
  const [, label] = sections.find((s) => s[0] === key);
  setHeader('configuracoes', { detail: true, title: label, back: leaveSection });
  panel = h('div', { class: 'stack-s settings-section', id: 'settings-panel', dataset: { section: key } }, h('p', { class: 'caption' }, 'Carregando…'));
  clear(root, h('div', { class: 'stack settings-detail' }, h('p', { id: 'settings-status', role: 'status', class: 'caption' }, ''), panel));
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
// Ao sair da aba, a próxima visita começa pela lista.
export function deactivate() { current = null; scroll = 0; }
