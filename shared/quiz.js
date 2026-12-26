// Regras do quiz ao vivo que não dependem do servidor nem da tela.
export const QUIZ_SECONDS = [15, 20, 30, 45, 60, 90, 0]; // 0: sem tempo, o professor fecha a pergunta
export const HIT_POINTS = 1000;
export const SPEED_BONUS = 500;

// Só múltipla escolha com gabarito: é o que dá para responder com um toque e conferir na hora.
export function quizQuestions(questions) {
  const fit = questions.filter((question) => question.type === 'choice' && question.options.length >= 2 && question.options.includes(question.correct));
  return {
    questions: fit.map(({ id, text, options, correct, explanation, image, imageAlt }) => ({ id, text, options: [...options], correct, explanation: explanation || '', image, imageAlt })),
    skipped: questions.length - fit.length,
  };
}

// No telão aparece o primeiro nome e a inicial do último: "Maria Eduarda dos Santos" vira "Maria S."
export function publicName(name) {
  const parts = String(name).trim().split(/\s+/);
  const first = parts[0].slice(0, 20);
  return parts.length > 1 ? `${first} ${parts.at(-1)[0].toLocaleUpperCase('pt-BR')}.` : first;
}

// Acertos por pergunta (`answers`: posição da alternativa marcada por cada aluno), para retomar depois o que a turma errou. Perguntas que ninguém respondeu ficam sem porcentagem.
export function quizSummary(questions, answers) {
  return questions.map((question, index) => {
    const given = answers[index] ?? [];
    const hits = given.filter((option) => question.options[option] === question.correct).length;
    return { index, text: question.text, answered: given.length, hits, percent: given.length ? Math.round((hits / given.length) * 100) : null };
  });
}
