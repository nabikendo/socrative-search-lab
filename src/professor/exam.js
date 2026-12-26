import { confirmAction } from '../lib/confirm.js';
import qrcode from 'qrcode-generator';
import { api } from '../lib/api.js';
import { h, clear, toast, plural, showCount } from '../lib/dom.js';
import { questionId, parseQuestionsText, parsePdfQuestionText } from '../../shared/exam.js';
import { printExam, printStudentCards, printVersionKeys, printVersions } from './print.js';
import { printAnswerSheets, openPaperScanner } from './paper.js';
import { QUIZ_SECONDS, quizQuestions } from '../../shared/quiz.js';
import { sheetProblem } from '../../shared/answer-sheet.js';
import { SAEB_LEVELS, ENEM_LEVELS, MATRIX_SKILLS, skillLabel, enemArea } from '../../shared/skills.js';
import { essayCriteria as enemEssayCriteria, ESSAY_PROMPT } from '../../shared/enem.js';
import { AREA_SHORT, ENEM_DAY_MINUTES, MAX_DURATION_MINUTES, enemPaceMinutes, formatMinutes, inferredArea, questionArea } from '../../shared/simulado.js';
import { askText, askYesNo, askChoice } from '../lib/ask.js';
import { dateField, dayKey } from '../lib/date-field.js';
import { fillRichText, hasRich, richText } from '../lib/rich-text.js';
import { fabMenu, menu, menuItem, moreMenu, splitMenu } from '../lib/menu.js';
import { arrive } from '../lib/motion.js';
import { goto, icon, setHeader, take } from '../lib/screen.js';
import { examList, isLive } from './exam-list.js';
import { openRoom, turnOn } from './phone.js';
import { loadExamDefaults, examDefaults, noteDeliveries } from './exam-defaults.js';

let root;
let timer;
// view: a lista de provas ou uma prova aberta. scroll: onde a lista estava quando a prova foi aberta.
const state = { view: 'list', scroll: 0, exams: [], allClasses: [], classes: [], model: null, dirty: false, urls: [], live: null, error: '', scheduleStart: '', scheduleEnd: '', openMore: new Set(), openQuestions: new Set() };

export function mount(el) { root = el; }
export async function activate() {
  const [network, , { classes }] = await Promise.all([api('/api/network').catch(() => ({ urls: [] })), loadExamDefaults(), api('/api/classes?all=1'), loadList()]);
  state.urls = network.urls;
  state.allClasses = classes;
  state.classes = classes.filter((item) => !item.archived);
  const wanted = take('atlas.jumpExam');
  const pending = take('atlas.bank.pending');
  if (pending) await receiveQuestions(pending);
  else if (wanted === 'importar') { if (await mayLeave()) importNew(); else render(); }
  else if (wanted === 'nova') { if (await mayLeave()) startNew(); else render(); }
  else if (wanted && wanted !== state.model?.id && state.exams.some((entry) => entry.id === wanted)) { if (await mayLeave()) await select(wanted); else render(); }
  else if (wanted && wanted === state.model?.id && !state.dirty) await select(wanted);
  else { if (!state.dirty) state.view = 'list'; render(); } // alterações não salvas: a prova continua aberta
  clearInterval(timer);
  timer = setInterval(() => (state.view === 'list' ? pollList() : pollLive()), 5000);
}
export function deactivate() {
  clearInterval(timer);
  if (state.dirty) return;
  state.view = 'list';
  state.scroll = 0;
  clear(root);
}
/** Antes de deixar uma prova com alterações: salvar, descartar ou continuar nela. Devolve true se pode sair. */
async function mayLeave() {
  if (!state.dirty) return true;
  const answer = await askChoice(`“${state.model.title || 'Prova sem título'}” tem alterações que ainda não foram salvas.`, [
    { label: 'Salvar', value: 'save' }, { label: 'Sair sem salvar', value: 'drop', danger: true }], { title: 'Salvar antes de sair?' });
  if (!answer) return false;
  if (answer === 'save') {
    try { await save(); toast('Prova salva'); } catch (error) { state.error = error.message; render(); return false; }
  }
  state.dirty = false;
  return true;
}
function showList() {
  state.view = 'list';
  state.error = '';
  if (!state.dirty) state.model = null; // na lista, nenhuma prova está aberta
  render();
  window.scrollTo(0, state.scroll);
  arrive(root, { x: -28 });
}
async function openFromList(id) {
  state.scroll = window.scrollY;
  await select(id);
  window.scrollTo(0, 0);
  arrive(root, { x: 28 });
}
function startNew() {
  if (state.view === 'list') state.scroll = window.scrollY;
  Object.assign(state, { view: 'exam', model: blank(), dirty: false, error: '', live: null });
  state.openQuestions.clear();
  state.openMore.clear();
  render();
  window.scrollTo(0, 0);
}
function importNew() {
  startNew();
  state.openMore.add('import');
  render();
  root.querySelector('.exam-import')?.scrollIntoView({ block: 'center' });
}
// Questões que vieram do Banco, dos Descritores ou da redação: entram na prova que estava aberta ou na que a pessoa escolher.
async function receiveQuestions(pending) {
  let questions;
  try { questions = [JSON.parse(pending)].flat(); } catch { toast('Não foi possível transferir a questão do banco.'); render(); return; } // uma questão ou várias
  // A última prova vista recebe a questão, a não ser que já tenha respostas ou esteja acontecendo.
  const last = state.model && (state.dirty || state.exams.some((entry) => entry.id === state.model.id)) ? state.model : null;
  const blocked = !!last && (last.locked || isLive(last));
  if (blocked && !await mayLeave()) { render(); return; }
  const drafts = state.exams.filter((entry) => entry.status === 'draft' && !entry.sessions).slice(0, 5);
  if (last && !blocked) {
    if (!state.dirty) await select(last.id);
  } else if (drafts.length) {
    const target = await askChoice(`Em qual prova ${questions.length > 1 ? 'entram as questões' : 'entra a questão'}?`, [
      { label: 'Nova prova', value: 'nova' }, ...drafts.map((entry) => ({ label: entry.title, value: entry.id }))], { title: 'Adicionar à prova' });
    if (!target) { render(); return; }
    if (target === 'nova') startNew(); else await select(target);
  } else {
    startNew();
    if (blocked) toast('A prova anterior está bloqueada. Uma nova avaliação foi criada para receber a questão.');
  }
  const m = state.model;
  if (!m.id && !m.title) m.title = 'Nova avaliação — ' + (questions[0].topic || 'questões do banco');
  m.pdfOnly = false;
  if (!m.id && m.questions.length === 1 && !m.questions[0].text) m.questions = [];
  for (const question of questions) m.questions.push({ ...question, id: questionId(),
    correctIndex: typeof question.correct === 'string' && question.options ? question.options.indexOf(question.correct) : null,
    correctIndexes: Array.isArray(question.correct) ? question.correct.map((answer) => question.options.indexOf(answer)).filter((index) => index >= 0) : [],
    numericAnswer: question.type === 'numeric' ? question.correct : '' });
  state.view = 'exam';
  state.dirty = true;
  render();
  toast(questions.length > 1 ? `${questions.length} questões incluídas no editor. Revise e salve a prova.` : 'Questão incluída no editor. Revise e salve a prova.');
}
window.addEventListener('atlas:add-bank-question', async (event) => {
  const m = state.model;
  if (!m?.id) { toast('Salve a prova primeiro para adicionar questões do banco.'); return; }
  if (m.locked || m.status === 'open') { toast('Encerre ou duplique a prova antes de alterar as questões.'); return; }
  m.pdfOnly = false;
  m.questions.push({ ...event.detail, id: questionId(), correctIndex: typeof event.detail.correct==='string'?event.detail.options.indexOf(event.detail.correct):null, correctIndexes:Array.isArray(event.detail.correct)?event.detail.correct.map((value)=>event.detail.options.indexOf(value)).filter((i)=>i>=0):[], numericAnswer:event.detail.type==='numeric'?event.detail.correct:'' });
  state.dirty = true;
  try { await save(); toast('Questão adicionada à prova'); }
  catch (error) { toast(error.message); }
});

const blank = () => ({ id: null, title: '', status: 'draft', accessCode: null, document: null, locked: false,
  pdfOnly: false, classId: state.classes[0]?.id || null, simulado: false, ...examDefaults(), questions: [newQuestion('choice')] });
