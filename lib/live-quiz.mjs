import crypto from 'node:crypto';
import { quizQuestions, publicName, quizSummary, SPEED_BONUS, HIT_POINTS, QUIZ_SECONDS } from '../shared/quiz.js';

// Quiz ao vivo: a pergunta aparece no telão e no celular, todos respondem juntos e o acerto aparece na hora.
// É uma atividade da aula, e não uma avaliação: fica só na memória e não entra em Resultados nem nas notas.
const GRACE_MS = 1200; // resposta que saiu do celular no último segundo ainda vale
const ONLINE_MS = 12_000;
const MAX_PLAYERS = 300;

export class QuizError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const fail = (status, code, message) => { throw new QuizError(status, code, message); };

export function createLiveQuiz({ now = Date.now } = {}) {
  let quiz = null;
  const need = () => quiz ?? fail(409, 'quiz_closed', 'Não há quiz ao vivo agora.');
  const online = (player) => now() - player.seen < ONLINE_MS;
  const answersNow = () => quiz.answers[quiz.index] ?? new Map();

  // Fecha a pergunta quando o tempo acaba ou quando todos os que estão conectados já responderam.
  function tick() {
    if (quiz?.phase !== 'question') return;
    const connected = [...quiz.players.values()].filter(online);
    const everyone = connected.length > 0 && connected.every((player) => answersNow().has(player.id));
    if (everyone || (quiz.endsAt && now() > quiz.endsAt + GRACE_MS)) reveal();
  }
  function reveal() {
    const question = quiz.questions[quiz.index];
    for (const [id, answer] of answersNow()) {
      const player = quiz.players.get(id);
      if (!player || question.options[answer.option] !== question.correct) continue;
      player.hits += 1;
      player.points += HIT_POINTS + (quiz.speedBonus && quiz.endsAt ? Math.round(SPEED_BONUS * Math.max(0, 1 - (answer.at - quiz.startedAt) / (quiz.endsAt - quiz.startedAt))) : 0);
      player.time += answer.at - quiz.startedAt;
    }
    quiz.phase = 'reveal';
    quiz.step += 1;
  }
  const ranking = () => [...quiz.players.values()].sort((a, b) => b.points - a.points || a.time - b.time || a.name.localeCompare(b.name, 'pt-BR'));
  const place = (player) => ranking().findIndex((entry) => entry.points === player.points) + 1; // empate divide a posição
  const counts = () => { const total = quiz.questions[quiz.index].options.map(() => 0); for (const { option } of answersNow().values()) total[option] += 1; return total; };

  return {
    active: () => !!quiz,
    examId: () => quiz?.examId ?? null,
    // A prova aberta não vira quiz: o telão mostraria o gabarito para quem ainda está fazendo.
    start({ exam, roster = [], seconds = 30, speedBonus = false }) {
      if (['open', 'paused', 'scheduled'].includes(exam.status)) fail(409, 'quiz_exam_open', 'Esta prova está aberta ou agendada para os alunos. O quiz mostra as respostas certas, então encerre a prova antes.');
      const { questions, skipped } = quizQuestions(exam.questions);
      if (!questions.length) fail(400, 'quiz_no_questions', 'O quiz usa questões de múltipla escolha com gabarito. Esta prova não tem nenhuma.');
      if (!QUIZ_SECONDS.includes(seconds)) fail(400, 'quiz_invalid_time', 'Escolha um dos tempos da lista.');
      quiz = {
        id: crypto.randomUUID(), code: String(crypto.randomInt(1000, 10000)), examId: exam.id, title: exam.title, questions, skipped, roster,
        seconds, speedBonus: !!speedBonus && seconds > 0, phase: 'lobby', index: -1, step: 0, startedAt: 0, endsAt: null, players: new Map(), answers: [],
      };
      return { code: quiz.code, questions: questions.length, skipped };
    },
    stop() { quiz = null; },
    remove(id) { need().players.delete(id); for (const answers of quiz.answers) answers?.delete(id); },
    // `step` é o passo que a tela mostrava: dois cliques seguidos (ou duas telas) não pulam uma pergunta.
    advance(step) {
      need(); tick();
      if (step !== quiz.step) return;
      if (quiz.phase === 'question') { reveal(); return; }
      if (quiz.phase === 'end') return;
      quiz.step += 1;
      if (quiz.index + 1 >= quiz.questions.length) { quiz.phase = 'end'; return; }
      quiz.index += 1;
      quiz.answers[quiz.index] = new Map();
      quiz.phase = 'question';
      quiz.startedAt = now();
      quiz.endsAt = quiz.seconds ? quiz.startedAt + quiz.seconds * 1000 : null;
    },
    join({ code, number, name, deviceId }) {
      need(); tick();
      if (String(code ?? '').trim() !== quiz.code) fail(403, 'invalid_code', 'Código incorreto.');
      const device = String(deviceId ?? '').slice(0, 80);
      let fullName; let key;
      if (quiz.roster.length) {
        key = String(number ?? '').trim();
        const student = quiz.roster.find((entry) => entry.number === key);
        if (!student) fail(404, 'student_not_found', 'Este número não está na lista da turma.');
        fullName = student.name;
      } else {
        fullName = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
        if (fullName.length < 2) fail(400, 'name_required', 'Escreva seu nome.');
        key = fullName.toLocaleLowerCase('pt-BR');
      }
      let player = [...quiz.players.values()].find((entry) => entry.key === key);
      if (player && (!device || player.device !== device)) fail(409, 'quiz_name_taken', quiz.roster.length ? 'Já entraram com este número em outro aparelho. Confira o número ou avise o professor.' : 'Já tem alguém com este nome. Escreva também o sobrenome.');
      if (!player) {
        if (quiz.players.size >= MAX_PLAYERS) fail(409, 'quiz_full', 'O quiz está cheio.');
        if (quiz.phase === 'end') fail(409, 'quiz_closed', 'Este quiz já terminou.');
        player = { id: crypto.randomUUID(), token: crypto.randomBytes(18).toString('base64url'), key, device, name: publicName(fullName), points: 0, hits: 0, time: 0, seen: 0 };
        quiz.players.set(player.id, player);
      }
      player.seen = now();
      return { quizId: quiz.id, token: player.token, name: player.name };
    },
    answer({ token, index, option }) {
      const player = this.player(token);
      tick();
      if (quiz.phase !== 'question' || index !== quiz.index) fail(409, 'quiz_time_over', 'O tempo desta pergunta acabou.');
      const question = quiz.questions[index];
      if (!Number.isInteger(option) || option < 0 || option >= question.options.length) fail(400, 'invalid_answer', 'Resposta inválida.');
      if (!answersNow().has(player.id)) answersNow().set(player.id, { option, at: now() }); // vale a primeira
      tick();
      return this.studentState({ token, have: index });
    },
    player(token) {
      need();
      const player = [...quiz.players.values()].find((entry) => entry.token === token) ?? fail(401, 'quiz_not_joined', 'Entre no quiz de novo.');
      player.seen = now();
      return player;
    },
    // Celular do aluno. O gabarito só vai depois que a pergunta fecha. `have`: pergunta que o celular já tem.
    studentState({ token, have = -1 }) {
      const player = this.player(token);
      tick();
      const question = quiz.questions[quiz.index];
      const asked = quiz.phase === 'question' || quiz.phase === 'reveal';
      const mine = asked ? answersNow().get(player.id) : null;
      return {
        phase: quiz.phase, step: quiz.step, title: quiz.title, name: player.name, index: quiz.index, total: quiz.questions.length,
        endsAt: quiz.phase === 'question' ? quiz.endsAt : null, serverNow: now(),
        question: asked && have !== quiz.index ? { text: question.text, options: question.options, image: question.image, imageAlt: question.imageAlt } : undefined,
        answered: mine ? mine.option : null,
        ...(quiz.phase === 'reveal' ? { correct: question.options.indexOf(question.correct), hit: !!mine && question.options[mine.option] === question.correct, explanation: question.explanation } : {}),
        ...(quiz.phase === 'reveal' || quiz.phase === 'end' ? { points: player.points, hits: player.hits, place: place(player), players: quiz.players.size } : {}),
      };
    },
    // Telão, aberto pelo professor. Durante a pergunta mostra quantos responderam, sem dizer o que marcaram.
    stageState({ have = -1 } = {}) {
      need(); tick();
      const question = quiz.questions[quiz.index];
      const players = [...quiz.players.values()];
      const asked = quiz.phase === 'question' || quiz.phase === 'reveal';
      return {
        phase: quiz.phase, step: quiz.step, title: quiz.title, code: quiz.code, examId: quiz.examId, index: quiz.index, total: quiz.questions.length, skipped: quiz.skipped,
        byNumber: quiz.roster.length > 0, endsAt: quiz.phase === 'question' ? quiz.endsAt : null, serverNow: now(),
        players: players.length, online: players.filter(online).length,
        names: quiz.phase === 'lobby' ? players.map(({ id, name }) => ({ id, name })) : undefined,
        question: asked && have !== quiz.index ? { text: question.text, options: question.options, image: question.image, imageAlt: question.imageAlt } : undefined,
        answered: asked ? answersNow().size : 0,
        ...(quiz.phase === 'reveal' ? { correct: question.options.indexOf(question.correct), counts: counts(), explanation: question.explanation } : {}),
        ...(quiz.phase === 'reveal' || quiz.phase === 'end' ? { top: ranking().filter((entry) => entry.points > 0).slice(0, 5).map((entry) => ({ name: entry.name, points: entry.points, hits: entry.hits, place: place(entry) })) } : {}),
        ...(quiz.phase === 'end' ? { summary: quizSummary(quiz.questions, quiz.answers.map((answers) => [...answers.values()].map((entry) => entry.option))) } : {}),
      };
    },
  };
}

