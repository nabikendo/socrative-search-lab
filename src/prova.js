import { api, ApiError } from './lib/api.js';
import { answerFailure } from '../shared/answer-sync.js';
import { formatClock, timeWarning, secondsLeft, reviewSummary, newDeviceId } from '../shared/student-ui.js';
import { $, h, clear, plural, toast } from './lib/dom.js';
import { LARGE_TEXT_SCALE } from '../shared/exam-clock.js';
import { orderForStudent } from '../shared/shuffle.js';
import { AREA_SHORT, NOT_ENEM_SCORE, questionArea } from '../shared/simulado.js';
import { initializeThemeButton, getAppearance, rememberOnDevice, setAppearance } from './lib/theme.js';
import { richText } from './lib/rich-text.js';
import { plainRich } from '../shared/rich-text.js';

initializeThemeButton();
const appearanceDialog = document.getElementById('student-settings-dialog');
document.getElementById('student-settings').addEventListener('click', () => {
  const appearance = getAppearance();
  document.getElementById('student-style').value = appearance.style;
  document.getElementById('student-theme').value = appearance.theme;
  document.getElementById('student-font').value = appearance.fontSize;
  document.getElementById('student-contrast').checked = appearance.highContrast;
  document.getElementById('student-compact').checked = appearance.compact;
  appearanceDialog.showModal();
});
for (const [id, key, prop] of [['student-style','style','value'],['student-theme','theme','value'],['student-font','fontSize','value'],['student-contrast','highContrast','checked'],['student-compact','compact','checked']]) {
  document.getElementById(id).addEventListener('change', (event) => setAppearance({ [key]: event.target[prop] }));
}


const SESSION_KEY = 'atlas.session';
const rehearsalId = new URLSearchParams(location.search).get('ensaio');
const queueKey = (sessionId) => `atlas.queue.${sessionId}`;

const state = { session: null, student: null, exam: null, questions: [], index: 0, flags: new Set(), feedback: {}, scale: 1, answers: {}, pending: {}, endsAt: null, clockOffset: 0, closed: false, paused:false, flushing: false, retryTimer: null, heartbeat: null };
const flagsKey = (sessionId) => `atlas.flags.${sessionId}`;
const scratchKey = (sessionId) => `atlas.scratch.${sessionId}`;
const scaleKey = 'atlas.fontscale';
const contrastKey='atlas.highcontrast';
// Ajustes de letra e contraste de quem tem adaptação ficam presos à sessão e somem na entrega: no mesmo aparelho,
// o próximo aluno abre a prova no padrão e não percebe nada.
const viewKey = (key) => (Object.values(state.student?.accommodation || {}).some(Boolean) ? `${key}.${state.session.id}` : key);
function resetView() {
  for (const key of [scaleKey, contrastKey]) if (viewKey(key) !== key) { try { localStorage.removeItem(viewKey(key)); } catch { /* sem armazenamento */ } }
  document.documentElement.style.removeProperty('--fs');
  delete document.documentElement.dataset.contrast;
  delete $('#doc-body').dataset.loaded; // o documento reabre no zoom do próximo aluno
}

const show = (id) => { for (const s of ['join', 'confirm', 'exam', 'done']) $('#' + s).hidden = s !== id; };
const readJson = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const writeJson = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };

// ---------- 1. entrada
let joinTimer;
let reviewCredentials;
// Identificador deste aparelho: o número do aluno fica vinculado a ele (troca só com liberação do professor).
const DEVICE_KEY = 'atlas.device';
let memoryDeviceId = null;
function deviceId() {
  const saved = readJson(DEVICE_KEY);
  if (typeof saved === 'string') return saved;
  memoryDeviceId ||= newDeviceId();
  writeJson(DEVICE_KEY, memoryDeviceId);
  return memoryDeviceId;
}
// Acesso vencido por inatividade (ex.: tela apagada): o mesmo aparelho renova sozinho e continua de onde parou.
let renewing = null;
function renewSession() {
  renewing ||= (async () => {
    const saved = readJson(SESSION_KEY);
    if (!saved?.code || !saved?.number) return false;
    try {
      const data = await api('/api/session/start', { method: 'POST', body: { code: saved.code, number: saved.number, token: state.session?.token ?? saved.token, deviceId: deviceId() } });
      state.session = data.session;
      writeJson(SESSION_KEY, { ...saved, sessionId: data.session.id, token: data.session.token });
      return true;
    } catch { return false; }
  })().finally(() => { setTimeout(() => { renewing = null; }, 0); });
  return renewing;
}
$('#return-to-join').addEventListener('click', showJoin);
$('#review-button').addEventListener('click', async () => {
  try {
    const review = await api('/api/session/review', { method: 'POST', body: reviewCredentials });
    clear($('#review-results'), h('strong', {}, `Nota: ${review.score} / ${review.max}${review.pending ? ' · correção pendente' : ''}`),
      review.areas && h('div', { class: 'card stack-s' }, h('strong', {}, 'Acertos por área'),
        review.areas.map((item) => h('p', {}, `${item.label}: ${item.correct} de ${item.total}`)), h('p', { class: 'caption' }, NOT_ENEM_SCORE)),
      review.questions.map((question) => h('article', { class: 'card' },
        richText(question.text, {}, 'strong'),
        h('p', {}, `Sua resposta: ${question.answer || 'Sem resposta'}`),
        h('p', {}, question.annulled ? 'Questão anulada' : `Gabarito: ${question.correct ?? 'Correção manual'}`),
        question.explanation && richText(question.explanation, {}, 'p'))));
  } catch (error) { clear($('#review-results'), error.message); }
});
async function refreshJoinStatus() {
  try {
    const { exam, quiz } = await api('/api/open-exam');
    $('#join-quiz').hidden = !quiz;
    $('#join-status').textContent = exam ? (exam.paused ? `${exam.title} está pausada. Aguarde o professor retomar.` : `${exam.title} está aberta. Digite o código mostrado pelo professor.`) : 'Aguarde: o professor ainda não abriu a prova.';
    $('#join-button').disabled = !exam || exam.paused;
  } catch {
    $('#join-status').textContent = 'Sem conexão com o servidor. Verifique o Wi‑Fi da sala.';
    $('#join-button').disabled = true;
  }
}
function showJoin() {
  show('join');
  refreshJoinStatus();
  clearInterval(joinTimer);
  joinTimer = setInterval(refreshJoinStatus, 5000);
}

