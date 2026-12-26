import { api, downloadFile } from '../lib/api.js';
import { h, clear, toast, plural, formatScore, showCount } from '../lib/dom.js';
import { richText } from '../lib/rich-text.js';
import { AREA_ABBR, NOT_ENEM_SCORE, classAreas, leftOutCount, studentAreas } from '../../shared/simulado.js';
import { finalAnswersForItem } from '../../shared/assessment-results.js';
import { MIN_STUDENTS, VERDICTS, analyzeItems } from '../../shared/item-analysis.js';
import { plainRich } from '../../shared/rich-text.js';
import { skillLabel } from '../../shared/skills.js';
import { recoveryCard } from './recovery.js';
import { createPresencePanel } from './presence.js';
import { askText, askYesNo } from '../lib/ask.js';
import { openPaperScanner } from './paper.js';
import { openSheetDialog } from './sheet.js';
import { loadExamDefaults, noteDeliveries } from './exam-defaults.js';
import { menuItem, moreMenu, splitMenu } from '../lib/menu.js';
import { arrive } from '../lib/motion.js';
import { dateField } from '../lib/date-field.js';
import { goto, setHeader, take } from '../lib/screen.js';
import { examList, isLive } from './exam-list.js';

let root;
let timer;
const presence = createPresencePanel(); // componente com estado próprio (SSE, busca), reaproveitado entre redesenhos
// screen: a lista de provas ou os resultados de uma. scroll: onde a lista estava quando a prova foi aberta.
const state = { screen: 'list', scroll: 0, classes: [], exams: [], examId: null, data: null, sig: '', open: new Set(), alertsEnabled:false, submittedCounts:new Map(), batchScores:new Map(), view: null, folded: new Set() };

export function mount(el) { root = el; }
export async function activate() {
  const [{ classes }] = await Promise.all([api('/api/classes?all=1'), loadExams(), loadExamDefaults()]);
  state.classes = classes;
  const wanted = take('atlas.resultsExam');
  if (wanted && state.exams.some((exam) => exam.id === wanted)) await openExam(wanted);
  else showList();
  clearInterval(timer);
  timer = setInterval(() => (state.screen === 'list' ? pollList() : refresh(false)), 4000);
}
export function deactivate() {
  clearInterval(timer);
  presence.stop();
  Object.assign(state, { screen: 'list', scroll: 0 });
  clear(root);
}
async function loadExams() { state.exams = (await api('/api/exams')).exams; }
// Só entram na lista as provas que já foram aplicadas: rascunho e agendada ainda não têm o que mostrar.
const applied = () => state.exams.filter((exam) => isLive(exam) || exam.status === 'closed' || exam.sessions > 0);

function showList() {
  state.screen = 'list';
  presence.stop();
  renderList();
  window.scrollTo(0, state.scroll);
}
async function openExam(id) {
  if (state.examId !== id) { state.open.clear(); state.view = null; }
  Object.assign(state, { screen: 'exam', examId: id, data: null, sig: '' });
  presence.setExam(id);
  presence.resume();
  await refresh(true);
  window.scrollTo(0, 0);
}
async function pollList() {
  if (root.hidden || !state.exams.some(isLive) || root.querySelector('details[open]')) return;
  const before = JSON.stringify(state.exams);
  try { await loadExams(); } catch { return; }
  if (state.screen === 'list' && JSON.stringify(state.exams) !== before && !document.activeElement?.matches('input')) renderList();
}
function renderList() {
  const exams = applied();
  const open = async (exam) => {
    state.scroll = window.scrollY;
    await openExam(exam.id);
    arrive(root, { x: 28 });
  };
  showCount('resultados', exams.length, `${plural(exams.length, 'prova aplicada', 'provas aplicadas')}`);
  setHeader('resultados');
  clear(root, h('div', { class: 'stack list-screen' }, examList('resultados', {
    exams, classes: state.classes, label: 'Título ou turma', open,
    statuses: [['all', 'Todas', () => true], ['live', 'Acontecendo', isLive], ['closed', 'Encerradas', (exam) => !isLive(exam)]],
    action: (exam) => ({ label: isLive(exam) ? 'Acompanhar' : 'Ver notas', run: open }),
    menuOf: (exam) => [
      menuItem(isLive(exam) ? 'Acompanhar' : 'Ver notas', () => open(exam)),
      menuItem('Abrir em Provas', () => goto('prova', exam.id)),
      exam.sessions > 0 && h('a', { class: 'btn quiet', href: `/api/exams/${exam.id}/export.xlsx` }, 'Baixar a planilha (XLSX)'),
    ],
    empty: h('div', { class: 'card empty-hero stack-s' }, h('h2', { class: 'title-m' }, 'As notas aparecem aqui'),
      h('p', { class: 'sub' }, 'Abra uma prova para os alunos e acompanhe as respostas ao vivo.'),
      h('div', {}, h('button', { class: 'btn', type: 'button', onclick: () => goto('prova') }, 'Ver provas'))),
  })));
}

