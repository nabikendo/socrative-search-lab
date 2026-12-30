import { api, downloadFile } from '../lib/api.js';
import { $, $$, h, clear, toast } from '../lib/dom.js';
import { initializeThemeButton } from '../lib/theme.js';
import * as roster from './roster.js';
import * as exam from './exam.js';
import * as results from './results.js';
import * as help from './help.js';
import * as bank from './bank.js';
import * as descriptors from './descriptor-lab.js';
import * as enem from './enem.js';
import * as settings from './settings.js';
import * as home from './home.js';
import { maybeWelcome, showWelcome } from './welcome.js';
import { selectSection } from './settings.js';
import { initSearch } from './search.js';
import { arrive, bloom, revealDetails, swapText } from '../lib/motion.js';
import { lens } from '../lib/lens.js';
import { holdDroplet } from '../lib/droplet.js';
import { onPhone, pageReady } from './phone.js';

// Chegou aqui = todos os módulos carregaram: tira o aviso "Carregando…" (se um módulo falhar, ele permanece visível).
document.getElementById('boot')?.remove();

const tabs = { inicio: home, turma: roster, prova: exam, banco: bank, enem, descritores: descriptors, resultados: results, ajuda: help, configuracoes: settings };

// Cada aba precisa de sua seção no HTML. Se alguma faltar, cria-a em vez de quebrar todas as outras abas.
for (const name of Object.keys(tabs)) {
  if ($(`#tab-${name}`)) continue;
  const section = document.createElement('section');
  section.id = `tab-${name}`;
  section.hidden = true;
  $('#app main').append(section);
}

function showTabError(name, error) {
  console.error(`Aba ${name}:`, error);
  clear($(`#tab-${name}`), h('div', { class: 'notice danger', role: 'alert' }, `Não consegui carregar esta aba: ${error?.message || 'erro inesperado'}. Feche e abra o Atlas; se continuar, veja Ajuda › Testar a conexão.`));
}
initializeThemeButton();
let mounted = false;
let active = null;

// pinNeeded: aparelhos da rede precisam do PIN; neste computador basta entrar (a menos que o PIN seja exigido nas configurações).
let pinNeeded = true;
function showLogin(needsPin = pinNeeded) {
  pinNeeded = needsPin;
  active?.deactivate?.();
  active = null;
  $('#app').hidden = true;
  $('#login').hidden = false;
  $('#pin-block').hidden = !needsPin;
  $('#login-lead').textContent = needsPin ? 'Digite o PIN do professor para entrar neste aparelho.' : 'Suas provas, turmas e resultados em um só lugar.';
  $('#login-submit').textContent = needsPin ? 'Entrar' : 'Começar';
  $('#login-error').textContent = '';
  $('#pin').value = '';
  (needsPin ? $('#pin') : $('#login-submit')).focus();
  pageReady();
}

// Aviso fixo enquanto o modo de teste estiver ativo: os dados mostrados são fictícios.
async function syncTestBanner() {
  $('#test-banner')?.remove();
  document.documentElement.style.removeProperty('--test-banner-h');
  try {
    if (!(await api('/api/test-mode')).active) return;
    const leave = h('button', { class: 'btn quiet', type: 'button', onclick: async () => { await api('/api/test-mode', { method: 'POST', body: { action: 'exit' } }); location.reload(); } }, 'Sair do teste');
    $('#app').prepend(h('div', { id: 'test-banner', class: 'test-banner', role: 'status' }, h('span', { title: 'Nada aqui afeta seus dados reais.' }, 'Modo de teste · dados fictícios'), leave));
    // A barra do topo fica logo abaixo do aviso (os dois são fixos ao rolar).
    const banner = $('#test-banner');
    const fit = () => document.documentElement.style.setProperty('--test-banner-h', `${banner.offsetHeight}px`);
    fit(); new ResizeObserver(fit).observe(banner);
  } catch { /* sem o aviso, o painel continua funcionando */ }
}