function newQuestion(type) {
  return { id: questionId(), type, text: '', options: ['choice','multi'].includes(type) ? ['', ''] : [], correctIndex: null, correctIndexes:[], numericAnswer:'', tolerance:0, image:'', imageAlt:'', topic:'',difficulty:'',rubric:[],weight: 1 };
}
// Objetos de conhecimento do ENEM da área da habilidade escolhida, como sugestões do campo Conteúdo.
function objectList(q) {
  const area = enemArea(q.skill?.split('-')[0]);
  if (!area) return null;
  return h('datalist', { id: `objetos-${q.id}` }, area.objetos.flatMap((topic) => topic.itens.map((item) => h('option', { value: item.slice(0, 80) }, `${topic.disciplina ? topic.disciplina + ' · ' : ''}${topic.tema}`))));
}
function criteriaEditor(q, lock) {
  const has = q.criteria?.length > 0;
  return h('details', { class: 'rubric-editor', open: has },
    h('summary', { class: 'caption' }, has ? `Correção por competências · ${q.criteria.length} competências (soma convertida para o peso ${q.weight})` : 'Correção por competências (redação ENEM)'),
    h('div', { class: 'stack-s', style: 'margin-top:12px' },
      has ? h('ul', { class: 'caption', style: 'margin:0;padding-left:18px' }, q.criteria.map((c) => h('li', {}, `${c.label} · níveis ${c.levels.map((level) => level.score).join('/')}`)))
        : h('p', { class: 'caption' }, 'Na aba Resultados, você escolhe um nível de 0 a 200 em cada competência (I a V); o Atlas soma (até 1000) e converte para o peso da questão.'),
      !lock && h('button', { class: 'btn quiet', type: 'button', onclick: () => { q.criteria = has ? [] : enemEssayCriteria(); touch(); render(); } },
        has ? 'Remover correção por competências' : 'Usar as 5 competências da redação ENEM')));
}
function appendEssay(model) {
  appendManualQuestion(model, 'text');
  const q = model.questions[model.questions.length - 1];
  q.text = ESSAY_PROMPT;
  q.weight = 10; q.topic = 'Redação ENEM'; q.criteria = enemEssayCriteria();
  touch(); render();
  toast('Redação no modelo ENEM incluída. Troque "…" pelo tema e ajuste o peso.');
}

function appendManualQuestion(model, type) {
  // PDF-only mode deliberately hides the editable questions. Switch modes
  // before appending; otherwise the new item exists in memory but stays hidden.
  if (model.pdfOnly) {
    model.pdfOnly = false;
    model.questions = [];
  }
  const question = newQuestion(type);
  model.questions.push(question);
  state.openQuestions.add(question.id);
  touch();
  render();
  root.querySelector(`[data-question="${question.id}"] textarea`)?.focus();
}
const fromServer = (exam, locked) => ({ ...exam, locked, pdfOnly: !exam.questions.length, questions: exam.questions.map((q) => ({ ...q, correctIndex: typeof q.correct==='string'&&q.options?q.options.indexOf(q.correct):null, correctIndexes:Array.isArray(q.correct)?q.correct.map((answer)=>q.options.indexOf(answer)).filter((i)=>i>=0):[], numericAnswer:q.type==='numeric'?q.correct:'', tolerance:q.tolerance ?? 0 })) });
function payload() {
  return { id: state.model.id, title: state.model.title, shuffle: !!state.model.shuffle, classId: state.model.classId || null, feedback: !!state.model.feedback, simulado: !!state.model.simulado, durationMinutes: state.model.durationMinutes || null, questions: state.model.pdfOnly ? [] : state.model.questions.map((q) => {
    const options = q.options.map((o) => o.trim());
    const correct = q.type === 'choice' && q.correctIndex !== null ? options[q.correctIndex] : q.type==='multi' ? (q.correctIndexes||[]).map((i)=>options[i]).filter(Boolean) : q.type==='numeric' && q.numericAnswer!=='' ? Number(String(q.numericAnswer).replace(',','.')) : undefined;
    return { id: q.id, type: q.type, text: q.text, options: options.filter(Boolean), ...(correct!==undefined&&correct!=='' ? { correct } : {}), ...(q.type==='numeric'?{tolerance:Number(q.tolerance)||0}:{}), image:q.image||'',imageAlt:q.imageAlt||'',topic:q.topic||'',difficulty:q.difficulty||'',rubric:q.rubric||[],criteria:q.type==='text'?(q.criteria||[]):[],weight: Number(q.weight) || 1, skill: q.skill || '', area: q.area || '', ...(q.enem ? { enem: q.enem } : {}), explanation: q.explanation || '' };
  }) };
}

async function loadList() { state.exams = (await api('/api/exams')).exams; }
async function select(id) {
  state.view = 'exam';
  state.error = '';
  state.dirty = false;
  state.live = null;
  state.scheduleStart = '';
  state.scheduleEnd = '';
  state.openQuestions.clear();
  state.openMore.clear();
  if (id) {
    const { exam } = await api(`/api/exams/${id}`);
    state.model = fromServer(exam, state.exams.find((e) => e.id === id)?.sessions > 0);
  } else state.model = blank();
  render();
  pollLive();
}
// Com uma prova acontecendo, os números do cartão acompanham as entregas.
async function pollList() {
  if (root.hidden || !state.exams.some(isLive) || root.querySelector('details[open]')) return;
  const before = JSON.stringify(state.exams);
  try { await loadList(); } catch { return; }
  if (state.view === 'list' && JSON.stringify(state.exams) !== before && !document.activeElement?.matches('input')) render();
}
async function pollLive() {
  const m = state.model;
  if (!m?.id || !['open','paused'].includes(m.status) || root.hidden) return;
  try {
    const { results } = await api(`/api/exams/${m.id}/results`);
    state.live = { online: results.filter((r) => r.online).length, submitted: results.filter((r) => r.status === 'submitted').length, total: results.length };
    noteDeliveries(m.id, state.live.submitted);
    const el = root.querySelector('#live'); if (el) el.textContent = liveText();
  } catch { /* ignora */ }
}
const liveText = () => state.live ? `${state.live.online} online · ${state.live.submitted} de ${state.live.total} enviadas` : 'Aguardando alunos…';

async function save() {
  const { exam } = await api('/api/exams', { method: 'POST', body: payload() });
  await loadList();
  state.model = fromServer(exam, state.exams.find((e) => e.id === exam.id)?.sessions > 0);
  state.dirty = false;
  return exam;
}
async function createVersion(exam, kind) {
  if (state.dirty && !await askYesNo('Criar a versão a partir da última prova salva?')) return;
  const { exam: copy } = await api(`/api/exams/${exam.id}/version`, { method: 'POST', body: { kind } });
  await loadList();
  await select(copy.id);
}
const guard = (fn) => async (ev) => { try { state.error = ''; await fn(ev); } catch (e) { state.error = e.message; } render(); };
const touch = () => { state.dirty = true; const bar = root.querySelector('.save-bar'); if (bar) bar.hidden = false; };
const remember = (key) => ({ open: state.openMore.has(key), ontoggle: (event) => { if (event.target.open) state.openMore.add(key); else state.openMore.delete(key); } });

const STATUSES = [['all', 'Todas', () => true], ['live', 'Acontecendo', isLive], ['draft', 'Rascunhos', (e) => e.status === 'draft'],
  ['scheduled', 'Agendadas', (e) => e.status === 'scheduled'], ['closed', 'Encerradas', (e) => e.status === 'closed']];
const STATUS_NAME = { draft: 'Rascunho', scheduled: 'Agendada', open: 'Aberta', paused: 'Pausada', closed: 'Encerrada' };
const className = (id) => state.allClasses.find((item) => item.id === id)?.name || 'Lista geral';

function render() { if (state.view === 'list') renderList(); else renderExam(); }

// O que o cartão faz de mais comum, conforme a situação da prova.
function cardAction(exam) {
  if (isLive(exam)) return { label: 'Acompanhar', run: () => goto('resultados', exam.id) };
  if (exam.status === 'closed') return { label: 'Ver resultados', run: () => goto('resultados', exam.id) };
  return { label: exam.status === 'draft' ? 'Continuar' : 'Ver prova', run: () => openCard(exam) };
}
const openCard = (exam) => openFromList(exam.id).catch((error) => toast(error.message));
function renderList() {
  showCount('prova', state.exams.length, plural(state.exams.length, 'prova', 'provas'));
  setHeader('prova', { actions: [h('div', { class: 'phone-only' }, menu(icon('questions'), [
    'Questões',
    menuItem('Banco de questões', () => goto('banco')),
    menuItem('ENEM', () => goto('enem')),
    menuItem('Descritores', () => goto('descritores')),
  ], { className: 'round-btn', icon: true, aria: 'Questões: Banco, ENEM e Descritores' }))] });
  const fromBank = () => goto('banco');
  clear(root, h('div', { class: 'stack list-screen' },
    state.error && h('p', { class: 'error', role: 'alert' }, state.error),
    examList('prova', {
      exams: state.exams, classes: state.allClasses, label: 'Título ou turma', statuses: STATUSES, action: cardAction, open: openCard,
      menuOf: (exam) => [
        menuItem('Abrir', () => openCard(exam)),
        exam.sessions > 0 && menuItem('Ver resultados', () => goto('resultados', exam.id)),
        menuItem('Duplicar', guard(async () => { await openFromList(exam.id); duplicate(state.model); })),
        !isLive(exam) && menuItem('Excluir', guard(() => deleteExam(exam)), { danger: true }),
      ],
      tools: h('div', { class: 'row desk-only' }, h('button', { class: 'btn', type: 'button', onclick: startNew }, 'Nova prova'),
        moreMenu([menuItem('Montar pelo Banco', fromBank), menuItem('Importar de arquivo ou texto', importNew)])),
      empty: h('div', { class: 'card empty-hero stack-s' }, h('h2', { class: 'title-m' }, 'Suas provas aparecem aqui'),
        h('p', { class: 'sub' }, 'Crie a primeira prova, monte pelo Banco ou traga de um PDF ou Word.'),
        h('div', {}, h('button', { class: 'btn', type: 'button', onclick: startNew }, 'Nova prova'))),
    }),
    fabMenu([menuItem('Importar de arquivo', importNew), menuItem('Montar pelo Banco', fromBank), menuItem('Nova prova', startNew)], 'Criar prova')));
}

