// Análise das questões depois da prova: quais separaram quem sabe a matéria de quem não sabe.
// "Separação" é a correlação entre acertar a questão e ir bem no RESTO da prova (a própria questão fica fora da soma).
// Vai de -1 a 1; os cortes 0,30 e 0,15 são os usuais da teoria clássica dos testes.
import { submittedOnly } from './assessment-results.js';

export const MIN_STUDENTS = 10; // com menos gente, um aluno só muda tudo
const OBJECTIVE = ['choice', 'multi', 'numeric'];
const isBlank = (value) => (Array.isArray(value) ? value.length === 0 : ['', '[]'].includes(String(value ?? '').trim()));

function correlation(x, y) {
  const n = x.length;
  const mean = (list) => list.reduce((sum, value) => sum + value, 0) / n;
  const mx = mean(x); const my = mean(y);
  let xy = 0; let xx = 0; let yy = 0;
  for (let i = 0; i < n; i++) { xy += (x[i] - mx) * (y[i] - my); xx += (x[i] - mx) ** 2; yy += (y[i] - my) ** 2; }
  return xx && yy ? xy / Math.sqrt(xx * yy) : null; // todos iguais: não há o que comparar
}

export const VERDICTS = {
  review: { label: 'Confira o gabarito', tone: 'warn', text: 'Quem foi melhor na prova errou mais esta questão. Costuma ser gabarito trocado, enunciado ambíguo ou duas respostas possíveis.' },
  weak: { label: 'Não separou', tone: 'warn', text: 'Quem foi bem e quem foi mal acertaram quase igual. O acerto pode ter sido chute.' },
  fair: { label: 'Separou pouco', tone: '', text: 'Ajudou um pouco a distinguir quem aprendeu.' },
  good: { label: 'Separou bem', tone: 'ok', text: 'Quem aprendeu acertou, quem não aprendeu errou. Vale guardar no Banco.' },
  easy: { label: 'Fácil para a turma', tone: '', text: 'Quase todos acertaram. Boa para começar a prova, mas não mostra diferença entre os alunos.' },
  hard: { label: 'Difícil para a turma', tone: '', text: 'Quase ninguém acertou. Vale retomar o assunto antes de cobrar de novo.' },
};

export function analyzeItems(exam, results) {
  const sent = submittedOnly(results);
  const items = exam.questions.map((question, index) => ({ question, index })).filter(({ question }) => OBJECTIVE.includes(question.type) && question.correct !== undefined && question.correct.length !== 0 && !exam.annulled?.[question.id]);
  // A folha de papel só traz múltipla escolha: numa prova mista, as outras questões daquele aluno não foram lidas.
  const read = (result, question) => !(result.paper && question.type !== 'choice' && isBlank(result.answers?.[question.id]));
  const ratio = (result, question) => Math.min(1, Math.max(0, (result.detail?.[question.id]?.earned ?? 0) / question.weight));
  if (sent.length < MIN_STUDENTS || items.length < 3) return { ready: false, students: sent.length, items: [] };
  const analyzed = items.map(({ question, index }) => {
    const group = sent.filter((result) => read(result, question));
    if (group.length < MIN_STUDENTS) return { question, index, students: group.length, percent: null, separation: null, verdict: null, unused: [], trap: null };
    const own = group.map((result) => ratio(result, question));
    const rest = group.map((result) => { // aproveitamento no resto da prova, só com o que foi lido
      const others = items.filter((item) => item.question !== question && read(result, item.question));
      return others.length ? others.reduce((sum, item) => sum + ratio(result, item.question), 0) / others.length : 0;
    });
    const percent = Math.round((own.reduce((sum, value) => sum + value, 0) / own.length) * 100);
    const separation = correlation(own, rest);
    const verdict = separation !== null && separation <= -0.15 ? 'review' : percent >= 90 ? 'easy' : percent <= 10 ? 'hard'
      : separation === null || separation < 0.15 ? 'weak' : separation < 0.3 ? 'fair' : 'good';
    let unused = []; let trap = null;
    if (question.type === 'choice') {
      const picks = question.options.map((option) => group.filter((result) => result.answers?.[question.id] === option).length);
      unused = question.options.filter((option, i) => option !== question.correct && !picks[i]);
      const top = Math.max(...picks.filter((_, i) => question.options[i] !== question.correct));
      if (top > 0 && top > picks[question.options.indexOf(question.correct)]) trap = question.options[picks.findIndex((n, i) => n === top && question.options[i] !== question.correct)];
    }
    return { question, index, students: group.length, percent, separation: separation === null ? null : Math.round(separation * 100) / 100, verdict, unused, trap };
  });
  return { ready: true, students: sent.length, items: analyzed };
}