async function showApp() {
  $('#login').hidden = true;
  $('#app').hidden = false;
  if (!mounted) {
    for (const [name, module] of Object.entries(tabs)) module.mount($(`#tab-${name}`));
    mounted = true;
  }
  sessionStorage.removeItem('atlas.loggedOut');
  syncTestBanner();
  const { roster: students } = await api('/api/roster');
  // o app Android abre direto numa seção: #configuracoes/backup
  const [tab, section] = location.hash.slice(1).split('/');
  if (tab === 'configuracoes' && section) selectSection(section);
  openTab(Object.hasOwn(tabs, tab) ? tab : students.length || onPhone() ? 'inicio' : 'turma');
  maybeWelcome({ goto: openTab, selectSection });
}

const TITLES = { inicio: 'Início', turma: 'Turma', prova: 'Provas', banco: 'Banco', enem: 'ENEM', descritores: 'Descritores', resultados: 'Resultados', ajuda: 'Ajuda', configuracoes: 'Ajustes' };
// Telas dentro de outras: no celular, a barra marca a principal e a seta do alto volta para ela.
const GROUP = { banco: 'prova', enem: 'prova', descritores: 'prova', ajuda: 'configuracoes' };
const phone = matchMedia('(max-width: 720px)');
const parentOf = (name) => (phone.matches || name === 'ajuda' ? GROUP[name] : undefined);
let current = null;

// Marca a seção aberta e leva a gota de vidro até ela.
function markTabs(name) {
  for (const button of $$('.rail [data-tab]')) button.setAttribute('aria-selected', String(button.dataset.tab === (parentOf(name) ?? name)));
  $('.rail-tabs').setAttribute('aria-orientation', phone.matches ? 'horizontal' : 'vertical');
  moveDroplet();
}
function moveDroplet() {
  const droplet = $('.droplet');
  const on = $('.rail-tabs [aria-selected="true"]');
  droplet.classList.toggle('on', !!on?.offsetWidth);
  if (!on?.offsetWidth) return;
  Object.assign(droplet.style, { width: `${on.offsetWidth}px`, height: `${on.offsetHeight}px`, transform: `translate(${on.offsetLeft}px, ${on.offsetTop}px)` });
}
new ResizeObserver(moveDroplet).observe($('.rail-tabs'));
lens($('.rail .tabs-wrap'));
// A gota só sobe no celular, no estilo de vidro e sem pedido de menos movimento, menos transparência ou mais contraste.
const calm = ['(prefers-reduced-motion: reduce)', '(prefers-reduced-transparency: reduce)', '(prefers-contrast: more)'].map((query) => matchMedia(query));
holdDroplet($('.rail-tabs'), {
  enabled: () => phone.matches && !calm.some((query) => query.matches) && document.documentElement.dataset.style !== 'material' && !('highContrast' in document.documentElement.dataset),
  pick: (button) => { if (button.getAttribute('aria-selected') === 'true') moveDroplet(); else openTab(button.dataset.tab); },
  settle: moveDroplet,
});
lens($('.droplet'), { edge: 7, bend: 5 });
phone.addEventListener('change', () => { if (current) { markTabs(current); drawHeader(current, shown.options); } });
window.addEventListener('atlas:appearance-changed', moveDroplet);

// Ordem das telas na barra: a que chega vem do lado em que fica.
const ORDER = ['inicio', 'turma', 'prova', 'banco', 'enem', 'descritores', 'resultados', 'ajuda', 'configuracoes'];

// O alto da tela. Cada tela manda o seu (lib/screen.js); o que ela não disser vale o padrão.
let shown = {};
function drawHeader(name, options = {}) {
  const { title, note, back, actions = [], detail = false, x = 0 } = options;
  const parent = parentOf(name);
  shown = { options, back: back ?? (parent && (() => openTab(parent))) };
  // Início recebe a pessoa pelo período do dia e mostra a data; as outras telas têm só o nome.
  const today = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const line = note ?? (name === 'inicio' ? today.charAt(0).toUpperCase() + today.slice(1) : '');
  swapText($('#page-title'), title ?? (name === 'inicio' ? home.greeting() : TITLES[name] ?? 'Atlas'), { x });
  $('#page-date').textContent = line;
  $('#page-date').hidden = !line;
  $('#page-back').hidden = !shown.back;
  $('#page-back').setAttribute('aria-label', `Voltar para ${TITLES[back ? name : parent] ?? 'a tela anterior'}`);
  const own = actions.filter(Boolean);
  clear($('#page-actions'), own);
  $('#page-actions').hidden = !own.length;
  $('.topbar').classList.toggle('detail', detail);
  $('.topbar').dataset.tab = name;
}
window.addEventListener('atlas:header', ({ detail: { tab, ...options } }) => { if (tab === current) drawHeader(tab, options); });
$('#page-back').addEventListener('click', () => shown.back?.());