function renderExam() {
  const m = state.model;
  const isOpen = m.status === 'open';
  const isPaused = m.status === 'paused';
  const isScheduled = m.status === 'scheduled';
  setHeader('prova', {
    detail: true, title: m.id ? m.title || 'Prova sem título' : 'Nova prova',
    note: m.id ? `${STATUS_NAME[m.status] ?? m.status} · ${className(m.classId)}` : 'Ainda não salva',
    back: async () => { if (await mayLeave()) showList(); }, actions: [moreActions(m)],
  });
  clear(root, h('div', { class: 'stack' },
    h('div', { class: 'exam-actions' }, mainActions(m)),
    state.error && h('p', { class: 'error', role: 'alert' }, state.error),

    isOpen && openBanner(m),
    m.original && h('p', { class: 'notice' }, `${m.original.kind === 'second-call' ? 'Segunda chamada' : 'Versão de'} · ${m.original.title}`),
    isPaused && h('div',{class:'card stack-s'},h('div',{class:'row between'},h('strong',{},'Prova pausada'),h('span',{class:'hero-code'},m.accessCode)),h('p',{class:'sub'},'Os alunos conectados estão impedidos de responder. Retome quando estiver pronto.'),h('button',{class:'btn secondary',onclick:()=>window.open(`/projetor?exam=${encodeURIComponent(m.id)}`,'_blank','noopener')},'Acompanhar no projetor')),
    isScheduled && h('div', { class:'notice' }, `Esta prova abrirá automaticamente em ${new Date(m.scheduledStart).toLocaleString('pt-BR')}${m.scheduledEnd ? ` e encerrará em ${new Date(m.scheduledEnd).toLocaleString('pt-BR')}` : ''}.`),
    m.locked && h('div', { class: 'notice' }, 'Esta prova já tem respostas, então as questões estão travadas. Para mudar algo, duplique a prova.'),

    h('div', { class: 'atlas-exam-workspace' },
      h('div', { class: 'atlas-exam-config' },
        h('div', { class: 'card stack-s' },
          h('label', { class: 'field' }, h('span', {}, 'Título'), h('input', { value: m.title, placeholder: 'Ex.: Ligações químicas — 1º bimestre', oninput: (e) => { m.title = e.target.value; touch(); } })),
          h('label', { class: 'field' }, h('span', {}, 'Turma'), h('select', { value: m.classId || '', disabled: m.locked, onchange: (e) => { m.classId = e.target.value || null; touch(); } }, h('option', { value: '' }, 'Lista geral'), state.classes.map((c) => h('option', { value: c.id }, c.name)))),
          examOptions(m),
          m.id && !isOpen && !isPaused && scheduleSection(m))),
      h('div', { class: 'atlas-exam-questions' },
        h('div', { class: 'atlas-section-title' }, h('h2', {}, m.pdfOnly ? 'Documento em PDF' : 'Questões'),
          !m.pdfOnly && h('span', { class: 'caption' }, plural(m.questions.length, 'questão', 'questões'))),
        !m.pdfOnly && h('div', { class: `question-layout${m.document?.kind === 'pdf' ? ' with-original' : ''}` },
          h('div', { class: 'stack-s question-list' }, m.questions.map((q, i) => (state.openQuestions.has(q.id) || !q.text.trim() ? questionCard(q, i) : questionRow(q, i)))),
          m.document?.kind === 'pdf' && originalPdf(m)),
        !m.locked && h('div', { class: 'row add-question' },
          splitMenu(h('button', { class: 'btn secondary', onclick: () => { appendManualQuestion(m, 'choice'); } }, 'Adicionar questão'), 'Outras', [
            menuItem('Questão aberta', () => { appendManualQuestion(m, 'text'); }),
            menuItem('Redação ENEM', () => { appendEssay(m); }, { title: 'Questão aberta corrigida pelas 5 competências da redação do ENEM' }),
            menuItem('Do banco de questões', () => window.dispatchEvent(new CustomEvent('atlas:goto', { detail: 'banco' }))),
            menuItem('Importar de arquivo ou texto', () => { state.openMore.add('import'); render(); root.querySelector('.exam-import')?.scrollIntoView({ block: 'center' }); }),
          ], { more: 'Outras formas de adicionar', className: 'btn quiet' })),
        importSection(m))),
    saveBar(m)));
}

// Uma ação principal por estado da prova, sempre no mesmo lugar.
function mainActions(m) {
  if (m.status === 'paused') return [
    h('button', { class: 'btn', onclick: guard(async () => { await api(`/api/exams/${m.id}/resume`, { method: 'POST' }); await loadList(); await select(m.id); await openRoom('Prova retomada para toda a turma'); }) }, 'Retomar prova'),
    h('button', { class: 'btn danger', onclick: guard(() => closeForStudents(m)) }, 'Encerrar prova')];
  if (m.status === 'open') return [
    h('button', { class: 'btn secondary', onclick: guard(() => closeForStudents(m)) }, 'Encerrar prova'),
    h('button', { class: 'btn quiet', onclick: guard(async () => { await api(`/api/exams/${m.id}/pause`, { method: 'POST' }); await loadList(); await select(m.id); toast('Prova pausada para toda a turma'); }) }, 'Pausar turma')];
  if (m.status === 'scheduled') return h('button', { class: 'btn secondary', onclick: guard(async () => { await api(`/api/exams/${m.id}/schedule/cancel`, { method: 'POST' }); await loadList(); await select(m.id); toast('Agendamento cancelado'); }) }, 'Cancelar agendamento');
  return h('button', { class: 'btn', onclick: guard(() => openForStudents(m)) }, 'Abrir para os alunos');
}
async function openForStudents(m) {
  const questions = payload().questions;
  const review = await Promise.all(questions.map(async (question, index) => {
    const issues = [];
    if ((question.type === 'choice' && !question.correct) || (question.type === 'multi' && !question.correct?.length)) issues.push('sem gabarito');
    const options = question.options.map((option) => option.trim().toLocaleLowerCase('pt-BR')).filter(Boolean);
    if (new Set(options).size < options.length) issues.push('alternativas repetidas');
    const weight = Number(m.questions[index].weight);
    if (m.simulado && question.type !== 'text' && !questionArea(question)) issues.push('sem área do ENEM');
    if (!Number.isFinite(weight) || weight <= 0 || weight > 100) issues.push('peso inválido');
    if (question.image) {
      const image = new Image();
      image.src = question.image;
      try { await image.decode(); } catch { issues.push('imagem não abriu'); }
    }
    return issues.length ? `Questão ${index + 1}: ${issues.join(', ')}` : null;
  }));
  const total = questions.reduce((sum, question) => sum + question.weight, 0);
  if (!await askYesNo(`Revisar e abrir a prova?\n\n${questions.length} questões · ${total.toFixed(2)} pontos · ${m.durationMinutes ? `${formatMinutes(m.durationMinutes)}, contados a partir de agora` : 'sem tempo contado'}\n${review.filter(Boolean).join('\n')}`, { okLabel: 'Abrir para os alunos' })) return;
  const { id } = state.dirty || !m.id ? await save() : m;
  const { code } = await api(`/api/exams/${id}/open`, { method: 'POST' });
  await loadList();
  await select(id);
  await openRoom(`Prova aberta · código ${code}`);
  // O código e o QR Code ficam logo abaixo das ações: leva a tela e o foco até eles.
  const banner = root.querySelector('.open-banner');
  if (banner) { banner.scrollIntoView({ behavior: 'smooth', block: 'start' }); banner.focus({ preventScroll: true }); }
}