async function refresh(force) {
  if (state.screen === 'list' || !state.examId) return;
  // não redesenha enquanto o professor digita uma nota
  if (!force && root.contains(document.activeElement) && document.activeElement.matches('input:not([type=checkbox])')) return;
  try {
    const id = state.examId;
    const next = await api(`/api/exams/${id}/results`);
    if (state.screen === 'list' || state.examId !== id) return; // a pessoa já saiu desta prova
    const submitted=next.results.filter((r)=>r.status==='submitted');
    const previous=state.submittedCounts.get(state.examId);
    if(previous!==undefined && submitted.length>previous && state.alertsEnabled && 'Notification' in window && Notification.permission==='granted') {
      const latest=submitted[submitted.length-1];
      new Notification('Prova entregue',{body:`${latest.name} (nº ${latest.number}) enviou ${next.exam.title}.`});
    }
    state.submittedCounts.set(state.examId,submitted.length);
    noteDeliveries(state.examId,submitted.length);
    const sig = JSON.stringify(next);
    if (!force && sig === state.sig) return;
    state.sig = sig; state.data = next; render();
  } catch { /* o aviso de login é tratado globalmente */ }
}

const awayTime = (seconds) => (seconds >= 60 ? `${Math.floor(seconds / 60)} min ${seconds % 60} s` : `${seconds} s`);
const badge = (r) => r.paper ? h('span', { class: 'badge ok' }, 'Papel')
  : r.status === 'submitted' ? h('span', { class: 'badge ok' }, 'Enviada')
  : r.status === 'paused' ? h('span',{class:'badge warn'},'Pausada pelo professor')
  : r.away?.now ? h('span', { class: 'badge warn' }, 'Fora da prova')
  : r.online ? h('span', { class: 'badge' }, h('span', { class: 'dot', style: 'color:var(--ok)' }), 'Online')
  : h('span', { class: 'badge warn' }, 'Desconectado');

// Três partes, uma de cada vez: quem fez, o que a turma aprendeu e quem está na sala.
const SITUATION = { open: 'Aberta', paused: 'Pausada', closed: 'Encerrada', scheduled: 'Agendada', draft: 'Rascunho' };
const VIEWS = [['alunos', 'Alunos'], ['analise', 'Análise'], ['presenca', 'Presença']];
function render() {
  const d = state.data;
  if (!d) return;
  const live = ['open', 'paused'].includes(d.exam.status);
  const view = state.view ?? (live ? 'presenca' : 'alunos');
  const tabs = h('div', { class: 'segmented wide', role: 'tablist', 'aria-label': 'Partes de Resultados' }, VIEWS.map(([id, label]) =>
    h('button', { type: 'button', role: 'tab', id: `view-${id}`, 'aria-selected': String(id === view), 'aria-controls': 'results-view', onclick: () => { state.view = id; render(); root.querySelector(`#view-${id}`)?.focus(); } }, label)));
  const info = state.exams.find((exam) => exam.id === d.exam.id);
  setHeader('resultados', {
    detail: true, title: d.exam.title, back: () => { showList(); arrive(root, { x: -28 }); }, actions: [resultMenu(d)],
    note: [SITUATION[d.exam.status], state.classes.find((item) => item.id === info?.classId)?.name || 'Lista geral'].filter(Boolean).join(' · '),
  });
  clear(root, h('div', { class: 'stack' }, presence.alertBox, awayNotice(d), tabs,
    h('div', { id: 'results-view', class: 'stack', role: 'tabpanel', 'aria-labelledby': `view-${view}` },
      view === 'presenca' ? presence.el : !d.results.length ? emptyResults(d) : view === 'analise' ? analysisView(d) : studentsView(d))));
}
// Sem respostas ainda: uma única mensagem clara, sem placares zerados.
function emptyResults(d) {
  const open = d.exam.status === 'open';
  return h('div', { class: 'card empty-state stack-s' },
    h('h2', { class: 'headline' }, open ? 'Aguardando os alunos entrarem…' : 'Ainda não há respostas'),
    h('p', { class: 'sub' }, open
      ? `Os alunos entram com o código ${d.exam.accessCode || ''} e o número da lista. Esta tela se atualiza sozinha.`
      : 'Abra a prova para os alunos em Provas. As respostas aparecem aqui ao vivo.'));
}
function studentsView(d) {
  return [
    !d.exam.questions.length && h('div', { class: 'notice' }, 'Avaliação somente em PDF: o Atlas acompanha quem entregou, mas não calcula as notas desta prova.'),
    stats(d), batchCorrection(d),
    h('div', { class: 'section-head' }, h('h2', { class: 'headline' }, 'Alunos'), exportMenu(d)),
    h('div', { class: 'list students' }, d.results.map((result) => row(result, d.exam))),
    pendingStudents(d)];
}
function analysisView(d) {
  const parts = [areaInsights(d), insights(d), itemAnalysis(d), skillInsights(d), recoveryCard(d, state.exams.find((exam) => exam.id === d.exam.id)), missingKeys(d), comparePanel()].filter(Boolean);
  return parts.length ? parts : h('div', { class: 'card empty-state' }, h('p', { class: 'sub' }, 'A análise aparece quando houver provas entregues e questões com gabarito.'));
}
// Seções que começam abertas lembram se o professor as fechou: a tela se atualiza sozinha.
const folding = (key) => ({ open: !state.folded.has(key), ontoggle: (event) => { if (event.target.open) state.folded.delete(key); else state.folded.add(key); } });

