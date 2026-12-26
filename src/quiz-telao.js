// Telão do quiz ao vivo. Abre pelo painel do professor, na mesma janela em que o PIN já foi digitado.
import qrcode from 'qrcode-generator';
import { api } from './lib/api.js';
import { $, h, clear, plural } from './lib/dom.js';
import { applySavedTheme } from './lib/theme.js';
import { askYesNo } from './lib/ask.js';
import { richText } from './lib/rich-text.js';
import { plainRich } from '../shared/rich-text.js';
import { questionView, optionsView, clockText } from './lib/quiz-options.js';

applySavedTheme();
const state = { data: null, question: null, have: -1, signature: '', offset: 0, url: '', busy: false };

function apply(data) {
  state.data = data;
  state.offset = data.serverNow - Date.now();
  if (data.question) { state.question = data.question; state.have = data.index; }
  $('#error').textContent = '';
  $('#title').textContent = data.title;
  $('#progress').textContent = data.index >= 0 && data.phase !== 'end' ? `Pergunta ${data.index + 1} de ${data.total}` : plural(data.total, 'pergunta', 'perguntas');
  $('#count').textContent = data.phase === 'lobby' ? plural(data.players, 'aluno entrou', 'alunos entraram')
    : data.phase === 'question' ? `${data.answered} de ${data.players} responderam` : data.phase === 'reveal' ? plural(data.answered, 'resposta', 'respostas') : '';
  const last = data.index + 1 >= data.total;
  $('#next').hidden = false; $('#stop').hidden = false;
  $('#next').textContent = { lobby: 'Começar', question: 'Mostrar a resposta', reveal: last ? 'Ver o resultado' : 'Próxima pergunta', end: 'Fechar' }[data.phase];
  $('#next').disabled = data.phase === 'lobby' && !data.players;
  $('#stop').hidden = data.phase === 'end';
  const signature = `${data.step}:${JSON.stringify(data.names ?? '')}`;
  if (signature !== state.signature) { state.signature = signature; render(); }
}
const podium = (top) => (top.length ? h('ol', { class: 'quiz-podium' }, top.map((entry) => h('li', {}, h('span', { class: 'quiz-place' }, `${entry.place}º`), h('strong', { class: 'grow' }, entry.name),
  h('span', {}, `${plural(entry.hits, 'acerto', 'acertos')} · ${entry.points.toLocaleString('pt-BR')}`)))) : h('p', { class: 'lead' }, 'Ninguém pontuou ainda.'));
