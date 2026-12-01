import fs from 'node:fs';
import { ENEM_AREAS } from '../shared/enem-import.js';

// Rotas do ENEM: consulta de anos, cadernos, gabaritos e questões oficiais, conferência de respostas,
// temas de redação e cópia de uma questão oficial para o Banco de questões do professor.
// As figuras das questões são públicas (dados oficiais do INEP), pois a tela do aluno também as exibe.
export function registerEnemRoutes({ route, readJson, HttpError, enem, store }) {
  const needExam = (id) => enem.exam(id) ?? (() => { throw new HttpError(404, 'enem_exam_not_found', 'Caderno do ENEM não encontrado.'); })();
  const areaParam = (url) => {
    const area = url.searchParams.get('area') || null;
    if (area && !ENEM_AREAS[area]) throw new HttpError(400, 'invalid_area', 'Área do ENEM inválida.');
    return area;
  };

  route('GET', '/api/enem/years', { admin: true }, () => ({ years: enem.years() }));
  route('GET', '/api/enem/exams', { admin: true }, ({ url }) => ({ exams: enem.exams({ year: url.searchParams.get('year') || undefined }) }));
  route('GET', '/api/enem/exams/:id', { admin: true }, ({ params, url }) => {
    const exam = needExam(params.id);
    return { exam, answerKey: enem.answerKey(exam.id, { area: areaParam(url) }) };
  });
  route('GET', '/api/enem/exams/:id/questions', { admin: true }, ({ params, url }) => {
    const exam = needExam(params.id);
    return { exam, questions: enem.questions(exam.id, { area: areaParam(url), search: url.searchParams.get('q') || undefined }) };
  });
  route('POST', '/api/enem/exams/:id/check', { admin: true }, async ({ params, req }) => {
    const exam = needExam(params.id);
    const input = await readJson(req);
    const responses = input.responses && typeof input.responses === 'object' ? input.responses : {};
    for (const value of Object.values(responses)) {
      if (value && !/^[A-Ea-e]$/.test(String(value).trim())) throw new HttpError(400, 'invalid_answer', 'Use apenas as letras A a E.');
    }
    const language = input.language === 'espanhol' ? 'espanhol' : 'ingles';
    return { result: enem.check(exam.id, responses, { language, area: input.area && ENEM_AREAS[input.area] ? input.area : undefined }) };
  });
  route('GET', '/api/enem/essays', { admin: true }, () => ({ essays: enem.essays() }));

  // Copia uma questão oficial para o Banco: texto, alternativas e gabarito, com a referência ao ENEM.
  route('POST', '/api/enem/exams/:id/questions/:number/bank', { admin: true }, async ({ params, req }) => {
    const exam = needExam(params.id);
    const input = await readJson(req);
    const question = enem.question(exam.id, Number(params.number), input.language || null);
    if (!question) throw new HttpError(404, 'enem_question_not_found', 'Questão do ENEM não encontrada.');
    try { return { question: store.saveBankQuestion(toBankQuestion(exam, question)) }; }
    catch (error) { throw new HttpError(400, error.code || 'invalid_question', error.message); }
  });

  route('GET', '/api/enem/figuras/:exam/:file', ({ params, res }) => {
    const file = enem.figurePath(`${params.exam}/${params.file}`);
    if (!file || !/\.webp$/.test(file)) throw new HttpError(404, 'not_found');
    res.writeHead(200, { 'content-type': 'image/webp', 'content-length': fs.statSync(file).size, 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' });
    fs.createReadStream(file).pipe(res);
    return null;
  });
}

const AREA_SHORT = { LC: 'Linguagens', CH: 'Ciências Humanas', CN: 'Ciências da Natureza', MT: 'Matemática' };

// Formato do Banco: o enunciado em texto (figuras indicadas), alternativas e o gabarito oficial.
// Alternativas que são imagens viram "Alternativa A", "Alternativa B"…; a referência `enem` permite
// mostrar as figuras originais na prova do aluno.
export function toBankQuestion(exam, q) {
  const statement = q.blocks.map((b) => (b.type === 'figure' ? `[Figura${b.alt ? `: ${b.alt.slice(0, 160)}` : ''}]` : b.text)).join('\n\n');
  const options = q.alternatives.map((a) => (a.figure || !a.text ? `Alternativa ${a.letter}` : a.text));
  const unique = new Set(options).size === options.length ? options : q.alternatives.map((a, i) => `${a.letter}) ${options[i]}`);
  const correct = q.annulled ? undefined : unique[q.alternatives.findIndex((a) => a.letter === q.answer)];
  return {
    type: 'choice', text: statement, options: unique, ...(correct ? { correct } : {}), weight: 1,
    topic: `ENEM ${exam.year} · ${AREA_SHORT[q.area]}`,
    enem: { exam: exam.id, number: q.number, ...(q.language ? { language: q.language } : {}) },
  };
}