function exportMenu(d) {
  const { id, questions } = d.exam;
  return d.results.length > 0 && splitMenu(h('a', { class: 'btn secondary m3-only', href: `/api/exams/${id}/export.xlsx`, title: 'Planilha (XLSX)' }, 'Exportar'), 'Exportar', [
    h('a', { class: 'btn quiet', href: `/api/exams/${id}/export.xlsx` }, 'Planilha (XLSX)'),
    h('a', { class: 'btn quiet', href: `/api/exams/${id}/export.csv` }, 'Planilha (CSV)'),
    menuItem('Planilha no formato da escola…', () => openDialog('Planilha no formato da escola', schoolExport(d.exam))),
    questions.length > 0 && menuItem('Notas na planilha…', () => openSheetDialog(d.exam, d.results)),
    h('a', { class: 'btn quiet', href: `/api/exams/${id}/report.pdf` }, 'Relatório para impressão'),
  ], { more: 'Outras formas de exportar' });
}
function resultMenu(d) {
  const { exam } = d;
  const closed = exam.status === 'closed' && exam.questions.length > 0;
  return moreMenu([
    exam.questions.some((q) => q.type === 'choice') && menuItem('Corrigir folhas pela câmera', () => openPaperScanner(exam, { onSaved: () => refresh(true) }).catch((error) => toast(error.message))),
    menuItem(state.alertsEnabled ? 'Parar de avisar as entregas' : 'Avisar quando entregarem', toggleAlerts),
    closed && menuItem('Anular questão…', () => openDialog('Anular questão', annulmentForm(exam))),
    closed && menuItem('Programar devolutiva…', () => openDialog('Programar devolutiva', releaseForm(exam))),
  ]);
}
async function toggleAlerts() {
  if (!('Notification' in window)) { toast('Este aplicativo não permite avisos do sistema.'); return; }
  if (Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') { toast('Permissão para avisos não concedida.'); return; }
  state.alertsEnabled = !state.alertsEnabled; render(); toast(state.alertsEnabled ? 'Avisos de entrega ativados' : 'Avisos de entrega desativados');
}
function openDialog(title, form) {
  const dialog = h('dialog', { class: 'action-dialog', 'aria-label': title },
    h('div', { class: 'row between' }, h('h2', { class: 'title-m' }, title), h('button', { class: 'btn quiet', type: 'button', onclick: () => dialog.close() }, 'Fechar')), form);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
const closeDialog = (event) => event.target.closest('dialog')?.close();

// Quais questões separaram quem aprendeu de quem chutou, e quais precisam de uma segunda olhada.
function itemAnalysis(d) {
  if (d.exam.questions.filter((q) => q.type !== 'text').length < 3) return null;
  const { ready, students, items } = analyzeItems(d.exam, d.results);
  const order = ['review', 'weak', 'hard', 'fair', 'good', 'easy'];
  const seen = order.filter((key) => items.some((item) => item.verdict === key));
  return h('details', { class: 'card insights', open: state.open.has('analysis'), ontoggle: (event) => { event.target.open ? state.open.add('analysis') : state.open.delete('analysis'); } },
    h('summary', { class: 'headline' }, 'Análise das questões'),
    !ready ? h('p', { class: 'caption', style: 'margin-top:12px' }, `Aparece com pelo menos ${MIN_STUDENTS} provas entregues e 3 questões objetivas. Por enquanto, ${plural(students, 'entrega', 'entregas')}.`)
      : h('div', { class: 'stack-s', style: 'margin-top:12px' },
        h('p', { class: 'caption' }, `Compara quem acertou cada questão com o desempenho no resto da prova. ${plural(students, 'prova entregue', 'provas entregues')}${students < 20 ? ': com turma pequena, use como pista, e não como certeza.' : '.'}`),
        seen.map((key) => h('section', { class: 'stack-s' },
          h('h3', { class: 'row', style: 'margin:8px 0 0' }, h('span', { class: `badge ${VERDICTS[key].tone}` }, VERDICTS[key].label)),
          h('p', { class: 'caption' }, VERDICTS[key].text),
          h('ul', { class: 'item-list' }, items.filter((item) => item.verdict === key).map((item) => { const text = plainRich(item.question.text); return h('li', {},
            h('div', {}, h('strong', {}, `Q${item.index + 1}`), ` · ${text.length > 80 ? `${text.slice(0, 80)}…` : text}`),
            h('div', { class: 'caption' }, `${item.percent}% de acerto${item.separation === null ? '' : ` · separação ${formatScore(item.separation.toFixed(2)).replace('-', '−')}`}`),
            item.trap && h('div', { class: 'caption' }, `Mais gente marcou “${plainRich(item.trap)}” do que a resposta certa.`),
            item.unused.length > 0 && h('div', { class: 'caption' }, `Ninguém marcou: ${item.unused.map((text) => `“${plainRich(text)}”`).join(', ')}.`)); }))))));
}

function awayNotice(d) {
  const outside = d.results.filter((r) => r.away?.now);
  if (!outside.length) return null;
  return h('div', { class: 'notice warn', role: 'status' }, `Fora da página da prova agora: ${outside.map((r) => `${r.name} (nº ${r.number})`).join(', ')}.`);
}

function schoolExport(exam) {
  let template = { scale: 10, columns: 'number,name,className,score' };
  try { template = JSON.parse(localStorage.getItem('atlas.schoolExport')) || template; } catch {}
  const scale = h('input', { type: 'number', min: 1, max: 1000, step: 'any', required: true, value: template.scale });
  const keys = { number: 'Número', name: 'Estudante', className: 'Turma', date: 'Entrega', score: 'Nota' };
  const selects = Array.from({ length: 5 }, (_, index) => {
    const select = h('select', { 'aria-label': `Coluna ${index + 1}` }, h('option', { value: '' }, 'Omitir'),
      Object.entries(keys).map(([value, label]) => h('option', { value }, label)));
    select.value = template.columns.split(',')[index] || '';
    return select;
  });
  return h('form', { class: 'stack-s', onsubmit: (event) => {
      event.preventDefault();
      const chosen = selects.map((select) => select.value).filter(Boolean);
      if (!chosen.length || new Set(chosen).size !== chosen.length) { toast('Escolha colunas sem repetir.'); return; }
      const settings = { scale: scale.value, columns: chosen.join(',') };
      localStorage.setItem('atlas.schoolExport', JSON.stringify(settings));
      downloadFile(`/api/exams/${exam.id}/export.csv?${new URLSearchParams(settings)}`).catch((error) => toast(error.message));
      closeDialog(event);
    } },
    h('label', { class: 'field' }, 'Nota máxima na planilha', scale),
    h('div', { class: 'class-grid' }, selects.map((select, index) => h('label', { class: 'field' }, `Coluna ${index + 1}`, select))),
    h('button', { type: 'submit', class: 'btn secondary' }, 'Salvar modelo e baixar CSV'));
}

function releaseForm(exam) {
  const date = dateField({ label: 'Data e hora', time: true, required: true });
  return h('div', { class: 'stack-s' },
    exam.releaseAt && h('p', {}, `Data atual: ${new Date(exam.releaseAt).toLocaleString('pt-BR')}`),
    h('form', { class: 'stack-s', onsubmit: async (event) => {
      event.preventDefault();
      if (!date.value) { toast('Escolha a data e a hora.'); return; }
      try {
        await api(`/api/exams/${exam.id}/release`, { method: 'POST', body: { date: new Date(date.value).toISOString() } });
        closeDialog(event);
        await refresh(true);
        toast('Devolutiva programada');
      } catch (error) { toast(error.message); }
    } }, h('label', { class: 'field' }, 'Data e hora', date), h('button', { class: 'btn', type: 'submit' }, 'Salvar data')));
}

function annulmentForm(exam) {
  const question = h('select', {}, exam.questions.map((item, index) =>
    h('option', { value: item.id }, `Q${index + 1} · ${item.text.slice(0, 90)}${exam.annulled?.[item.id] ? ' (anulada)' : ''}`)));
  const mode = h('select', {}, h('option', { value: 'credit' }, 'Dar o ponto a todos'), h('option', { value: 'remove' }, 'Retirar a questão do total'));
  const reason = h('input', { required: true, maxLength: 500 });
  return h('form', { class: 'stack-s', onsubmit: async (event) => {
      event.preventDefault();
      if (!await askYesNo('Recalcular as notas de toda a turma e registrar esta decisão?')) return;
      try {
        await api(`/api/exams/${exam.id}/annul-question`, { method: 'POST', body: {
          questionId: question.value, mode: mode.value, reason: reason.value,
        } });
        closeDialog(event);
        await refresh(true);
        toast('Notas recalculadas');
      } catch (error) { toast(error.message); }
    } },
    h('label', { class: 'field' }, 'Questão', question),
    h('label', { class: 'field' }, 'Recálculo', mode),
    h('label', { class: 'field' }, 'Motivo', reason),
    h('button', { class: 'btn', type: 'submit' }, 'Aplicar anulação'));
}

function pendingStudents(d) {
  const participants=d.participants||[];
  if(!participants.length)return null;
  const done=new Set(d.results.filter((r)=>r.status==='submitted').map((r)=>r.number));
  const pending=participants.filter((p)=>!done.has(p.number));
  if(!pending.length)return h('div',{class:'notice ok'},'Todos os estudantes da turma já entregaram.');
  return h('details',{class:'card insights'},h('summary',{class:'headline'},`${pending.length} ainda não ${pending.length===1?'entregou':'entregaram'}`),
    h('div',{class:'list',style:'margin-top:12px'},pending.map((p)=>{
      const started=d.results.find((r)=>r.number===p.number);
      return h('div',{class:'list-row'},h('span',{class:'num'},p.number),h('span',{class:'grow'},p.name),h('span',{class:'badge'},started?(started.status==='paused'?'Pausado':started.online?'Online':'Desconectado'):'Não iniciou'));
    })));
}

function awayHistory(r) {
  const clock = (ms) => new Date(ms).toLocaleTimeString('pt-BR');
  return h('div', { class: 'answer-block' },
    h('div', { class: 'q' }, `Saídas da página da prova (${r.away.count}, ${awayTime(r.away.seconds)} fora no total)`),
    r.away.events.slice().reverse().map((event) => {
      const back = Date.parse(event.at);
      return h('div', { class: 'a' }, `${clock(back - event.seconds * 1000)} → ${clock(back)} · ${awayTime(event.seconds)}`);
    }),
    r.away.count > r.away.events.length ? h('div', { class: 'caption' }, `Mostrando as ${r.away.events.length} saídas mais recentes.`) : null);
}

function row(r, exam) {
  const open = state.open.has(r.sessionId);
  const head = h('button', { class: 'list-row clickable', 'aria-expanded': String(open), onclick: () => { open ? state.open.delete(r.sessionId) : state.open.add(r.sessionId); render(); } },
    h('span', { class: 'num' }, r.number),
    h('span', { class: 'grow' }, h('div', {}, r.name), h('div', { class: 'caption' }, `${r.total ? `${r.answered}/${r.total} respondidas` : 'prova em PDF'}${r.away?.count ? ` · saiu da página ${r.away.count}× (${awayTime(r.away.seconds)})` : ''}`)),
    badge(r),
    h('span', { class: 'score', style: 'min-width:96px;text-align:right;white-space:nowrap' }, r.max ? `${formatScore(r.score)}/${formatScore(r.max)}` : 'PDF', r.pending ? h('div', { class: 'caption' }, `${r.pending} a corrigir`) : null));
  if (!open) return h('div', {}, head);
  return h('div', {}, head,
    h('a', { class: 'btn secondary', href: `/api/sessions/${r.sessionId}/report.pdf` }, 'Baixar relatório individual em PDF'),
    r.away?.count ? awayHistory(r) : null,
    exam.questions.map((q, i) => {
      const answer = r.answers[q.id];
      const auto = ['choice','multi','numeric'].includes(q.type) && q.correct !== undefined;
      return h('div', { class: 'answer-block' },
        h('div', { class: 'q' }, `${i + 1}. `, richText(q.text)),
        h('div', { class: answer ? 'a' : 'a empty' }, answer || 'Sem resposta'),
        auto ? h('div', { class: 'caption' }, feedbackText(q,answer))
          : h('label', { class: 'row caption' }, 'Nota (0 a ' + formatScore(q.weight) + ')',
            q.criteria?.length ? criteriaGrader(r, q) : q.rubric?.length ? h('select',{class:'grade-input',value:r.grades[q.id]??'',onchange:(e)=>grade(r.sessionId,q.id,e.target.value)},h('option',{value:''},'Selecione critério'),q.rubric.map((level)=>h('option',{value:String(level.score)},`${level.label} · ${formatScore(level.score)}${level.description?` — ${level.description}`:''}`)))
            : h('input', { class: 'grade-input', type: 'number', min: '0', max: String(q.weight), step: '0.25', value: r.grades[q.id] ?? '', onchange: (e) => grade(r.sessionId, q.id, e.target.value) })));
    }),
    r.status === 'active' && h('div',{class:'answer-block'},h('button',{class:'btn quiet',onclick:()=>controlSession(r,'pause')},'Pausar este aluno')),
    r.status === 'paused' && h('div',{class:'answer-block'},h('button',{class:'btn secondary',onclick:()=>controlSession(r,'resume')},'Retomar este aluno')),
    r.status === 'submitted' && h('div', { class: 'answer-block' }, h('div', {}, h('button', { class: 'btn quiet', onclick: async () => {
      const reason = await askText('Por que esta prova será reaberta? O motivo ficará no histórico de auditoria.');
      if (!reason) return;
      try { await api(`/api/sessions/${r.sessionId}/reopen`, { method: 'POST', body: { reason } }); toast('Envio reaberto'); refresh(true); }
      catch (error) { toast(error.message); }
    } }, 'Reabrir para o aluno'))));
}

async function controlSession(result, action) {
  try {
    await api(`/api/sessions/${result.sessionId}/${action}`,{method:'POST'});
    toast(action==='pause'?'Aluno pausado':'Prova do aluno retomada');
    refresh(true);
  } catch(error) { toast(error.message); }
}

// Simulado do ENEM: acertos por área, da turma (barras) e de cada aluno (tabela).
function areaInsights(d) {
  if (!d.exam.simulado) return null;
  const areas = classAreas(d.exam, d.results);
  const sent = d.results.filter((r) => r.status === 'submitted');
  const left = leftOutCount(d.exam);
  return h('details', { class: 'card insights area-insights', ...folding('areas') }, h('summary', { class: 'headline' }, 'Acertos por área'),
    h('div', { class: 'stack-s', style: 'margin-top:16px' },
      !areas.length ? h('p', { class: 'caption' }, 'Nenhuma questão com gabarito para contar.') : [
        areas.map((item) => h('div', { class: 'bar-row' },
          h('div', { class: 'row between caption' }, h('strong', {}, item.label), h('span', {}, item.percent === null ? 'Sem entregas' : `média ${formatScore(item.average)} de ${item.total} · ${item.percent}%`)),
          h('div', { class: 'progress' }, h('div', { style: `width:${item.percent || 0}%;background:${item.percent !== null && item.percent < 50 ? 'var(--warn)' : 'var(--ok)'}` })))),
        sent.length > 0 && h('div', { class: 'rich-table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Acertos por área de cada aluno' }, h('table', { class: 'rich-table area-table' },
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Aluno'), areas.map((item) => h('th', { scope: 'col', title: item.label, 'aria-label': `${item.label}, de ${item.total}` }, AREA_ABBR[item.area] || item.label, h('small', {}, `de ${item.total}`))))),
          h('tbody', {}, sent.map((r) => h('tr', {}, h('th', { scope: 'row' }, `${r.number} · ${r.name}`), studentAreas(d.exam, r.detail).map((item) => h('td', {}, String(item.correct))))))))],
      h('p', { class: 'caption' }, 'Em branco conta como erro. ', NOT_ENEM_SCORE, left ? ` ${plural(left, 'questão aberta, sem gabarito ou anulada ficou', 'questões abertas, sem gabarito ou anuladas ficaram')} fora desta conta.` : '')));
}

function skillInsights(d) {
  const groups = new Map();
  for (const q of d.exam.questions) {
    if (!q.skill || !(['choice','multi','numeric'].includes(q.type) && q.correct !== undefined)) continue;
    const answered = finalAnswersForItem(d.results, q.id);
    const item = groups.get(q.skill) || { total: 0, correct: 0 };
    item.total += answered.length;
    item.correct += answered.filter((answer) => {
      if (q.type === 'choice') return answer === q.correct;
      if (q.type === 'numeric') return Number.isFinite(Number(String(answer).replace(',','.'))) && Math.abs(Number(String(answer).replace(',','.')) - Number(q.correct)) <= (q.tolerance || 0);
      let selected = answer;
      if (typeof selected === 'string') { try { selected = JSON.parse(selected); } catch { selected = []; } }
      return Array.isArray(selected) && selected.length === q.correct.length && [...selected].sort().every((value,index)=>value===[...q.correct].sort()[index]);
    }).length;
    groups.set(q.skill, item);
  }
  if (!groups.size) return null;
  return h('details', { class: 'card insights', ...folding('skills') }, h('summary', { class: 'headline' }, 'Acertos por habilidade'),
    h('div', { class: 'stack-s', style: 'margin-top:16px' }, [...groups].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR', { numeric: true })).map(([skill, item]) => {
      const pct = item.total ? Math.round(item.correct / item.total * 100) : null;
      return h('div', { class: 'bar-row' }, h('div', { class: 'row between caption' }, h('strong', {}, skillLabel(skill) || skill), h('span', {}, pct === null ? 'Sem respostas' : `${pct}% · ${item.correct}/${item.total}`)), h('div', { class: 'progress' }, h('div', { style: `width:${pct || 0}%;background:${pct !== null && pct < 50 ? 'var(--warn)' : 'var(--ok)'}` })));
    })));
}

