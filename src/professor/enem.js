// Aba ENEM: provas e gabaritos oficiais (INEP), conferência de respostas e critérios da redação.
import { api } from '../lib/api.js';
import { h, clear, toast, plural } from '../lib/dom.js';
import { ENEM_ESSAY } from '../../shared/enem.js';

const AREAS = {
  LC: { short: 'Linguagens', name: 'Linguagens, Códigos e suas Tecnologias' },
  CH: { short: 'Ciências Humanas', name: 'Ciências Humanas e suas Tecnologias' },
  CN: { short: 'Ciências da Natureza', name: 'Ciências da Natureza e suas Tecnologias' },
  MT: { short: 'Matemática', name: 'Matemática e suas Tecnologias' },
};
const DAY_AREAS = { 1: ['LC', 'CH'], 2: ['CN', 'MT'] };
const COLOR_NAMES = { AZUL: 'Azul', AMARELO: 'Amarelo', BRANCO: 'Branco', ROSA: 'Rosa', CINZA: 'Cinza', VERDE: 'Verde' };
const LANGUAGES = { ingles: 'Inglês', espanhol: 'Espanhol' };
const PAGE = 12;

let root;
const state = {
  view: 'years', years: [], exams: [], year: null, exam: null, section: 'questions', area: '', search: '',
  questions: [], key: [], shown: PAGE, revealed: new Set(), language: 'ingles', responses: {}, result: null,
  essays: [], essayYear: null, error: '', loading: false,
};

export function mount(el) { root = el; }
export async function activate() {
  if (!state.years.length) await load(async () => { state.years = (await api('/api/enem/years')).years; });
  render();
}

async function load(task) {
  state.loading = true; state.error = '';
  try { await task(); } catch (error) { state.error = error.message; } finally { state.loading = false; }
}

const colorName = (color) => COLOR_NAMES[color] || color;
const bookletLabel = (exam) => `Caderno ${exam.booklet} · ${colorName(exam.color)}`;
const examTitle = (exam) => `ENEM ${exam.year} · ${exam.day}º dia`;

async function openYear(year) {
  state.view = 'year'; state.year = year; state.exam = null;
  await load(async () => { state.exams = (await api(`/api/enem/exams?year=${year}`)).exams; });
  render(); scrollTop();
}

async function openExam(exam, section) {
  Object.assign(state, { view: 'exam', exam, area: '', search: '', shown: PAGE, revealed: new Set(), responses: {}, result: null, language: 'ingles' });
  state.section = section || (exam.hasQuestions ? 'questions' : 'key');
  await load(async () => {
    const [key, questions] = await Promise.all([
      api(`/api/enem/exams/${exam.id}`),
      exam.hasQuestions ? api(`/api/enem/exams/${exam.id}/questions`) : Promise.resolve({ questions: [] }),
    ]);
    state.key = key.answerKey; state.questions = questions.questions;
  });
  render(); scrollTop();
}

async function openEssays(year) {
  state.view = 'essays';
  if (!state.essays.length) await load(async () => { state.essays = (await api('/api/enem/essays')).essays; });
  state.essayYear = year ?? state.essays[0]?.year ?? null;
  render(); scrollTop();
}

function back() {
  if (state.view === 'exam') { state.view = 'year'; render(); }
  else { state.view = 'years'; render(); }
  scrollTop();
}
const scrollTop = () => { root.scrollIntoView?.({ block: 'start' }); window.scrollTo(0, 0); };

function header(title, sub, { withBack = true } = {}) {
  return h('div', { class: 'enem-head' },
    withBack && h('button', { class: 'btn quiet enem-back', type: 'button', onclick: back }, '‹ Voltar'),
    h('div', { class: 'stack-s' }, title && h('h1', { class: 'title' }, title), sub && h('p', { class: 'sub' }, sub)));
}

function render() {
  if (!root) return;
  const body = state.view === 'year' ? yearView() : state.view === 'exam' ? examView() : state.view === 'essays' ? essaysView() : yearsView();
  clear(root, h('div', { class: 'stack enem' },
    state.error && h('div', { class: 'notice danger', role: 'alert' }, state.error),
    state.loading ? h('p', { class: 'caption', role: 'status' }, 'Carregando…') : body));
}

