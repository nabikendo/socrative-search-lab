// Versões A, B, C e D da prova impressa: mesmas questões, em outra ordem, com o gabarito de cada uma.
// A versão A é a prova como foi salva. A ordem das outras depende só da prova e da letra: imprimir de novo dá a mesma
// folha, e a correção pela câmera desfaz a troca.
import { keepsOptionOrder, seededShuffle } from './shuffle.js';
import { questionArea } from './simulado.js';

export const VERSION_LETTERS = 'ABCD';

const sameOrder = (a, b) => a.every((item, index) => item === b[index]);

// Questões da prova na ordem da versão. O texto da alternativa certa não muda, só a letra dela.
export function versionQuestions(exam, letter) {
  const at = VERSION_LETTERS.indexOf(letter);
  if (at < 0) throw new RangeError('Versão inválida: use A, B, C ou D.');
  if (at === 0) return exam.questions;
  const mix = (list, seed) => { // com poucas opções, a sorte pode repetir a ordem de outra versão: tenta de novo
    const used = [list];
    let out = list;
    for (let version = 1; version <= at; version++) {
      for (let attempt = 0; attempt < 64; attempt++) {
        out = seededShuffle(list, `${exam.id}:${VERSION_LETTERS[version]}:${seed}:${attempt}`);
        if (!used.some((order) => sameOrder(order, out))) break;
      }
      used.push(out);
    }
    return out;
  };
  let order = mix(exam.questions, 'q');
  if (exam.simulado) { // no simulado do ENEM, cada área continua junta
    const areas = [...new Set(exam.questions.map(questionArea))];
    order = areas.flatMap((area) => order.filter((question) => questionArea(question) === area));
  }
  return order.map((question) => (['choice', 'multi'].includes(question.type) && !keepsOptionOrder(question.options)
    ? { ...question, options: mix(question.options, question.id) } : question));
}

// Versões em rodízio pela lista da turma: quem senta ao lado na chamada recebe outra versão.
export function assignVersions(students, count) {
  const versions = Math.min(Math.max(Math.trunc(count) || 1, 1), VERSION_LETTERS.length);
  return students.map((student, index) => ({ student, version: VERSION_LETTERS[index % versions] }));
}

// Letra(s) ou valor do gabarito de uma questão, do jeito que ela está impressa nesta versão.
export function answerLetters(question) {
  if (question.type === 'numeric') return question.correct === undefined ? '—' : String(question.correct).replace('.', ',');
  if (!['choice', 'multi'].includes(question.type)) return 'aberta';
  const correct = [question.correct].flat().filter((value) => value !== undefined);
  const letters = question.options.map((option, index) => (correct.includes(option) ? String.fromCharCode(65 + index) : '')).filter(Boolean);
  return letters.join(', ') || '—';
}
export function versionKeys(exam, count) {
  const versions = [...VERSION_LETTERS.slice(0, count)].map((letter) => ({ letter, questions: versionQuestions(exam, letter) }));
  return exam.questions.map((_, index) => ({ number: index + 1, answers: versions.map(({ letter, questions }) => ({ letter, answer: answerLetters(questions[index]) })) }));
}

// Letras lidas na folha (posição na versão) → posição na prova original, que é o que o servidor guarda.
export function originalChoice(exam, versionQuestion, option) {
  if (!Number.isInteger(option)) return null;
  const original = exam.questions.find((question) => question.id === versionQuestion.id);
  const index = original ? original.options.indexOf(versionQuestion.options[option]) : -1;
  return index >= 0 ? index : null;
}