// Correção por competências (redação ENEM): um nível por competência; a soma vira nota no peso da questão.
const criteriaPicks = new Map();
function criteriaGrader(r, q) {
  const key = `${r.sessionId}:${q.id}`;
  const picks = criteriaPicks.get(key) || {};
  const max = q.criteria.reduce((sum, c) => sum + Math.max(...c.levels.map((level) => level.score)), 0);
  const done = q.criteria.every((c) => picks[c.id] !== undefined);
  const total = q.criteria.reduce((sum, c) => sum + (Number(picks[c.id]) || 0), 0);
  const score = Math.round((total / max) * Number(q.weight) * 100) / 100;
  return h('div', { class: 'stack-s', style: 'width:100%' },
    r.grades[q.id] !== undefined && h('p', { class: 'caption' }, `Nota registrada: ${formatScore(r.grades[q.id])} de ${formatScore(q.weight)}. Escolha os níveis abaixo para corrigir de novo.`),
    ...q.criteria.map((c) => h('label', { class: 'field' }, h('span', {}, c.label),
      h('select', { class: 'grade-input', style: 'width:100%', value: picks[c.id] === undefined ? '' : String(picks[c.id]), onchange: (event) => {
        const next = { ...(criteriaPicks.get(key) || {}) };
        if (event.target.value === '') delete next[c.id]; else next[c.id] = Number(event.target.value);
        criteriaPicks.set(key, next); render();
      } }, h('option', { value: '' }, 'Escolha o nível'), c.levels.map((level) => h('option', { value: String(level.score) }, `${level.score} — ${level.description}`))))),
    h('div', { class: 'row' },
      h('strong', { class: 'grow' }, done ? `Total ${total}/${max} → nota ${formatScore(score)} de ${formatScore(q.weight)}` : `Escolha o nível das ${q.criteria.length} competências`),
      h('button', { class: 'btn sm', type: 'button', disabled: !done, onclick: async () => {
        const detail = q.criteria.map((c) => `${c.id} ${picks[c.id]}`).join(' · ');
        await grade(r.sessionId, q.id, String(score), `Correção por competências: ${detail} = ${total}/${max}`);
        criteriaPicks.delete(key);
      } }, 'Salvar nota da redação')));
}

