// Prova de recuperação: ordena as questões pelo que a turma menos acertou e monta uma prova nova com as escolhidas.
import { submittedOnly } from './assessment-results.js';
import { questionId } from './exam.js';

// Mesmo limite das sugestões de recuperação por habilidade (aba Turma).
export const RECOVERY_LIMIT = 60;

const isBlank = (value) => (Array.isArray(value) ? value.length === 0 : String(value ?? '').trim() === '');

// Usa a nota já calculada em cada entrega (pelo Atlas ou pela câmera). Resposta em branco conta como não acertada.
// Ficam de fora as questões anuladas e as que ainda têm resposta sem nota (não dá para saber se a turma errou).
export function rankMissedQuestions(exam, results) {
  const sent = submittedOnly(results);
  const ranked = [];
  const pending = [];
  exam.questions.forEach((question, index) => {
    if (exam.annulled?.[question.id]) return;
    let total = 0; let earned = 0; let missed = 0; let blank = 0; let ungraded = 0;
    for (const result of sent) {
      const empty = isBlank(result.answers?.[question.id]);
      const score = result.detail?.[question.id]?.earned ?? null;
      // A folha de papel só traz múltipla escolha: as outras questões do aluno não foram lidas, e não erradas.
      if (result.paper && question.type !== 'choice' && empty && !score) continue;
      if (score === null && !empty) { ungraded += 1; continue; }
      const ratio = Math.min(Math.max((score ?? 0) / question.weight, 0), 1);
      total += 1;
      earned += ratio;
      if (ratio < 1) missed += 1;
      if (empty) blank += 1;
    }
    if (ungraded) pending.push(index);
    else if (total) ranked.push({ question, index, total, missed, blank, percent: Math.round(earned / total * 100) });
  });
  ranked.sort((a, b) => a.percent - b.percent || b.missed - a.missed || a.index - b.index);
  return { ranked, pending, sent: sent.length };
}

// Corpo de POST /api/exams. As questões mantêm a ordem da prova original, com figuras, gabarito e peso.
export function recoveryExam(exam, questionIds, { shuffle = false, feedback = false } = {}) {
  const chosen = new Set(questionIds);
  return {
    title: `Recuperação — ${exam.title}`.slice(0, 120),
    classId: exam.classId || null,
    shuffle: !!shuffle,
    feedback: !!feedback,
    questions: exam.questions.filter((question) => chosen.has(question.id)).map((question) => ({ ...question, id: questionId() })),
  };
}