// A cópia começa como prova nova, com as mesmas questões, e só existe depois de salva.
function duplicate(m) {
  state.model = { ...blank(), title: `${m.title} (cópia)`, pdfOnly: !!m.pdfOnly, shuffle: !!m.shuffle, feedback: !!m.feedback, simulado: !!m.simulado, durationMinutes: m.durationMinutes || null, classId: m.classId ?? blank().classId, questions: payloadQuestions(m).map((q) => ({ ...q, correctIndex: typeof q.correct === 'string' ? q.options.indexOf(q.correct) : null, correctIndexes: Array.isArray(q.correct) ? q.correct.map((value) => q.options.indexOf(value)).filter((i) => i >= 0) : [], numericAnswer: q.type === 'numeric' ? q.correct : '' })) };
  state.dirty = true;
  state.view = 'exam';
  render();
  window.scrollTo(0, 0);
}
// O que é usado de vez em quando: ensaio, quiz, papel, cópias e excluir.
function moreActions(m) {
  if (!m.id) return null;
  const editable = !m.pdfOnly;
  return moreMenu([
    'Aplicar',
    h('a', { class: 'btn quiet', href: `/prova?ensaio=${encodeURIComponent(m.id)}` }, 'Ensaiar prova salva'),
    editable && menuItem('Quiz ao vivo no telão', guard(async () => openQuiz(await savedExam(m))), { title: 'Uma pergunta por vez no telão, e a turma responde pelo celular' }),
    editable && menuItem('Prova no papel…', () => openPaper(m)),
    'Copiar',
    menuItem('Duplicar', guard(async () => duplicate(m))),
    menuItem('Duplicar como nova versão', guard(() => createVersion(m, 'version'))),
    menuItem('Criar segunda chamada', guard(() => createVersion(m, 'second-call'))),
    !['open', 'paused'].includes(m.status) && menuItem('Excluir', guard(() => deleteExam(m)), { danger: true }),
  ]);
}
// Tudo do papel num lugar só: imprimir a prova, as folhas de resposta e corrigir pela câmera.
function openPaper(m) {
  const item = (label, caption, run) => h('button', { type: 'button', class: 'list-row clickable go settings-row', onclick: () => { dialog.close(); guard(run)(); } },
    h('span', { class: 'grow' }, h('span', { class: 'tile-title' }, label), h('span', { class: 'caption' }, caption)));
  const dialog = h('dialog', { class: 'action-dialog', 'aria-labelledby': 'paper-title' },
    h('div', { class: 'row between' }, h('h2', { id: 'paper-title', class: 'title-m' }, 'Prova no papel'), h('button', { class: 'btn quiet', type: 'button', onclick: () => dialog.close() }, 'Fechar')),
    h('h3', { class: 'group-label' }, 'Imprimir'),
    h('div', { class: 'list' },
      item('Imprimir prova', 'Uma cópia, para tirar xerox', async () => printExam(m.title, payload().questions)),
      item('Imprimir gabarito', 'A prova com as respostas marcadas', async () => printExam(m.title, payload().questions, { key: true })),
      item('Imprimir com letra maior', 'Letra 18, uma cópia por aluno que usa letra maior', () => printLarge(m)),
      item('Versões A, B, C e D', 'A mesma prova em até 4 ordens, com folha e gabarito de cada uma', async () => openVersions(await savedExam(m)))),
    h('h3', { class: 'group-label' }, 'Folhas de resposta'),
    h('div', { class: 'list' },
      item('Imprimir folhas de resposta', 'Uma por aluno, com o número dele', async () => printSheets(await savedExam(m))),
      item('Corrigir folhas pela câmera', 'Fotografe as folhas e o Atlas lê as respostas', async () => openPaperScanner(await savedExam(m)))));
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
// Aparece só quando há algo para salvar e fica à vista enquanto o professor rola as questões.
function saveBar(m) {
  return h('div', { class: 'card float-bar save-bar', hidden: !state.dirty && !!m.id },
    h('span', { class: 'grow' }, m.id ? 'Alterações não salvas' : 'Prova ainda não salva'),
    h('button', { id: 'save', class: 'btn', onclick: guard(async () => { await save(); toast('Prova salva'); }) }, 'Salvar'));
}
function examOptions(m) {
  const chosen = [m.durationMinutes && formatMinutes(m.durationMinutes), m.shuffle && 'embaralhada', m.feedback && 'com feedback', m.simulado && 'simulado'].filter(Boolean).join(' · ');
  const toggle = (key, label, caption) => h('label', { class: 'setting-check' },
    h('input', { type: 'checkbox', checked: !!m[key], disabled: m.locked, onchange: (e) => { m[key] = e.target.checked; touch(); } }),
    h('span', {}, h('span', {}, label), h('span', { class: 'caption' }, caption)));
  return h('details', { class: 'disclosure', ...remember('options') },
    h('summary', {}, h('span', { class: 'grow' }, 'Opções'), h('span', { class: 'caption' }, chosen || 'Tempo, ordem e simulado')),
    h('div', { class: 'stack-s' },
      timeField(m),
      toggle('shuffle', 'Embaralhar para cada aluno', 'Questões e alternativas em ordem diferente. Evite “todas as anteriores”.'),
      toggle('feedback', 'Mostrar feedback após cada questão', 'Gabarito e explicação depois que o aluno responder.'),
      simuladoOptions(m)));
}
function originalPdf(m) {
  return h('details', { class: 'card', ontoggle: async (event) => {
    const details = event.currentTarget;
    const viewer = details.querySelector('.original-pdf');
    if (!details.open || viewer.dataset.loaded) return;
    viewer.dataset.loaded = 'true';
    try {
      const { mountPdf } = await import('../lib/pdf-viewer.js');
      await mountPdf(viewer, `/api/document/${m.document.id}`);
    } catch {
      delete viewer.dataset.loaded;
      viewer.textContent = 'Não consegui abrir o PDF original.';
    }
  } },
  h('summary', {}, 'Conferir com o PDF original'),
  h('div', { class: 'original-pdf', 'aria-label': 'PDF original da prova' }));
}
// Trazer questões prontas ou anexar um documento: recolhido até alguém precisar.
function importSection(m) {
  const note = m.document ? m.document.name : 'PDF, Word ou texto';
  const memory = remember('import');
  return h('details', { class: 'card disclosure exam-import', ...memory, open: memory.open || !!m.pdfOnly },
    h('summary', {}, h('span', { class: 'grow' }, m.document ? 'Documento da prova' : 'Importar ou anexar'), h('span', { class: 'caption' }, note)),
    h('div', { class: 'stack-s' }, documentPart(m), !m.locked && pdfOnlyOption(m), !m.locked && !m.pdfOnly && quickText(m)));
}
// Exclui a prova. Se já tem respostas, pede confirmação digitada e oferece cópia de segurança antes.
async function deleteExam(m) {
  const info = state.exams.find((entry) => entry.id === m.id);
  const sessions = info?.sessions ?? 0;
  let query = '';
  if (sessions > 0) {
    const { confirmed, backup } = await confirmAction({
      title: `Excluir “${m.title}”?`,
      lead: 'Esta prova já tem respostas de alunos. Excluir apaga a prova, as respostas e as notas. Você só consegue desfazer logo depois, pelo aviso na tela.',
      rows: [{ label: 'Alunos que participaram', count: sessions }, { label: 'Provas enviadas', count: info?.submitted ?? 0 }],
      notes: ['A cópia de segurança fica em Ajustes › Backup e privacidade e pode ser restaurada em “Importar backup”.'],
      phrase: 'EXCLUIR', confirmLabel: 'Excluir prova e respostas', danger: true, backup: true, backupLabel: 'Fazer uma cópia de segurança antes (recomendado)',
    });
    if (!confirmed) return;
    query = `?confirm=1${backup ? '&backup=1' : ''}`;
  } else if (!await askYesNo(`Excluir “${m.title || 'Prova sem título'}”? Se mudar de ideia, toque em Desfazer logo depois.`, { title: 'Excluir prova', okLabel: 'Excluir', danger: true })) return;
  const { undo } = await api(`/api/exams/${m.id}${query}`, { method: 'DELETE' });
  toast('Prova excluída', undo && { label: 'Desfazer', run: async () => {
    try {
      await api('/api/undo', { method: 'POST', body: { token: undo } });
      await loadList();
      if (state.view === 'list') render();
      toast('A prova voltou');
    } catch (error) { toast(error.message); }
  } });
  await loadList();
  state.dirty = false;
  if (state.model?.id === m.id) state.model = null;
  showList();
}
const payloadQuestions = (m) => payload().questions.map((q) => ({ ...q, id: questionId() }));

// Encerrar: se alguém ainda está no tempo extra, o professor decide se a prova continua só para essas pessoas.
// O painel pode estar no projetor, então o aviso não traz nomes.
async function closeForStudents(m) {
  const { running, minutes, classEnded } = await api(`/api/exams/${m.id}/extra-time`);
  let keepExtraTime = false;
  if (running && classEnded) {
    if (!await askYesNo(`${plural(running, 'prova ainda está', 'provas ainda estão')} no prazo. Encerrar mesmo assim?`, { title: 'Encerrar prova', okLabel: 'Encerrar', danger: true })) return;
  } else if (running) {
    keepExtraTime = await askChoice(`${plural(running, 'prova ainda tem', 'provas ainda têm')} tempo extra (até ${minutes} min).`, [
      { label: 'Manter o tempo extra', value: true }, { label: 'Encerrar para todos', value: false, danger: true }], { title: 'Encerrar prova' });
    if (keepExtraTime === null) return;
  }
  await api(`/api/exams/${m.id}/close`, { method: 'POST', body: { keepExtraTime } });
  await loadList(); await select(m.id);
  toast(keepExtraTime ? 'Encerrada para a turma. Fecha sozinha no fim do tempo extra.' : 'Prova encerrada');
}
const accommodationsOf = async (classId) => (classId ? (await api(`/api/classes/${encodeURIComponent(classId)}/accommodations`)).accommodations : {});
async function printLarge(m) {
  const copies = Object.values(await accommodationsOf(m.classId)).filter((item) => item.largeText).length || 1;
  await printExam(m.title, payload().questions, { large: true, copies });
}

function openBanner(m) {
  if (m.scheduledEnd && Date.parse(m.scheduledEnd) <= Date.now()) return h('div', { class: 'notice' }, 'O horário da turma acabou. A prova fecha sozinha quando terminar o último prazo.');
  const url = state.urls.length ? `${state.urls[0]}/prova` : '';
  if (!url) return h('div', { class: 'notice warn' }, `Código: ${m.accessCode}. Conecte este computador à rede dos alunos para gerar o endereço de acesso.`);
  const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
  return h('div', { class: 'card row open-banner', style: 'gap:28px;scroll-margin-top:96px', tabindex: '-1', 'aria-label': `Prova aberta. Código ${m.accessCode}` },
    h('div', { class: 'qr', 'aria-label': `QR Code de ${url}`, innerHTML: qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true }) }),
    h('div', { class: 'stack-s grow' },
      h('span', { class: 'eyebrow' }, 'Prova aberta · código'),
      h('div', { class: 'hero-code' }, m.accessCode),
      h('p', {}, 'Endereço para os alunos: ', h('strong', {}, url)),
      m.scheduledEnd && h('p', {}, 'O tempo termina às ', h('strong', {}, new Date(m.scheduledEnd).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })), '.'),
      state.urls.length > 1 && h('p', { class: 'caption' }, 'Outros endereços deste computador: ', state.urls.slice(1).map((u) => `${u}/prova`).join(' · ')),
      h('div', { class: 'row' },
        h('button', { class:'btn secondary', type:'button', onclick:() => window.open(`/projetor?exam=${encodeURIComponent(m.id)}`, '_blank', 'noopener') }, 'Acompanhar no projetor'),
        h('button', { class:'btn secondary', type:'button', title:'Um cartão por aluno: o aluno aponta a câmera e entra sem digitar código nem número', onclick: () => printCards(m, url).catch((error) => toast(error.message)) }, 'Cartões com QR por aluno')),
      h('span', { id: 'live', class: 'badge ok' }, liveText())));
}