async function grade(sessionId, questionId, value, presetReason) {
  const reason=presetReason ?? await askText('Informe o motivo da alteração da nota (ficará no histórico).');
  if(!reason||reason.trim().length<4){toast('Informe um motivo com pelo menos 4 caracteres.');refresh(true);return;}
  try { await api('/api/grade', { method: 'POST', body: { sessionId, questionId, score: value === '' ? null : value,reason } }); toast('Nota salva e registrada'); }
  catch (error) { toast(error.message); }
  refresh(true);
}

function feedbackText(q,answer){
  const correct=q.type==='multi'?Array.isArray(answer)&&answer.length===q.correct.length&&[...answer].sort().every((x,i)=>x===[...q.correct].sort()[i]):q.type==='numeric'?Math.abs(Number(String(answer).replace(',','.'))-Number(q.correct))<=(q.tolerance||0):answer===q.correct;
  return correct?`✓ Correta · ${formatScore(q.weight)}`:`✗ Gabarito: ${Array.isArray(q.correct)?q.correct.join(', '):q.correct}`;
}

function missingKeys(d){
  const missing=d.exam.questions.map((q,index)=>({q,index})).filter(({q})=>!(['choice','multi','numeric'].includes(q.type)&&q.correct!==undefined));
  if(!missing.length)return null;
  return h('details',{class:'card insights'},h('summary',{class:'headline'},`${plural(missing.length,'questão','questões')} sem gabarito ou para corrigir`),h('ul',{class:'sub'},missing.map(({q,index})=>h('li',{},`Q${index+1}: ${q.text} · ${d.results.filter(r=>r.answers[q.id]!==undefined&&String(r.answers[q.id]).trim()!=='').length} resposta(s)`))));
}

