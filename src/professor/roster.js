import { api } from '../lib/api.js';
import { h, clear, toast, plural, showCount } from '../lib/dom.js';
import { findClass, groupByClass, parseRosterTextDetailed } from '../../shared/roster.js';
import { rosterFromPage } from '../../shared/sge-roster.js';
import { askText, askYesNo } from '../lib/ask.js';
import { MAX_EXTRA_MINUTES } from '../../shared/exam-clock.js';
import { chips, searchBar } from '../lib/list-ui.js';
import { fabMenu, menuItem } from '../lib/menu.js';
import { setHeader } from '../lib/screen.js';

let root;
let requestTimer;
const state = { job: null, importOpen: false, sge: { available: false, opened: false, reading: false, message: '', diagnostic: '' }, importNote: '', roster: [], classes: [], classId: '', className: '', preview: null, duplicates: [], error: '', search: '', matches: [], history: null, moving: null, targetClassId: '', includeArchived: false, requests:[] };

export function mount(el) { root = el; render(); }
export async function activate() {
  api('/api/sge/status').then((status) => { state.sge.available = !!status.available; render(); }).catch(() => {});
  api('/api/sge/import-all').then(({ job }) => { if (job && !state.job) { state.job = { ...job, dismissed: job.phase !== 'login' && job.phase !== 'reading' }; render(); if (jobRunning()) pollJob(); } }).catch(() => {});
  state.classes = (await api(`/api/classes${state.includeArchived ? '?all=1' : ''}`)).classes;
  if (!state.classId && state.classes.length) state.classId = state.classes[0].id;
  syncClassName();
  await loadClassRoster(); await loadRequests(); render();
  clearInterval(requestTimer);
  requestTimer=setInterval(async()=>{if(!root.hidden && await loadRequests()) render();},5000);
}
export function deactivate() { clearInterval(requestTimer); }
async function loadClassRoster() { state.roster = state.classId ? (await api(`/api/classes/${state.classId}/roster`)).roster : (await api('/api/roster')).roster; }
async function loadRequests() { const next=(await api('/api/join-requests')).requests; const changed=JSON.stringify(next)!==JSON.stringify(state.requests); state.requests=next; return changed; }

async function answerRequest(request, approve) {
  try {
    await api(`/api/join-requests/${encodeURIComponent(request.id)}/${approve?'approve':'reject'}`,{method:'POST'});
    await loadRequests();
    state.classes=(await api(`/api/classes${state.includeArchived?'?all=1':''}`)).classes;
    await loadClassRoster(); render();
    toast(approve?'Aluno autorizado. Peça para tentar entrar novamente.':'Solicitação recusada.');
  } catch(error) { toast(error.message); }
}

async function searchStudents(term) {
  state.search = term;
  if (!term.trim()) { state.matches = []; render(); return; }
  state.matches = (await api(`/api/students/search?q=${encodeURIComponent(term)}`)).students;
  render();
}

async function showHistory(student) {
  try {
    const { history, recovery } = await api(`/api/students/${encodeURIComponent(student.id)}/history`);
    state.history = { student, entries: history, recovery };
  }
  catch (error) { state.history = { student, entries:[], error:error.message }; }
  render();
  root.querySelector('.history-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function renameStudent(student) {
  const name = await askText('Corrija o nome do aluno:', student.name);
  if (!name) return;
  const number=await askText('Corrija o número de chamada:',student.number);
  if (!number || (name.trim() === student.name && number.trim()===student.number)) return;
  try {
    await api(`/api/classes/${student.classId || state.classId}/students/${encodeURIComponent(student.number)}/update`, { method:'POST', body:{ name, number:number.trim() } });
    await loadClassRoster();
    toast('Nome atualizado. As provas anteriores mantêm o registro original.');
    render();
  } catch (error) { toast(error.message); }
}

async function moveStudent() {
  if (!state.moving || !state.targetClassId) return;
  try {
    await api(`/api/classes/${state.moving.classId || state.classId}/students/${encodeURIComponent(state.moving.number)}/move`, { method:'POST', body:{ targetClassId:state.targetClassId } });
    state.moving = null; state.targetClassId = '';
    await loadClassRoster();
    toast('Aluno transferido. O histórico foi mantido.'); render();
  } catch (error) { toast(error.message); }
}

async function readFile(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) { const { extractPdfText } = await import('./pdf-text.js'); return parseRosterTextDetailed(await extractPdfText(file)); }
  if (name.endsWith('.xlsx')) { const parsed = await api('/api/roster/parse-xlsx', { method: 'POST', raw: file }); return { rows: parsed.roster, duplicates: parsed.duplicates || [] }; }
  return parseRosterTextDetailed(await file.text());
}

