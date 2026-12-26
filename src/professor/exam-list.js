import { h, clear, plural } from '../lib/dom.js';
import { chips, filterButton, openFilters, searchBar } from '../lib/list-ui.js';
import { menu } from '../lib/menu.js';

// A lista de provas em cartões: busca no alto, filtros embaixo e um cartão por prova. Provas e Resultados usam a mesma.
const LIVE = ['open', 'paused'];
export const isLive = (exam) => LIVE.includes(exam.status);

// O que a pessoa escolheu em cada tela continua valendo enquanto o painel está aberto.
const chosen = { prova: {}, resultados: {} };
const none = () => ({ text: '', status: 'all', classId: '', order: 'recent' });
const filtersOf = (tab) => Object.assign(chosen[tab], { ...none(), ...chosen[tab] });
/** Outra tela pede a lista já filtrada (ex.: Rascunhos, no Início). */
export const showOnly = (tab, status) => { chosen[tab] = { ...none(), status }; };

const plain = (text) => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const stamp = (exam) => String(exam.updatedAt || exam.createdAt || '');
const ORDERS = [['recent', 'Mais recentes'], ['title', 'Por título']];

/** Dia em poucas letras: hoje, ontem, 12 de dez. ou 12/12/2025. */
export function shortDay(value, now = new Date()) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return '';
  const day = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5;
  const ago = day(now) - day(date);
  if (ago === 0) return 'hoje';
  if (ago === 1) return 'ontem';
  return date.getFullYear() === now.getFullYear() ? date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }) : date.toLocaleDateString('pt-BR');
}