function batchCorrection(d){
  const pending=[];
  for(const question of d.exam.questions){
    if(['choice','multi','numeric'].includes(question.type)&&question.correct!==undefined)continue;
    for(const result of d.results){
      const answer=result.answers[question.id];
      if(answer===undefined||answer===null||String(answer).trim()===''||result.grades[question.id]!==undefined)continue;
      pending.push({question,result,answer});
    }
  }
  if(!pending.length)return null;
  return h('details',{class:'card stack-s insights'},h('summary',{class:'headline'},`${plural(pending.length,'resposta','respostas')} para corrigir`),
    h('p',{class:'caption'},'Preencha as notas de várias respostas e salve tudo com um único motivo de correção.'),
    h('div',{class:'list'},pending.map(({question,result,answer})=>{
      const key=`${result.sessionId}:${question.id}`;
      return h('div',{class:'list-row'},h('span',{class:'grow'},h('strong',{},`${result.name} · Q${d.exam.questions.indexOf(question)+1}`),h('div',{class:'caption'},Array.isArray(answer)?answer.join(', '):answer)),question.rubric?.length?h('select',{value:state.batchScores.get(key)??'',onchange:(e)=>state.batchScores.set(key,e.target.value)},h('option',{value:''},'Critério'),question.rubric.map(level=>h('option',{value:String(level.score)},`${level.label} · ${formatScore(level.score)}`))):h('input',{type:'number',min:0,max:question.weight,step:'0.25',value:state.batchScores.get(key)??'',placeholder:`0–${question.weight}`,style:'max-width:120px',oninput:(e)=>state.batchScores.set(key,e.target.value)}));
    })),h('button',{class:'btn',onclick:async()=>{
      const items=pending.filter(({question,result})=>state.batchScores.has(`${result.sessionId}:${question.id}`)&&state.batchScores.get(`${result.sessionId}:${question.id}`)!=='').map(({question,result})=>({sessionId:result.sessionId,questionId:question.id,score:state.batchScores.get(`${result.sessionId}:${question.id}`)}));
      if(!items.length){toast('Preencha ao menos uma nota.');return;}
      const reason=await askText('Motivo desta correção em lote (mínimo 4 caracteres).');if(!reason||reason.trim().length<4)return;
      try{await api('/api/grade/batch',{method:'POST',body:{items,reason}});for(const item of items)state.batchScores.delete(`${item.sessionId}:${item.questionId}`);toast(`${items.length} nota(s) registradas no histórico.`);refresh(true);}catch(error){toast(error.message);}
    }},'Salvar correções preenchidas'));
}