async function propose(result, note = '') {
  const { rows, duplicates = [], withoutNumber = 0 } = Array.isArray(result) ? { rows: result } : result;
  if (withoutNumber) note = [note, `${plural(withoutNumber, 'aluno sem número de chamada ficou', 'alunos sem número de chamada ficaram')} de fora. Confira no SGE.`].filter(Boolean).join(' ');
  const groups = groupByClass(rows);
  state.classFile = null;
  if (groups.filter((group) => group.name).length > 1) {
    Object.assign(state, { error: '', preview: null, duplicates });
    try {
      const { classes } = await api('/api/classes/import/preview', { method: 'POST', body: { classes: groups } });
      state.classFile = { groups, classes, note };
    } catch (error) { state.error = error.message; }
    render();
    return;
  }
  state.error = rows.length ? '' : 'Não encontrei alunos. Use linhas como "3;Nome do aluno" ou uma planilha com número, nome e turma.';
  state.preview = rows.length ? rows : null;
  state.importNote = rows.length ? note : '';
  state.duplicates = duplicates;
  if (rows.length) {
    const detected = [...new Set(rows.map((r) => r.className).filter(Boolean))][0];
    if (detected) setTargetClassName(findClass(state.classes, detected)?.name || detected);
  }
  render();
}

// ---------- um arquivo com várias turmas (como a lista do SGE Diário): o professor confere e importa todas de uma vez
async function commitClassFile(button) {
  button.disabled = true;
  try {
    const { classes, backup } = await api('/api/classes/import', { method: 'POST', body: { classes: state.classFile.groups } });
    const changed = classes.filter((item) => item.status !== 'unchanged');
    Object.assign(state, { classFile: null, duplicates: [], importOpen: false });
    state.classes = (await api(`/api/classes${state.includeArchived ? '?all=1' : ''}`)).classes;
    const first = changed.find((item) => state.classes.some((c) => c.id === item.classId));
    if (first) { state.classId = first.classId; syncClassName(); }
    await loadClassRoster();
    render();
    toast(changed.length ? `${plural(changed.length, 'turma importada', 'turmas importadas')}.${backup ? ' Antes, o Atlas guardou uma cópia de segurança (Ajustes › Limpeza).' : ''}` : 'As turmas já estavam iguais ao arquivo.');
  } catch (error) { toast(error.message); button.disabled = false; }
}

const FILE_STATUS = { created: ['Nova', 'ok'], updated: ['Vai mudar', 'warn'], unchanged: ['Sem mudanças', ''] };
function classFileCard() {
  const { classes, note } = state.classFile;
  const total = classes.reduce((sum, item) => sum + item.students, 0);
  const pending = classes.filter((item) => item.status !== 'unchanged').length;
  const updated = classes.filter((item) => item.status === 'updated');
  const line = (title, rows, text) => rows.length > 0 && h('p', { class: 'caption' }, `${title}: ${rows.map(text).join('; ')}`);
  return h('section', { class: 'card stack-s', 'aria-label': 'Turmas do arquivo' },
    h('h2', { class: 'headline' }, `${plural(classes.length, 'turma', 'turmas')} no arquivo`),
    h('p', { class: 'sub' }, `${plural(total, 'aluno', 'alunos')}. Confira antes de importar.`),
    note && h('p', { class: 'notice warn' }, note),
    state.duplicates.length > 0 && h('p', { class: 'notice warn' }, `Há números de chamada repetidos na mesma turma (${state.duplicates.map((d) => d.number).join(', ')}): ficou só o último de cada um.`),
    h('div', { class: 'tile-grid compact' }, classes.map((item) => {
      const [label, tone] = FILE_STATUS[item.status];
      const extra = [plural(item.students, 'aluno', 'alunos'), item.classId && item.added.length ? `+${item.added.length}` : '', item.removed.length ? `−${item.removed.length}` : '', item.archived ? 'arquivada' : ''].filter(Boolean).join(' · ');
      return h('div', { class: 'tile' }, h('div', { class: 'row between' }, h('strong', { class: 'tile-title' }, item.name), h('span', { class: `badge ${tone}` }, label)), h('span', { class: 'caption' }, extra));
    })),
    updated.length > 0 && h('details', { class: 'stack-s' }, h('summary', { class: 'caption' }, 'Ver o que muda nas turmas que você já tem'),
      updated.map((item) => h('div', { class: 'stack-s' }, h('strong', {}, item.name),
        line('Entram', item.added, (s) => `${s.number} · ${s.name}`), line('Saem', item.removed, (s) => `${s.number} · ${s.name}`),
        line('Mudam de nome', item.renamed, (s) => `${s.number} · ${s.from} → ${s.name}`))),
      h('p', { class: 'caption' }, 'Se for a mesma pessoa com o nome ou o número corrigido, cancele e use Editar nome ou número antes, para manter o histórico.')),
    h('div', { class: 'row' },
      h('button', { class: 'btn', type: 'button', onclick: (e) => commitClassFile(e.currentTarget) }, pending ? `Importar ${plural(pending, 'turma', 'turmas')}` : 'Concluir'),
      h('button', { class: 'btn secondary', type: 'button', onclick: () => { Object.assign(state, { classFile: null, duplicates: [] }); render(); } }, 'Cancelar')));
}