// A folha e a leitura usam a prova como está salva (a ordem das questões é a da prova impressa).
async function savedExam(m) {
  if (state.dirty) return save();
  return (await api(`/api/exams/${encodeURIComponent(m.id)}`)).exam;
}
async function printSheets(exam) {
  const students = exam.classId ? (await api(`/api/classes/${encodeURIComponent(exam.classId)}/roster`)).roster : (await api('/api/roster')).roster;
  if (!students.length) { toast('A turma desta prova não tem alunos. Importe a lista na aba Turma.'); return; }
  const className = state.classes.find((item) => item.id === exam.classId)?.name || '';
  await printAnswerSheets({ exam, students, className, accommodations: await accommodationsOf(exam.classId) });
}
// Versões A a D: a prova, a folha de respostas e o gabarito de cada uma, sempre no mesmo rodízio da lista.
function openVersions(exam) {
  if (exam.questions.length < 2) { toast('Para ter versões diferentes, a prova precisa de pelo menos 2 questões.'); return; }
  let count = Number(localStorage.getItem('atlas.versions')) || 4;
  if (![2, 3, 4].includes(count)) count = 4;
  const classInfo = async () => {
    const students = exam.classId ? (await api(`/api/classes/${encodeURIComponent(exam.classId)}/roster`)).roster : (await api('/api/roster')).roster;
    return { students, className: state.classes.find((item) => item.id === exam.classId)?.name || '', accommodations: await accommodationsOf(exam.classId) };
  };
  const withClass = (action) => guard(async () => {
    const info = await classInfo();
    if (!info.students.length) { toast('A turma desta prova não tem alunos. Importe a lista na aba Turma.'); return; }
    await action(info);
  });
  const sheetIssue = sheetProblem(exam.questions);
  const choices = h('div', { class: 'segmented', role: 'group', 'aria-label': 'Quantas versões' }, [2, 3, 4].map((value) => h('button', { type: 'button', 'aria-pressed': String(value === count), onclick: (event) => {
    count = value; localStorage.setItem('atlas.versions', String(value));
    for (const button of choices.children) button.setAttribute('aria-pressed', String(button === event.currentTarget));
  } }, { 2: 'A e B', 3: 'A, B e C', 4: 'A, B, C e D' }[value])));
  const step = (title, text, ...buttons) => h('section', { class: 'stack-s' }, h('h3', {}, title), h('p', { class: 'caption' }, text), h('div', { class: 'row' }, buttons));
  const dialog = h('dialog', { class: 'paper-dialog', 'aria-labelledby': 'versions-title' }, h('div', { class: 'stack' },
    h('div', { class: 'stack-s' },
      h('h2', { id: 'versions-title', class: 'headline' }, 'Versões da prova em papel'),
      h('p', { class: 'sub' }, 'As mesmas questões, com a ordem das questões e das alternativas trocada. Os alunos recebem as versões em rodízio, pela ordem da lista.')),
    choices,
    step('1. Provas', 'Uma prova por aluno, já com o nome e a versão dele. Ou uma de cada, para tirar cópia.',
      h('button', { class: 'btn', type: 'button', onclick: withClass((info) => printVersions({ exam, count, ...info })) }, 'Imprimir uma por aluno'),
      h('button', { class: 'btn quiet', type: 'button', onclick: guard(() => printVersions({ exam, count })) }, 'Imprimir uma de cada')),
    step('2. Folhas de resposta', sheetIssue || 'Cada folha já vem com o aluno e a versão. Entregue a prova e a folha com a mesma letra.',
      !sheetIssue && h('button', { class: 'btn', type: 'button', onclick: withClass((info) => printAnswerSheets({ exam, versions: count, ...info })) }, 'Imprimir folhas de resposta')),
    step('3. Gabaritos', 'Para corrigir à mão. Pela câmera, o Atlas reconhece a versão de cada folha.',
      h('button', { class: 'btn secondary', type: 'button', onclick: guard(() => printVersionKeys({ exam, count })) }, 'Imprimir gabaritos')),
    h('p', { class: 'notice warn' }, 'Depois de imprimir, não mude as questões desta prova. A correção usa a prova como está salva.'),
    h('div', { class: 'row paper-close' }, h('button', { class: 'btn quiet', type: 'button', onclick: () => dialog.close() }, 'Fechar'))));
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
async function printCards(m, url) {
  const students = m.classId ? (await api(`/api/classes/${encodeURIComponent(m.classId)}/roster`)).roster : (await api('/api/roster')).roster;
  if (!students.length) { toast('A turma desta prova não tem alunos. Importe a lista na aba Turma.'); return; }
  const className = state.classes.find((item) => item.id === m.classId)?.name || '';
  await printStudentCards({ title: m.title, code: m.accessCode, url, students, className });
}

// Quiz ao vivo: escolhe o tempo e abre o telão. Usa as questões de múltipla escolha desta prova.
function openQuiz(exam) {
  const { questions, skipped } = quizQuestions(exam.questions);
  if (!questions.length) { toast('O quiz usa questões de múltipla escolha com gabarito. Esta prova não tem nenhuma.'); return; }
  const seconds = h('select', { value: localStorage.getItem('atlas.quizSeconds') || '30' }, QUIZ_SECONDS.map((value) => h('option', { value: String(value) }, value ? `${value} segundos` : 'Sem tempo: eu fecho cada pergunta')));
  const speed = h('input', { type: 'checkbox', checked: localStorage.getItem('atlas.quizSpeed') === '1' });
  const error = h('p', { class: 'error', role: 'alert' });
  const start = async (replace) => {
    localStorage.setItem('atlas.quizSeconds', seconds.value); localStorage.setItem('atlas.quizSpeed', speed.checked ? '1' : '0');
    try { await api(`/api/exams/${encodeURIComponent(exam.id)}/quiz`, { method: 'POST', body: { seconds: Number(seconds.value), speedBonus: speed.checked, replace } }); }
    catch (failure) {
      if (failure.code === 'quiz_running' && await askYesNo('Já existe um quiz em andamento. Encerrar aquele e começar este?', { okLabel: 'Começar este', danger: true })) return start(true);
      error.textContent = failure.code === 'quiz_running' ? '' : failure.message;
      return;
    }
    dialog.close();
    await turnOn(); // no celular, os alunos só entram com o Atlas ligado
    window.open('/quiz-telao', '_blank', 'noopener');
  };
  const dialog = h('dialog', { class: 'paper-dialog', 'aria-labelledby': 'quiz-title' }, h('form', { class: 'stack', onsubmit: (event) => { event.preventDefault(); start(false); } },
    h('div', { class: 'stack-s' }, h('h2', { id: 'quiz-title', class: 'headline' }, 'Quiz ao vivo no telão'),
      h('p', { class: 'sub' }, `${plural(questions.length, 'pergunta', 'perguntas')} desta prova, uma por vez. A turma responde pelo celular e a resposta certa aparece na hora.`),
      skipped > 0 && h('p', { class: 'caption' }, `${plural(skipped, 'questão fica', 'questões ficam')} de fora: o quiz usa só múltipla escolha com gabarito.`)),
    h('label', { class: 'field' }, h('span', {}, 'Tempo de cada pergunta'), seconds),
    h('label', { class: 'check-row' }, speed, h('span', {}, 'Dar pontos extras para quem responde mais rápido')),
    h('p', { class: 'notice warn' }, 'O telão mostra o gabarito. Não use as mesmas questões depois numa prova valendo nota. O quiz não vai para Resultados.'),
    error,
    h('div', { class: 'row paper-close' }, h('button', { class: 'btn quiet', type: 'button', onclick: () => dialog.close() }, 'Cancelar'), h('button', { class: 'btn', type: 'submit' }, 'Abrir o telão'))));
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

function localDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return '';
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.valueOf() - offset).toISOString().slice(0, 16);
}