function comparePanel(){
  const other=state.exams.filter((exam)=>exam.id!==state.examId);
  if(!other.length)return null;
  return h('details',{class:'card stack-s insights'},h('summary',{class:'headline'},'Comparar avaliações'),h('div',{class:'row'},
    h('label',{class:'field'},h('span',{},'De'),dateField({id:'compare-from',label:'De'})),
    h('label',{class:'field'},h('span',{},'Até'),dateField({id:'compare-to',label:'Até'})),
    h('label',{class:'field grow'},h('span',{},'Comparar esta prova com'),h('select',{id:'compare-exam'},h('option',{value:''},'Selecione uma avaliação'),other.map((exam)=>h('option',{value:exam.id},exam.title)))),
    h('button',{class:'btn secondary',onclick:async()=>{
      const selected=root.querySelector('#compare-exam').value;if(!selected){toast('Selecione a segunda avaliação.');return;}
      const params=new URLSearchParams({ids:[state.examId,selected].join(',')});const from=root.querySelector('#compare-from').value;const to=root.querySelector('#compare-to').value;if(from)params.set('from',from);if(to)params.set('to',to);
      try{const report=await api(`/api/reports/compare?${params}`);const target=root.querySelector('#compare-output');clear(target,...report.exams.map((item)=>h('div',{class:'notice'},`${item.title} · ${item.className||'Turma não informada'} · ${item.sent}/${item.students} enviados no período · média ${item.average===null?'—':`${item.average}%`}`)));}catch(error){toast(error.message);}
    }},'Comparar')),
    h('p',{class:'caption'},'Os filtros de data consideram a entrega das provas. O Atlas mostra as médias das duas avaliações selecionadas.'),h('div',{id:'compare-output',class:'stack-s','aria-live':'polite'}));
}

