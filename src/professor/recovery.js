import { api } from '../lib/api.js';
import { h, toast, plural } from '../lib/dom.js';
import { plainRich } from '../../shared/rich-text.js';
import { RECOVERY_LIMIT, rankMissedQuestions, recoveryExam } from '../../shared/recovery.js';

// Escolhas do professor por prova: a tela de Resultados se redesenha sozinha e não pode perdê-las.
const saved = new Map();

const short = (text) => { const plain = plainRich(text).replace(/\s+/g, ' ').trim(); return plain.length > 90 ? `${plain.slice(0, 90)}…` : plain; };

function missedText({ question, missed, total }) {
  if (!missed) return 'Todos acertaram';
  const students = `${missed} de ${plural(total, 'aluno', 'alunos')}`;
  if (question.type === 'text') return `${students} sem a nota completa`;
  return `${students} não ${missed === 1 ? 'acertou' : 'acertaram'}`;
}

// `settings` é a prova na lista (embaralhar, feedback e documento não vêm junto com os resultados).
export function recoveryCard({ exam, results }, settings = {}) {
  const { ranked, pending } = rankMissedQuestions(exam, results);
  if (!ranked.length) return null;
  if (!saved.has(exam.id)) saved.set(exam.id, { open: false, picks: new Map() });
  const memory = saved.get(exam.id);
  const isPicked = (item) => memory.picks.get(item.question.id) ?? item.percent < RECOVERY_LIMIT;
  const button = h('button', { class: 'btn', type: 'button', onclick: async () => {
    button.disabled = true;
    try {
      const ids = ranked.filter(isPicked).map((item) => item.question.id);
      const { exam: draft } = await api('/api/exams', { method: 'POST', body: recoveryExam(exam, ids, settings) });
      saved.delete(exam.id);
      try { sessionStorage.setItem('atlas.jumpExam', draft.id); } catch { /* sem armazenamento */ }
      window.dispatchEvent(new CustomEvent('atlas:goto', { detail: 'prova' }));
      toast('Rascunho de recuperação criado. Revise antes de abrir para os alunos.');
    } catch (error) { toast(error.message); update(); }
  } });
  const update = () => {
    const count = ranked.filter(isPicked).length;
    button.disabled = !count;
    button.textContent = count ? `Criar rascunho com ${plural(count, 'questão', 'questões')}` : 'Escolha as questões';
  };
  update();
  return h('details', { class: 'card insights recovery', open: memory.open, ontoggle: (event) => { memory.open = event.currentTarget.open; } },
    h('summary', { class: 'headline' }, 'Prova de recuperação'),
    h('div', { class: 'stack-s', style: 'margin-top:16px' },
      h('p', { class: 'caption' }, `Da questão que a turma menos acertou para a que mais acertou. As que ficaram abaixo de ${RECOVERY_LIMIT}% já vêm marcadas. Resposta em branco conta como erro.`),
      h('div', { class: 'list' }, ranked.map((item) => h('label', { class: 'list-row' },
        h('input', { type: 'checkbox', checked: isPicked(item), onchange: (event) => { memory.picks.set(item.question.id, event.target.checked); update(); } }),
        h('span', { class: 'grow' }, h('span', {}, `Q${item.index + 1} · ${short(item.question.text)}`),
          h('span', { class: 'caption', style: 'display:block' }, `${missedText(item)}${item.blank ? ` · ${item.blank} em branco` : ''}`)),
        h('span', { class: 'score' }, `${item.percent}%`)))),
      pending.length > 0 && h('p', { class: 'caption' }, `Fora da lista até você dar as notas: ${pending.map((index) => `Q${index + 1}`).join(', ')}.`),
      settings.document && h('p', { class: 'caption' }, 'O documento anexado à prova original não vai junto.'),
      h('div', { class: 'row' }, button)));
}