function render() {
  const data = state.data;
  const stage = $('#stage');
  if (data.phase === 'lobby') {
    const link = state.url ? `${state.url}/quiz` : '';
    let code = null;
    if (link) { const qr = qrcode(0, 'M'); qr.addData(`${link}#c=${data.code}`); qr.make(); code = h('div', { class: 'qr', role: 'img', 'aria-label': `QR Code de ${link}`, innerHTML: qr.createSvgTag({ cellSize: 6, margin: 0, scalable: true }) }); }
    clear(stage, h('div', { class: 'quiz-lobby' }, code,
      h('div', { class: 'stack-s' },
        h('p', { class: 'lead' }, link ? ['Aponte a câmera ou abra ', h('strong', {}, link)] : 'Conecte este computador à rede dos alunos para gerar o endereço.'),
        h('p', { class: 'eyebrow' }, 'Código'), h('div', { class: 'quiz-code' }, data.code),
        data.skipped > 0 && h('p', { class: 'caption' }, `${plural(data.skipped, 'questão ficou', 'questões ficaram')} de fora: o quiz usa só múltipla escolha com gabarito.`))),
      h('div', { class: 'quiz-names' }, data.names.map(({ id, name }) => h('button', { type: 'button', class: 'badge', title: 'Tirar do quiz (número digitado errado)', 'aria-label': `Tirar ${name} do quiz`, onclick: () => removePlayer(id, name) }, name))));
  } else if (data.phase === 'question') clear(stage, questionView(state.question), optionsView(state.question));
  else if (data.phase === 'reveal') {
    clear(stage, questionView(state.question), optionsView(state.question, { correct: data.correct, counts: data.counts }),
      h('div', { class: 'quiz-after' }, data.explanation && h('div', { class: 'card' }, h('h2', { class: 'headline' }, 'Por quê'), richText(data.explanation, {}, 'div')),
        h('div', { class: 'card' }, h('h2', { class: 'headline' }, 'Na frente'), podium(data.top))));
  } else {
    clear(stage, h('div', { class: 'quiz-after' },
      h('div', { class: 'card' }, h('h1', { class: 'title-m' }, 'Resultado'), podium(data.top)),
      h('div', { class: 'card' }, h('h2', { class: 'headline' }, 'Acertos em cada pergunta'),
        h('div', { class: 'stack-s' }, data.summary.map((item) => { const text = plainRich(item.text); return h('div', {}, h('div', { class: 'row between caption' },
          h('span', {}, `${item.index + 1}. ${text.length > 70 ? `${text.slice(0, 70)}…` : text}`), h('strong', {}, item.percent === null ? '—' : `${item.percent}%`)),
          h('div', { class: 'progress' }, h('div', { style: `width:${item.percent ?? 0}%` }))); })),
        h('p', { class: 'caption' }, 'O quiz não vai para Resultados nem para as notas. Ao fechar, estes números somem.'))));
  }
}
// Diminui a letra até a pergunta e as alternativas caberem na tela, porque ninguém rola um telão.
function fit() {
  const stage = $('#stage');
  for (let size = 1; size >= 0.5; size -= 0.05) {
    stage.style.setProperty('--fit', size.toFixed(2));
    if (stage.scrollHeight <= stage.clientHeight + 1) return;
  }
}
new ResizeObserver(fit).observe($('#stage')); // a janela mudou, ou o relógio apareceu e tirou espaço
document.fonts?.ready.then(fit);
new MutationObserver(fit).observe($('#stage'), { childList: true, subtree: true }); // as fórmulas chegam um instante depois
$('#stage').addEventListener('load', fit, true); // e as figuras também
async function removePlayer(id, name) {
  if (!await askYesNo(`Tirar ${name} do quiz? A pessoa pode entrar de novo.`, { okLabel: 'Tirar' })) return;
  try { await api(`/api/quiz/players/${encodeURIComponent(id)}`, { method: 'DELETE' }); await refresh(); } catch (error) { $('#error').textContent = error.message; }
}
async function refresh() {
  if (state.busy) return;
  try { apply(await api(`/api/quiz/stage?have=${state.have}`)); }
  catch (error) {
    if (error.code === 'quiz_closed') { state.signature = ''; state.data = null; clear($('#stage'), h('p', { class: 'lead' }, 'Não há quiz agora. Abra um pela aba Provas, em Mais ações › Quiz ao vivo.')); $('#next').hidden = true; $('#stop').hidden = true; $('#count').textContent = ''; }
    else $('#error').textContent = error.status === 401 ? 'Entre no painel do professor nesta janela para mostrar o quiz.' : 'Sem conexão com o Atlas. Tentando de novo…';
  }
}
const closeQuiz = async () => {
  await api('/api/quiz/stop', { method: 'POST', body: {} });
  window.close(); // aberta pelo painel: fecha. Se o navegador não deixar, volta para o painel.
  setTimeout(() => { location.href = '/professor#prova'; }, 300);
};
$('#next').addEventListener('click', async () => {
  if (state.busy || !state.data) return;
  state.busy = true;
  try {
    if (state.data.phase === 'end') await closeQuiz();
    else apply(await api('/api/quiz/advance', { method: 'POST', body: { step: state.data.step } }));
  } catch (error) { $('#error').textContent = error.message; }
  finally { state.busy = false; }
});
$('#stop').addEventListener('click', async () => {
  if (!await askYesNo('Encerrar o quiz agora? Os pontos não ficam guardados.', { okLabel: 'Encerrar', danger: true })) return;
  closeQuiz().catch((error) => { $('#error').textContent = error.message; });
});
setInterval(() => {
  const text = state.data?.phase === 'question' ? clockText(state.data.endsAt, state.offset) : '';
  $('#clock').hidden = !text; $('#clock').textContent = text; $('#clock').classList.toggle('ending', text !== '' && Number(text) <= 5);
}, 250);
const poll = async () => { await refresh(); setTimeout(poll, 1000); };
api('/api/network').then(({ urls }) => { state.url = urls[0] || ''; }).catch(() => { /* sem login: o aviso vem do refresh */ }).finally(poll);
