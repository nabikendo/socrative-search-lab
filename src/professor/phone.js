import { askYesNo } from '../lib/ask.js';
import { h, clear, toast } from '../lib/dom.js';

// O Atlas dentro do aplicativo Android. O app abre direto no painel, atendendo só o próprio celular; "Ligar o Atlas"
// deixa os alunos entrarem. Também é por aqui que o app procura, baixa e instala a versão nova. Quem faz tudo isso é o
// app (AppActivity.java), pela ponte AtlasPhone; no computador e nos outros aparelhos ela não existe, e nada aparece.
const bridge = () => globalThis.AtlasPhone;
export const onPhone = () => typeof bridge()?.state === 'function';
const EMPTY = { lan: 'off', running: false, problem: '', addresses: [], pin: '', update: null };
export function phoneState() {
  try { return { ...EMPTY, ...JSON.parse(bridge()?.state?.() || '{}') }; } catch { return EMPTY; }
}
const isOn = () => phoneState().lan === 'on';

/** O Início já apareceu: o app tira a tela de abertura. */
export const pageReady = () => requestAnimationFrame(() => requestAnimationFrame(() => bridge()?.ready?.()));

/**
 * Liga para os alunos e espera o app confirmar. Abrir uma prova ou um quiz chama isto: sem ligar, ninguém entraria.
 * Devolve true se já dá para entrar (ou se não é o celular, onde não há o que ligar).
 */
export function turnOn() {
  if (!onPhone() || isOn()) return Promise.resolve(true);
  bridge().open();
  return new Promise((resolve) => {
    const finish = (value) => { window.removeEventListener('atlas:phone', check); clearTimeout(limit); resolve(value); };
    const check = () => { const { lan } = phoneState(); if (lan === 'on') finish(true); else if (lan === 'off') finish(false); };
    const limit = setTimeout(() => finish(isOn()), 20000);
    window.addEventListener('atlas:phone', check);
  });
}

const icon = (paths) => { const box = h('span', { class: 'phone-icon', 'aria-hidden': 'true' }); box.innerHTML = `<svg viewBox="0 0 24 24">${paths}</svg>`; return box; };
const POWER = '<path d="M12 3.5v8"/><path d="M7 6.6a8 8 0 1 0 10 0"/>';
const DOWNLOAD = '<path d="M12 4v10.5m-4.2-4L12 14.7l4.2-4.2"/><path d="M5 19.5h14"/>';

/**
 * Um cartão que se refaz sozinho quando o app avisa que algo mudou. pick escolhe o que interessa a ele: enquanto isso
 * não muda, os botões continuam os mesmos, e um toque no meio de um download não se perde.
 */
function live(className, pick, draw, patch) {
  const box = h('section', { class: className });
  let last = '';
  const update = () => {
    if (last && !box.isConnected) { window.removeEventListener('atlas:phone', update); return; }
    const state = phoneState();
    const now = JSON.stringify([pick(state), box.dataset.live]);
    if (now !== last) {
      last = now;
      const focused = box.contains(document.activeElement);
      draw(box, state);
      if (focused) box.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
    }
    patch?.(box, state);
  };
  window.addEventListener('atlas:phone', update);
  update();
  box.refresh = update;
  return box;
}

async function turnOff() {
  const sure = await askYesNo('Os alunos perdem a conexão com a prova. O que já responderam continua guardado.', { title: 'Desligar o Atlas?', okLabel: 'Desligar', danger: true });
  if (sure) bridge().close();
}

