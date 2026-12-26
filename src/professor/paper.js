// Prova no papel, corrigida pela câmera: folha de respostas para imprimir e leitura das fotos.
// A leitura roda aqui no painel (shared/omr.js); o servidor só recebe as letras marcadas.
import { api } from '../lib/api.js';
import { h, toast } from '../lib/dom.js';
import { askYesNo } from '../lib/ask.js';
import { printSheet } from './print.js';
import { LETTERS, MAX_NUMBER, readSheet } from '../../shared/omr.js';
import { answerSheetSvg, sheetProblem } from '../../shared/answer-sheet.js';
import { VERSION_LETTERS, assignVersions, originalChoice, versionQuestions } from '../../shared/versions.js';

// `versions` (2 a 4): cada aluno recebe a folha da versão dele, no mesmo rodízio das provas impressas.
export async function printAnswerSheets({ exam, versions = 0, students, className = '', accommodations = {} }) {
  const { title, questions } = exam;
  const problem = sheetProblem(questions);
  if (problem) { toast(problem); return; }
  const fits = students.filter((student) => /^\d{1,4}$/.test(String(student.number)) && Number(student.number) <= MAX_NUMBER);
  if (!fits.length) { toast(`A folha usa o número da lista (de 0 a ${MAX_NUMBER}), e nenhum aluno desta turma tem número assim.`); return; }
  if (fits.length < students.length) toast(`${students.length - fits.length} aluno(s) com número fora de 0 a ${MAX_NUMBER} ficaram sem folha.`);
  const sheet = h('div', { id: 'print-sheet', class: 'print-answer-sheets', dataset: { title: `${title} — folhas de resposta` } },
    assignVersions(students, versions || 1).filter(({ student }) => fits.includes(student)).map(({ student, version }) => h('div', { class: 'print-answer-sheet', innerHTML: answerSheetSvg({
      title, className, student, version: versions ? version : '', questions: versions ? versionQuestions(exam, version) : questions, large: accommodations[student.number]?.largeText }) })));
  await printSheet(sheet);
}

// Foto → tons de cinza com no máximo 1600 px no lado maior (a leitura não precisa de mais e fica rápida no celular).
async function grayFromFile(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  const { data } = context.getImageData(0, 0, width, height);
  const gray = new Uint8Array(width * height);
  for (let i = 0, j = 0; j < gray.length; i += 4, j++) gray[j] = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000;
  return { gray, width, height };
}

export async function readPhoto(file, questions) {
  const { gray, width, height } = await grayFromFile(file);
  return readSheet(gray, width, height, { questions: questions.length, options: LETTERS.length });
}

const STATUS_TEXT = { blank: 'Em branco', multiple: 'Duas marcas' };

