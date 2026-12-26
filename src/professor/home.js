import { api } from '../lib/api.js';
import { h, clear, plural } from '../lib/dom.js';
import { getAppearance, iconUrl } from '../lib/theme.js';
import { goto } from '../lib/screen.js';
import { showOnly } from './exam-list.js';
import { onPhone, phoneState, powerCard, updateCard } from './phone.js';

// Aba Início: o próximo passo, os números da turma e as provas recentes.
let root;
let timer;
// No aplicativo do celular, os cartões de ligar e de atualizar vêm antes e não são refeitos junto com o resto.
let phoneCards = [];
let content;
const STATUS = { open: ['Aberta', 'ok'], paused: ['Pausada', 'warn'], closed: ['Encerrada', ''], draft: ['Rascunho', ''], scheduled: ['Agendada', 'info'] };
export const greeting = () => { const hour = new Date().getHours(); return hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'; };

export function mount(el) {
  root = el;
  phoneCards = onPhone() ? [updateCard(), powerCard()] : [];
  content = h('div', { class: 'home' });
  clear(root, h('div', { class: 'home' }, phoneCards, content));
}
export function deactivate() { clearInterval(timer); }
export async function activate() {
  await render();
  timer = setInterval(() => render().catch(() => {}), 8000);
}

// O mesmo anel, em onda: doze voltas em torno do círculo (só aparece no estilo Material 3).
const WAVE = `M${Array.from({ length: 144 }, (_, i) => { const a = (i / 144) * 2 * Math.PI; const r = 34 + 1.9 * Math.sin(12 * a); return `${(40 + r * Math.cos(a)).toFixed(2)} ${(40 + r * Math.sin(a)).toFixed(2)}`; }).join('L')}Z`;
function ring(value, total) {
  const pct = total ? Math.min(1, value / total) : 0;
  const r = 34; const c = 2 * Math.PI * r;
  const el = h('div', { class: 'ring', role: 'img', 'aria-label': `${value} de ${total} alunos entraram` });
  // SVG precisa do namespace próprio: montado por marcação com números calculados aqui (sem dados do usuário).
  el.innerHTML = `<svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="${r}" class="ring-track"/><circle cx="40" cy="40" r="${r}" class="ring-value" stroke-dasharray="${(c * pct).toFixed(1)} ${c.toFixed(1)}"/><path d="${WAVE}" pathLength="100" class="ring-wave" stroke-dasharray="${pct ? Math.max(pct * 100, 0.1).toFixed(1) : 0} 200"${pct ? '' : ' visibility="hidden"'}/></svg>`;
  el.append(h('span', { class: 'ring-label' }, h('strong', {}, String(value)), h('small', {}, `de ${total}`)));
  return el;
}

const button = (label, run, quiet) => h('button', { class: `btn big${quiet ? ' secondary' : ''}`, type: 'button', onclick: run }, label);
const card = (tone, chip, title, text, actions, art) => h('section', { class: `hero-card ${tone}` },
  h('div', { class: 'hero-text' }, h('span', { class: 'chip' }, chip), h('h2', {}, title), h('p', { class: 'hero-sub' }, text), h('div', { class: 'row hero-actions' }, actions)), art);
const mascot = () => h('img', { class: 'hero-art', src: iconUrl(getAppearance().icon), alt: '' });

function nextStep(exams, presence) {
  const live = exams.find((e) => e.status === 'open') || exams.find((e) => e.status === 'paused');
  if (live) {
    const help = presence?.counts.help ? ` · ✋ ${presence.counts.help} pedindo ajuda` : '';
    return card('live', live.status === 'paused' ? 'Pausada' : 'Acontecendo agora', live.title, `Código ${live.accessCode ?? '—'} · ${plural(live.questionCount, 'questão', 'questões')}${help}`, [
      button('Acompanhar ao vivo', () => goto('resultados', live.id)), button('Ver prova', () => goto('prova', live.id), true),
    ], presence ? ring(presence.counts.entered, presence.counts.total) : mascot());
  }
  const scheduled = exams.filter((e) => e.status === 'scheduled').sort((a, b) => String(a.scheduledStart).localeCompare(String(b.scheduledStart)))[0];
  if (scheduled) {
    const when = scheduled.scheduledStart ? new Date(scheduled.scheduledStart).toLocaleString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : 'no horário marcado';
    return card('', 'Próxima prova', scheduled.title, `Abre sozinha ${when}. ${onPhone() && phoneState().lan !== 'on' ? 'Ligue o Atlas antes.' : 'Deixe o Atlas ligado.'}`, button('Ver prova', () => goto('prova', scheduled.id)), mascot());
  }
  const draft = latest(exams.filter((e) => e.status === 'draft'))[0];
  if (draft) return card('', 'Continue de onde parou', draft.title, `Rascunho com ${plural(draft.questionCount, 'questão', 'questões')}.`, button('Continuar', () => goto('prova', draft.id)), mascot());
  return card('', 'Tudo em dia', 'Crie a próxima prova', 'Monte as questões, abra para a turma e acompanhe ao vivo.', button('Criar prova', () => goto('prova', 'nova')), mascot());
}
const latest = (exams) => [...exams].sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));

function tile(label, value, sub, tone, tab, only) {
  return h('button', { class: `mini-tile tone-${tone}`, type: 'button', onclick: () => { if (only) showOnly(tab, only); goto(tab); } },
    h('span', { class: 'mini-label' }, label), h('strong', { class: 'mini-value' }, String(value)), h('span', { class: 'mini-sub' }, sub));
}

async function render() {
  const [{ exams }, { classes }] = await Promise.all([api('/api/exams'), api('/api/classes')]);
  const live = exams.find((e) => e.status === 'open') || exams.find((e) => e.status === 'paused');
  const presence = live ? await api(`/api/exams/${encodeURIComponent(live.id)}/presence`).catch(() => null) : null;
  const students = classes.reduce((sum, item) => sum + (item.students || 0), 0);
  const count = (status) => exams.filter((e) => e.status === status).length;
  const recent = latest(exams).slice(0, 4);
  for (const card of phoneCards) { card.dataset.live = String(!!live); card.refresh(); }
  clear(content,
    nextStep(exams, presence),
    h('div', { class: 'mini-grid', role: 'group', 'aria-label': 'Resumo' },
      tile('Turmas', classes.length, plural(students, 'aluno', 'alunos'), 'blue', 'turma'),
      tile('Rascunhos', count('draft'), 'para terminar', 'yellow', 'prova', 'draft'),
      tile('Encerradas', count('closed'), 'com notas', 'teal', 'resultados', 'closed')),
    recent.length > 0 && h('section', { class: 'home-recent' },
      h('div', { class: 'row between' }, h('h2', { class: 'headline' }, 'Provas recentes'), h('button', { class: 'btn quiet sm', type: 'button', onclick: () => { showOnly('prova', 'all'); goto('prova'); } }, 'Ver todas')),
      h('div', { class: 'list' }, recent.map((exam) => {
        const [label, tone] = STATUS[exam.status] ?? [exam.status, ''];
        return h('button', { class: 'list-row clickable go', type: 'button', onclick: () => goto(['draft', 'scheduled'].includes(exam.status) ? 'prova' : 'resultados', exam.id) },
          h('span', { class: 'grow' }, h('strong', {}, exam.title), h('span', { class: 'caption' }, plural(exam.questionCount, 'questão', 'questões'))),
          h('span', { class: `badge ${tone}` }, label));
      }))));
}