// ---------- anos
function yearsView() {
  return [
    header(null, 'Provas e gabaritos oficiais do INEP. Escolha o ano.', { withBack: false }),
    h('div', { class: 'enem-years' },
      state.years.map((y) => h('button', { type: 'button', class: 'enem-tile', onclick: () => openYear(y.year) },
        h('span', { class: 'enem-tile-year' }, String(y.year)),
        h('span', { class: 'caption' }, `${y.booklets} cadernos · gabarito oficial`),
        y.hasQuestions && h('span', { class: 'badge ok' }, 'Questões completas'))),
      h('button', { type: 'button', class: 'enem-tile enem-tile-essay', onclick: () => openEssays() },
        h('span', { class: 'enem-tile-year' }, 'Redação'),
        h('span', { class: 'caption' }, 'Temas de cada ano e as 5 competências'))),
    h('p', { class: 'caption enem-legal' }, 'Dados obtidos das publicações oficiais do INEP/MEC. O Atlas não é afiliado ao INEP.'),
  ];
}

// ---------- um ano: dias, cadernos e redação
function yearView() {
  const essay = state.years.find((y) => y.year === state.year)?.essay;
  return [
    header(`ENEM ${state.year}`, 'Escolha o caderno pela cor da capa.'),
    [1, 2].map((day) => h('section', { class: 'card stack-s' },
      h('div', { class: 'row between' },
        h('h2', { class: 'headline' }, `${day}º dia`),
        h('span', { class: 'caption' }, DAY_AREAS[day].map((a) => AREAS[a].short).join(' e '))),
      h('div', { class: 'enem-booklets' }, state.exams.filter((e) => e.day === day).map((exam) => h('button', {
        type: 'button', class: 'enem-booklet', onclick: () => openExam(exam),
        'aria-label': `${day}º dia, ${bookletLabel(exam)}${exam.hasQuestions ? ', com questões completas' : ''}`,
      },
      h('span', { class: `enem-dot dot-${exam.color.toLowerCase()}`, 'aria-hidden': 'true' }),
      h('span', { class: 'stack-xs' }, h('strong', {}, colorName(exam.color)), h('span', { class: 'caption' }, `Caderno ${exam.booklet}`)),
      exam.hasQuestions && h('span', { class: 'badge ok' }, 'Questões')))))),
    essay && h('section', { class: 'card stack-s' },
      h('h2', { class: 'headline' }, 'Redação'),
      h('p', { class: 'enem-theme' }, `“${essay}”`),
      h('div', {}, h('button', { class: 'btn secondary', type: 'button', onclick: () => openEssays(state.year) }, 'Ver critérios de correção'))),
  ];
}

// ---------- um caderno: questões, gabarito e conferência
function examView() {
  const exam = state.exam;
  const sections = [exam.hasQuestions && ['questions', 'Questões'], ['key', 'Gabarito'], ['check', 'Conferir respostas']].filter(Boolean);
  return [
    header(examTitle(exam), bookletLabel(exam)),
    h('div', { class: 'row between enem-toolbar' },
      h('div', { class: 'segmented', role: 'tablist', 'aria-label': 'Seção do caderno' }, sections.map(([id, label]) => h('button', {
        type: 'button', role: 'tab', 'aria-selected': String(state.section === id), onclick: () => { state.section = id; render(); },
      }, label))),
      h('div', { class: 'row enem-areas', role: 'group', 'aria-label': 'Filtrar por área' },
        [['', 'Todas'], ...DAY_AREAS[exam.day].map((a) => [a, AREAS[a].short])].map(([id, label]) => h('button', {
          type: 'button', class: 'chip-toggle', 'aria-pressed': String(state.area === id), onclick: () => { state.area = id; state.shown = PAGE; render(); },
        }, label)))),
    state.section === 'questions' ? questionsSection() : state.section === 'key' ? keySection() : checkSection(),
    h('p', { class: 'caption enem-legal' }, 'Fonte: INEP/MEC. ', h('a', { href: exam.source, target: '_blank', rel: 'noopener' }, 'Gabarito oficial (PDF)'), '.'),
  ];
}

