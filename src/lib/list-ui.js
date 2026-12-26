import { h } from './dom.js';
import { icon } from './screen.js';

// As peças das telas de lista (Provas, Resultados, Turma e Banco): busca, filtros e a janela de filtros.

/** Campo de busca em cápsula. `extra`: um botão ao lado, como no computador. */
export function searchBar({ id, label, value = '', oninput, extra }) {
  const input = h('input', { id, type: 'search', value, placeholder: label, 'aria-label': label, autocomplete: 'off', enterkeyhint: 'search', oninput });
  // Enter no teclado do celular só recolhe o teclado: a lista já foi filtrada enquanto a pessoa digitava
  input.addEventListener('keydown', (event) => { if (event.key === 'Enter') input.blur(); });
  return h('div', { class: 'list-tools' }, h('label', { class: 'search-field' }, icon('search'), input), extra);
}

/**
 * Fileira de cápsulas, uma escolhida por vez, que desliza para o lado quando não cabe.
 * O toque só troca a marca: a fileira continua no lugar em que a pessoa a deixou.
 */
export function chips({ label, options, value, onchange, before }) {
  const row = h('div', { class: 'chip-row', role: 'group', 'aria-label': label }, before,
    options.map(([key, text]) => h('button', { type: 'button', class: 'filter-chip', 'aria-pressed': String(key === value), dataset: { value: key }, onclick: (event) => {
      for (const chip of row.querySelectorAll('.filter-chip')) chip.setAttribute('aria-pressed', String(chip === event.currentTarget));
      reveal(row, event.currentTarget);
      onchange(key);
    } }, text)));
  requestAnimationFrame(() => { const on = row.querySelector('[aria-pressed="true"]'); if (on) reveal(row, on, 'auto'); });
  return row;
}
// Traz a cápsula escolhida para dentro da fileira, sem mexer na página.
function reveal(row, chip, behavior = 'smooth') {
  const [left, right] = [chip.offsetLeft - row.offsetLeft - 20, chip.offsetLeft - row.offsetLeft + chip.offsetWidth + 20];
  if (left < row.scrollLeft) row.scrollTo?.({ left, behavior });
  else if (right > row.scrollLeft + row.clientWidth) row.scrollTo?.({ left: right - row.clientWidth, behavior });
}

/** "Filtros": abre a janela com as escolhas que não cabem na fileira. */
export const filterButton = (active, onclick) => h('button', { type: 'button', class: `filter-open${active ? ' on' : ''}`, 'aria-haspopup': 'dialog', onclick },
  icon('filter'), active ? `Filtros (${active})` : 'Filtros');

/** sections: [{ title, all, options: [[valor, nome]], value, onchange }]. Poucas opções viram cápsulas; muitas, uma lista. */
export function openFilters(sections, { onclear } = {}) {
  const dialog = h('dialog', { class: 'action-dialog filter-dialog', 'aria-label': 'Filtros' },
    h('h2', { class: 'title-m' }, 'Filtros'),
    sections.filter((section) => section.options.length).map(({ title, all, options, value, onchange }) => {
      const choices = all === undefined ? options : [['', all], ...options];
      return h('section', { class: 'stack-s' }, h('h3', { class: 'group-label' }, title),
        choices.length > 9
          ? h('select', { 'aria-label': title, value, onchange: (event) => onchange(event.target.value) }, choices.map(([key, text]) => h('option', { value: key, selected: key === value }, text)))
          : h('div', { class: 'chip-wrap', role: 'group', 'aria-label': title }, choices.map(([key, text]) => h('button', { type: 'button', class: 'filter-chip', 'aria-pressed': String(key === value), onclick: (event) => {
            for (const chip of event.currentTarget.parentElement.children) chip.setAttribute('aria-pressed', String(chip === event.currentTarget));
            onchange(key);
          } }, text))));
    }),
    h('div', { class: 'row confirm-actions' },
      h('button', { class: 'btn quiet', type: 'button', onclick: () => { onclear?.(); dialog.close(); } }, 'Limpar'),
      h('button', { class: 'btn', type: 'button', onclick: () => dialog.close() }, 'Pronto')));
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  document.body.append(dialog);
  dialog.showModal();
}