function scheduleSection(m) {
  const memory = remember('schedule');
  return h('details', { class:'disclosure', ...memory, open: memory.open || !!m.scheduledStart },
    h('summary', {}, h('span', { class: 'grow' }, 'Agendar'), h('span', { class: 'caption' }, m.scheduledStart ? new Date(m.scheduledStart).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'Abrir sozinha')),
    h('div', { class: 'stack-s' },
    h('p', { class:'caption' }, 'A prova abre sozinha no horário escolhido. Na hora, o Atlas precisa estar ligado e conectado à rede.'),
    h('div', { class:'row' },
      h('label', { class:'field' }, h('span', {}, 'Início'), dateField({ label: 'Início', time: true, required: true, disabled: !!m.scheduledStart, min: () => dayKey(new Date()),
        value: state.scheduleStart || localDateTime(m.scheduledStart), onpick: (value) => { state.scheduleStart = value; } })),
      h('label', { class:'field' }, h('span', {}, m.durationMinutes ? `Encerramento (se vazio, ${formatMinutes(m.durationMinutes)} depois do início)` : 'Encerramento (opcional)'), dateField({ label: 'Encerramento', time: true, disabled: !!m.scheduledStart, min: () => state.scheduleStart || dayKey(new Date()),
        value: state.scheduleEnd || localDateTime(m.scheduledEnd), onpick: (value) => { state.scheduleEnd = value; } }))),
    !m.scheduledStart && h('button', { class:'btn secondary', onclick:guard(async () => {
      if (!state.scheduleStart) throw new Error('Escolha o horário de início.');
      const startAt = new Date(state.scheduleStart);
      const endAt = state.scheduleEnd ? new Date(state.scheduleEnd) : null;
      if (Number.isNaN(startAt.valueOf()) || (state.scheduleEnd && Number.isNaN(endAt.valueOf()))) throw new Error('Confira os horários informados.');
      await api(`/api/exams/${m.id}/schedule`, { method:'POST', body:{ startAt:startAt.toISOString(), endAt:endAt?.toISOString() || null } });
      await loadList(); await select(m.id); toast('Prova agendada');
    }) }, 'Salvar agendamento')));
}

// Tempo de prova: conta a partir de "Abrir para os alunos". Vazio = sem tempo contado.
const timeLocked = (m) => ['open', 'paused', 'scheduled'].includes(m.status);
function timeField(m) {
  return h('label', { class: 'field' }, h('span', {}, 'Tempo de prova, em minutos (opcional)'),
    h('input', { type: 'number', min: '1', max: String(MAX_DURATION_MINUTES), step: '1', inputmode: 'numeric', placeholder: 'Sem tempo contado', value: m.durationMinutes || '', disabled: timeLocked(m),
      oninput: (e) => { m.durationMinutes = Number(e.target.value) || null; touch(); } }),
    h('span', { class: 'caption' }, 'Conta desde a abertura e para se você pausar a turma.'));
}
function simuladoOptions(m) {
  const toggle = h('label', { class: 'setting-check' },
    h('input', { type: 'checkbox', checked: !!m.simulado, onchange: (e) => { m.simulado = e.target.checked; touch(); render(); } }),
    h('span', {}, h('span', {}, 'Simulado do ENEM'), h('span', { class: 'caption' }, 'Mostra em Resultados os acertos por área.')));
  if (!m.simulado) return toggle;
  const count = m.questions.filter((q) => q.type !== 'text').length;
  const time = (label, minutes) => h('button', { class: 'btn quiet', type: 'button', onclick: () => { m.durationMinutes = minutes; touch(); render(); } }, `${label}: ${formatMinutes(minutes)}`);
  const missing = m.questions.filter((q) => q.type !== 'text' && !questionArea(q));
  const summary = [...Object.entries(AREA_SHORT).map(([area, label]) => [label, m.questions.filter((q) => questionArea(q) === area).length]), ['Sem área', missing.length]]
    .filter(([, n]) => n).map(([label, n]) => `${label} ${n}`).join(' · ');
  return h('div', { class: 'stack-s simulado-options' }, toggle,
    !timeLocked(m) && h('div', { class: 'stack-s' }, h('span', { class: 'caption' }, 'Usar o tempo do ENEM 2026 (Inep):'),
      h('div', { class: 'row' }, count > 0 && time(`Mesmo ritmo, ${plural(count, 'questão', 'questões')}`, enemPaceMinutes(count)), time('1º dia', ENEM_DAY_MINUTES[1]), time('2º dia', ENEM_DAY_MINUTES[2]))),
    !m.pdfOnly && h('p', { class: 'caption' }, summary),
    !m.pdfOnly && !m.locked && missing.length > 0 && h('label', { class: 'field' }, h('span', {}, `Marcar ${missing.length === 1 ? 'a questão sem área' : `as ${missing.length} questões sem área`} como`),
      h('select', { value: '', onchange: (e) => { for (const q of missing) q.area = e.target.value; touch(); render(); } },
        h('option', { value: '' }, 'Escolha a área'), Object.entries(AREA_SHORT).map(([area, label]) => h('option', { value: area }, label)))));
}
function areaSelect(q, index, lock) {
  const inferred = inferredArea(q);
  return h('label', { class: 'field' }, h('span', {}, 'Área do ENEM'),
    h('select', { value: q.area || '', disabled: lock, 'aria-label': `Área do ENEM da questão ${index + 1}`, onchange: (e) => { q.area = e.target.value; touch(); render(); } },
      h('option', { value: '' }, inferred ? `${AREA_SHORT[inferred]} (pela habilidade)` : 'Escolha a área'),
      Object.entries(AREA_SHORT).map(([area, label]) => h('option', { value: area }, label))));
}

function questionText(question, index, locked) {
  // Pré-visualização das fórmulas ($…$), do jeito que o aluno vai ver; some quando o enunciado não tem fórmula.
  const preview = h('div', { class: 'math-preview', 'aria-live': 'polite', hidden: true });
  let previewTimer;
  const refreshPreview = () => {
    const show = hasRich(question.text) || (question.options || []).some(hasRich);
    preview.hidden = !show;
    if (!show) return;
    const options = (question.options || []).filter((option) => String(option).trim());
    preview.replaceChildren(h('span', { class: 'caption' }, 'Como o aluno vê'), fillRichText(h('div', { class: 'math-preview-text' }), question.text),
      options.length ? h('ol', { class: 'math-preview-options' }, options.map((option) => fillRichText(h('li'), option))) : '');
  };
  const input = h('textarea', { value: question.text, disabled: locked, placeholder: 'Enunciado (fórmulas entre $, por exemplo $x^2$ ou $\\ce{H2O}$)',
    'aria-label': `Enunciado da questão ${index + 1}`, oninput: (event) => { question.text = event.target.value; touch(); clearTimeout(previewTimer); previewTimer = setTimeout(refreshPreview, 250); } });
  const insert = (value) => {
    input.setRangeText(value, input.selectionStart, input.selectionEnd, 'end');
    question.text = input.value;
    touch();
    refreshPreview();
    input.focus();
  };
  refreshPreview();
  return h('div', { class: 'stack-s' }, input, preview, !locked && menu('Inserir', [
    h('button', { class: 'btn quiet', title: 'Escreva em LaTeX: x^2, \\frac{a}{b}, \\sqrt{x}, \\Delta H', onclick: async () => {
      const value = await askText('Fórmula em LaTeX (ex.: x^2 + 3x - 4 = 0, \\frac{n}{V}, \\Delta H = -286\\,kJ)');
      if (value?.trim()) insert(`$${value.trim()}$`);
    } }, 'Fórmula'),
    h('button', { class: 'btn quiet', title: 'Fórmulas e reações químicas com índices automáticos', onclick: async () => {
      const value = await askText('Fórmula ou reação química (ex.: H2SO4, 2 H2 + O2 -> 2 H2O, Fe^3+)');
      if (value?.trim()) insert(`$\\ce{${value.trim().replace(/[{}]/g, '')}}$`);
    } }, 'Química'),
    h('button', { class: 'btn quiet', onclick: async () => {
      const top = await askText('Numerador');
      if (!top) return;
      const bottom = await askText('Denominador');
      if (bottom) insert(`$\\frac{${top}}{${bottom}}$`);
    } }, 'Fração'),
    h('button', { class: 'btn quiet', onclick: async () => {
      const value = await askText('Expressão dentro da raiz');
      if (value) insert(`$\\sqrt{${value}}$`);
    } }, 'Raiz'),
    h('button', { class: 'btn quiet', onclick: async () => {
      const value = await askText('Expoente inteiro');
      if (value && /^-?\d+$/.test(value)) insert([...value].map((character) => character === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(character)]).join(''));
    } }, 'Potência'),
    h('button', { class: 'btn quiet', title: 'Tabela: uma linha por linha da tabela, colunas separadas por |', onclick: () => {
      insert('\n| Substância | Ponto de fusão (°C) | Ponto de ebulição (°C) |\n| Água | 0 | 100 |\n| Etanol | -114 | 78 |\n');
    } }, 'Tabela'),
    h('button', { class: 'btn quiet', title: 'Gráfico: troque "barras" por "linhas" ou "pizza" e escreva um item por linha', onclick: () => {
      insert('\n[gráfico de barras: Título do gráfico]\nItem A: 12\nItem B: 7,5\nItem C: 20\n[/gráfico]\n');
    } }, 'Gráfico')]));
}