/** Situação da prova em texto e cor juntos: a cor sozinha não pode carregar a informação. */
export function situation(exam, students = 0) {
  const sent = exam.submitted || 0;
  const total = Math.max(students, exam.sessions || 0);
  const delivered = total ? `${sent} de ${total} ${total === 1 ? 'entregue' : 'entregues'}` : plural(sent, 'entrega', 'entregas');
  if (exam.status === 'open') return [`Aberta · ${delivered}`, 'ok'];
  if (exam.status === 'paused') return [`Pausada · ${delivered}`, 'warn'];
  if (exam.status === 'scheduled') return [exam.scheduledStart ? `Abre ${new Date(exam.scheduledStart).toLocaleString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Agendada', 'info'];
  if (exam.status === 'closed') return [exam.sessions ? `Encerrada · ${plural(sent, 'entrega', 'entregas')}` : 'Encerrada', ''];
  return ['Rascunho', ''];
}

// Capa: uma folha de respostas. A cor e as bolinhas marcadas saem do código da prova, então cada uma tem a sua, sempre igual.
const TONES = 9;
function seed(text) { let n = 7; for (const c of String(text)) n = (n * 31 + c.charCodeAt(0)) >>> 0; return n; }
export function cover(exam) {
  const n = seed(exam.id || exam.title);
  const rows = [0, 1, 2, 3].map((row) => {
    const marked = (n >> (row * 3)) % 4;
    return [0, 1, 2, 3].map((column) => `<circle cx="${34 + column * 14}" cy="${26 + row * 15}" r="${column === marked ? 5 : 4.2}"${column === marked ? ' class="on"' : ''}/>`).join('') + `<path d="M12 ${26 + row * 15}h9"/>`;
  }).join('');
  const box = h('span', { class: `exam-cover tone-${n % TONES}`, 'aria-hidden': 'true' });
  box.innerHTML = `<svg viewBox="0 0 92 84">${rows}</svg>`; // só números calculados aqui
  const pdf = exam.document?.kind === 'pdf' && !exam.questionCount;
  box.append(h('strong', {}, pdf ? 'PDF' : String(exam.questionCount ?? 0)), h('small', {}, pdf ? 'documento' : exam.questionCount === 1 ? 'questão' : 'questões'));
  return box;
}

/**
 * tab: 'prova' ou 'resultados'. statuses: [[valor, nome, prova => vale?]]. action(exam): { label, run } do botão do cartão.
 * menuOf(exam): itens do ⋮. open(exam): toque no cartão. tools: botões do computador. empty: o que mostrar sem provas.
 */
export function examList(tab, { exams, classes, label, statuses, action, menuOf, open, tools, empty }) {
  const filters = filtersOf(tab);
  const className = (id) => classes.find((item) => item.id === id)?.name;
  const studentsOf = (id) => classes.find((item) => item.id === id)?.students || 0;
  const used = classes.filter((item) => exams.some((exam) => exam.classId === item.id));
  const offered = statuses.filter(([key, , test]) => key === 'all' || exams.some(test));
  if (!offered.some(([key]) => key === filters.status)) filters.status = 'all';
  if (filters.classId && !used.some((item) => item.id === filters.classId)) filters.classId = '';

  const results = h('div', { class: 'exam-cards' });
  const count = h('p', { class: 'caption list-count', role: 'status' });
  const active = () => Number(!!filters.classId) + Number(filters.order !== 'recent');
  const button = () => filterButton(active(), () => openFilters([
    { title: 'Turma', all: 'Todas', options: used.map((item) => [item.id, item.name]), value: filters.classId, onchange: (value) => { filters.classId = value; draw(); } },
    { title: 'Ordem', options: ORDERS, value: filters.order, onchange: (value) => { filters.order = value; draw(); } },
  ], { onclear: () => { Object.assign(filters, { classId: '', order: 'recent' }); draw(); } }));
  const row = chips({ label: 'Situação', options: offered, value: filters.status, before: button(), onchange: (value) => { filters.status = value; draw(); } });

  function card(exam) {
    const [text, tone] = situation(exam, studentsOf(exam.classId));
    const { label: name, run } = action(exam);
    return h('article', { class: 'card exam-card' }, cover(exam),
      h('div', { class: 'exam-card-body' },
        h('div', { class: 'exam-card-head' },
          h('h2', {}, h('button', { type: 'button', class: 'exam-card-title', onclick: () => open(exam) }, exam.title || 'Prova sem título')),
          menu(h('span', { class: 'dots', 'aria-hidden': 'true' }), menuOf(exam), { className: 'menu-btn', icon: true, aria: `Mais opções de ${exam.title}` })),
        h('p', { class: 'exam-card-meta' }, className(exam.classId) || 'Lista geral'),
        h('p', { class: 'exam-card-meta small' }, [exam.simulado && 'Simulado', `${exam.status === 'closed' ? 'Aplicada' : 'Alterada'} ${shortDay(stamp(exam))}`].filter(Boolean).join(' · ')),
        h('p', { class: `exam-card-status ${tone}` }, text),
        h('button', { type: 'button', class: 'btn secondary block', onclick: () => run(exam) }, name)));
  }
  function draw() {
    row.querySelector('.filter-open').replaceWith(button());
    const term = plain(filters.text.trim());
    const [, , fits] = offered.find(([key]) => key === filters.status);
    const found = exams.filter((exam) => fits(exam) && (!filters.classId || exam.classId === filters.classId)
      && (!term || plain(`${exam.title} ${className(exam.classId) ?? ''}`).includes(term)));
    // a prova que está acontecendo vem sempre primeiro
    found.sort((a, b) => Number(isLive(b)) - Number(isLive(a)) || (filters.order === 'title' ? String(a.title).localeCompare(String(b.title), 'pt-BR', { numeric: true }) : stamp(b).localeCompare(stamp(a))));
    count.textContent = found.length === exams.length ? '' : `${found.length} de ${plural(exams.length, 'prova', 'provas')}`;
    count.hidden = found.length === exams.length;
    clear(results, found.map(card), !found.length && h('div', { class: 'card empty-state stack-s' }, h('p', { class: 'sub' }, 'Nenhuma prova aqui.'),
      h('div', {}, h('button', { class: 'btn quiet', type: 'button', onclick: () => {
        Object.assign(filters, none());
        search.querySelector('input').value = '';
        for (const chip of row.querySelectorAll('.filter-chip')) chip.setAttribute('aria-pressed', String(chip.dataset.value === 'all'));
        draw();
      } }, 'Limpar busca e filtros'))));
  }
  const search = searchBar({ id: `${tab}-search`, label, value: filters.text, extra: tools, oninput: (event) => { filters.text = event.target.value; draw(); } });
  if (!exams.length) return [empty];
  draw();
  return [search, row, count, results];
}