const inArea = (row) => !state.area || row.area === state.area;
const normalize = (text) => String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function questionsSection() {
  const term = normalize(state.search);
  const list = state.questions.filter(inArea).filter((q) => !term || normalize([...q.blocks.map((b) => b.text || b.alt), ...q.alternatives.map((a) => a.text)].join(' ')).includes(term));
  const search = h('input', { type: 'search', class: 'enem-search', value: state.search, placeholder: 'Buscar no enunciado ou nas alternativas', 'aria-label': 'Buscar questões',
    oninput: (e) => { state.search = e.target.value; state.shown = PAGE; clearTimeout(search.timer); search.timer = setTimeout(() => { render(); root.querySelector('.enem-search')?.focus(); }, 250); } });
  return [
    h('div', { class: 'row between' }, search, h('span', { class: 'caption' }, plural(list.length, 'questão', 'questões'))),
    list.length ? list.slice(0, state.shown).map(questionCard) : h('div', { class: 'card empty-state' }, h('p', { class: 'sub' }, 'Nenhuma questão encontrada.')),
    list.length > state.shown && h('div', { class: 'enem-more' }, h('button', { class: 'btn secondary', type: 'button', onclick: () => { state.shown += PAGE; render(); } }, `Mostrar mais ${Math.min(PAGE, list.length - state.shown)}`)),
  ];
}

const figure = (src, alt, cls = 'enem-figure') => h('img', { class: cls, src: `/api/enem/figuras/${src}`, alt: alt || 'Figura da questão', loading: 'lazy', decoding: 'async' });

function questionCard(q) {
  const id = `${q.number}${q.language ? `-${q.language}` : ''}`;
  const revealed = state.revealed.has(id);
  return h('article', { class: 'card enem-question', 'aria-labelledby': `enem-q-${id}` },
    h('div', { class: 'row between enem-question-head' },
      h('div', { class: 'row' },
        h('h2', { class: 'enem-number', id: `enem-q-${id}` }, `Questão ${String(q.number).padStart(2, '0')}`),
        q.language && h('span', { class: 'badge' }, LANGUAGES[q.language]),
        h('span', { class: 'badge' }, AREAS[q.area].short),
        q.annulled && h('span', { class: 'badge warn' }, 'Anulada')),
      h('span', { class: 'caption' }, `página ${q.page} da prova`)),
    h('div', { class: 'enem-statement' }, q.blocks.map((b) => (b.type === 'figure' ? figure(b.src, b.alt)
      : h('p', { class: b.type === 'source' ? 'enem-source' : 'enem-text' }, b.text)))),
    h('ol', { class: 'enem-alternatives', 'aria-label': 'Alternativas' }, q.alternatives.map((a) => {
      const correct = revealed && !q.annulled && a.letter === q.answer;
      return h('li', { class: `enem-alt${correct ? ' correct' : ''}` },
        h('span', { class: 'enem-letter', 'aria-hidden': 'true' }, a.letter),
        h('span', { class: 'enem-alt-body' }, h('span', { class: 'sr-only' }, `Alternativa ${a.letter}${correct ? ', resposta correta' : ''}: `),
          a.figure ? figure(a.figure, a.text || `Alternativa ${a.letter}`, 'enem-figure enem-alt-figure') : a.text));
    })),
    revealed && h('p', { class: `notice ${q.annulled ? 'warn' : 'ok'}`, role: 'status' },
      q.annulled ? 'Questão anulada pelo INEP: conta como acerto para todos.' : `Gabarito oficial: ${q.answer}`),
    h('div', { class: 'row' },
      h('button', { class: 'btn secondary', type: 'button', 'aria-pressed': String(revealed), onclick: () => { revealed ? state.revealed.delete(id) : state.revealed.add(id); render(); } }, revealed ? 'Ocultar resposta' : 'Ver resposta'),
      h('button', { class: 'btn quiet', type: 'button', onclick: (e) => addToBank(q, e.currentTarget) }, 'Adicionar ao Banco')));
}