// ---------- importação pelo SGE (SEDUC-TO): o professor entra no SGE numa janela do Atlas instalado
async function openSge() {
  try { await api('/api/sge/open', { method: 'POST' }); state.sge.opened = true; state.sge.message = ''; state.sge.diagnostic = ''; render(); }
  catch (error) { toast(error.message); }
}
async function readSge() {
  state.sge.reading = true; state.sge.message = ''; state.sge.diagnostic = ''; render();
  try {
    const { page } = await api('/api/sge/read', { method: 'POST' });
    const result = rosterFromPage(page);
    if (result.partial) {
      state.sge.message = `A página do SGE mostra só ${result.partial.shown} de ${result.partial.total} estudantes. No SGE, escolha mostrar todos os registros e clique em “Ler a turma” de novo.`;
      return;
    }
    const notes = [
      result.skipped && `${plural(result.skipped, 'estudante transferido ou remanejado ficou', 'estudantes transferidos ou remanejados ficaram')} de fora.`,
      result.numbered && 'O SGE não mostrou o número de chamada: os números seguem a ordem da lista. Confira antes de importar.',
    ].filter(Boolean);
    propose({ rows: result.rows.map((row) => ({ ...row, className: result.className || undefined })) }, `Lido do SGE.${notes.length ? ' ' + notes.join(' ') : ''}`);
  } catch (error) {
    state.sge.message = error.message;
    state.sge.diagnostic = error.diagnostic || '';
  } finally { state.sge.reading = false; render(); }
}

function setTargetClassName(name) {
  state.className = name;
  state.classId = state.classes.find((c) => c.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase())?.id || '';
}

function previewClass(rows) {
  const classes = [...new Set(rows.map((row) => row.className).filter(Boolean))];
  return classes.length ? h('p', { class: 'notice' }, `Turma identificada: ${classes.join(', ')}`) : null;
}

// O nome acompanha a turma escolhida (antes ficava vazio na primeira carga e a importação parava).
function syncClassName() {
  if (state.classId) state.className = state.classes.find((c) => c.id === state.classId)?.name || state.className;
}

async function commit() {
  syncClassName();
  const name = state.className.trim();
  if (!name) throw new Error('Informe ou confirme o nome da turma antes de importar.');
  const saved = await api('/api/classes', { method: 'POST', body: { id: state.classId || undefined, name, roster: state.preview } });
  state.classId = saved.class.id;
  state.className = saved.class.name;
  state.classes = (await api('/api/classes')).classes;
  await loadClassRoster();
  state.preview = null;
  render();
  toast(`${plural(state.roster.length, 'aluno salvo', 'alunos salvos')} na turma ${name}`);
}

async function confirmImport() {
  syncClassName();
  if (state.classId) {
    const { roster } = await api(`/api/classes/${state.classId}/roster`);
    const current = new Map(roster.map((student) => [student.number, student.name]));
    const incoming = new Map(state.preview.map((student) => [student.number, student.name]));
    const added = [...incoming].filter(([number]) => !current.has(number));
    const removed = [...current].filter(([number]) => !incoming.has(number));
    const changed = [...incoming].filter(([number, name]) => current.has(number) && current.get(number) !== name);
    const sections = [
      ['Entradas', added],
      ['Saídas da lista atual', removed],
      ['Alterações de nome no mesmo número', changed.map(([number, name]) => [number, `${current.get(number)} → ${name}`])],
    ];
    const details = sections.map(([title, rows]) => `${title} (${rows.length})\n${rows.map(([number, name]) => `${number} · ${name}`).join('\n')}`).join('\n\n');
    if (!await askYesNo(`Atualizar a lista de ${state.className}?\n\n${details}\n\nSe for a mesma pessoa com nome ou número corrigido, cancele e use Editar nome na lista atual antes de importar.`)) return;
  }
  await commit();
}

async function deleteSelectedClass() {
  const current = state.classes.find((item) => item.id === state.classId);
  if (!current || !await askYesNo(`Excluir definitivamente a turma ${current.name} e sua lista? Turmas vinculadas a provas devem ser arquivadas.`)) return;
  await api(`/api/classes/${current.id}`, { method: 'DELETE' });
  state.classes = (await api(`/api/classes${state.includeArchived ? '?all=1' : ''}`)).classes;
  state.classId = state.classes[0]?.id || '';
  state.className = state.classes[0]?.name || '';
  await loadClassRoster();
  render();
}

async function createEmptyClass() {
  const name = (await askText('Nome da nova turma', '', { title: 'Nova turma' }))?.trim();
  if (!name) return;
  const { class: item } = await api('/api/classes', { method: 'POST', body: { name, createEmpty: true } });
  state.classes = (await api(`/api/classes${state.includeArchived ? '?all=1' : ''}`)).classes;
  state.classId = item.id;
  state.className = item.name;
  await loadClassRoster();
  render();
}

