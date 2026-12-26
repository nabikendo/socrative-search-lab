import { h } from './dom.js';

// Menu suspenso: um botão que abre uma lista de ações. Abre para onde houver espaço e fecha ao escolher,
// ao clicar fora ou com Esc. Itens: um elemento (botão ou link), um texto (título do grupo) ou null/false.
export function menu(label, items, { className = 'btn quiet', aria = null, icon = false } = {}) {
  const list = h('div', { class: 'menu-list', onclick: (event) => { if (event.target.closest('button, a')) details.open = false; } },
    items.map((item) => (typeof item === 'string' ? h('div', { class: 'menu-head' }, item) : item)));
  const details = h('details', { class: 'menu', ontoggle: () => { if (details.open) place(details, list); }, onclick: (event) => { if (event.target === details) details.open = false; } },
    // o lado é escolhido antes de abrir: uma lista que passa da borda alargaria a página no celular
    h('summary', { class: `${className}${icon ? ' icon-only' : ''}`, 'aria-label': aria, onclick: () => { const at = details.getBoundingClientRect(); list.classList.toggle('end', at.left + at.width / 2 > innerWidth / 2); } }, label), list);
  return details;
}
// Botão dividido, só no estilo Material 3: [main] faz o mais comum e a seta abre as outras formas de fazer.
// No Liquid Glass o menu continua com o nome [label]; [main] com a classe m3-only só existe no botão dividido.
export const splitMenu = (main, label, items, { more = 'Outras formas', className = 'btn secondary' } = {}) =>
  h('div', { class: 'split' }, main, menu([h('span', { class: 'split-name' }, label), h('span', { class: 'sr-only split-more' }, more)], items, { className }));
// Botão + do celular: abre o que se cria nesta tela, perto do polegar. No computador, as mesmas ações ficam no alto.
export const fabMenu = (items, aria = 'Ações') =>
  h('div', { class: 'fab' }, menu(h('span', { class: 'fab-plus', 'aria-hidden': 'true' }), items, { className: 'btn fab-btn', icon: true, aria }));
export const moreMenu = (items) => menu(h('span', { class: 'dots', 'aria-hidden': 'true' }), items, { className: 'btn secondary more-btn', icon: true, aria: 'Mais ações' });
export const menuItem = (label, onclick, options = {}) => h('button', { class: `btn quiet${options.danger ? ' danger' : ''}`, type: 'button', title: options.title, onclick }, label);

function place(details, list) {
  const at = details.getBoundingClientRect();
  const bar = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--tabbar-h'), 10) || 0; // barra de abas do celular
  const below = innerHeight - bar - 24 - at.bottom;
  const above = at.top - 12;
  const down = below >= list.scrollHeight || below >= above;
  list.classList.toggle('down', down);
  const width = Math.min(document.documentElement.clientWidth, screen.width);
  list.classList.toggle('end', at.left + list.offsetWidth > width - 12);
  // botão no meio da tela: nem de um lado nem do outro a lista cabe inteira; ela anda o que faltar
  const left = at.left + list.offsetLeft;
  const shift = left < 8 ? 8 - left : Math.min(0, width - 8 - left - list.offsetWidth);
  list.style.translate = shift ? `${shift}px 0` : '';
  list.style.maxHeight = `${Math.max(180, (down ? below : above) - 8)}px`;
}
document.addEventListener('click', (event) => {
  for (const open of document.querySelectorAll('details.menu[open]')) if (!open.contains(event.target)) open.open = false;
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  for (const open of document.querySelectorAll('details.menu[open]')) { open.open = false; open.querySelector('summary')?.focus(); }
});