// Cartão com QR Code por aluno: /prova#c=1234&n=12 preenche o código e o número e vai direto para "Você é …?".
// O endereço fica sem esses dados logo em seguida (não aparece no histórico nem se a página for compartilhada).
function takeCardLink() {
  const params = new URLSearchParams(location.hash.slice(1));
  const code = params.get('c') || '';
  const number = params.get('n') || '';
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  return /^\d{4}$/.test(code) && /^\d{1,4}$/.test(number) ? { code, number } : null;
}
let cardLink = takeCardLink();
async function useCardLink() {
  const card = cardLink;
  cardLink = null;
  show('join');
  $('#code').value = card.code;
  $('#number').value = card.number;
  await refreshJoinStatus();
  clearInterval(joinTimer);
  joinTimer = setInterval(refreshJoinStatus, 5000);
  if (!$('#join-button').disabled) $('#join-form').requestSubmit();
}

let candidate = null;
$('#join-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  $('#join-error').textContent = '';
  const code = $('#code').value.trim();
  const number = $('#number').value.trim();
  try {
    const { student } = await api('/api/identify', { method: 'POST', body: { code, number } });
    candidate = { code, number, student };
    $('#confirm-name').textContent = student.name;
    $('#confirm-error').textContent = '';
    clearInterval(joinTimer);
    show('confirm');
    $('#confirm-yes').focus(); // teclado: Enter confirma direto (antes o foco ficava fora do botão)
  } catch (error) {
    $('#join-error').textContent = error.code === 'student_not_found'
      ? 'Seu número não aparece na lista. Você pode enviar um pedido de autorização ao professor.'
      : error.message;
    const unlisted = error.code === 'student_not_found';
    $('#join-name-wrap').hidden = !unlisted;
    $('#join-request').hidden = !unlisted;
    $('#join-request-status').hidden = true;
  }
});
$('#join-request').addEventListener('click', async () => {
  $('#join-error').textContent = '';
  try {
    const result = await api('/api/join-requests', { method:'POST', body:{ code:$('#code').value.trim(), number:$('#number').value.trim(), name:$('#join-name').value.trim() } });
    $('#join-request-status').textContent = result.message;
    $('#join-request-status').hidden = false;
    $('#join-name-wrap').hidden = true;
    $('#join-request').hidden = true;
  } catch (error) { $('#join-error').textContent = error.message; }
});
$('#confirm-no').addEventListener('click', showJoin);
$('#confirm-yes').addEventListener('click', async () => {
  try { await startSession(candidate.code, candidate.number); }
  catch (error) { $('#confirm-error').textContent = error.message; }
});

async function startSession(code, number, token) {
  const data = await api('/api/session/start', { method: 'POST', body: { code, number, token, deviceId: deviceId() } });
  beginSession(data, code, number);
}

function beginSession(data, code, number) {
  state.session = data.session;
  state.student = data.student;
  state.exam = data.exam;
  state.feedback = {};
  state.closed = false;
  state.paused = !!data.paused;
  state.answers = data.answers;
  state.pending = readJson(queueKey(data.session.id)) || {};
  state.blockedSync = false;
  state.queuePersisted = true;
  const sessionPersisted = writeJson(SESSION_KEY, { code, number, sessionId: data.session.id, token: data.session.token });
  if (!sessionPersisted) toast('Este navegador bloqueou o armazenamento da sessão. Mantenha a prova aberta até entregar.');
  renderExam();
  if (data.timeEnded) lockExam('O tempo de prova terminou. Entregue as respostas já recebidas pelo Atlas.');
  else if (!state.paused) flush();
  clearInterval(state.heartbeat);
  state.heartbeat = setInterval(beat, 10000);
  setTimeout(beat, 400);
}

// ---------- 2. prova (uma questão por vez)
const currentAnswer = (qid) => {
  const q=state.questions.find((item)=>item.id===qid);
  const value=qid in state.pending?state.pending[qid]:state.answers[qid]||'';
  if(q?.type==='multi') { if(Array.isArray(value))return value; try{return JSON.parse(value||'[]');}catch{return [];} }
  return value;
};
const hasAnswer=(value)=>Array.isArray(value)?value.length>0:String(value??'').trim().length>0;
const sameAnswer=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const letter = (i) => String.fromCharCode(65 + i);
const formatWeight = (w) => String(w).replace('.', ',');

function renderExam() {
  show('exam');
  const q = state.exam;
  // cada aluno pode ter sua própria ordem de questões e alternativas (definido pelo professor)
  state.questions = q.shuffle ? orderForStudent(q.questions, state.session.id, q.simulado ? questionArea : null) : q.questions;
  state.index = Math.max(0, Math.min(state.index, state.questions.length - 1));
  state.flags = new Set(readJson(flagsKey(state.session.id)) || []);
  state.scale = Number(readJson(viewKey(scaleKey))) || (state.student.accommodation?.largeText ? LARGE_TEXT_SCALE : 1);
  document.documentElement.style.setProperty('--fs', String(state.scale));
  document.documentElement.dataset.contrast=(readJson(viewKey(contrastKey)) ?? state.student.accommodation?.highContrast)?'high':'normal';

  const className = state.student.className;
  $('#exam-title').textContent = className ? `${className} · ${q.title}` : q.title;
  $('#student-name').textContent = state.student.name;
  $('#student-meta').textContent = `nº ${state.student.number}`;
  $('#hud-seat').textContent = `nº ${state.student.number}`;
  $('#host').textContent = `Rede local · ${location.host}`;
  $('#n-total').textContent = plural(state.questions.length, 'item', 'itens');
  $('#scratch').value = readJson(scratchKey(state.session.id)) || '';

  const doc = q.document;
  $('#doc-open').hidden = !doc;
  if (doc) $('#doc-open').textContent = doc.kind === 'pdf' ? 'Ver documento (PDF)' : 'Ver documento';

  clear($('#grid'), ...state.questions.map((question, i) => h('button', { type: 'button', 'data-i': i, 'aria-label': `Questão ${i + 1}`, onclick: () => go(i) }, String(i + 1).padStart(2, '0'))));
  renderQuestion();
}

