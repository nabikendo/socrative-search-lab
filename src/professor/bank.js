import { api } from '../lib/api.js';
import { h, clear, toast, plural } from '../lib/dom.js';
import { richText } from '../lib/rich-text.js';
import { askText, askYesNo } from '../lib/ask.js';
import { buildExam, candidates, questionKey, swapQuestion } from '../../shared/exam-builder.js';
import { plainRich } from '../../shared/rich-text.js';

let root;
let questions = [];
let exams = [];
const filters = { text: '', skill: '', difficulty: '', type: '', topic: '', collection: 'all', mode: 'questions' };
const FAVORITES_KEY = 'atlas.bank.favorites';
const favoriteIds = new Set((() => { try { return JSON.parse(localStorage.getItem(FAVORITES_KEY)) || []; } catch { return []; } })());
const selected = new Set(); // questões marcadas para ir juntas a uma prova
const typeLabel = { choice: 'Múltipla escolha', multi: 'Múltiplas respostas', text: 'Discursiva', numeric: 'Numérica' };
const difficultyLabel = { easy: 'Fácil', medium: 'Média', hard: 'Difícil' };

export function mount(el) { root = el; }
export async function activate() { await load(); }
async function load() {
  const [bank, saved] = await Promise.all([api('/api/question-bank'), api('/api/exams')]);
  questions = bank.questions;
  exams = saved.exams;
  for (const id of selected) if (!questions.some((question) => question.bankId === id)) selected.delete(id);
  render();
}
function goToExam(examId = '') {
  if (examId) sessionStorage.setItem('atlas.jumpExam', examId);
  window.dispatchEvent(new CustomEvent('atlas:goto', { detail: 'prova' }));
}
// A aba Prova recebe a lista por aqui (uma questão ou várias, na ordem em que aparecem no Banco).
function sendToExam(list) {
  sessionStorage.setItem('atlas.bank.pending', JSON.stringify(list));
  selected.clear();
  goToExam();
}
function selectionBar() {
  const list = questions.filter((question) => selected.has(question.bankId));
  return h('div', { id: 'bank-selection', class: 'card atlas-bank-selection', role: 'status', hidden: !list.length },
    h('strong', {}, plural(list.length, 'questão selecionada', 'questões selecionadas')),
    h('button', { class: 'btn quiet', type: 'button', onclick: () => { selected.clear(); render(); } }, 'Limpar'),
    h('button', { class: 'btn', type: 'button', onclick: () => sendToExam(list) }, 'Adicionar à prova'));
}
function toggleSelected(id, on) {
  if (on) selected.add(id); else selected.delete(id);
  root.querySelector('#bank-selection').replaceWith(selectionBar()); // só a barra: a lista não sai do lugar
}
// Questões prontas que vêm com o Atlas: o professor escolhe os temas e elas são copiadas para o Banco.
async function openPacks() {
  let packs;
  try { packs = (await api('/api/question-packs')).packs; }
  catch (error) { toast(error.message); return; }
  const dialog = h('dialog', { class: 'atlas-bank-editor', 'aria-label': 'Questões prontas' },
    h('h2', { class: 'headline' }, 'Questões prontas'),
    packs.map((pack) => {
      const missing = pack.topics.filter((topic) => topic.inBank < topic.count);
      return h('form', { class: 'stack-s', style: 'margin-top:14px', onsubmit: async (event) => {
        event.preventDefault();
        const topics = new FormData(event.currentTarget).getAll('topic');
        if (!topics.length) { toast('Escolha ao menos um tema.'); return; }
        const submit = event.currentTarget.querySelector('[type=submit]');
        submit.disabled = true;
        try {
          const { added } = await api(`/api/question-packs/${pack.id}`, { method: 'POST', body: { topics } });
          dialog.close();
          Object.assign(filters, { text: '', skill: '', difficulty: '', type: '', collection: 'all', mode: 'questions', topic: topics.length === 1 ? topics[0] : '' });
          await load();
          toast(plural(added, 'questão adicionada ao Banco', 'questões adicionadas ao Banco'));
        } catch (error) { toast(error.message); submit.disabled = false; }
      } },
        h('strong', {}, pack.title),
        h('p', { class: 'caption' }, pack.description),
        pack.topics.map((topic) => {
          const done = topic.inBank >= topic.count;
          return h('label', { class: 'check-row' },
            h('input', { type: 'checkbox', name: 'topic', value: topic.name, checked: !done, disabled: done }),
            h('span', {}, topic.name, h('span', { class: 'caption' }, done ? ' · já no Banco' : ` · ${plural(topic.count - topic.inBank, 'questão', 'questões')}`)));
        }),
        h('div', { class: 'row', style: 'justify-content:flex-end' },
          h('button', { type: 'button', class: 'btn secondary', onclick: () => dialog.close() }, missing.length ? 'Cancelar' : 'Fechar'),
          missing.length > 0 && h('button', { type: 'submit', class: 'btn' }, 'Adicionar ao Banco')));
    }));
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.showModal();
}
// Montar prova: assuntos, dificuldade e quantidade. O professor vê a lista e troca o que quiser antes de usar.
async function openBuilder() {
  let usedIds = [];
  try { usedIds = (await api('/api/question-bank/used')).ids; } catch (error) { toast(error.message); return; }
  const usedKeys = new Set(questions.filter((question) => usedIds.includes(question.bankId)).map(questionKey));
  const unique = (field) => [...new Set(questions.map((question) => question[field]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const topics = unique('topic'); const skills = unique('skill');
  const chosen = { topics: new Set(filters.topic ? [filters.topic] : []), skills: new Set(filters.skill ? [filters.skill] : []) };
  let list = []; let missing = {}; const refused = new Set();
  const kind = h('select', { name: 'kind', onchange: () => update() }, option('choice', 'Só múltipla escolha', true), option('objective', 'Todas as objetivas'), option('all', 'Objetivas e discursivas'));
  const avoid = h('input', { type: 'checkbox', checked: usedIds.length > 0, onchange: () => update() });
  const levels = [['easy', 'Fáceis', 2], ['medium', 'Médias', 6], ['hard', 'Difíceis', 2], ['any', 'De qualquer dificuldade', 0]];
  const inputs = Object.fromEntries(levels.map(([key, , value]) => [key, h('input', { type: 'number', min: 0, max: 60, step: 1, inputMode: 'numeric', value })]));
  const hints = Object.fromEntries(levels.map(([key]) => [key, h('span', { class: 'caption' })]));
  const criteria = () => ({ topics: [...chosen.topics], skills: [...chosen.skills], kind: kind.value, avoid: avoid.checked ? usedKeys : new Set(), counts: Object.fromEntries(levels.map(([key]) => [key, Number(inputs[key].value) || 0])) });
  const update = () => { const pool = candidates(questions, criteria()); for (const [key] of levels) hints[key].textContent = plural(pool.filter((question) => key === 'any' || question.difficulty === key).length, 'disponível', 'disponíveis'); };
  const chips = (label, values, set) => values.length > 0 && h('fieldset', { class: 'builder-chips' }, h('legend', {}, label),
    h('div', { class: 'topic-chips' }, values.map((value) => h('button', { type: 'button', 'aria-pressed': String(set.has(value)), onclick: (event) => {
      if (set.has(value)) set.delete(value); else set.add(value);
      event.currentTarget.setAttribute('aria-pressed', String(set.has(value))); update();
    } }, value))));
  const result = h('div', { class: 'stack-s', 'aria-live': 'polite' });
  const showList = () => {
    const names = { easy: 'fáceis', medium: 'médias', hard: 'difíceis', any: 'de qualquer dificuldade' };
    const lack = Object.entries(missing).map(([level, n]) => `${n} ${names[level]}`).join(', ');
    clear(result,
      lack && h('p', { class: 'notice warn' }, `Faltaram ${lack}: o Banco não tem questões suficientes com estes critérios.`),
      list.length > 0 && h('ol', { class: 'builder-list' }, list.map((question, index) => { const text = plainRich(question.text); return h('li', {},
        h('div', { class: 'grow' }, h('div', {}, text.length > 120 ? `${text.slice(0, 120)}…` : text), h('div', { class: 'caption' }, [question.topic, question.skill, difficultyLabel[question.difficulty], typeLabel[question.type]].filter(Boolean).join(' · '))),
        h('button', { type: 'button', class: 'btn quiet', 'aria-label': `Trocar a questão ${index + 1}`, onclick: () => {
          const other = swapQuestion(questions, criteria(), list, index, Math.random, refused);
          if (!other) { toast('Não há outra questão com estes critérios.'); return; }
          refused.add(list[index].bankId); list[index] = other; showList();
        } }, 'Trocar'),
        h('button', { type: 'button', class: 'btn quiet', 'aria-label': `Tirar a questão ${index + 1}`, onclick: () => { list.splice(index, 1); showList(); } }, 'Tirar')); })),
      h('div', { class: 'row', style: 'justify-content:flex-end' }, list.length > 0 && h('button', { type: 'button', class: 'btn', onclick: () => { dialog.close(); sendToExam(list); } }, `Usar ${plural(list.length, 'questão', 'questões')} na prova`)));
  };
  const form = h('form', { class: 'stack', onsubmit: (event) => {
    event.preventDefault();
    refused.clear();
    ({ questions: list, missing } = buildExam(questions, criteria()));
    if (!list.length && !Object.keys(missing).length) { toast('Diga quantas questões você quer.'); return; }
    showList();
    result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } },
    chips('Assuntos (nenhum marcado: todos)', topics, chosen.topics),
    chips('Habilidades (nenhuma marcada: todas)', skills, chosen.skills),
    h('div', { class: 'builder-counts' }, levels.map(([key, label]) => h('label', { class: 'field' }, h('span', {}, label), inputs[key], hints[key]))),
    field('Tipo de questão', kind),
    usedIds.length > 0 && h('label', { class: 'check-row' }, avoid, h('span', {}, `Não repetir as que já caíram em provas (${usedIds.length})`)),
    h('div', { class: 'row', style: 'justify-content:flex-end' }, h('button', { type: 'button', class: 'btn secondary', onclick: () => dialog.close() }, 'Cancelar'), h('button', { type: 'submit', class: 'btn' }, 'Sortear questões')));
  const dialog = h('dialog', { class: 'atlas-bank-editor', 'aria-labelledby': 'builder-title' },
    h('h2', { id: 'builder-title', class: 'headline' }, 'Montar prova'), h('p', { class: 'caption', style: 'margin:9px 0 16px' }, 'Escolha os assuntos e quantas questões quer. O Atlas sorteia no seu Banco e reparte entre os assuntos.'), form, result);
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  update();
  dialog.showModal();
}
function toggleFavorite(id) {
  if (favoriteIds.has(id)) favoriteIds.delete(id); else favoriteIds.add(id);
  localStorage.setItem(FAVORITES_KEY, JSON.stringify([...favoriteIds]));
  render();
}
function option(value, label, selected) { return h('option', { value, selected }, label); }
function field(label, el) { return h('label', { class: 'field' }, h('span', {}, label), el); }

function editor(existing = null) {
  const question = existing || {};
  const form = h('form', { class: 'stack-s', onsubmit: async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const type = String(data.get('type'));
    const values = String(data.get('options') || '').split(/\r?\n/).map((value) => value.trim()).filter(Boolean);
    const answer = String(data.get('correct') || '').trim();
    const text = String(data.get('text') || '').trim();
    const payload = {
      // All metadata that is not edited in this modal must survive a text edit.
      ...(existing ? { id: existing.id, image: existing.image, imageAlt: existing.imageAlt,
        rubric: existing.rubric, area: existing.area, enem: existing.enem } : {}),
      type, text, weight: Number(data.get('weight') || 1),
      topic: String(data.get('topic') || '').trim(),
      skill: String(data.get('skill') || '').trim(),
      difficulty: String(data.get('difficulty') || '') || undefined,
      explanation: String(data.get('explanation') || '').trim(),
      options: type === 'choice' || type === 'multi' ? values : [],
      ...(type === 'choice' && answer ? { correct: answer } : {}),
      ...(type === 'multi' && answer ? { correct: answer.split(/\s*[;,]\s*/).filter(Boolean) } : {}),
      ...(type === 'numeric' && answer !== '' ? { correct: Number(answer), tolerance: 0 } : {}),
    };
    if ((type === 'choice' || type === 'multi') && values.length < 2) { toast('Insira ao menos duas alternativas.'); return; }
    if (type === 'choice' && answer && !values.includes(answer)) { toast('O gabarito precisa coincidir com uma alternativa.'); return; }
    if (type === 'multi' && answer && !answer.split(/\s*[;,]\s*/).filter(Boolean).every((value) => values.includes(value))) { toast('Cada resposta correta precisa coincidir com uma alternativa.'); return; }
    if (type === 'numeric' && (!answer || !Number.isFinite(Number(answer)))) { toast('Informe um gabarito numérico válido.'); return; }
    const submit = form.querySelector('[type=submit]');
    submit.disabled = true;
    try {
      // Edit in place (single SQLite transaction); keep bankId, favorites and images.
      if (existing) {
        await api(`/api/question-bank/${existing.bankId}`, { method: 'PUT', body: payload });
      } else {
        await api('/api/question-bank', { method: 'POST', body: payload });
      }
      dialog.close();
      await load();
      toast(existing ? 'Questão atualizada no banco' : 'Questão adicionada ao banco');
    } catch (error) { toast(error.message); }
    finally { submit.disabled = false; }
  } },
    field('Enunciado', h('textarea', { name: 'text', required: true, maxLength: 2000, rows: 4, value: question.text || '', placeholder: 'Escreva a questão' })),
    h('div', { class: 'row' },
      field('Tipo', h('select', { name: 'type' }, Object.entries(typeLabel).map(([key, label]) => option(key, label, key === (question.type || 'choice'))))),
      field('Peso', h('input', { type: 'number', min: '0.01', max: '100', step: '0.25', name: 'weight', value: question.weight || 1, required: true })),
      field('Dificuldade', h('select', { name: 'difficulty' }, option('', 'Não definida', !question.difficulty), Object.entries(difficultyLabel).map(([key, label]) => option(key, label, key === question.difficulty))))),
    field('Alternativas (uma por linha, para questões objetivas)', h('textarea', { name: 'options', rows: 4, placeholder: 'Alternativa A\nAlternativa B\nAlternativa C', value: (question.options || []).join('\n') })),
    field('Resposta correta (igual à alternativa; para numérica, informe o valor)', h('input', { name: 'correct', value: Array.isArray(question.correct) ? question.correct.join('; ') : question.correct ?? '' })),
    h('div', { class: 'row' },
      field('Tópico', h('input', { name: 'topic', value: question.topic || '', placeholder: 'Ex.: Ligações químicas', maxLength: 80 })),
      field('Descritor', h('input', { name: 'skill', value: question.skill || '', placeholder: 'Opcional', maxLength: 12 }))),
    field('Explicação / comentário pedagógico', h('textarea', { name: 'explanation', rows: 2, maxLength: 1200, value: question.explanation || '' })),
    h('div', { class: 'row', style: 'justify-content:flex-end' },
      h('button', { type: 'button', class: 'btn secondary', onclick: () => dialog.close() }, 'Cancelar'),
      h('button', { type: 'submit', class: 'btn' }, 'Salvar questão')));
  const dialog = h('dialog', { class: 'atlas-bank-editor', 'aria-label': existing ? 'Editar questão' : 'Nova questão' },
    h('div', { class: 'row between' }, h('h2', { class: 'headline' }, existing ? 'Editar questão do banco' : 'Nova questão')),
    h('p', { class: 'caption', style: 'margin:9px 0 16px' }, 'O gabarito não é compartilhado com os alunos antes da correção.'),
    form);
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.showModal();
}
function questionCard(question) {
  const correct = Array.isArray(question.correct) ? question.correct : [question.correct];
  const difficulty = difficultyLabel[question.difficulty] || 'Não definida';
  return h('article', { class: 'card atlas-bank-question' },
    h('div', { class: 'atlas-bank-question-header' },
      h('label', { class: 'atlas-bank-pick' },
        h('input', { type: 'checkbox', checked: selected.has(question.bankId), onchange: (event) => toggleSelected(question.bankId, event.target.checked) }), 'Selecionar'),
      h('span', { class: 'badge' }, typeLabel[question.type] || 'Questão'),
      question.topic && h('span', { class: 'badge' }, question.topic),
      h('span', { class: 'badge' }, difficulty),
      question.skill && h('span', { class: 'badge' }, question.skill),
      h('span', { class: 'caption right' }, '#'+question.bankId)),
    richText(question.text, { class: 'atlas-bank-question-title' }, 'div'),
    question.image && h('img', { src: question.image, alt: question.imageAlt || 'Imagem associada à questão', style: 'max-width:100%;max-height:240px;object-fit:contain;justify-self:start' }),
    question.options?.length ? h('div', { class: 'atlas-bank-answers' }, question.options.map((answer, index) => h('div', { class: 'atlas-bank-answer'+(correct.includes(answer) ? ' correct' : '') },
      h('span', { class: 'atlas-bank-letter' }, String.fromCharCode(65+index)),
      richText(answer),
      correct.includes(answer) && h('span', { class: 'right', 'aria-label': 'Gabarito correto' }, '✓'))))
      : question.type === 'numeric' ? h('div', { class: 'atlas-bank-note' }, 'Resposta numérica: ', question.correct === undefined ? 'sem gabarito' : String(question.correct).replace('.', ','))
      : h('div', { class: 'atlas-bank-note' }, question.rubric?.length ? 'Questão discursiva com rubrica de correção.' : 'Questão discursiva: correção manual.'),
    question.explanation && h('div', { class: 'atlas-bank-note' }, h('strong', {}, 'Comentário pedagógico'), richText(question.explanation, { class: 'atlas-bank-explanation' }, 'div')),
    h('div', { class: 'atlas-bank-foot' },
      h('span', { class: 'caption' }, 'Peso ', String(question.weight), question.skill ? ' · '+question.skill : ''),
      h('button', { class: 'btn quiet', type: 'button', 'aria-pressed': String(favoriteIds.has(question.bankId)), onclick: () => toggleFavorite(question.bankId) }, favoriteIds.has(question.bankId) ? '★ Favorita' : '☆ Favoritar'),
      h('button', { class: 'btn quiet', type: 'button', onclick: () => editor(question) }, 'Editar'),
      h('button', { class: 'btn', type: 'button', onclick: () => sendToExam([question]) }, '+ Adicionar à prova'),
      h('button', { class: 'btn quiet atlas-bank-danger', type: 'button', onclick: async () => {
        if (!await askYesNo('Excluir esta questão do banco? Questões já usadas em provas não serão alteradas.')) return;
        try { await api(`/api/question-bank/${question.bankId}`, { method: 'DELETE' }); favoriteIds.delete(question.bankId); await load(); toast('Questão excluída do banco'); }
        catch (error) { toast(error.message); }
      } }, 'Excluir')));
}
function examCard(exam) {
  const name = exam.title || 'Avaliação sem título';
  const status = exam.status === 'open' ? 'Aberta aos alunos' : exam.status === 'closed' ? 'Encerrada' : exam.status === 'paused' ? 'Pausada' : 'Rascunho';
  return h('article', { class: 'card atlas-bank-question' },
    h('div', { class: 'atlas-bank-question-header' },
      h('span', { class: 'badge' }, status),
      h('span', { class: 'badge' }, plural(exam.questionCount || 0, 'questão', 'questões')),
      exam.document && h('span', { class: 'badge' }, 'Documento anexado')),
    h('h2', { class: 'headline' }, name),
    h('div', { class: 'caption' }, 'Prova salva no Atlas. Abra para editar, aplicar, duplicar ou imprimir, conforme o estado da avaliação.'),
    h('div', { class: 'atlas-bank-foot' },
      h('button', { class: 'btn', onclick: () => goToExam(exam.id) }, 'Abrir na aba Prova'),
      h('button', { class: 'btn secondary', onclick: () => window.dispatchEvent(new CustomEvent('atlas:goto', { detail: 'resultados' })) }, 'Resultados')));
}
function render() {
  if (!root) return;
  const topics = [...new Set(questions.map(q => q.topic).filter(Boolean))].sort((a,b) => a.localeCompare(b,'pt-BR'));
  const skills = [...new Set(questions.map(q => q.skill).filter(Boolean))].sort();
  const counts = { all:questions.length, favorites:questions.filter(q => favoriteIds.has(q.bankId)).length, choice:questions.filter(q => q.type === 'choice' || q.type === 'multi').length, text:questions.filter(q => q.type === 'text').length };
  const filtered = questions.filter(q => {
    const search = [q.text,q.topic,q.skill,...(q.options||[])].filter(Boolean).join(' ').toLocaleLowerCase('pt-BR');
    return search.includes(filters.text.toLocaleLowerCase('pt-BR')) &&
      (!filters.skill || q.skill === filters.skill) && (!filters.difficulty || q.difficulty === filters.difficulty) &&
      (!filters.topic || q.topic === filters.topic) && (!filters.type || q.type === filters.type) &&
      (filters.collection !== 'favorites' || favoriteIds.has(q.bankId)) &&
      (filters.collection !== 'choice' || ['choice','multi'].includes(q.type)) &&
      (filters.collection !== 'text' || q.type === 'text');
  });
  const searchInput = h('input', { id:'bank-search', type:'search', placeholder:'Buscar por enunciado, tema, habilidade ou alternativa…', value:filters.text, oninput:(event) => {
    filters.text = event.target.value;
    const cursor = event.target.selectionStart;
    render();
    const el = root.querySelector('#bank-search');
    el.focus(); try { el.setSelectionRange(cursor,cursor); } catch {}
  } });
  const collectionButton=(key,label)=>h('button',{class:'btn secondary', 'aria-pressed':String(filters.collection===key),onclick:()=>{filters.collection=key;render();}},
    h('span',{},label), h('span',{class:'badge'},String(counts[key])));
  clear(root, h('div', { class:'stack' },
    h('div', { class:'atlas-bank-header' },
      h('div', { class:'stack-s' },
        h('div',{class:'row'},h('h1',{class:'title'},filters.mode==='exams'?'Simulados e avaliações':'Banco de questões'),h('span',{class:'badge'},filters.mode==='exams'?`${exams.length} provas salvas`:`${questions.length} disponíveis`)),
        h('p',{class:'sub'},filters.mode==='exams'?'Cadernos e provas salvos no computador do professor.':'Questões reais cadastradas no Atlas, disponíveis para reutilização em novas provas.')),
      h('div', { class:'row' },
        questions.length > 0 && h('button',{class:'btn secondary',onclick:openBuilder},'Montar prova'),
        h('button',{class:'btn secondary',onclick:openPacks},'Questões prontas'),
        h('button',{class:'btn secondary',onclick:()=>{ goToExam(); toast('Na aba Prova, anexe o PDF e use “Extrair questões para revisar”.'); }},'Importar questões de PDF'),
        h('button',{class:'btn secondary',onclick:()=>window.dispatchEvent(new CustomEvent('atlas:goto',{detail:'descritores'}))},'Descritores SAEB'),
        h('button',{class:'btn',onclick:()=>editor()},'+ Nova questão'))),
    h('div',{class:'atlas-bank-toolbar'},
      h('div',{class:'row between'},
        h('div',{class:'segmented'},
          h('button',{type:'button','aria-pressed':String(filters.mode==='questions'),onclick:()=>{filters.mode='questions';render();}},'Questões'),
          h('button',{type:'button','aria-pressed':String(filters.mode==='exams'),onclick:()=>{filters.mode='exams';render();}},'Cadernos e simulados'))),
      searchInput,
      filters.mode==='questions' && h('div',{class:'atlas-bank-filters'},
        h('select',{value:filters.type,'aria-label':'Tipo de questão',onchange:e=>{filters.type=e.target.value;render();}},
          option('','Todos os tipos',!filters.type),Object.entries(typeLabel).map(([key,label])=>option(key,label,key===filters.type))),
        h('select',{value:filters.difficulty,'aria-label':'Dificuldade',onchange:e=>{filters.difficulty=e.target.value;render();}},
          option('','Dificuldade: todas',!filters.difficulty),Object.entries(difficultyLabel).map(([key,label])=>option(key,label,key===filters.difficulty))),
        h('select',{value:filters.skill,'aria-label':'Habilidade',onchange:e=>{filters.skill=e.target.value;render();}},
          option('','Habilidades: todas',!filters.skill),skills.map(skill=>option(skill,skill,skill===filters.skill))),
        (filters.text || filters.type || filters.difficulty || filters.skill || filters.topic || filters.collection!=='all') &&
          h('button',{class:'btn quiet',onclick:()=>{Object.assign(filters,{text:'',skill:'',difficulty:'',type:'',topic:'',collection:'all'});render();}},'Limpar filtros'))),
    filters.mode==='exams'
      ? h('div',{class:'atlas-bank-cards'},exams.filter(e=>e.title.toLocaleLowerCase('pt-BR').includes(filters.text.toLocaleLowerCase('pt-BR'))).map(examCard),
        !exams.length && h('div',{class:'card atlas-bank-empty'},'Nenhuma prova salva. Crie uma avaliação na aba Prova.'))
      : h('div',{class:'atlas-bank-layout'},
        h('aside',{class:'card atlas-bank-sidebar'},
          h('h3',{},'Coleções'),
          collectionButton('all','Minhas questões'),
          collectionButton('favorites','Favoritas'),
          collectionButton('choice','Objetivas'),
          collectionButton('text','Discursivas'),
          h('h3',{},'Tópicos'),
          topics.length ? h('div',{class:'topic-chips'},topics.map(topic=>h('button',{type:'button','aria-pressed':String(filters.topic===topic),onclick:()=>{filters.topic=filters.topic===topic?'':topic;render();}},'#'+topic))) : h('p',{class:'caption'},'Adicione tópicos ao cadastrar suas questões.'),
          h('div',{class:'atlas-bank-stats'},`${filtered.length} de ${questions.length} questões exibidas`),
          filtered.length > 0 && h('button',{class:'btn quiet',type:'button',onclick:()=>{for(const q of filtered) selected.add(q.bankId);render();}},'Selecionar as exibidas')),
        h('div',{class:'atlas-bank-cards'},
          filtered.map(questionCard),
          !filtered.length && h('div',{class:'card atlas-bank-empty'},questions.length?'Nenhuma questão corresponde aos filtros.':'Seu banco está vazio. Comece pelas Questões prontas, cadastre uma questão ou importe de uma prova em PDF.'),
          selectionBar()))));
}