function questionCard(q, index) {
  state.openQuestions.add(q.id); // continua aberta quando a tela é redesenhada
  const m = state.model;
  const lock = m.locked;
  return h('div', { class: 'card q-card', dataset: { question: q.id } },
    h('div', { class: 'q-head' },
      q.text.trim() ? h('button', { class: 'q-toggle', type: 'button', 'aria-expanded': 'true', onclick: () => { state.openQuestions.delete(q.id); render(); root.querySelector(`[data-question="${q.id}"]`)?.focus(); } }, `Questão ${index + 1}`)
        : h('span', { class: 'eyebrow' }, `Questão ${index + 1}`),
      h('div', { class: 'row' },
        !lock && h('select',{ 'aria-label':`Tipo da questão ${index+1}`, value:q.type, onchange:(e)=>{q.type=e.target.value;if(['choice','multi'].includes(q.type)&&q.options.length<2)q.options=['',''];touch();render();}},
          h('option',{value:'choice'},'Uma alternativa correta'),h('option',{value:'multi'},'Várias alternativas corretas'),h('option',{value:'numeric'},'Resposta numérica'),h('option',{value:'text'},'Resposta aberta')),
        !lock && menu('⋯', [
          menuItem('Salvar no banco de questões', guard(async () => {
            const raw = payload().questions[index];
            if (!raw.text?.trim()) throw new Error('Escreva o enunciado antes de salvar no banco de questões.');
            await api('/api/question-bank', { method: 'POST', body: raw }); toast('Questão salva no banco');
          })),
          m.questions.length > 1 && menuItem('Remover questão', () => { m.questions.splice(index, 1); touch(); render(); }, { danger: true }),
        ], { className: 'menu-btn', icon: true, aria: `Ações da questão ${index + 1}` }))),
    questionText(q, index, lock),
    ['choice','multi'].includes(q.type) && h('div', { class: 'stack-s' },
      q.options.map((option, i) => h('div', { class: 'opt-row' },
        h('input', { type: q.type==='choice'?'radio':'checkbox', name: `c-${q.id}`, checked: q.type==='choice'?q.correctIndex===i:q.correctIndexes.includes(i), disabled: lock, title: 'Resposta correta', 'aria-label': `Alternativa ${i + 1} é correta`, onchange: () => { if(q.type==='choice')q.correctIndex=i;else if(q.correctIndexes.includes(i))q.correctIndexes=q.correctIndexes.filter((x)=>x!==i);else q.correctIndexes.push(i);touch(); } }),
        h('input', { type: 'text', value: option, disabled: lock, placeholder: `Alternativa ${i + 1}`, oninput: (e) => { q.options[i] = e.target.value; touch(); } }),
        !lock && q.options.length > 2 && h('button', { class: 'pill-btn', 'aria-label': 'Remover alternativa', onclick: () => { q.options.splice(i, 1); q.correctIndex = q.correctIndex === i ? null : q.correctIndex > i ? q.correctIndex - 1 : q.correctIndex; q.correctIndexes=q.correctIndexes.filter((x)=>x!==i).map((x)=>x>i?x-1:x); touch(); render(); } }, '×'))),
      !lock && q.options.length < 10 && h('div', {}, h('button', { class: 'btn quiet', onclick: () => { q.options.push(''); touch(); render(); } }, 'Adicionar alternativa')),
      q.type==='choice' ? (q.correctIndex === null && h('p', { class: 'caption' }, 'Marque o círculo da alternativa correta para a correção ser automática.'))
        : h('p', { class: 'caption' }, `${q.correctIndexes.length} alternativa(s) correta(s) marcada(s).`)),
    q.type==='numeric' && h('div',{class:'row'},
      h('label',{class:'field'},h('span',{},'Resposta correta'),h('input',{type:'number',step:'any',value:q.numericAnswer,disabled:lock,oninput:(e)=>{q.numericAnswer=e.target.value;touch();}})),
      h('label',{class:'field'},h('span',{},'Margem de tolerância'),h('input',{type:'number',min:'0',step:'any',value:q.tolerance,disabled:lock,oninput:(e)=>{q.tolerance=e.target.value;touch();}}))),
    h('div', { class: 'row' },
      m.simulado && areaSelect(q, index, lock),
      h('label', { class: 'field' }, h('span', {}, 'Peso'), h('input', { type: 'number', min: '0.25', max: '100', step: '0.25', value: q.weight, disabled: lock, style: 'width:90px', oninput: (e) => { q.weight = e.target.value; touch(); } }))),
    h('details', { class: 'q-more', open: state.openMore.has(q.id), ontoggle: (e) => { e.target.open ? state.openMore.add(q.id) : state.openMore.delete(q.id); } },
      h('summary', { class: 'caption' }, moreSummary(q)),
      h('div', { class: 'stack-s q-more-body' },
      h('label', { class: 'field' }, h('span', {}, 'Habilidade ENEM ou descritor SAEB'), h('select', { value: q.skill || '', disabled: lock, onchange: (e) => { q.skill = e.target.value; touch(); if (m.simulado) render(); } },
        h('option', { value: '' }, 'Sem habilidade vinculada'),
        q.skill && /^D\d{1,2}$/.test(q.skill) && h('option', { value: q.skill }, skillLabel(q.skill)),
        ...[...ENEM_LEVELS, ...SAEB_LEVELS].map((level) => h('optgroup', { label: level.label }, MATRIX_SKILLS.filter((item) => item.level === level.id).map((item) => h('option', { value: item.id }, item.matrix === 'ENEM' ? `C${item.competencia} · ${item.label}` : item.label)))))),
    h('div',{class:'stack-s'},
      h('label',{class:'field'},h('span',{},'Imagem da questão (opcional)'),h('input',{type:'file',accept:'image/png,image/jpeg,image/webp',disabled:lock,onchange:async(e)=>{
        const file=e.target.files[0];e.target.value='';if(!file)return;
        if(file.size>200000){toast('Use uma imagem de até 200 KB.');return;}
        q.image=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file);});touch();render();
      }})),
      q.image&&h('img',{src:q.image,alt:q.imageAlt||'Imagem da questão',style:'max-width:100%;max-height:280px;object-fit:contain;border-radius:12px'}),
      q.image&&h('div',{class:'row'},h('label',{class:'field grow'},h('span',{},'Descrição acessível da imagem'),h('input',{value:q.imageAlt||'',disabled:lock,oninput:(e)=>{q.imageAlt=e.target.value;touch();}})),!lock&&h('button',{class:'btn quiet',onclick:()=>{q.image='';q.imageAlt='';touch();render();}},'Remover imagem'))),
    h('div',{class:'row'},
      h('label',{class:'field grow'},h('span',{},'Conteúdo'),h('input',{value:q.topic||'',maxLength:80,disabled:lock,list:enemArea(q.skill?.split('-')[0])?`objetos-${q.id}`:null,placeholder:enemArea(q.skill?.split('-')[0])?'Escolha um objeto de conhecimento do ENEM ou digite':'Ex.: frações, geometria',oninput:(e)=>{q.topic=e.target.value;touch();}}),objectList(q)),
      h('label',{class:'field'},h('span',{},'Dificuldade'),h('select',{value:q.difficulty||'',disabled:lock,onchange:(e)=>{q.difficulty=e.target.value;touch();}},h('option',{value:''},'Não definida'),h('option',{value:'easy'},'Fácil'),h('option',{value:'medium'},'Média'),h('option',{value:'hard'},'Difícil')))),
    h('label', { class: 'field' }, h('span', {}, 'Explicação da resposta correta'), h('textarea', { value: q.explanation || '', disabled: lock, placeholder: 'Opcional: será exibida ao estudante se o feedback estiver ativado.', oninput: (e) => { q.explanation = e.target.value; touch(); } })),
    h('details',{class:'rubric-editor'},h('summary',{class:'caption'},`Rubrica de correção${q.rubric?.length?` · ${q.rubric.length} níveis`:''}`),h('div',{class:'stack-s',style:'margin-top:12px'},
      (q.rubric||[]).map((level,index)=>h('div',{class:'row'},h('input',{value:level.label,disabled:lock,maxLength:80,placeholder:`Nível ${index+1}`,oninput:(e)=>{level.label=e.target.value;touch();}}),h('input',{type:'number',value:level.score,disabled:lock,min:0,max:q.weight,step:'0.25','aria-label':'Nota deste nível',oninput:(e)=>{level.score=Number(e.target.value);touch();}}),h('input',{value:level.description||'',disabled:lock,maxLength:240,placeholder:'Critério observado (opcional)',oninput:(e)=>{level.description=e.target.value;touch();}}),!lock&&h('button',{class:'btn quiet',type:'button','aria-label':'Remover nível da rubrica',onclick:()=>{q.rubric.splice(index,1);touch();render();}},'Remover'))),
       !lock&&(q.rubric||[]).length<8&&h('button',{class:'btn quiet',type:'button',onclick:()=>{q.rubric=q.rubric||[];q.rubric.push({label:`Nível ${q.rubric.length+1}`,score:0,description:''});touch();render();}},'Adicionar nível de desempenho'))))),
    q.type==='text'&&criteriaEditor(q,lock));
}