function renderQuestion() {
  $('#submit').disabled=state.paused;
  $('#submit-side').disabled=state.paused || state.closed;
  const total = state.questions.length;
  if (!total) {
    $('#hud-label').textContent = 'Prova em PDF';
    $('#pct').textContent = 'PDF';
    clear($('#q-card'),
      h('div', { class: 'stack-s' },
        h('div', { class: 'eyebrow' }, 'Questões no documento'),
        h('h1', { class: 'headline' }, state.exam.document?.name || 'Prova em PDF'),
        h('p', { class: 'sub' }, 'Abra o PDF para consultar as questões. Depois, responda no papel conforme a orientação do professor e entregue a prova pelo botão acima.')),
      h('button', { class: 'btn secondary', type: 'button', disabled: !state.exam.document, onclick: () => $('#doc-open').click() }, 'Abrir PDF da prova'));
    return;
  }
  const q = state.questions[state.index];
  const last = state.index === total - 1;
  let control;
  if (q.type === 'choice') {
    control = h('fieldset', { class: 'opts', style: 'border:0;padding:0;margin:0', 'aria-labelledby': 'q-text' },
      q.options.map((option, i) => h('label', { class: 'opt' },
        h('input', { type: 'radio', name: q.id, value: option, checked: currentAnswer(q.id) === option, disabled: state.closed || state.paused || !!state.feedback[q.id], onchange: () => saveChoice(q.id, option) }),
        h('span', { class: 'letter' }, letter(i)), richText(option))));
  } else if(q.type==='multi') {
    const selected=currentAnswer(q.id);
    control=h('fieldset',{class:'opts',style:'border:0;padding:0;margin:0','aria-labelledby':'q-text'},
      q.options.map((option,i)=>h('label',{class:'opt'},
        h('input',{type:'checkbox',name:q.id,value:option,checked:selected.includes(option),disabled:state.closed||state.paused||!!state.feedback[q.id],onchange:()=>saveMultiAnswer(q.id,option)}),
        h('span',{class:'letter'},letter(i)),richText(option))));
  } else {
    let timer;
    control = q.type==='numeric' ? h('input', { type:'number',step:'any',name:q.id,placeholder:'Digite o valor',value:currentAnswer(q.id),disabled:state.closed||state.paused,'aria-labelledby':'q-text',oninput:(event)=>{clearTimeout(timer);const value=event.target.value;setAnswer(q.id,value,true);markSaving();timer=setTimeout(()=>saveTextAnswer(q.id,value),1000);},onblur:(event)=>{clearTimeout(timer);saveTextAnswer(q.id,event.target.value);} }) : h('textarea', {
      name: q.id, rows: 6, placeholder: 'Digite sua resposta', value: currentAnswer(q.id), disabled: state.closed || state.paused, 'aria-labelledby': 'q-text',
      oninput: (event) => { clearTimeout(timer); const value = event.target.value; setAnswer(q.id, value, true); markSaving(); timer = setTimeout(() => saveTextAnswer(q.id, value), 1000); },
      onblur: (event) => { clearTimeout(timer); saveTextAnswer(q.id, event.target.value); },
    });
  }
  const flagged = state.flags.has(q.id);
  const highContrast = document.documentElement.dataset.contrast === 'high';
  clear($('#q-card'),
    h('div', { class: 'q-meta' },
      h('div', {}, h('div', { class: 'eyebrow' }, state.exam.simulado && questionArea(q) ? `${AREA_SHORT[questionArea(q)]} · ` : '', q.type === 'choice' ? `Peso ${formatWeight(q.weight)}` : `Questão aberta · peso ${formatWeight(q.weight)}`),
      h('h1', { class: 'q-num' }, `Questão ${state.index + 1} `, h('small', {}, `de ${total}`))),
      h('div', { class: 'q-tools', role: 'toolbar', 'aria-label': 'Ferramentas' },
        h('button', { type: 'button', title: 'Diminuir a letra', 'aria-label': 'Diminuir a letra', onclick: () => setScale(-0.1) }, 'A−'),
        h('button', { type: 'button', title: 'Aumentar a letra', 'aria-label': 'Aumentar a letra', onclick: () => setScale(0.1) }, 'A+'),
        h('button',{type:'button',title:'Ouvir enunciado e alternativas','aria-label':'Ouvir questão',onclick:()=>speakQuestion(q)},icon('speaker')),
        h('button',{type:'button','aria-pressed':String(highContrast),title:'Alternar alto contraste','aria-label':'Alto contraste',onclick:toggleHighContrast},icon('contrast')),
        h('button', { type: 'button', 'aria-pressed': String(flagged), title: 'Marcar para revisar depois (R)', onclick: toggleFlag }, icon(flagged ? 'flagged' : 'flag'), 'Revisar'))),
    richText(q.text, { class: 'q-text', id: 'q-text' }, 'div'),
    q.image&&h('img',{src:q.image,alt:q.imageAlt||'Imagem da questão',style:'display:block;max-width:100%;max-height:55vh;object-fit:contain;border-radius:10px'}),
    control,
    q.type==='multi'&&state.exam.feedback&&!state.feedback[q.id]&&hasAnswer(currentAnswer(q.id))&&h('button',{class:'btn secondary',disabled:state.closed||state.paused,onclick:()=>checkMultiAnswer(q)},'Confirmar resposta e ver feedback'),
    state.exam.feedback && state.feedback[q.id] && sameAnswer(state.feedback[q.id].answer,currentAnswer(q.id)) && h('div', { class: `notice ${state.feedback[q.id].correct && !feedbackIsCorrect(q,state.feedback[q.id]) ? 'warn' : ''}` },
      h('strong', {}, state.feedback[q.id].correct ? (feedbackIsCorrect(q,state.feedback[q.id]) ? 'Resposta correta!' : `Resposta correta: ${Array.isArray(state.feedback[q.id].correct)?state.feedback[q.id].correct.join(', '):state.feedback[q.id].correct}`) : 'Orientação do professor'),
      state.feedback[q.id].explanation && richText(state.feedback[q.id].explanation, {}, 'p')),
    (hasAnswer(currentAnswer(q.id)) || !['choice', 'multi'].includes(q.type)) && h('button', { class: 'btn quiet q-clear', type: 'button', disabled: state.closed || state.paused, onclick: clearAnswer }, q.type === 'choice' ? 'Limpar seleção' : 'Limpar resposta'),
    h('nav', { class: 'q-nav', 'aria-label': 'Questões' },
      h('button', { class: 'btn secondary', type: 'button', disabled: state.index === 0, onclick: () => go(state.index - 1) }, 'Anterior'),
      last ? h('button', { class: 'btn', type: 'button', disabled:state.closed || state.paused, onclick: openSubmit }, 'Entregar')
        : h('button', { class: 'btn', type: 'button', onclick: () => go(state.index + 1) }, 'Próxima')));
  refreshSide();
}