export function registerQuizRoutes({ route, readJson, HttpError, limit, quiz, needExam, rosterFor }) {
  const guard = async (action) => {
    try { return await action(); }
    catch (error) { if (error instanceof QuizError) throw new HttpError(error.status, error.code, error.message); throw error; }
  };
  route('POST', '/api/exams/:id/quiz', { admin: true }, ({ req, params }) => guard(async () => {
    const exam = needExam(params.id);
    const input = await readJson(req);
    if (quiz.active() && !input.replace) throw new HttpError(409, 'quiz_running', 'Já existe um quiz ao vivo em andamento.');
    return quiz.start({ exam, roster: rosterFor(exam), seconds: Number(input.seconds ?? 30), speedBonus: !!input.speedBonus });
  }));
  route('GET', '/api/quiz/stage', { admin: true }, ({ url }) => guard(() => quiz.stageState({ have: Number(url.searchParams.get('have') ?? -1) })));
  route('POST', '/api/quiz/advance', { admin: true }, ({ req }) => guard(async () => { quiz.advance(Number((await readJson(req)).step)); return quiz.stageState(); }));
  route('POST', '/api/quiz/stop', { admin: true }, () => { quiz.stop(); return { ok: true }; });
  route('DELETE', '/api/quiz/players/:id', { admin: true }, ({ params }) => guard(() => { quiz.remove(params.id); return { ok: true }; }));

  route('GET', '/api/quiz', () => ({ active: quiz.active(), byNumber: quiz.active() ? quiz.stageState().byNumber : null }));
  // A turma inteira pode sair por um endereço só: o limite por endereço é folgado, e o do código errado é curto.
  route('POST', '/api/quiz/join', ({ req }) => guard(async () => {
    limit(req, 'quiz-join', 240);
    const input = await readJson(req);
    limit(req, `quiz-join-${String(input.deviceId ?? '').slice(0, 40)}`, 15);
    return quiz.join(input);
  }));
  route('POST', '/api/quiz/state', ({ req }) => guard(async () => { const input = await readJson(req); return quiz.studentState({ token: String(input.token ?? ''), have: Number(input.have ?? -1) }); }));
  route('POST', '/api/quiz/answer', ({ req }) => guard(async () => { const input = await readJson(req); return quiz.answer({ token: String(input.token ?? ''), index: Number(input.index), option: Number(input.option) }); }));
}
