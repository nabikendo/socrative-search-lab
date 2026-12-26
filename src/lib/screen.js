import { h } from './dom.js';

// O alto de cada tela: voltar, título, linha de apoio, número na flor e ícones de ação. A tela só diz o que quer
// mostrar; quem desenha é main.js, sempre no mesmo lugar.
/** { title, note, back, actions, detail } — detail: tela aberta a partir de uma lista (título menor, até duas linhas). */
export const setHeader = (tab, options = {}) => window.dispatchEvent(new CustomEvent('atlas:header', { detail: { tab, ...options } }));

// Desenhos de traço, 24×24, com a cor do texto em volta.
const ICONS = {
  search: '<circle cx="10.8" cy="10.8" r="6.6"/><path d="m20 20-4.5-4.5"/>',
  filter: '<path d="M4 7h9M18.5 7H20M4 17h2.5M12 17h8"/><circle cx="15.7" cy="7" r="2.4"/><circle cx="9.2" cy="17" r="2.4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  questions: '<rect x="4" y="9.5" width="16" height="11" rx="2.6"/><path d="M6.2 6.6h11.6M8.2 3.7h7.6M9.5 15l1.9 1.9 3.3-3.6"/>',
};
export function icon(name, className = 'line-icon') {
  const box = h('span', { class: className, 'aria-hidden': 'true' });
  box.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[name]}</svg>`; // só os desenhos acima, sem dados de ninguém
  return box;
}

/** Abre uma tela; com examId, vai direto para aquela prova ('nova' começa uma em branco). */
export function goto(tab, examId) {
  if (examId) { try { sessionStorage.setItem(tab === 'resultados' ? 'atlas.resultsExam' : 'atlas.jumpExam', examId); } catch { /* sem armazenamento */ } }
  window.dispatchEvent(new CustomEvent('atlas:goto', { detail: tab }));
}
/** Lê e apaga um recado deixado por outra tela. */
export function take(key) {
  try { const value = sessionStorage.getItem(key); if (value) sessionStorage.removeItem(key); return value; } catch { return null; }
}
