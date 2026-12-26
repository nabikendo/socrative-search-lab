// Celular do aluno no quiz ao vivo.
import { api } from './lib/api.js';
import { $, h, clear } from './lib/dom.js';
import { applySavedTheme } from './lib/theme.js';
import { newDeviceId } from '../shared/student-ui.js';
import { richText } from './lib/rich-text.js';
import { questionView, optionsView, clockText } from './lib/quiz-options.js';

applySavedTheme();
const KEY = 'atlas.quiz';
const store = { get: (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } }, set: (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* sem armazenamento */ } } };
const device = store.get('atlas.device') || newDeviceId();
store.set('atlas.device', device);

const state = { token: store.get(KEY)?.token ?? null, question: null, have: -1, step: null, data: null, offset: 0, sending: false };
const show = (id) => { $('#join').hidden = id !== 'join'; $('#game').hidden = id !== 'game'; };

let joinTimer;
async function checkOpen() {
  try {
    const { active, byNumber } = await api('/api/quiz');
    $('#join-status').textContent = active ? 'Digite o código e entre.' : 'Aguarde: o professor ainda não abriu o quiz.';
    $('#join-button').disabled = !active;
    if (active) { $('#number-field').hidden = !byNumber; $('#number').required = !!byNumber; $('#name-field').hidden = !!byNumber; $('#name').required = !byNumber; }
  } catch { $('#join-status').textContent = 'Sem conexão. Confira o Wi‑Fi da sala.'; $('#join-button').disabled = true; }
}
function showJoin(message = '') {
  state.token = null; state.have = -1; state.step = null;
  store.set(KEY, null);
  show('join');
  $('#join-error').textContent = message;
  clearInterval(joinTimer);
  checkOpen();
  joinTimer = setInterval(checkOpen, 4000);
}
$('#join-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  $('#join-error').textContent = '';
  $('#join-button').disabled = true;
  try {
    const data = await api('/api/quiz/join', { method: 'POST', body: { code: $('#code').value.trim(), number: $('#number').value.trim(), name: $('#name').value.trim(), deviceId: device } });
    clearInterval(joinTimer);
    state.token = data.token;
    store.set(KEY, { token: data.token });
    show('game');
    await refresh();
  } catch (error) { $('#join-error').textContent = error.message; }
  finally { $('#join-button').disabled = false; }
});

function apply(data) {
  state.data = data;
  state.offset = data.serverNow - Date.now();
  if (data.question) { state.question = data.question; state.have = data.index; }
  $('#who').textContent = data.name;
  $('#progress').textContent = data.index >= 0 && data.phase !== 'end' ? `Pergunta ${data.index + 1} de ${data.total}` : '';
  const signature = `${data.step}:${data.answered}`;
  if (signature === state.step) return;
  state.step = signature;
  render();
}
function score(data) {
  return h('p', { class: 'lead' }, `${data.hits} ${data.hits === 1 ? 'acerto' : 'acertos'} · ${data.points.toLocaleString('pt-BR')} pontos · ${data.place}º lugar de ${data.players}`);
}
function render() {
  const data = state.data;
  const stage = $('#stage');
  if (data.phase === 'lobby') {
    clear(stage, h('div', { class: 'quiz-message' }, h('h1', { class: 'title-m' }, `Você entrou, ${data.name}!`), h('p', { class: 'lead' }, 'Olhe para o telão. A primeira pergunta já vai aparecer aqui.')));
  } else if (data.phase === 'question') {
    clear(stage, questionView(state.question), optionsView(state.question, { picked: data.answered, onpick: answer }),
      h('p', { id: 'answer-status', class: 'lead', role: 'status' }, data.answered === null ? '' : 'Resposta enviada. Espere os colegas.'));
  } else if (data.phase === 'reveal') {
    const title = data.answered === null ? 'O tempo acabou' : data.hit ? 'Acertou!' : 'Não foi desta vez';
    clear(stage, h('div', { class: `quiz-result ${data.hit ? 'right' : 'wrong'}` }, h('h1', { class: 'title-m' }, title), score(data)),
      questionView(state.question), optionsView(state.question, { picked: data.answered, correct: data.correct }),
      data.explanation && h('div', { class: 'card' }, h('strong', {}, 'Por quê'), richText(data.explanation, {}, 'div')));
  } else {
    clear(stage, h('div', { class: 'quiz-message' }, h('h1', { class: 'title-m' }, 'Fim do quiz!'), score(data), h('p', { class: 'caption' }, 'O quiz é uma atividade da aula. Ele não vale nota.')));
  }
  window.scrollTo(0, 0);
}
async function answer(option) {
  if (state.sending) return;
  state.sending = true;
  for (const button of document.querySelectorAll('.quiz-option')) button.disabled = true;
  try { apply(await api('/api/quiz/answer', { method: 'POST', body: { token: state.token, index: state.data.index, option } })); }
  catch (error) {
    const status = $('#answer-status');
    if (status) status.textContent = error.status ? error.message : 'Não deu para enviar. Toque de novo.';
    if (!error.status) for (const button of document.querySelectorAll('.quiz-option')) button.disabled = false;
  } finally { state.sending = false; }
}
async function refresh() {
  if (!state.token || state.sending) return;
  try {
    apply(await api('/api/quiz/state', { method: 'POST', body: { token: state.token, have: state.have } }));
    $('#offline').hidden = true;
  } catch (error) {
    if (error.code === 'quiz_closed') showJoin('O quiz terminou.');
    else if (error.code === 'quiz_not_joined') showJoin('Entre de novo com o código do telão.');
    else $('#offline').hidden = false;
  }
}
const poll = async () => { await refresh(); setTimeout(poll, 1000); };
setInterval(() => {
  const text = state.data?.phase === 'question' ? clockText(state.data.endsAt, state.offset) : '';
  $('#clock').hidden = !text; $('#clock').textContent = text; $('#clock').classList.toggle('ending', text !== '' && Number(text) <= 5);
}, 250);

// QR do telão: /quiz#c=1234 já preenche o código.
const code = new URLSearchParams(location.hash.slice(1)).get('c') || '';
if (location.hash) history.replaceState(null, '', location.pathname);
if (/^\d{4}$/.test(code)) $('#code').value = code;
if (state.token) { show('game'); refresh(); } else showJoin();
poll();
