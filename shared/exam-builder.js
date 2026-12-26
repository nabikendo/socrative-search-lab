// Monta uma prova a partir do Banco: o professor diz os assuntos e quantas questões quer de cada dificuldade,
// e o Atlas sorteia, repartindo por igual entre os assuntos escolhidos.
import { plainRich } from './rich-text.js';

export const DIFFICULTIES = ['easy', 'medium', 'hard'];
const OBJECTIVE = ['choice', 'multi', 'numeric'];
const normalized = (text) => plainRich(String(text ?? '')).toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ').trim();
export const questionKey = (question) => `${normalized(question.text)}|${(question.options ?? []).map(normalized).sort().join('|')}`;

function shuffled(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
const groupOf = (question, criteria) => (criteria.skills?.length ? question.skill : question.topic) || '';

// Questões do Banco que servem para os critérios (sem olhar a dificuldade).
export function candidates(bank, { topics = [], skills = [], kind = 'objective', avoid = new Set() } = {}) {
  const seen = new Set();
  return bank.filter((question) => {
    if (topics.length && !topics.includes(question.topic)) return false;
    if (skills.length && !skills.includes(question.skill)) return false;
    if (kind === 'choice' && question.type !== 'choice') return false;
    if (kind === 'objective' && !OBJECTIVE.includes(question.type)) return false;
    const key = questionKey(question);
    if (avoid.has(key) || seen.has(key)) return false; // já caiu em prova, ou está repetida no Banco
    seen.add(key);
    return true;
  });
}

// `counts`: { easy, medium, hard, any }. Devolve as questões na ordem dos assuntos, da mais fácil para a mais difícil, e o que faltou.
export function buildExam(bank, criteria, random = Math.random) {
  const pool = shuffled(candidates(bank, criteria), random);
  const used = new Map(); // assunto -> quantas já entraram
  const chosen = [];
  const missing = {};
  for (const level of [...DIFFICULTIES, 'any']) {
    const wanted = Math.max(0, Math.trunc(criteria.counts?.[level]) || 0);
    let taken = 0;
    while (taken < wanted) {
      let best = null;
      for (const question of pool) { // o assunto que tem menos questões até agora; no empate, a ordem do sorteio
        if (chosen.includes(question) || (level !== 'any' && question.difficulty !== level)) continue;
        if (!best || (used.get(groupOf(question, criteria)) || 0) < (used.get(groupOf(best, criteria)) || 0)) best = question;
      }
      if (!best) break;
      chosen.push(best);
      used.set(groupOf(best, criteria), (used.get(groupOf(best, criteria)) || 0) + 1);
      taken += 1;
    }
    if (taken < wanted) missing[level] = wanted - taken;
  }
  const rank = (question) => { const level = DIFFICULTIES.indexOf(question.difficulty); return level < 0 ? 1 : level; };
  const groups = [...new Set(bank.map((question) => groupOf(question, criteria)))];
  chosen.sort((a, b) => groups.indexOf(groupOf(a, criteria)) - groups.indexOf(groupOf(b, criteria)) || rank(a) - rank(b));
  return { questions: chosen, missing };
}

// Troca uma questão da lista por outra do mesmo assunto e da mesma dificuldade. Sem outra igual, afrouxa: mesmo assunto, depois qualquer uma.
export function swapQuestion(bank, criteria, list, index, random = Math.random, refused = new Set()) {
  const current = list[index];
  const free = shuffled(candidates(bank, criteria), random).filter((question) => !list.includes(question) && !refused.has(question.bankId));
  const same = (question) => groupOf(question, criteria) === groupOf(current, criteria);
  return free.find((question) => same(question) && question.difficulty === current.difficulty) ?? free.find(same) ?? free[0] ?? null;
}