async function addToBank(q, button) {
  button.disabled = true;
  try {
    await api(`/api/enem/exams/${state.exam.id}/questions/${q.number}/bank`, { method: 'POST', body: { language: q.language } });
    toast(`Questão ${q.number} adicionada ao Banco`);
    button.textContent = 'No Banco';
  } catch (error) { toast(error.message); button.disabled = false; }
}

function keySection() {
  const rows = state.key.filter(inArea);
  const annulled = rows.filter((r) => r.annulled);
  const byNumber = new Map();
  for (const row of rows) byNumber.set(row.number, [...(byNumber.get(row.number) || []), row]);
  return h('section', { class: 'card stack-s' },
    h('div', { class: 'row between' },
      h('h2', { class: 'headline' }, 'Gabarito oficial'),
      h('span', { class: 'caption' }, annulled.length ? `${plural(new Set(annulled.map((r) => r.number)).size, 'questão anulada', 'questões anuladas')} (contam como acerto)` : 'Nenhuma questão anulada')),
    h('div', { class: 'enem-key', role: 'list' }, [...byNumber.entries()].map(([number, list]) => {
      const isAnnulled = list.every((r) => r.annulled);
      return h('div', { class: `enem-key-cell${isAnnulled ? ' annulled' : ''}`, role: 'listitem' },
        h('span', { class: 'enem-key-number' }, String(number).padStart(2, '0')),
        list.length > 1
          ? h('span', { class: 'enem-key-langs' }, list.map((r) => h('span', {}, h('small', {}, r.language === 'ingles' ? 'Ing ' : 'Esp '), r.annulled ? '—' : r.answer)))
          : h('strong', { class: 'enem-key-letter' }, isAnnulled ? 'Anulada' : list[0].answer));
    })));
}

// ---------- conferência: o professor digita as letras do aluno e vê acertos por área
function checkSection() {
  const exam = state.exam;
  const rows = state.key.filter(inArea).filter((r) => !r.language || r.language === state.language);
  const items = new Map((state.result?.items || []).map((i) => [i.number, i]));
  const inputs = [];
  const grid = h('div', { class: 'enem-check', role: 'list' }, rows.map((row) => {
    const item = items.get(row.number);
    const input = h('input', {
      class: 'enem-check-input', inputmode: 'text', maxLength: 1, autocomplete: 'off', value: state.responses[row.number] || '',
      'aria-label': `Resposta da questão ${row.number}`,
      oninput: (e) => {
        const letter = e.target.value.toUpperCase().replace(/[^A-E]/g, '').slice(-1);
        e.target.value = letter;
        if (letter) state.responses[row.number] = letter; else delete state.responses[row.number];
        if (letter) inputs[inputs.indexOf(e.target) + 1]?.focus();
      },
      onkeydown: (e) => { if (e.key === 'Backspace' && !e.target.value) inputs[inputs.indexOf(e.target) - 1]?.focus(); },
    });
    inputs.push(input);
    return h('label', { class: `enem-check-cell${item ? ` ${item.status}` : ''}`, role: 'listitem' },
      h('span', { class: 'enem-key-number' }, String(row.number).padStart(2, '0')), input,
      item?.status === 'wrong' && h('small', { class: 'enem-check-answer' }, `certa: ${item.answer}`),
      item?.status === 'annulled' && h('small', { class: 'enem-check-answer' }, 'anulada'));
  }));
  const paste = h('input', { class: 'enem-paste', placeholder: 'Ou cole as letras em sequência (ex.: ABDCE…)', 'aria-label': 'Colar respostas em sequência',
    onchange: (e) => {
      const letters = e.target.value.toUpperCase().replace(/[^A-E*-]/g, '');
      rows.forEach((row, i) => { const l = letters[i]; if (/[A-E]/.test(l || '')) state.responses[row.number] = l; else if (l) delete state.responses[row.number]; });
      state.result = null; render();
    } });
  return h('section', { class: 'card stack' },
    h('div', { class: 'stack-xs' },
      h('h2', { class: 'headline' }, 'Conferir respostas'),
      h('p', { class: 'sub' }, 'Digite as letras marcadas pelo aluno (A a E). O cursor avança sozinho; deixe em branco o que ele não respondeu.')),
    exam.day === 1 && h('div', { class: 'row' }, h('span', { class: 'caption' }, 'Língua estrangeira (questões 1 a 5):'),
      h('div', { class: 'segmented' }, Object.entries(LANGUAGES).map(([id, label]) => h('button', {
        type: 'button', 'aria-pressed': String(state.language === id), onclick: () => { state.language = id; state.result = null; render(); },
      }, label)))),
    paste, grid,
    h('div', { class: 'row' },
      h('button', { class: 'btn', type: 'button', onclick: check }, 'Conferir'),
      h('button', { class: 'btn quiet', type: 'button', onclick: () => { state.responses = {}; state.result = null; render(); } }, 'Limpar')),
    state.result && resultSummary(state.result));
}

