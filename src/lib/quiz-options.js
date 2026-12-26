// Alternativas do quiz, iguais no telão e no celular: letra, cor e forma. A letra vem sempre escrita, então
// quem não distingue as cores joga igual.
import { h } from './dom.js';
import { richText } from './rich-text.js';

export const LETTERS = 'ABCDEFGHIJ';
export function questionView(question) {
  return h('div', { class: 'quiz-question' }, richText(question.text, { class: 'quiz-text' }, 'div'),
    question.image && h('img', { src: question.image, alt: question.imageAlt || 'Imagem da pergunta' }));
}
export function optionsView(question, { onpick = null, picked = null, correct = null, counts = null } = {}) {
  const total = counts ? counts.reduce((sum, n) => sum + n, 0) : 0;
  return h('div', { class: 'quiz-options' }, question.options.map((option, index) => {
    const state = correct === null ? '' : index === correct ? ' right' : ' wrong';
    const content = [h('span', { class: 'quiz-letter', 'aria-hidden': 'true' }, LETTERS[index]), richText(option, { class: 'quiz-option-text' }, 'span'),
      correct === index && h('span', { class: 'quiz-mark' }, '✓ certa'), picked === index && correct !== index && h('span', { class: 'quiz-mark' }, 'sua resposta'),
      counts && h('span', { class: 'quiz-count' }, String(counts[index]), h('span', { class: 'quiz-bar', style: `width:${total ? Math.round((counts[index] / total) * 100) : 0}%` }))];
    const attrs = { class: `quiz-option quiz-c${index % 6}${state}${picked === index ? ' picked' : ''}`, 'aria-label': `${LETTERS[index]}: ${option}${correct === index ? ', certa' : ''}${counts ? `, ${counts[index]} respostas` : ''}` };
    return onpick ? h('button', { ...attrs, type: 'button', disabled: picked !== null, onclick: () => onpick(index) }, content) : h('div', { ...attrs, role: 'group' }, content);
  }));
}
export function clockText(endsAt, offset) {
  if (!endsAt) return '';
  return String(Math.max(0, Math.ceil((endsAt - (Date.now() + offset)) / 1000)));
}