// Desenhos dos botões da prova, no mesmo traço dos ícones do painel.
const ICONS = {
  speaker: '<path d="M4.5 9.5v5h3.2l4.3 3.8V5.7L7.7 9.5zM15.2 9a4.2 4.2 0 0 1 0 6M17.6 6.6a7.6 7.6 0 0 1 0 10.8"/>',
  contrast: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
  flag: '<path d="M6 20.5V4.5c3.6-2 7.4 2 12 0v9c-4.6 2-8.4-2-12 0"/>',
  flagged: '<path d="M6 20.5V4.5c3.6-2 7.4 2 12 0v9c-4.6 2-8.4-2-12 0" fill="currentColor"/>',
  hand: '<path d="M7.5 12.5V7a1.6 1.6 0 0 1 3.2 0v4M10.7 11V5a1.6 1.6 0 0 1 3.2 0v6M13.9 11V6.6a1.6 1.6 0 0 1 3.2 0v7.2c0 4-2.6 6.7-6 6.7-2.6 0-4.2-1.2-5.5-3.6l-1.8-3.3a1.5 1.5 0 0 1 2.5-1.6l1.2 1.5"/>',
};
function icon(name, className = 'tool-icon') {
  const box = h('span', { class: className, 'aria-hidden': 'true' });
  box.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[name]}</svg>`;
  return box;
}
function go(index) {
  if (index < 0 || index >= state.questions.length) return;
  state.index = index;
  renderQuestion();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function setScale(delta) {
  state.scale = Math.min(1.6, Math.max(0.8, Math.round((state.scale + delta) * 10) / 10));
  document.documentElement.style.setProperty('--fs', String(state.scale));
  writeJson(viewKey(scaleKey), state.scale);
}
function speakQuestion(question) {
  if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window)){toast('Leitura em voz alta não está disponível neste aparelho.');return;}
  speechSynthesis.cancel();
  const text=[question.text,...(question.options||[])].map(plainRich).join('. ');
  const speech=new SpeechSynthesisUtterance(text);speech.lang='pt-BR';speechSynthesis.speak(speech);
}
function toggleHighContrast() {
  const enabled=document.documentElement.dataset.contrast!=='high';
  document.documentElement.dataset.contrast=enabled?'high':'normal';
  writeJson(viewKey(contrastKey),enabled);
  // o ajuste de quem tem prova adaptada é só daquela sessão: não vai para o aparelho
  if(viewKey(contrastKey)===contrastKey)rememberOnDevice({highContrast:enabled});
  renderQuestion();
}
function toggleFlag() {
  const id = state.questions[state.index].id;
  state.flags.has(id) ? state.flags.delete(id) : state.flags.add(id);
  writeJson(flagsKey(state.session.id), [...state.flags]);
  renderQuestion();
}
function clearAnswer() { if (!state.closed && !state.paused) { const q=state.questions[state.index]; setAnswer(q.id,q.type==='multi'?[]:''); renderQuestion(); } }

// painel lateral: contagens, barra e grade de questões
function refreshSide() {
  if (!state.questions.length) return;
  const total = state.questions.length;
  const done = state.questions.filter((q) => hasAnswer(currentAnswer(q.id))).length;
  const flagged = state.questions.filter((q) => state.flags.has(q.id)).length;
  $('#n-done').textContent = done; $('#n-flag').textContent = flagged; $('#n-open').textContent = total - done;
  $('#pct').textContent = `${Math.round((done / total) * 100)}%`;
  $('#seg-done').style.width = `${(done / total) * 100}%`;
  $('#seg-flag').style.width = `${(flagged / total) * 100}%`;
  $('#progress-bar').style.width = `${(done / total) * 100}%`;
  $('#hud-label').textContent = `${done} de ${total} respondidas`;
  for (const button of $('#grid').children) {
    const i = Number(button.dataset.i); const q = state.questions[i];
    button.className = [currentAnswer(q.id) ? 'done' : '', i === state.index ? 'current' : ''].join(' ').trim();
    button.querySelector('.flag')?.remove();
    if (state.flags.has(q.id)) button.append(h('span', { class: 'flag' }, '⚑'));
    button.setAttribute('aria-current', i === state.index ? 'true' : 'false');
  }
}
const updateProgress = () => { refreshSide(); const total = state.questions.length; return { total, answered: state.questions.filter((q) => hasAnswer(currentAnswer(q.id))).length }; };

// rascunho (só neste aparelho)
let scratchTimer;
$('#scratch').addEventListener('input', (event) => {
  clearTimeout(scratchTimer);
  $('#scratch-status').textContent = 'Salvando…';
  scratchTimer = setTimeout(() => { if (state.session) writeJson(scratchKey(state.session.id), event.target.value); $('#scratch-status').textContent = 'Fica só neste aparelho'; }, 400);
});

// atalhos de teclado
document.addEventListener('keydown', (event) => {
  if ($('#exam').hidden || document.querySelector('dialog[open]') || event.ctrlKey || event.metaKey || event.altKey) return;
  const typing = ['TEXTAREA', 'INPUT'].includes(event.target.tagName) && event.target.type !== 'radio';
  if (typing) return;
  const q = state.questions[state.index];
  if (!q) return;
  if (event.key === 'ArrowRight') go(state.index + 1);
  else if (event.key === 'ArrowLeft') go(state.index - 1);
  else if (/^[1-9]$/.test(event.key) && q.type === 'choice' && !state.closed && q.options[Number(event.key) - 1]) saveChoice(q.id, q.options[Number(event.key) - 1]);
  else if (event.key.toLowerCase() === 'r') toggleFlag();
  else if (event.key === 'Escape' && !state.closed) clearAnswer();
});

// documento de apoio (leitor próprio para PDF)
let pdf = null;
$('#doc-open').addEventListener('click', async () => {
  const doc = state.exam.document;
  $('#doc-name').textContent = doc.name;
  $('#doc-zoom').hidden = doc.kind !== 'pdf';
  $('#doc-dialog').showModal();
  const body = $('#doc-body');
  if (body.dataset.loaded === doc.id) return;
  if (doc.kind === 'pdf') {
    try {
      const { mountPdf } = await import('./lib/pdf-viewer.js');
      pdf = await mountPdf(body, `/api/document/${doc.id}`);
      zoom = pdf.setZoom(state.student.accommodation?.largeText ? 1.5 : 1);
    } catch {
      clear(body, h('div', { class: 'notice warn' }, 'Não consegui mostrar o documento aqui. ', h('a', { href: `/api/document/${doc.id}`, target: '_blank', rel: 'noopener' }, 'Abrir em outra aba')));
      return;
    }
  } else {
    clear(body, Object.assign(h('div', { class: 'doc-html' }), { innerHTML: doc.html || '<p>Documento sem prévia.</p>' })); // HTML já sanitizado no servidor
  }
  body.dataset.loaded = doc.id;
});
let zoom = 1;
$('#zoom-in').addEventListener('click', () => { zoom = pdf?.setZoom(zoom + 0.5) ?? zoom; });
$('#zoom-out').addEventListener('click', () => { zoom = pdf?.setZoom(zoom - 0.5) ?? zoom; });
$('#doc-close').addEventListener('click', () => $('#doc-dialog').close());

// ---------- 3. salvamento com fila local
function setAnswer(qid, value, deferRemote = false) {
  if (state.closed || state.paused) return;
  if (rehearsalId) {
    state.answers[qid] = value;
    updateProgress();
    return;
  }
  state.pending[qid] = value;
  state.blockedSync = false;
  state.queuePersisted = writeJson(queueKey(state.session.id), state.pending);
  if (!state.queuePersisted) {
    setStatus('pending', 'Armazenamento local indisponível: não feche a página até confirmar o envio.');
  }
  updateProgress();
  if (!deferRemote) return flush();
}

async function saveChoice(qid, value) {
  delete state.feedback[qid];
  setAnswer(qid, value);
  if (!state.exam.feedback) { renderQuestion(); return; }
  for (let i = 0; i < 40 && qid in state.pending; i++) await new Promise((resolve) => setTimeout(resolve, 100));
  if (qid in state.pending) return;
  await requestFeedback(qid, value);
}
function saveMultiAnswer(qid, option) {
  const selected=[...currentAnswer(qid)];
  const next=selected.includes(option)?selected.filter((value)=>value!==option):[...selected,option];
  delete state.feedback[qid];
  setAnswer(qid,next);
  if(state.questions[state.index]?.id===qid)renderQuestion();
}
async function checkMultiAnswer(question) {
  const answer=currentAnswer(question.id);
  await flush();
  if (!(question.id in state.pending)) await requestFeedback(question.id,answer);
}
function feedbackIsCorrect(question, feedback) {
  if(feedback.correct===null || feedback.correct===undefined)return true;
  if(question.type==='multi')return sameAnswer([...feedback.answer].sort(),[...feedback.correct].sort());
  if(question.type==='numeric')return Number.isFinite(Number(feedback.answer))&&Math.abs(Number(feedback.answer)-Number(feedback.correct))<=(question.tolerance||0);
  return feedback.answer===feedback.correct;
}
async function saveTextAnswer(qid, value) {
  delete state.feedback[qid];
  setAnswer(qid, value);
  if (!state.exam.feedback || !String(value).trim()) return;
  for (let i = 0; i < 40 && qid in state.pending; i++) await new Promise((resolve) => setTimeout(resolve, 100));
  if (!(qid in state.pending)) await requestFeedback(qid, value);
}
async function requestFeedback(qid, value) {
  if (rehearsalId) return;
  try {
    state.feedback[qid] = { answer: value, ...(await api('/api/session/feedback', { method: 'POST', body: { sessionId: state.session.id, token: state.session.token, questionId: qid } })) };
    if (state.questions[state.index]?.id === qid) renderQuestion();
  } catch { /* se a conexão cair, a resposta fica salva e o feedback não é presumido */ }
}

function setStatus(kind, label) {
  const el = $('#save-state');
  el.className = `save-state ${kind}`;
  $('#save-label').textContent = label;
}
const markSaving = () => state.queuePersisted === false ?
  setStatus('pending', 'Armazenamento local indisponível: não feche a prova até o envio confirmar.') :
  setStatus('', 'Salvando…');

// Quem chama flush() enquanto outra gravação está em andamento (ex.: "Enviar" logo após digitar) espera essa gravação
// terminar. Antes voltava na hora e o envio acusava "respostas não salvas" mesmo com o Wi-Fi funcionando.
function flush() {
  if (state.flushing) return state.flushPromise;
  state.flushPromise = flushNow();
  return state.flushPromise;
}
async function flushNow() {
  if (state.blockedSync || !state.session) return;
  state.flushing = true;
  clearTimeout(state.retryTimer);
  try {
    while (Object.keys(state.pending).length) {
      const [qid, value] = Object.entries(state.pending)[0];
      setStatus('', 'Salvando…');
      try {
        await api('/api/answer', { method: 'POST', body: { sessionId: state.session.id, token: state.session.token, questionId: qid, answer: value } });
        state.answers[qid] = value;
        if (state.pending[qid] === value) delete state.pending[qid];
        writeJson(queueKey(state.session.id), state.pending);
      } catch (error) {
        const failure = answerFailure(error);
        if (failure.action === 'renew' && await renewSession()) continue;
        const count = Object.keys(state.pending).length;
        if (failure.action === 'locked') {
          lockExam(failure.message);
          setStatus('pending', `${count} resposta(s) não confirmada(s) — avise o professor`);
          return;
        }
        if (failure.action === 'review') {
          state.blockedSync = true;
          setStatus('pending', failure.message);
          return;
        }
        setStatus('pending', state.queuePersisted ? `${failure.message} (${count} pendente(s))` : `AVISO: armazenamento bloqueado; ${count} resposta(s) apenas em memória. Não feche a prova.`);
        state.retryTimer = setTimeout(flush, 3000);
        return;
      }
    }
    setStatus('ok', 'Tudo salvo');
  } finally {
    state.flushing = false;
    updateProgress();
  }
}

async function beat() {
  if (!state.session) return;
  try {
    const result = await api('/api/session/heartbeat', { method: 'POST', body: { sessionId: state.session.id, token: state.session.token } });
    setClock(result);
    syncHelp(result.help);
    if (result.submitted) finish(result.receipt);
    else if (result.examPaused || result.studentPaused) {
      state.paused=true;
      $('#banner').textContent=result.studentPaused?'O professor pausou sua prova individual. Aguarde a liberação.':'A prova foi pausada pelo professor. Suas respostas ficam salvas.';
      $('#banner').hidden=false;
      renderQuestion();
    }
    else if (!result.examOpen) lockExam('O professor encerrou a prova.');
    else if (state.paused) { state.paused=false; $('#banner').hidden=true; renderQuestion(); }
    if (Object.keys(state.pending).length && !state.blockedSync) flush();
    flushAway();
  } catch (error) {
    if (error?.code === 'session_expired' && await renewSession()) return;
    // 401 = o professor desconectou este aparelho (ou reiniciou a prova): orienta o aluno em vez de ficar em silêncio.
    if (error?.status === 401) {
      clearInterval(state.heartbeat);
      $('#banner').textContent = 'Você foi desconectado pelo professor. Recarregue a página e entre de novo com seu número; suas respostas já enviadas continuam salvas.';
      $('#banner').hidden = false;
    } /* nos demais erros, o indicador de salvamento já avisa sobre a conexão */
  }
}

// ---------- aviso ao professor quando o aluno sai da página da prova
const AWAY_KEY = 'atlas.away';
const away = { since: 0, hidden: false, sent: false, timer: 0, queue: readJson(AWAY_KEY) || [] };
const examActive = () => !!state.session && !state.closed && !state.paused && !rehearsalId && !$('#exam').hidden;
const credentials = () => ({ sessionId: state.session.id, token: state.session.token });

function leavePage(kind) {
  if (!examActive() || away.since) return;
  away.since = Date.now();
  away.hidden = kind === 'hidden';
  away.sent = false;
  const notify = () => { away.sent = true; api('/api/session/away', { method: 'POST', body: { ...credentials(), state: 'away' } }).catch(() => {}); };
  // clicar na barra de endereço também tira o foco: só avisa se a saída durar alguns segundos
  if (away.hidden) notify(); else away.timer = setTimeout(notify, 3000);
}

function returnToPage() {
  clearTimeout(away.timer);
  if (!away.since) return;
  const seconds = Math.round((Date.now() - away.since) / 1000);
  const counted = away.hidden ? seconds >= 1 : seconds >= 3;
  away.since = 0;
  if (!state.session || (!counted && !away.sent)) return;
  away.queue.push({ sid: state.session.id, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, seconds: counted ? seconds : 0 });
  writeJson(AWAY_KEY, away.queue);
  if (counted && !state.closed) toast(`Você saiu da página por ${seconds} s. O professor foi avisado.`);
  flushAway();
}

async function flushAway() {
  if (!state.session || away.flushing || !away.queue.length) return;
  away.flushing = true;
  try {
    for (const item of [...away.queue]) {
      if (item.sid !== state.session.id) { away.queue = away.queue.filter((entry) => entry !== item); continue; }
      await api('/api/session/away', { method: 'POST', body: { ...credentials(), state: 'back', id: item.id, seconds: item.seconds } });
      away.queue = away.queue.filter((entry) => entry !== item);
    }
  } catch { /* tenta de novo no próximo batimento */ }
  finally { away.flushing = false; writeJson(AWAY_KEY, away.queue); }
}

document.addEventListener('visibilitychange', () => (document.hidden ? leavePage('hidden') : returnToPage()));
window.addEventListener('blur', () => { if (!document.hidden) leavePage('blur'); });
window.addEventListener('focus', () => { if (!document.hidden) returnToPage(); });

// ---------- tempo restante (relógio do servidor, para não depender da hora do Chromebook)
const warned = new Set();
function updateClock() {
  const badge = $('#hud-time');
  if (!state.endsAt || state.closed) { badge.hidden = true; return; }
  const left = secondsLeft(state.endsAt, state.clockOffset);
  const warning = timeWarning(left, warned);
  if (warning) alertTime(warning);
  badge.textContent = left ? `Tempo restante ${formatClock(left)}` : 'Tempo encerrado';
  badge.className = `badge${left && left <= 300 ? ' warn' : ''}`;
  badge.hidden = false;
}
// Aviso de tempo: faixa vermelha, som curto e vibração (quando o aparelho permite).
let audio;
document.addEventListener('pointerdown', () => { try { audio ||= new AudioContext(); audio.resume(); } catch { /* sem áudio */ } }, { once: true });
function alertTime(warning) {
  const el = $('#time-alert');
  el.textContent = warning.message;
  el.hidden = false;
  setTimeout(() => { el.hidden = true; }, warning.id === '1min' ? 20_000 : 12_000);
  try { navigator.vibrate?.(warning.id === '1min' ? [300, 120, 300, 120, 300] : [250, 120, 250]); } catch { /* sem vibração */ }
  try {
    if (!audio) return;
    const beeps = warning.id === '1min' ? 3 : 2;
    for (let i = 0; i < beeps; i++) {
      const tone = audio.createOscillator(); const gain = audio.createGain();
      tone.frequency.value = 880; gain.gain.value = 0.08;
      tone.connect(gain).connect(audio.destination);
      const start = audio.currentTime + i * 0.35;
      tone.start(start); tone.stop(start + 0.2);
    }
  } catch { /* sem áudio */ }
}
function setClock(result) {
  if (typeof result.serverNow === 'number') state.clockOffset = result.serverNow - Date.now();
  state.endsAt = result.endsAt || null;
  clearInterval(state.clock);
  updateClock();
  if (state.endsAt && !(result.examPaused && result.timed)) state.clock = setInterval(updateClock, 1000);
}

function lockExam(message) {
  state.closed = true;
  const banner = $('#banner');
  banner.textContent = message;
  banner.hidden = false;
  renderQuestion();
}

// ---------- 4. envio
const dialog = $('#submit-dialog');
function openSubmit() {
  updateProgress();
  const review = reviewSummary(state.questions, currentAnswer, state.flags);
  const jump = (item) => h('button', { type: 'button', class: 'review-chip', 'aria-label': `Ir para a questão ${item.number}`, onclick: () => { dialog.close(); go(item.number - 1); } }, String(item.number));
  const list = (title, items, cls) => items.length ? h('div', { class: `review-list ${cls}` }, h('strong', {}, `${title} (${items.length})`), h('div', { class: 'review-chips' }, items.map(jump))) : null;
  clear($('#submit-review'),
    list('Em branco', review.blanks, 'blank'),
    list('Marcadas para revisar', review.flagged, 'flagged'));
  $('#submit-summary').textContent = `Você respondeu ${review.answered} de ${review.total}.` + (review.blanks.length || review.flagged.length ? ' Toque num número para revisar.' : ' Todas respondidas.') + ' Depois do envio, não será possível alterar as respostas.';
  $('#submit-error').textContent = '';
  dialog.showModal();
}
$('#submit').addEventListener('click', openSubmit);
$('#submit-side').addEventListener('click', openSubmit);
$('#submit-cancel').addEventListener('click', () => {
  dialog.close();
  const first = state.questions.findIndex((q) => !hasAnswer(currentAnswer(q.id)));
  if (first >= 0) go(first);
});
$('#submit-confirm').addEventListener('click', async () => {
  const button = $('#submit-confirm');
  button.disabled = true;
  $('#submit-error').textContent = '';
  try {
    if (rehearsalId) {
      dialog.close();
      clear($('#done .lead'), 'Ensaio concluído. Nenhum resultado foi registrado.');
      show('done');
      return;
    }
    await flush();
    if (Object.keys(state.pending).length) throw new Error('Algumas respostas ainda não foram salvas no servidor. Verifique o Wi‑Fi e tente de novo.');
    const { receipt } = await api('/api/session/submit', { method: 'POST', body: { sessionId: state.session.id, token: state.session.token } });
    dialog.close();
    finish(receipt);
  } catch (error) {
    $('#submit-error').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

function finish(receipt) {
  reviewCredentials = readJson(SESSION_KEY);
  if (receipt && reviewCredentials) writeJson('atlas.last-receipt', { receipt, credentials: reviewCredentials });
  clearInterval(state.heartbeat);
  clearInterval(state.clock);
  clearTimeout(state.retryTimer);
  clearTimeout(away.timer);
  away.since = 0;
  const hasUnconfirmedAnswers = state.session && Object.keys(readJson(queueKey(state.session.id)) || {}).length > 0;
  if (state.session) {
    resetView();
    for (const key of [flagsKey(state.session.id), scratchKey(state.session.id), ...(hasUnconfirmedAnswers ? [] : [queueKey(state.session.id)])]) {
      try { localStorage.removeItem(key); } catch { /* ignore */ }
    }
  }
  try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
  state.session = null;
  $('#delivery-receipt').textContent = receipt
    ? `Comprovante ${receipt.number} · recebido em ${new Date(receipt.submittedAt).toLocaleString('pt-BR')}`
    : '';
  $('#review-actions').hidden = !reviewCredentials;
  show('done');
  watchReopen(reviewCredentials);
  if (hasUnconfirmedAnswers) {
    $('#delivery-receipt').textContent += ' — ATENÇÃO: existem respostas guardadas neste aparelho que não foram confirmadas pelo servidor. Avise o professor.';
  }
}

// Depois de entregar, a tela confere de tempos em tempos se o professor reabriu a prova deste aluno.
// Se reabriu, volta sozinha para a prova, com as respostas já salvas (antes ficava parada em "Prova enviada").
let reopenTimer = null;
function watchReopen(credentials) {
  clearInterval(reopenTimer);
  if (!credentials?.sessionId || !credentials?.code || !credentials?.number || rehearsalId) return;
  const until = Date.now() + 3 * 60 * 60_000; // confere por até 3 horas
  reopenTimer = setInterval(async () => {
    if ($('#done').hidden || Date.now() > until) { clearInterval(reopenTimer); return; }
    try {
      let data;
      try { data = await api('/api/session/restore', { method: 'POST', body: credentials }); }
      catch (error) {
        if (error?.code !== 'session_expired') throw error;
        // Entregou há mais tempo que a validade do acesso: este mesmo aparelho (vinculado) entra de novo.
        data = await api('/api/session/start', { method: 'POST', body: { code: credentials.code, number: credentials.number, token: credentials.token, deviceId: deviceId() } });
      }
      if (data.receipt || !data.session) return;
      clearInterval(reopenTimer);
      try { localStorage.removeItem('atlas.last-receipt'); } catch { /* ignore */ }
      beginSession(data, credentials.code, credentials.number);
      $('#banner').textContent = 'O professor reabriu sua prova. Suas respostas foram mantidas; revise e entregue de novo.';
      $('#banner').hidden = false;
    } catch (error) {
      // Enviada e não reaberta: 'already_submitted' (pela entrada); encerrada ou aparelho desvinculado: para de conferir.
      if (['exam_closed', 'invalid_session', 'session_in_use', 'not_found'].includes(error?.code) || error?.status === 404) clearInterval(reopenTimer);
    }
  }, 10_000 + Math.floor(Math.random() * 4000)); // 10–14 s, espalhado para não chegarem todos juntos
}

// ---------- início: tenta retomar uma prova em andamento neste aparelho
(async function boot() {
  if (rehearsalId) {
    try {
      const { exam } = await api(`/api/exams/${encodeURIComponent(rehearsalId)}/rehearsal`);
      state.session = { id: 'rehearsal-' + rehearsalId };
      state.student = { number: '—', name: 'Ensaio do professor', className: '' };
      state.exam = exam;
      renderExam();
    } catch (error) {
      show('join');
      $('#join-button').disabled = true;
      $('#join-status').textContent = error.message;
    }
    return;
  }
  const saved = readJson(SESSION_KEY);
  if (saved) {
    try {
      const data = await api('/api/session/restore', { method: 'POST', body: saved });
      if (data.receipt) {
        state.session = { id: saved.sessionId };
        finish(data.receipt);
      } else {
        beginSession(data, saved.code, saved.number);
      }
      return;
    }
    catch (error) {
      if (error.code === 'already_submitted') { finish(); return; }
      if (error.code === 'session_expired') {
        try {
          const data = await api('/api/session/start', { method: 'POST', body: { code: saved.code, number: saved.number, token: saved.token, deviceId: deviceId() } });
          beginSession(data, saved.code, saved.number);
          return;
        } catch { /* segue o fluxo normal abaixo */ }
      }
      if (error.code === 'network') { show('join'); $('#join-status').textContent = 'Sem conexão com o servidor. Verifique o Wi‑Fi da sala.'; setTimeout(boot, 3000); return; }
      const unsent = Object.keys(readJson(queueKey(saved.sessionId)) || {}).length;
      if (unsent) {
        show('join');
        $('#join-status').textContent = `Esta sessão tem ${unsent} resposta(s) local(is) não confirmada(s). Não limpe os dados do navegador nem saia da rede. Solicite ajuda ao professor. (${error.message})`;
        return;
      }
      try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
    }
  }
  if (cardLink) { await useCardLink(); return; }
  const last = readJson('atlas.last-receipt');
  if (!saved && last?.receipt && last.credentials) {
    reviewCredentials = last.credentials;
    $('#delivery-receipt').textContent = `Comprovante ${last.receipt.number} · recebido em ${new Date(last.receipt.submittedAt).toLocaleString('pt-BR')}`;
    $('#review-actions').hidden = false;
    show('done');
    watchReopen(last.credentials);
    return;
  }
  showJoin();
})();

// ---------- pedir ajuda ao professor (aparece no painel em segundos, sem levantar a mão)
let helpOn = false;
function syncHelp(on) {
  if (typeof on !== 'boolean') return;
  const answered = helpOn && !on;
  helpOn = on;
  const button = $('#help-button');
  button.setAttribute('aria-pressed', String(on));
  button.replaceChildren(icon('hand', 'help-icon'), h('span', { class: 'help-label' }, on ? 'Ajuda pedida (cancelar)' : 'Pedir ajuda'));
  const status = $('#help-status');
  if (on) { status.textContent = 'Seu pedido de ajuda foi enviado. Aguarde o professor.'; status.hidden = false; }
  else if (answered) { status.textContent = 'O professor viu seu pedido.'; status.hidden = false; setTimeout(() => { if (!helpOn) status.hidden = true; }, 8000); }
  else status.hidden = true;
}
$('#help-button').addEventListener('click', async () => {
  if (!state.session || rehearsalId) return;
  const button = $('#help-button');
  button.disabled = true;
  try { syncHelp((await api('/api/session/help', { method: 'POST', body: { sessionId: state.session.id, token: state.session.token, on: !helpOn } })).help); }
  catch (error) { toast(error.message); }
  finally { button.disabled = false; }
});
// Ao fechar a página, avisa o servidor para o painel mostrar "Saiu" na hora (sem esperar 30 s).
window.addEventListener('pagehide', (event) => {
  if (event.persisted || !state.session || state.closed || rehearsalId) return;
  try { navigator.sendBeacon('/api/session/leave', new Blob([JSON.stringify({ sessionId: state.session.id, token: state.session.token })], { type: 'application/json' })); } catch { /* sem beacon */ }
});
