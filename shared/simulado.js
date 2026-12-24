// Simulado do ENEM: área de cada questão, tempos do exame e acertos por área.
// São acertos, não a nota do ENEM: a nota oficial usa a Teoria de Resposta ao Item (TRI), que o Atlas não calcula.
import { ENEM_AREAS, areaOf } from './enem-import.js';

// Nomes curtos, na ordem em que as áreas aparecem no exame.
export const AREA_SHORT = { LC: 'Linguagens', CH: 'Ciências Humanas', CN: 'Ciências da Natureza', MT: 'Matemática' };
// Para colunas estreitas (a tabela por aluno precisa caber no celular).
export const AREA_ABBR = { LC: 'Ling.', CH: 'Hum.', CN: 'Nat.', MT: 'Mat.' };
export const NOT_ENEM_SCORE = 'São acertos, não a nota do ENEM. A nota oficial usa a TRI, que o Atlas não calcula.';

// Tempos do ENEM 2026, conforme o Inep: 5h30 no 1º dia (com a redação) e 5h no 2º dia (90 questões).
export const ENEM_DAY_MINUTES = { 1: 330, 2: 300 };
export const MAX_DURATION_MINUTES = 600;
export const enemPaceMinutes = (count) => Math.min(MAX_DURATION_MINUTES, Math.ceil((count * ENEM_DAY_MINUTES[2]) / 90));
export const formatMinutes = (minutes) => [minutes >= 60 && `${Math.floor(minutes / 60)} h`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(' ');

// Área marcada pelo professor ou, na falta dela, a da habilidade do ENEM ou da questão oficial vinculada.
export function inferredArea(question) {
  const bySkill = /^ENEM(LC|CH|CN|MT)-/.exec(question?.skill || '')?.[1];
  if (bySkill) return bySkill;
  const reference = question?.enem;
  return reference ? areaOf(Number(String(reference.exam).split('-')[1]), reference.number) : null;
}
export const questionArea = (question) => (ENEM_AREAS[question?.area] ? question.area : inferredArea(question));

// Só entram questões objetivas com gabarito. Redação, questões abertas e anuladas retiradas do total ficam fora.
const counts = (exam, q) => q.type !== 'text' && q.correct !== undefined && exam.annulled?.[q.id]?.mode !== 'remove';
export const leftOutCount = (exam) => exam.questions.filter((q) => !counts(exam, q)).length;

// Acertos de um aluno: [{ area, label, correct, total }]. `detail` é o de scoreSession. Em branco conta como erro.
// Questões sem área aparecem numa linha própria, no fim, para a soma fechar.
export function studentAreas(exam, detail = {}) {
  const groups = new Map([...Object.keys(AREA_SHORT), ''].map((area) => [area, { area, label: AREA_SHORT[area] || 'Sem área', correct: 0, total: 0 }]));
  for (const q of exam.questions) {
    if (!counts(exam, q)) continue;
    const group = groups.get(questionArea(q) || '');
    group.total += 1;
    if (detail[q.id]?.earned > 0) group.correct += 1;
  }
  return [...groups.values()].filter((group) => group.total);
}

// Média da turma por área, só com provas entregues: [{ area, label, total, students, average, percent }].
export function classAreas(exam, results) {
  const sent = results.filter((result) => result.status === 'submitted').map((result) => studentAreas(exam, result.detail));
  return studentAreas(exam).map(({ area, label, total }, index) => {
    const correct = sent.reduce((sum, areas) => sum + areas[index].correct, 0);
    return { area, label, total, students: sent.length,
      average: sent.length ? Math.round((correct / sent.length) * 10) / 10 : null,
      percent: sent.length ? Math.round((correct / (sent.length * total)) * 100) : null };
  });
}
