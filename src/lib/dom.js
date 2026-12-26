// Criação de elementos sem innerHTML: todo texto entra via textContent (sem risco de XSS).
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  let selectValue;
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === false || value == null) continue;
    // <select>: o valor só "pega" depois que as opções existem (antes, a Turma aparecia como "Lista geral").
    if (tag === 'select' && key === 'value') { selectValue = value; continue; }
    if (key === 'class') el.className = value;
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key in el && key !== 'list' && key !== 'form') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  append(el, children);
  if (selectValue !== undefined && [...el.options].some((option) => option.value === String(selectValue))) el.value = String(selectValue);
  return el;
}

function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const clear = (el, ...children) => { el.replaceChildren(); append(el, children); return el; };

let toastTimer;
let toastTime = 0;
const hideToast = () => $('#toast')?.classList.remove('show');
const countToast = () => { clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, toastTime); };
/** Aviso rápido. Com action ({ label, run }) ele ganha um botão, como Desfazer, e espera mais: a contagem para enquanto alguém está nele. */
export function toast(message, action) {
  let el = $('#toast');
  if (!el) {
    el = h('div', { id: 'toast', class: 'toast', role: 'status', 'aria-live': 'polite', onpointerenter: () => clearTimeout(toastTimer), onfocusin: () => clearTimeout(toastTimer), onpointerleave: () => countToast(), onfocusout: () => countToast() });
    document.body.append(el);
  }
  el.classList.toggle('with-action', !!action);
  if (action) el.replaceChildren(h('span', {}, message), h('button', { type: 'button', onclick: () => { hideToast(); action.run(); } }, action.label));
  else el.textContent = message;
  toastTime = action ? 10_000 : 2800;
  // Camada superior: o aviso aparece por cima de janelas abertas (dialog), não atrás delas.
  if (el.showPopover) { el.popover = 'manual'; try { el.hidePopover(); } catch { /* ainda fechado */ } try { el.showPopover(); } catch { /* sem suporte */ } }
  el.classList.add('show');
  countToast();
}

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const formatScore = (n) => String(n).replace('.', ',');

/** Conta para o título da tela quantos itens há nela (main.js mostra; ver .page-count). */
export const showCount = (tab, value, label) => window.dispatchEvent(new CustomEvent('atlas:count', { detail: { tab, value, label } }));