// Resumo de "Mais opções": mostra o que já foi preenchido sem abrir.
function moreSummary(q) {
  const filled = [q.skill && 'habilidade', q.image && 'imagem', q.topic && 'conteúdo', q.difficulty && 'dificuldade', q.explanation && 'explicação', q.rubric?.length && 'rubrica'].filter(Boolean);
  return filled.length ? `Mais opções · ${filled.join(', ')}` : 'Mais opções';
}
// Questão recolhida: o enunciado em até duas linhas e o que falta. Um toque abre para editar.
const TYPE_SHORT = { choice: 'Uma correta', multi: 'Várias corretas', numeric: 'Numérica', text: 'Aberta' };
// Na linha resumida a fórmula aparece desenhada; tabela e gráfico, só pelo nome.
const rowText = (text) => text.replace(/\[(gráfico[^\]:]*)[^\]]*\][\s\S]*?\[\/gráfico\]/gi, '($1)').replace(/(^\|.*\|[ \t]*\n?)+/gm, '(tabela) ').replace(/\$\$/g, '$').replace(/\s+/g, ' ').trim();
function questionRow(q, index) {
  const missing = (q.type === 'choice' && q.correctIndex === null) || (q.type === 'multi' && !q.correctIndexes?.length) || (q.type === 'numeric' && (q.numericAnswer === '' || q.numericAnswer === undefined));
  const weight = Number(q.weight) || 1;
  return h('button', { type: 'button', class: 'card q-row', 'aria-expanded': 'false', dataset: { question: q.id }, onclick: () => { state.openQuestions.add(q.id); render(); root.querySelector(`[data-question="${q.id}"] .q-toggle`)?.focus(); } },
    h('span', { class: 'q-row-n' }, String(index + 1)),
    h('span', { class: 'grow' }, richText(rowText(q.text), { class: 'q-row-text' }),
      h('span', { class: 'caption' }, [TYPE_SHORT[q.type], plural(weight, 'ponto', 'pontos').replace('.', ','), q.skill].filter(Boolean).join(' · '))),
    missing && h('span', { class: 'badge warn' }, 'Sem gabarito'));
}

function quickText(m) {
  const area = h('textarea', { placeholder: 'Qual partícula tem carga negativa? | Próton | *Elétron | Nêutron\nExplique a ligação iônica. || peso=2' });
  return h('details', { class: 'q-more' }, h('summary', {}, 'Colar várias questões em texto'),
    h('div', { class: 'stack-s', style: 'margin-top:12px' },
      h('code', { class: 'mono-tip' }, 'Enunciado | alternativa | *correta | alternativa || peso=2'), area,
      h('div', {}, h('button', { class: 'btn secondary', onclick: () => { const qs = parseQuestionsText(area.value).map((q) => ({ ...q, correctIndex: q.correct ? q.options.indexOf(q.correct) : null })); if (!qs.length) return; if (m.questions.length === 1 && !m.questions[0].text) m.questions = []; m.questions.push(...qs); touch(); render(); } }, 'Adicionar ao editor'))));
}

function pdfOnlyOption(m) {
  return h('label', { class: 'setting-check' },
    h('input', { type: 'checkbox', checked: !!m.pdfOnly, onchange: (event) => {
      m.pdfOnly = event.target.checked;
      if (m.pdfOnly) m.questions = [];
      else if (!m.questions.length) m.questions = [newQuestion('choice')];
      touch(); render();
    } }),
    h('span', {}, h('span', {}, 'As questões estão em um PDF'),
      h('span', { class: 'caption' }, 'Os alunos abrem o arquivo e entregam a prova sem preencher questões aqui.')));
}

function documentPart(m) {
  const picker = h('input', { type: 'file', id: 'doc-file', accept: '.pdf,.docx', onchange: guard(async (ev) => {
    const file = ev.target.files[0]; ev.target.value = '';
    if (!file) return;
    const wantsPdfOnly = state.model.pdfOnly && file.name.toLowerCase().endsWith('.pdf');
    if (!wantsPdfOnly && state.model.pdfOnly) {
      state.model.pdfOnly = false;
      if (!state.model.questions.length) state.model.questions = [newQuestion('choice')];
    }
    if (!m.id) {
      if (wantsPdfOnly) {
        m.pdfOnly = false;
        m.questions = [{ ...newQuestion('text'), text: 'Responda usando o documento da prova.' }];
      }
      await save();
      state.model.pdfOnly = wantsPdfOnly;
    }
    const { document } = await api(`/api/exams/${state.model.id}/document?name=${encodeURIComponent(file.name)}`, { method: 'POST', raw: file });
    state.model.document = document;
    if (wantsPdfOnly) {
      state.model.questions = [];
      await save();
      toast('Prova em PDF importada');
    } else { render(); toast('Documento anexado'); }
  }) });
  return h('div', { class: 'stack-s' },
    h('p', { class: 'caption' }, m.document ? `${m.document.name} · ${(m.document.size / 1048576).toFixed(1)} MB` : m.pdfOnly ? 'Importe o PDF que contém as questões. A lista de alunos abrirá o arquivo e poderá entregar a prova sem digitar as questões no Atlas.' : 'Opcional: anexe um PDF ou DOCX com textos e figuras. O aluno vê o arquivo junto das questões.'),
    h('div', { class: 'row' }, picker, h('label', { class: 'btn secondary', for: 'doc-file' }, m.document ? 'Trocar arquivo' : 'Anexar PDF ou DOCX'),
      m.document?.kind === 'pdf' && !m.locked && h('button', { class: 'btn secondary', onclick: guard(async (event) => {
        const button = event.currentTarget;
        button.disabled = true;
        const label = button.textContent;
        try {
        const response = await fetch(`/api/document/${m.document.id}`);
        if (!response.ok) throw new Error('Não consegui abrir o PDF para extrair as questões.');
        const { extractPdfText } = await import('./pdf-text.js');
        const extracted = parsePdfQuestionText(await extractPdfText(await response.blob(), {
          recognizePage: async (image, page, total) => {
            button.textContent = `Reconhecendo página ${page} de ${total}…`;
            return (await api('/api/documents/ocr-page', { method: 'POST', raw: image })).text;
          },
        }));
        if (!extracted.length) throw new Error('Não encontrei questões numeradas neste PDF.');
        if (state.model !== m) return;
        if (!m.pdfOnly && m.questions.some((question) => question.text.trim()) &&
            !await askYesNo(`Substituir as questões do editor por ${extracted.length} questões extraídas?`)) return;
        m.pdfOnly = false;
        m.questions = extracted.map((q) => ({ ...q, correctIndex: null }));
        touch(); render();
        toast(`${extracted.length} questões extraídas. Revise os enunciados e gabaritos antes de abrir a prova.`);
        } finally {
          button.disabled = false;
          button.textContent = label;
        }
      }) }, 'Extrair questões para revisar'),
      m.document && h('button', { class: 'btn danger', onclick: guard(async () => { await api(`/api/exams/${m.id}/document`, { method: 'DELETE' }); m.document = null; }) }, 'Remover')));
}