function stats(d) {
  const sent = d.results.filter((r) => r.status === 'submitted');
  const cell = (label, value, sub) => h('div', { class: 'stat' }, h('div', { class: 'caption' }, label), h('div', { class: 'stat-n' }, value), sub && h('div', { class: 'caption' }, sub));
  if (!d.exam.questions.length) return h('div', { class: 'stats' },
    cell('Enviadas', `${sent.length}/${(d.participants||[]).length || d.results.length}`),
    cell('Online agora', String(d.results.filter((r) => r.online).length)),
    cell('Formato', 'PDF', 'correção fora do Atlas'));
  const ratio = (r) => (r.max ? r.score / r.max : 0);
  const avg = sent.length ? sent.reduce((t, r) => t + ratio(r), 0) / sent.length : null;
  const max = d.results[0]?.max ?? 0;
  return h('div', { class: 'stats' },
    cell('Entregues', `${sent.length}/${(d.participants||[]).length || d.results.length}`),
    cell('Média da turma', avg === null ? '—' : formatScore(Math.round(avg * max * 100) / 100), avg === null ? 'Aguardando envios' : `de ${formatScore(max)} · ${Math.round(avg * 100)}%`),
    cell('Online agora', String(d.results.filter((r) => r.online).length)));
}

// Acerto por questão (só para as que têm gabarito): mostra o que a turma não aprendeu.
function insights(d) {
  const isObjective=(q)=>['choice','multi','numeric'].includes(q.type)&&q.correct!==undefined;
  const rows = d.exam.questions.map((q, i) => ({ q, i })).filter(({ q }) => isObjective(q)).map(({ q, i }) => {
    const given = finalAnswersForItem(d.results, q.id);
    const isCorrect=(a)=>q.type==='choice'?a===q.correct:q.type==='numeric'?Number.isFinite(Number(String(a).replace(',','.')))&&Math.abs(Number(String(a).replace(',','.'))-Number(q.correct))<=(q.tolerance||0):(()=>{let v=a;if(typeof v==='string'){try{v=JSON.parse(v)}catch{v=[]}}return Array.isArray(v)&&v.length===q.correct.length&&[...v].sort().every((x,j)=>x===[...q.correct].sort()[j]);})();
    const right = given.filter(isCorrect).length;
    const wrong = {};
    for (const a of given) if (!isCorrect(a)) {const values=Array.isArray(a)?a:[a];for(const value of values){const label=String(value);wrong[label]=(wrong[label]||0)+1;}}
    const top = Object.entries(wrong).sort((a, b) => b[1] - a[1])[0];
    return { i, q, total: given.length, pct: given.length ? Math.round((right / given.length) * 100) : null, top };
  });
  if (!rows.length || !rows.some((r) => r.total)) return null;
  return h('details', { class: 'card insights', ...folding('questions') },
    h('summary', { class: 'headline' }, 'Acertos por questão'),
    h('div', { class: 'stack-s', style: 'margin-top:16px' }, rows.map(({ i, q, total, pct, top }) => h('div', { class: 'bar-row' },
      h('div', { class: 'row between caption' }, h('span', {}, `Q${i + 1} · ${q.text.length > 60 ? q.text.slice(0, 60) + '…' : q.text}`), h('span', { class: 'score' }, pct === null ? '—' : `${pct}%`)),
      h('div', { class: 'progress' }, h('div', { style: `width:${pct ?? 0}%;background:${pct !== null && pct < 50 ? 'var(--warn)' : 'var(--ok)'}` })),
      top && pct !== null && pct < 70 && h('div', { class: 'caption' }, `Resposta incorreta mais comum: “${top[0]}” (${top[1]})`)))));
}