/** O cartão de ligar, no alto do Início. */
export function powerCard() {
  const card = live('phone-card', ({ lan, addresses, pin, problem }) => [lan, addresses, pin, problem], (box, state) => {
    const { lan, addresses, pin, problem } = state;
    const waiting = box.dataset.live === 'true'; // há prova aberta e os alunos não conseguem entrar
    const on = lan === 'on' || lan === 'closing';
    box.classList.toggle('on', on);
    box.classList.toggle('waiting', waiting && !on);
    const connect = h('button', { class: 'btn quiet phone-connect', type: 'button', onclick: () => bridge().connect() }, 'Conectar ao computador');
    if (!on) {
      clear(box,
        h('div', { class: 'phone-head' }, icon(POWER), h('div', { class: 'grow' },
          h('h2', { class: 'headline' }, waiting ? 'Os alunos não conseguem entrar' : 'Atlas só neste celular'),
          h('p', { class: 'caption', role: 'status' }, problem || (waiting ? 'Há uma prova aberta, mas o Atlas está desligado.' : 'Prepare tudo com calma e ligue na hora da prova.')))),
        h('button', { class: 'btn big phone-power', type: 'button', disabled: lan === 'opening', onclick: () => bridge().open() }, lan === 'opening' ? 'Ligando…' : 'Ligar o Atlas'),
        connect);
      return;
    }
    const address = addresses[0]?.replace('http://', '');
    clear(box,
      h('div', { class: 'phone-head' }, icon(POWER), h('div', { class: 'grow' },
        h('h2', { class: 'headline' }, 'Atlas ligado'),
        h('p', { class: 'caption', role: 'status' }, address ? 'Os alunos, no mesmo Wi-Fi, abrem no navegador:' : 'Conecte o celular ao Wi-Fi da sala ou ligue o roteador do celular.')),
      h('button', { class: 'btn secondary sm', type: 'button', disabled: lan === 'closing', onclick: turnOff }, 'Desligar')),
      address && h('p', { class: 'phone-address' }, address),
      pin && h('p', { class: 'caption' }, 'Para abrir este painel em outro aparelho, o PIN é ', h('strong', {}, pin), '.'));
  });
  card.setAttribute('aria-label', 'Ligar o Atlas');
  return card;
}

/** Versão nova: baixar, acompanhar e instalar, tudo aqui dentro. always: em Configurações, mostra também a versão instalada. */
export function updateCard({ always = false } = {}) {
  const pick = ({ update, lan }) => ({ ...update, percent: 0, busy: lan !== 'off' });
  const progress = (box, { update }) => {
    const bar = box.querySelector('.progress');
    if (!bar) return;
    bar.setAttribute('aria-valuenow', String(update.percent));
    bar.firstElementChild.style.width = `${update.percent}%`;
    box.querySelector('.phone-percent').textContent = `Baixando… ${update.percent}%`;
  };
  return live(always ? 'phone-update stack-s' : 'phone-card phone-update', pick, (box, { update, lan }) => {
    const { installed = '', version = '', megabytes = 0, phase = 'idle', message = '', allowed = true } = update ?? {};
    box.hidden = !always && !version;
    const busy = lan !== 'off';
    const action = (label, run) => h('button', { class: 'btn', type: 'button', disabled: busy, onclick: run }, label);
    if (!version) {
      clear(box, h('p', {}, `Atlas ${installed}`), message && h('p', { class: 'caption', role: 'status' }, message),
        h('button', { class: 'btn secondary', type: 'button', disabled: phase === 'checking', onclick: () => bridge().checkUpdate() }, phase === 'checking' ? 'Buscando…' : 'Buscar atualização'));
      return;
    }
    const size = megabytes ? ` · ${megabytes} MB` : '';
    const text = message || (busy ? 'Desligue o Atlas para atualizar: instalar fecha o aplicativo.'
      : phase !== 'ready' ? `Suas provas e turmas continuam aqui${size}.`
        : allowed ? 'Já está no celular. O Android pede a sua confirmação.'
          : 'Na primeira vez, o Android pede que você permita que o Atlas instale a própria atualização. Ligue a chave e volte.');
    clear(box,
      h('div', { class: 'phone-head' }, icon(DOWNLOAD), h('div', { class: 'grow' },
        h('h2', { class: 'headline' }, phase === 'ready' ? `Atlas ${version} pronto para instalar` : `Atlas ${version} disponível`),
        phase === 'downloading' ? h('p', { class: 'caption phone-percent' }) : h('p', { class: 'caption', role: 'status' }, text))),
      phase === 'downloading' && h('div', { class: 'progress wavy moving', role: 'progressbar', 'aria-label': 'Baixando a versão nova', 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('div')),
      h('div', { class: 'row phone-actions' },
        phase === 'downloading' ? h('button', { class: 'btn secondary', type: 'button', onclick: () => bridge().cancelUpdate() }, 'Cancelar')
          : phase === 'ready' ? action('Instalar', () => bridge().installUpdate())
            : action(phase === 'failed' ? 'Tentar de novo' : 'Atualizar', () => bridge().downloadUpdate())));
  }, progress);
}

/** Depois de abrir a prova ou o quiz: liga e conta o que aconteceu. */
export async function openRoom(message) {
  if (!onPhone() || isOn()) { toast(message); return; }
  toast(await turnOn() ? `${message} · Atlas ligado` : `${message}. Não consegui ligar o Atlas: tente pelo Início.`);
}