function studentList(rows, limit, actions = false) {
  const shown = limit ? rows.slice(0, limit) : rows;
  return h('div', { class: 'list' },
    shown.map((s) => h('div', { class: 'list-row' }, h('span', { class: 'num' }, s.number), h('span', { class: 'grow' }, s.name), s.className && h('span', { class: 'meta' }, s.className), actions && menu(`Ações de ${s.name}`, [
      ['Editar nome ou número', () => renameStudent({ ...s, classId: s.classId || state.classId })],
      s.id && ['Histórico de provas', () => showHistory(s)],
      s.id && ['Adaptações', () => editAccommodation(s)],
      s.id && ['Transferir de turma', () => { state.moving = s; state.targetClassId = ''; render(); root.querySelector('.moving-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }],
    ]))),
    limit && rows.length > limit && h('div', { class: 'list-row meta' }, `e mais ${rows.length - limit}…`));
}

// Adaptações do aluno: uma janela só, já com o que está salvo. Guarda apenas a adaptação, sem motivo nem laudo.
async function editAccommodation(student) {
  const classUrl = `/api/classes/${encodeURIComponent(student.classId || state.classId)}`;
  const current = (await api(`${classUrl}/accommodations`)).accommodations[student.number] || {};
  const minutes = h('input', { type: 'number', min: '0', max: String(MAX_EXTRA_MINUTES), step: '5', inputmode: 'numeric', value: String(current.extraMinutes || 0) });
  const largeText = h('input', { type: 'checkbox', checked: !!current.largeText });
  const highContrast = h('input', { type: 'checkbox', checked: !!current.highContrast });
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
  const option = (input, title, text) => h('label', { class: 'option' }, input, h('span', {}, h('strong', {}, title), h('span', { class: 'caption', style: 'display:block' }, text)));
  const save = async (event) => {
    event.preventDefault();
    try {
      await api(`${classUrl}/students/${encodeURIComponent(student.number)}/accommodation`, {
        method: 'POST', body: { extraMinutes: Number(minutes.value || 0), largeText: largeText.checked, highContrast: highContrast.checked },
      });
      dialog.close();
      toast('Adaptações salvas');
    } catch (failure) { error.textContent = failure.message; error.hidden = false; }
  };
  const dialog = h('dialog', { class: 'accommodation-dialog', 'aria-labelledby': 'accommodation-title' },
    h('form', { class: 'stack-s', novalidate: true, onsubmit: save },
      h('h2', { class: 'headline', id: 'accommodation-title' }, `Adaptações de ${student.name}`),
      h('label', { class: 'field' }, h('span', {}, 'Tempo extra (minutos)'), minutes),
      h('p', { class: 'caption' }, 'Conta depois do fim da prova para a turma: no horário agendado ou quando você toca em Encerrar.'),
      option(largeText, 'Letra maior', 'Na tela da prova e na prova impressa.'),
      option(highContrast, 'Contraste alto', 'Na tela da prova.'),
      h('p', { class: 'caption' }, 'Só você vê isto. O aluno recebe a mesma prova e os mesmos cartões dos colegas. Não é preciso informar o motivo, e o Atlas não o guarda.'),
      error,
      h('div', { class: 'row confirm-actions' }, h('button', { class: 'btn secondary', type: 'button', onclick: () => dialog.close() }, 'Cancelar'), h('button', { class: 'btn', type: 'submit' }, 'Salvar'))));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

async function handleRosterFile(file) {
  if (!file) return;
  try { await propose(await readFile(file)); } catch (error) { state.error = error.message || 'Não consegui ler este arquivo.'; render(); }
}
// ---------- importar TODAS as turmas do SGE: o professor só faz o login; o Atlas lê e salva cada turma
let jobTimer;
async function startImportAll() {
  try {
    state.job = (await api('/api/sge/import-all', { method: 'POST' })).job;
    state.sge.message = ''; render(); pollJob();
  } catch (error) { toast(error.message); }
}
async function cancelImportAll() {
  try { state.job = (await api('/api/sge/import-all/cancel', { method: 'POST' })).job; render(); } catch (error) { toast(error.message); }
}
const jobRunning = () => state.job && (state.job.phase === 'login' || state.job.phase === 'reading');
function pollJob() {
  clearTimeout(jobTimer);
  jobTimer = setTimeout(async () => {
    try {
      const before = state.job?.done;
      state.job = (await api('/api/sge/import-all')).job;
      if (!jobRunning() || state.job?.done !== before) {
        state.classes = (await api(`/api/classes${state.includeArchived ? '?all=1' : ''}`)).classes;
        if (!state.classes.some((c) => c.id === state.classId)) { state.classId = state.classes[0]?.id || ''; syncClassName(); }
        await loadClassRoster();
      }
      render();
    } catch { /* tenta de novo no próximo ciclo */ }
    if (jobRunning()) pollJob();
  }, 1500);
}

const STATUS = { created: ['Nova', 'ok'], updated: ['Atualizada', 'ok'], unchanged: ['Sem mudanças', ''], error: ['Não lida', 'warn'] };
function jobCard() {
  const job = state.job;
  if (!job || job.dismissed) return null;
  const close = h('button', { class: 'btn quiet', type: 'button', onclick: () => { state.job = { ...job, dismissed: true }; render(); } }, 'Fechar');
  if (job.phase === 'login') return h('section', { class: 'card stack-s sge-job' },
    h('div', { class: 'row between' }, h('h2', { class: 'headline' }, 'Entre no SGE'), h('span', { class: 'spinner', 'aria-hidden': 'true' })),
    h('p', { class: 'sub' }, 'Na janela do SGE que abriu, entre com seu usuário e senha. Depois do login, o Atlas lê todas as suas turmas e salva sozinho. Não precisa abrir nenhuma turma.'),
    h('div', { class: 'row' },
      h('button', { class: 'btn secondary', type: 'button', onclick: openSge }, 'Mostrar a janela do SGE'),
      h('button', { class: 'btn quiet', type: 'button', onclick: cancelImportAll }, 'Cancelar')));
  if (job.phase === 'reading') return h('section', { class: 'card stack-s sge-job' },
    h('div', { class: 'row between' }, h('h2', { class: 'headline' }, `Lendo turmas do SGE · ${job.done} de ${job.total}`), h('span', { class: 'spinner', 'aria-hidden': 'true' })),
    h('div', { class: 'progress wavy moving', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(job.total), 'aria-valuenow': String(job.done) }, h('div', { style: `width:${job.total ? Math.round((job.done / job.total) * 100) : 0}%` })),
    h('p', { class: 'caption' }, job.current ? `Agora: ${job.current}. Não use a janela do SGE enquanto isso.` : 'Preparando…'),
    job.results.length > 0 && resultsGrid(job.results),
    h('div', {}, h('button', { class: 'btn quiet', type: 'button', onclick: cancelImportAll }, 'Parar')));
  if (job.phase === 'done') {
    const count = (s) => job.results.filter((r) => r.status === s).length;
    const parts = [[count('created'), 'nova', 'novas'], [count('updated'), 'atualizada', 'atualizadas'], [count('unchanged'), 'sem mudanças', 'sem mudanças'], [count('error'), 'não lida', 'não lidas']]
      .filter(([n]) => n).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
    return h('section', { class: 'card stack-s sge-job' },
      h('div', { class: 'row between' }, h('h2', { class: 'headline' }, `${plural(job.results.length, 'turma lida', 'turmas lidas')} do SGE`), close),
      h('p', { class: 'sub' }, `${parts.join(' · ')}.${job.backup ? ' Antes, o Atlas guardou uma cópia de segurança (Ajustes › Limpeza).' : ''} A janela do SGE foi fechada e o login apagado.`),
      resultsGrid(job.results),
      count('error') > 0 && h('details', { class: 'stack-s' }, h('summary', { class: 'caption' }, 'Ler uma turma manualmente'), sgeManual()));
  }
  return h('section', { class: 'card stack-s sge-job' },
    h('div', { class: 'row between' }, h('h2', { class: 'headline' }, job.phase === 'cancelled' ? 'Importação interrompida' : 'Não consegui importar do SGE'), close),
    job.message && h('p', { class: 'notice warn', role: 'alert' }, job.message),
    job.results.length > 0 && resultsGrid(job.results),
    h('div', {}, h('button', { class: 'btn', type: 'button', onclick: startImportAll }, 'Tentar de novo')));
}
function resultsGrid(results) {
  return h('div', { class: 'tile-grid compact' }, results.map((r) => {
    const [label, tone] = STATUS[r.status] || ['', ''];
    const extra = r.status === 'error' ? r.message : [plural(r.students || 0, 'aluno', 'alunos'), r.added ? `+${r.added}` : '', r.removed ? `−${r.removed}` : ''].filter(Boolean).join(' · ');
    return h('div', { class: 'tile', title: [r.message, ...(r.notes || []), r.diagnostic].filter(Boolean).join('\n') },
      h('div', { class: 'row between' }, h('strong', { class: 'tile-title' }, r.name), h('span', { class: `badge ${tone}` }, label)),
      h('span', { class: 'caption' }, extra));
  }));
}
function sgeManual() {
  return h('div', { class: 'stack-s' },
    h('p', { class: 'caption' }, 'Abra a turma no SGE (Escolha a turma › Estudantes) e clique em ler. Você confere a lista antes de salvar.'),
    h('div', { class: 'row' },
      h('button', { class: 'btn secondary', type: 'button', onclick: openSge }, state.sge.opened ? 'Mostrar o SGE' : 'Abrir o SGE'),
      h('button', { class: 'btn secondary', type: 'button', disabled: state.sge.reading, onclick: readSge }, state.sge.reading ? 'Lendo…' : 'Ler a turma aberta')),
    state.sge.message && h('p', { class: 'notice warn', role: 'alert' }, state.sge.message),
    state.sge.diagnostic && h('details', {}, h('summary', { class: 'caption' }, 'Detalhes para o suporte (sem nomes de estudantes)'), h('p', { class: 'caption' }, state.sge.diagnostic)));
}

// O menu abre para a esquerda do botão, sem entrar embaixo da barra lateral nem passar da borda da tela.
function keepMenuInside(details) {
  if (!details.open) return;
  const pop = details.querySelector('.menu-pop');
  const button = details.getBoundingClientRect();
  const edge = Math.min(document.documentElement.clientWidth, screen.width) - 12;
  const left = Math.max(root.getBoundingClientRect().left, Math.min(button.right, edge) - pop.offsetWidth);
  Object.assign(pop.style, { left: `${Math.round(left - button.left)}px`, right: 'auto' });
}

// Menu "⋯": um botão discreto que abre as ações (estilo dos apps da Apple).
function menu(label, items) {
  return h('details', { class: 'kebab', ontoggle: (e) => keepMenuInside(e.currentTarget) },
    h('summary', { class: 'menu-btn', 'aria-label': label, title: label }, h('span', { class: 'dots', 'aria-hidden': 'true' })),
    h('div', { class: 'menu-pop', role: 'menu' }, items.filter(Boolean).map(([text, fn, danger]) => h('button', { type: 'button', role: 'menuitem', class: danger ? 'danger' : '', onclick: (e) => { e.currentTarget.closest('details').open = false; Promise.resolve(fn()).catch((error) => toast(error.message)); } }, text))));
}
document.addEventListener('click', (e) => { for (const open of document.querySelectorAll('details.kebab[open]')) if (!open.contains(e.target)) open.open = false; });

async function toggleArchive() {
  const current = state.classes.find((c) => c.id === state.classId);
  const archived = !!current?.archived;
  if (!await askYesNo(`${archived ? 'Restaurar' : 'Arquivar'} a turma ${current?.name}? ${archived ? 'Ela voltará à lista ativa.' : 'Ela não aparecerá para novas provas até ser restaurada.'}`)) return;
  await api(`/api/classes/${state.classId}/archive`, { method: 'POST', body: { archived: !archived } });
  state.classes = (await api(`/api/classes${state.includeArchived ? '?all=1' : ''}`)).classes;
  if (!state.classes.some((c) => c.id === state.classId)) { state.classId = state.classes[0]?.id || ''; syncClassName(); await loadClassRoster(); }
  render();
}

function newClassFromFile() {
  state.importOpen = true;
  setTargetClassName('');
  render();
  root.querySelector('.atlas-import-card')?.scrollIntoView({ block: 'center' });
}

function importCard(textarea, picker) {
  return h('section', { class: 'card stack-s atlas-import-card' },
    h('div', { class: 'row between' }, h('h2', { class: 'headline' }, 'Importar lista de um arquivo'),
      state.classes.length > 0 && h('button', { class: 'btn quiet', type: 'button', onclick: () => { state.importOpen = false; render(); } }, 'Fechar')),
    h('p', { class: 'sub' }, 'Diário de Classe da SEDUC-TO (PDF), lista do SGE Diário, Excel, CSV ou texto. O arquivo pode ter várias turmas. Você confere antes de salvar.'),
    h('label', { class: 'field' }, h('span', {}, 'Turma'), h('input', { value: state.className, placeholder: 'Ex.: 13.01', oninput: (e) => setTargetClassName(e.target.value) })),
    h('div', { class: 'atlas-upload-panel',
      ondragover: (e) => { e.preventDefault(); e.currentTarget.classList.add('dragging'); },
      ondragleave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('dragging'); },
      ondrop: (e) => { e.preventDefault(); e.currentTarget.classList.remove('dragging'); handleRosterFile(e.dataTransfer?.files?.[0]); },
    }, picker, h('label', { class: 'btn', for: 'roster-file' }, 'Escolher arquivo'), h('p', { class: 'caption' }, 'ou arraste o arquivo para cá')),
    h('details', {}, h('summary', { class: 'caption' }, 'Colar a lista'),
      h('div', { class: 'stack-s', style: 'margin-top:12px' }, textarea, h('div', {}, h('button', { class: 'btn secondary', onclick: () => propose(parseRosterTextDetailed(textarea.value)) }, 'Ler lista')))),
    state.sge.available && h('details', {}, h('summary', { class: 'caption' }, 'Ler só a turma aberta no SGE'), sgeManual()),
    state.error && h('p', { class: 'error', role: 'alert' }, state.error));
}

function render() {
  const currentClass = state.classes.find((item) => item.id === state.classId);
  const textarea = h('textarea', { placeholder: '3;Nome do aluno\n5;Outro aluno', 'aria-label': 'Colar lista de alunos' });
  const picker = h('input', { type: 'file', accept: '.pdf,.csv,.txt,.xlsx', id: 'roster-file', hidden: true, onchange: async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    await handleRosterFile(file);
  } });
  const total = state.classes.reduce((sum, c) => sum + (c.students || 0), 0);
  const searching = state.search.trim().length > 0;
  showCount('turma', total, plural(total, 'aluno', 'alunos'));

  const fail = (error) => toast(error.message);
  const importLabel = state.sge.available ? 'Importar do SGE' : 'Importar turma';
  const importMain = state.sge.available ? startImportAll : newClassFromFile;
  setHeader('turma', { actions: [menu('Mais opções das turmas', [
    state.sge.available && ['Importar de um arquivo (nova turma)', newClassFromFile],
    ['Criar turma vazia', createEmptyClass],
    [state.includeArchived ? 'Esconder turmas arquivadas' : 'Mostrar turmas arquivadas', toggleShowArchived],
  ])] });
  // quem está digitando continua com o cursor onde estava, mesmo com a tela refeita
  const typing = document.activeElement?.id === 'student-search' && root.contains(document.activeElement) ? document.activeElement : null;
  const caret = typing && [typing.value, typing.selectionStart];

  clear(root, h('div', { class: 'stack list-screen' },
    jobCard(),

    state.requests.length > 0 && h('section', { class: 'card stack-s' }, h('h2', { class: 'headline' }, `Pedidos para entrar (${state.requests.length})`),
      h('p', { class: 'sub' }, 'Confira a identidade do estudante antes de autorizar. Depois da liberação, ele deve tentar entrar novamente.'),
      h('div', { class: 'list' }, state.requests.map((request) => h('div', { class: 'list-row' }, h('span', { class: 'num' }, request.number), h('span', { class: 'grow' }, `${request.name} · ${request.className || request.examTitle}`),
        h('button', { class: 'btn secondary', onclick: () => answerRequest(request, true) }, 'Autorizar'), h('button', { class: 'btn quiet', onclick: () => answerRequest(request, false) }, 'Recusar'))))),

    !state.classes.length && !state.preview && !state.classFile && !jobRunning() && h('section', { class: 'card empty-hero stack-s' },
      h('h2', { class: 'title-m' }, 'Suas turmas aparecem aqui'),
      h('p', { class: 'sub' }, state.sge.available ? 'Clique em “Importar do SGE”, entre com seu usuário e o Atlas traz todas as turmas de uma vez. Ou importe o Diário de Classe em PDF.' : 'Importe o Diário de Classe em PDF, uma planilha ou cole a lista.')),

    state.classes.length > 0 && searchBar({ id: 'student-search', label: 'Nome ou número do aluno', value: state.search,
      oninput: (event) => { clearTimeout(state.searchTimer); const term = event.target.value; state.searchTimer = setTimeout(() => searchStudents(term).catch(fail), 250); },
      extra: h('div', { class: 'row desk-only' }, h('button', { class: 'btn', type: 'button', disabled: jobRunning(), onclick: importMain }, importLabel)) }),
    state.classes.length > 1 && chips({ label: 'Turmas', options: state.classes.map((item) => [item.id, item.archived ? `${item.name} (arquivada)` : item.name]), value: searching ? null : state.classId, onchange: (id) => openClass(id).catch(fail) }),

    state.classFile ? classFileCard() : state.preview
      ? h('section', { class: 'card stack-s' },
        h('h2', { class: 'headline' }, plural(state.preview.length, 'aluno encontrado', 'alunos encontrados')),
        previewClass(state.preview),
        state.importNote && h('p', { class: 'notice' }, state.importNote),
        state.duplicates.length > 0 && h('div', { class: 'notice warn' }, `${state.duplicates.length} números de chamada repetidos foram consolidados na prévia: ${state.duplicates.map((d) => `${d.number} (${d.count} ocorrências)`).join(', ')}. Confira os nomes antes de importar.`),
        h('label', { class: 'field' }, h('span', {}, 'Nome da turma'), h('input', { value: state.className, placeholder: 'Ex.: 13.01', oninput: (e) => setTargetClassName(e.target.value) })),
        studentList(state.preview, 8),
        h('div', { class: 'row' },
          h('button', { class: 'btn', onclick: () => confirmImport().catch((e) => toast(e.message)) }, state.classId ? 'Conferir mudanças' : `Importar ${state.preview.length}`),
          h('button', { class: 'btn secondary', onclick: () => { state.preview = null; state.duplicates = []; render(); } }, 'Cancelar')))
      : (state.importOpen || (!state.classes.length && !jobRunning())) && importCard(textarea, picker),

    state.moving && h('section', { class: 'card row moving-card' }, h('span', { class: 'grow' }, `Transferir ${state.moving.name} — nº ${state.moving.number}`),
      h('select', { value: state.targetClassId, onchange: (e) => { state.targetClassId = e.target.value; } }, h('option', { value: '' }, 'Turma de destino'), state.classes.filter((c) => !c.archived && c.id !== (state.moving.classId || state.classId)).map((c) => h('option', { value: c.id }, c.name))),
      h('button', { class: 'btn secondary', disabled: !state.targetClassId, onclick: () => moveStudent() }, 'Confirmar'),
      h('button', { class: 'btn quiet', onclick: () => { state.moving = null; render(); } }, 'Cancelar')),

    state.history && h('section', { class: 'card stack-s history-card' }, h('div', { class: 'row between' }, h('h2', { class: 'headline' }, `Histórico de ${state.history.student.name}`), h('button', { class: 'btn quiet', onclick: () => { state.history = null; render(); } }, 'Fechar')),
      skillTimeline(state.history.entries),
      recoveryPlan(state.history.recovery),
      state.history.error ? h('p', { class: 'caption' }, state.history.error) : state.history.entries.length ? h('div', { class: 'list' }, state.history.entries.map((entry) => h('div', { class: 'list-row' }, h('span', { class: 'grow' }, `${entry.title} · ${entry.className || 'Turma não informada'}`), h('span', { class: 'badge' }, entry.status === 'submitted' ? 'Entregue' : 'Em andamento'), h('span', { class: 'caption' }, new Date(entry.startedAt).toLocaleDateString('pt-BR'))))) : h('p', { class: 'caption' }, 'Ainda não há provas registradas para este estudante.')),

    state.classes.length > 0 && !state.preview && (state.classId || searching) && h('section', { class: 'roster stack-s' },
      h('div', { class: 'section-head' },
        h('h2', { class: 'headline' }, searching ? 'Em todas as turmas' : currentClass?.name || 'Turma',
          h('span', { class: 'caption' }, searching ? plural(state.matches.length, 'resultado', 'resultados') : `${plural(state.roster.length, 'aluno', 'alunos')}${currentClass?.archived ? ' · arquivada' : ''}`)),
        !searching && currentClass && menu(`Ações da turma ${currentClass.name}`, [
          ['Atualizar lista por arquivo', () => { state.importOpen = true; render(); root.querySelector('.atlas-import-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }],
          [currentClass.archived ? 'Restaurar turma' : 'Arquivar turma', toggleArchive],
          ['Excluir turma', deleteSelectedClass, true],
        ])),
      searching
        ? (state.matches.length ? studentList(state.matches, 30, true) : h('p', { class: 'card empty-state sub' }, 'Nenhum aluno encontrado.'))
        : state.roster.length ? studentList(state.roster.map((s) => ({ ...s, classId: state.classId, className: '' })), undefined, true) : h('p', { class: 'card empty-state sub' }, 'Esta turma ainda não tem alunos.')),
    fabMenu([
      menuItem('Criar turma vazia', () => createEmptyClass().catch(fail)),
      state.sge.available && menuItem('Importar de um arquivo', newClassFromFile),
      !jobRunning() && menuItem(importLabel, importMain),
    ], 'Nova turma')));
  if (caret) {
    const field = root.querySelector('#student-search');
    if (field) { field.value = caret[0]; field.focus({ preventScroll: true }); field.setSelectionRange(caret[1], caret[1]); }
  }
}
async function openClass(id) {
  clearTimeout(state.searchTimer);
  Object.assign(state, { classId: id, search: '', matches: [], importOpen: false });
  syncClassName();
  await loadClassRoster();
  render();
}
async function toggleShowArchived() {
  state.includeArchived = !state.includeArchived;
  state.classes = (await api(`/api/classes${state.includeArchived ? '?all=1' : ''}`)).classes;
  if (!state.classes.some((c) => c.id === state.classId)) state.classId = state.classes[0]?.id || '';
  syncClassName();
  await loadClassRoster();
  render();
}

const step = (n, title, text) => h('li', { class: 'step' }, h('span', { class: 'step-n' }, n), h('div', {}, h('div', { class: 'headline', style: 'font-size:17px' }, title), h('div', { class: 'sub' }, text)));

function skillTimeline(entries) {
  const groups = new Map();
  for (const entry of [...entries].reverse()) {
    for (const point of entry.skills || []) {
      if (!groups.has(point.skill)) groups.set(point.skill, []);
      groups.get(point.skill).push({ ...point, title: entry.title, date: entry.submittedAt });
    }
  }
  if (!groups.size) return null;
  return h('details', { class: 'card' }, h('summary', {}, 'Evolução por habilidade'),
    [...groups.values()].map((points) => h('section', { class: 'stack-s' },
      h('h3', {}, points[0].label || points[0].skill),
      points.map((point) => h('div', { class: 'list-row' },
        h('span', { class: 'grow' }, `${new Date(point.date).toLocaleDateString('pt-BR')} · ${point.title}`),
        h('strong', {}, `${point.percent}%`))))));
}

function recoveryPlan(questions) {
  if (!questions?.length) return null;
  const selected = new Set();
  return h('details', { class: 'card' }, h('summary', {}, 'Sugestões de recuperação por habilidade'),
    h('p', { class: 'caption' }, 'Sugestões do banco para habilidades com desempenho abaixo de 60%. Revise e selecione as questões.'),
    questions.map((question) => h('label', { class: 'row' },
      h('input', { type: 'checkbox', onchange: (event) => event.target.checked ? selected.add(question.bankId) : selected.delete(question.bankId) }),
      h('span', {}, `${question.skill} · ${question.text}`))),
    h('button', { class: 'btn secondary', onclick: async () => {
      if (!selected.size) { toast('Selecione as questões de recuperação.'); return; }
      try {
        const student = state.history.student;
        await api('/api/exams', { method: 'POST', body: {
          title: `Recuperação — ${student.name}`,
          classId: student.classId || state.classId || null,
          questions: questions.filter((question) => selected.has(question.bankId)),
        } });
        toast('Rascunho de recuperação salvo em Provas.');
      } catch (error) { toast(error.message); }
    } }, 'Salvar rascunho de recuperação'));
}

