// Pacotes de questões prontas que vêm com o Atlas. O professor escolhe os temas e o Atlas copia as questões
// para o Banco dele; dali em diante são questões comuns: dá para editar, excluir e usar em provas.
import quimica1 from './question-packs/quimica-1serie.mjs';
import quimica2 from './question-packs/quimica-2serie.mjs';
import quimica3 from './question-packs/quimica-3serie.mjs';

export const QUESTION_PACKS = [quimica1, quimica2, quimica3];

export function registerQuestionPackRoutes({ route, readJson, HttpError, store }) {
  const summary = (pack, saved = new Set(store.listBankQuestions().map((question) => question.id))) => {
    const topics = new Map();
    for (const question of pack.questions) {
      const topic = topics.get(question.topic) ?? { name: question.topic, count: 0, inBank: 0 };
      topic.count += 1;
      if (saved.has(question.id)) topic.inBank += 1;
      topics.set(question.topic, topic);
    }
    return { id: pack.id, title: pack.title, description: pack.description, topics: [...topics.values()] };
  };

  route('GET', '/api/question-packs', { admin: true }, () => ({ packs: QUESTION_PACKS.map((pack) => summary(pack)) }));

  // Copia para o Banco as questões dos temas escolhidos que ainda não estão lá. Repetir não duplica
  // nem desfaz o que o professor editou.
  route('POST', '/api/question-packs/:id', { admin: true }, async ({ params, req }) => {
    const pack = QUESTION_PACKS.find((entry) => entry.id === params.id);
    if (!pack) throw new HttpError(404, 'question_pack_not_found', 'Pacote de questões não encontrado.');
    const { topics } = await readJson(req);
    const chosen = pack.questions.filter((question) => Array.isArray(topics) && topics.includes(question.topic));
    if (!chosen.length) throw new HttpError(400, 'topics_required', 'Escolha ao menos um tema.');
    const saved = new Set(store.listBankQuestions().map((question) => question.id));
    const added = store.saveBankQuestions(chosen.filter((question) => !saved.has(question.id)));
    return { added: added.length, skipped: chosen.length - added.length, pack: summary(pack) };
  });
}