// Janela de correção: o professor fotografa as folhas, confere o que o Atlas leu e salva cada uma.
export async function openPaperScanner(exam, { onSaved } = {}) {
  const problem = sheetProblem(exam.questions);
  if (problem) { toast(problem); return; }
  const students = exam.classId ? (await api(`/api/classes/${encodeURIComponent(exam.classId)}/roster`)).roster : (await api('/api/roster')).roster;
  const byNumber = new Map(students.map((student) => [Number(student.number), student]));
  const list = h('div', { class: 'stack-s paper-results', 'aria-live': 'polite' });
  const input = h('input', { type: 'file', accept: 'image/*', capture: 'environment', multiple: true, class: 'sr-only', onchange: () => { handle([...input.files]); input.value = ''; } });
  const dialog = h('dialog', { class: 'paper-dialog', 'aria-labelledby': 'paper-title' },
    h('div', { class: 'stack' },
      h('div', { class: 'stack-s' },
        h('h2', { id: 'paper-title', class: 'headline' }, 'Corrigir folhas de papel'),
        h('p', { class: 'sub' }, 'Fotografe cada folha inteira, de cima e com boa luz. O Atlas lê o número do aluno e as bolinhas. Confira e salve.')),
      h('div', { class: 'row' },
        h('button', { class: 'btn', type: 'button', onclick: () => input.click() }, 'Fotografar folhas'),
        input),
      list,
      h('div', { class: 'row paper-close' }, h('button', { class: 'btn quiet', type: 'button', onclick: () => dialog.close() }, 'Fechar'))));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();

  async function handle(files) {
    for (const file of files) {
      const card = h('div', { class: 'card stack-s paper-card' }, h('p', { class: 'sub' }, `Lendo ${file.name || 'foto'}…`));
      list.prepend(card);
      try {
        const result = await readPhoto(file, exam.questions);
        showResult(card, result);
      } catch {
        card.replaceChildren(h('p', { class: 'notice warn' }, 'Não consegui abrir esta foto. Tente fotografar de novo.'));
      }
    }
  }

  function showResult(card, result) {
    if (!result.ok) { card.replaceChildren(h('p', { class: 'notice warn' }, result.message)); return; }
    const student = byNumber.get(result.number);
    if (!student) { card.replaceChildren(h('p', { class: 'notice warn' }, `A folha é do número ${result.number}, que não está na turma desta prova.`)); return; }
    // null: a marca da versão não foi lida. Sem saber a versão, as letras não dizem nada: o professor escolhe antes de salvar.
    if (result.version === null) {
      card.replaceChildren(
        h('p', { class: 'notice warn' }, `Li a folha de ${student.name} (nº ${student.number}), mas não a versão. Qual letra está escrita no alto da folha?`),
        h('div', { class: 'row' }, [...VERSION_LETTERS].map((letter) => h('button', { class: 'btn secondary', type: 'button', onclick: () => showResult(card, { ...result, version: letter }) }, letter)),
          h('button', { class: 'btn quiet', type: 'button', onclick: () => showResult(card, { ...result, version: '' }) }, 'Sem versão')));
      return;
    }
    // A tela segue a folha impressa: mesma ordem e mesmas letras. Só na hora de guardar volta para a ordem da prova.
    const questions = result.version ? versionQuestions(exam, result.version) : exam.questions;
    const picks = {};
    const rows = [];
    questions.forEach((question, index) => {
      if (question.type !== 'choice') return;
      const read = result.answers[index];
      const pick = (option) => { picks[question.id] = result.version ? originalChoice(exam, question, option) : option; };
      const select = h('select', { 'aria-label': `Questão ${index + 1}`, onchange: () => pick(select.value === '' ? null : Number(select.value)) },
        h('option', { value: '' }, '—'),
        question.options.map((_, option) => h('option', { value: String(option), selected: read.option === option }, LETTERS[option])));
      pick(read.option);
      rows.push(h('label', { class: `paper-answer${read.status === 'ok' ? '' : ' attention'}` },
        h('span', { class: 'paper-number' }, String(index + 1)), select,
        read.status !== 'ok' && h('span', { class: 'caption' }, STATUS_TEXT[read.status])));
    });
    const doubtful = result.answers.filter((answer, index) => questions[index]?.type === 'choice' && answer.status !== 'ok').length;
    const save = h('button', { class: 'btn', type: 'button', onclick: () => send(false) }, 'Salvar');
    card.replaceChildren(...[
      h('div', { class: 'row between' },
        h('div', {}, h('strong', {}, student.name), h('span', { class: 'caption' }, ` · nº ${student.number}${result.version ? ` · versão ${result.version}` : ''}`)),
        save),
      doubtful ? h('p', { class: 'caption' }, `${doubtful} questão(ões) em branco ou com duas marcas. Confira antes de salvar.`) : false,
      h('div', { class: 'paper-answers' }, rows),
    ].filter(Boolean));

    async function send(overwrite) {
      save.disabled = true;
      try {
        const saved = await api(`/api/exams/${encodeURIComponent(exam.id)}/paper`, { method: 'POST', body: { number: student.number, answers: picks, overwrite, version: result.version || undefined } });
        card.replaceChildren(h('p', { class: 'notice ok' }, `${saved.name} salvo: ${saved.saved} de ${saved.total} questões marcadas.`));
        onSaved?.();
      } catch (error) {
        save.disabled = false;
        if (error.code === 'paper_already_online' && await askYesNo(error.message, { title: 'Usar a folha de papel?', okLabel: 'Usar o papel' })) { send(true); return; }
        toast(error.message);
      }
    }
  }
}