function openTab(name) {
  active?.deactivate?.();
  const side = current && current !== name ? Math.sign(ORDER.indexOf(name) - ORDER.indexOf(current)) : 0;
  current = name;
  markTabs(name);
  for (const key of Object.keys(tabs)) $(`#tab-${key}`).hidden = key !== name;
  active = tabs[name];
  drawHeader(name, { x: side * 16 });
  $('#page-count').hidden = true;
  document.title = `${TITLES[name] ?? 'Professor'} — Atlas`;
  document.querySelector('.shell')?.scrollTo?.(0, 0);
  window.scrollTo(0, 0);
  history.replaceState(null, '', `#${name}`);
  // um erro ao carregar uma aba aparece nela, em vez de deixá-la em branco
  Promise.resolve().then(() => active.activate?.()).catch((error) => showTabError(name, error)).then(pageReady);
  // no celular a barra é horizontal; no computador, a lista de seções é vertical
  if (side) arrive($(`#tab-${name}`), phone.matches ? { x: side * 28 } : { y: side * 16 });
}

initSearch($('#search-open'));
// querySelectorAll returns the iterable collection of tab buttons.
for (const button of document.querySelectorAll('[data-tab]')) button.addEventListener('click', () => openTab(button.dataset.tab));

$('#login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  $('#login-error').textContent = '';
  try {
    if (pinNeeded) await api('/api/auth/login', { method: 'POST', body: { pin: $('#pin').value.trim() } });
    else await api('/api/auth/local', { method: 'POST' });
    await showApp();
  } catch (error) { $('#login-error').textContent = error.message; }
});
window.addEventListener('atlas:logout', async () => { await api('/api/auth/logout', { method: 'POST' }).catch(() => {}); sessionStorage.setItem('atlas.loggedOut', '1'); await start(); });
window.addEventListener('atlas:auth-required', () => start());
// Botão Voltar do Android: fecha o que estiver aberto por cima ou volta para o Início; false = pode sair do app.
window.atlasBack = () => {
  const dialog = [...document.querySelectorAll('dialog[open]')].pop();
  if (dialog) { if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close(); return true; }
  const menu = document.querySelector('.menu[open], .kebab[open]');
  if (menu) { menu.open = false; return true; }
  if ($('#app').hidden) return false;
  if (shown.back) { shown.back(); return true; }
  if (current === 'inicio') return false;
  openTab('inicio');
  return true;
};
window.addEventListener('atlas:welcome', () => showWelcome({ goto: openTab, selectSection }));

// Links de download do painel (CSV, XLSX, PDF, backup, chamada…) baixam sem sair da tela.
// Se o servidor recusar (modo de teste, sessão expirada, prova apagada), mostra o aviso em vez de
// trocar o painel por uma página com o JSON do erro — no app instalado não havia como voltar.
document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a[href^="/api/"]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  downloadFile(link.getAttribute('href')).catch((error) => toast(error.message));
});
window.addEventListener('atlas:goto', (event) => openTab(event.detail));
// Quantos alunos, provas ou questões há na tela aberta: aparece numa flor ao lado do título, no estilo Material 3.
window.addEventListener('atlas:count', ({ detail: { tab, value, label } }) => {
  if (tab !== current) return;
  const badge = $('#page-count');
  const isNew = badge.hidden && value;
  badge.hidden = !value;
  if (isNew) bloom(badge);
  badge.textContent = value > 9999 ? '9999+' : String(value);
  badge.classList.toggle('long', value > 999);
  badge.setAttribute('aria-label', label);
});
revealDetails();

// Entra sozinho neste computador; pede o PIN só em aparelhos da rede (ou se o professor exigir nas configurações).
async function start() {
  try {
    const status = await api('/api/auth/status');
    if (status.authenticated) { await showApp(); return; }
    if (!status.pinRequired && !sessionStorage.getItem('atlas.loggedOut')) {
      try { await api('/api/auth/local', { method: 'POST' }); await showApp(); return; } catch { /* cai na tela de entrada */ }
    }
    showLogin(status.pinRequired);
  } catch { showLogin(true); }
}
start();