async function check() {
  try {
    const { result } = await api(`/api/enem/exams/${state.exam.id}/check`, { method: 'POST', body: { responses: state.responses, language: state.language, area: state.area || undefined } });
    state.result = result; render();
    root.querySelector('.enem-result')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (error) { toast(error.message); }
}

function resultSummary(r) {
  const stat = (label, value, tone) => h('div', { class: `stat tone-${tone}` }, h('span', { class: 'caption' }, label), h('strong', {}, String(value)));
  return h('div', { class: 'stack-s enem-result', role: 'status', 'aria-live': 'polite' },
    h('div', { class: 'enem-stats' },
      stat('Acertos', r.correct + r.annulled, 'green'), stat('Erros', r.wrong, 'pink'), stat('Em branco', r.blank, 'yellow'), stat('Aproveitamento', `${String(r.percent).replace('.', ',')}%`, 'violet')),
    h('p', { class: 'caption' }, `${plural(r.total, 'questão conferida', 'questões conferidas')}${r.annulled ? `; ${plural(r.annulled, 'anulada conta', 'anuladas contam')} como acerto` : ''}.`),
    h('div', { class: 'row' }, Object.entries(r.byArea).map(([area, s]) => h('span', { class: 'badge' }, `${AREAS[area].short}: ${s.correct} de ${s.total}`))));
}

// ---------- redação: tema de cada ano e as 5 competências (não há gabarito de redação)
function essaysView() {
  const essay = state.essays.find((e) => e.year === state.essayYear);
  return [
    header('Redação do ENEM', 'A redação não tem gabarito: a nota vem de 5 competências, de 0 a 200 cada (total até 1000).'),
    h('div', { class: 'row enem-areas', role: 'group', 'aria-label': 'Ano' }, state.essays.map((e) => h('button', {
      type: 'button', class: 'chip-toggle', 'aria-pressed': String(e.year === state.essayYear), onclick: () => { state.essayYear = e.year; render(); },
    }, String(e.year)))),
    essay && h('section', { class: 'card stack-s' },
      h('span', { class: 'eyebrow' }, `Tema de ${essay.year}`),
      h('p', { class: 'enem-theme' }, `“${essay.theme}”`),
      h('p', { class: 'caption' }, 'Proposta oficial: ', h('a', { href: essay.source, target: '_blank', rel: 'noopener' }, `caderno do 1º dia${essay.page ? `, página ${essay.page}` : ''} (PDF do INEP)`), '.')),
    h('section', { class: 'stack-s' }, ENEM_ESSAY.map((c) => h('details', { class: 'card enem-competency' },
      h('summary', {}, h('span', { class: 'enem-letter', 'aria-hidden': 'true' }, c.id), h('span', {}, h('strong', {}, `Competência ${c.id}`), h('span', { class: 'caption enem-competency-text' }, c.text))),
      h('ol', { class: 'enem-levels' }, c.levels.map((level) => h('li', {}, h('strong', {}, String(level.score)), h('span', {}, level.description))))))),
  ];
}
