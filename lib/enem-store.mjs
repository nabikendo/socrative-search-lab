// Repositório dos dados oficiais do ENEM (INEP): provas, gabaritos, questões e temas de redação.
//
// Fica num banco próprio (enem.sqlite), separado das turmas e provas do professor: são dados de referência,
// iguais para todos, que não entram nas cópias de segurança. O banco é criado e preenchido a partir de
// lib/enem-data na primeira vez que o Atlas abre, e de novo sempre que esses arquivos mudarem (nova versão).
//
// Os arquivos de lib/enem-data são gerados pelos scripts de scripts/enem a partir dos PDFs oficiais do INEP
// (https://download.inep.gov.br/enem/provas_e_gabaritos/). O Atlas traz os gabaritos de 2020 a 2025 e as
// questões completas de 2023 (caderno azul); os demais cadernos podem ser gerados com os mesmos scripts.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ENEM_AREAS, areaOf } from '../shared/enem-import.js';

export const ENEM_DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'enem-data');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS enem_exams (
  id TEXT PRIMARY KEY, year INTEGER NOT NULL, day INTEGER NOT NULL CHECK (day IN (1, 2)), booklet INTEGER NOT NULL,
  color TEXT NOT NULL, source TEXT NOT NULL, has_questions INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS enem_exams_year ON enem_exams(year, day, booklet);
CREATE TABLE IF NOT EXISTS enem_answers (
  exam_id TEXT NOT NULL REFERENCES enem_exams(id) ON DELETE CASCADE, number INTEGER NOT NULL, language TEXT NOT NULL DEFAULT '',
  area TEXT NOT NULL, answer TEXT, annulled INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (exam_id, number, language));
CREATE INDEX IF NOT EXISTS enem_answers_area ON enem_answers(exam_id, area);
CREATE TABLE IF NOT EXISTS enem_questions (
  exam_id TEXT NOT NULL REFERENCES enem_exams(id) ON DELETE CASCADE, number INTEGER NOT NULL, language TEXT NOT NULL DEFAULT '',
  area TEXT NOT NULL, page INTEGER, blocks TEXT NOT NULL, alternatives TEXT NOT NULL, search TEXT NOT NULL,
  PRIMARY KEY (exam_id, number, language));
CREATE INDEX IF NOT EXISTS enem_questions_area ON enem_questions(area, exam_id);
CREATE TABLE IF NOT EXISTS enem_essays (
  year INTEGER PRIMARY KEY, theme TEXT NOT NULL, page INTEGER, source TEXT NOT NULL);
`;

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const plain = (text) => String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Impressão digital dos arquivos de dados: se mudar (Atlas atualizado), o banco é refeito.
function fingerprint(dataDir) {
  const hash = crypto.createHash('sha256');
  const walk = (dir) => {
    for (const name of fs.readdirSync(dir).sort()) {
      const full = path.join(dir, name);
      if (fs.statSync(full).isDirectory()) { if (name !== 'figuras') walk(full); } else if (name.endsWith('.json')) hash.update(name).update(fs.readFileSync(full));
    }
  };
  walk(dataDir);
  return hash.digest('hex').slice(0, 16);
}

// Expande o formato compacto de lib/enem-data/gabaritos.json em linhas (número, idioma, letra).
export function expandAnswerKey(key) {
  const rows = [];
  const push = (number, language, letter) => rows.push({ number, language, area: areaOf(key.day, number), answer: letter === '*' ? null : letter, annulled: letter === '*' });
  if (key.day === 1) {
    [...key.ingles].forEach((letter, i) => push(i + 1, 'ingles', letter));
    [...key.espanhol].forEach((letter, i) => push(i + 1, 'espanhol', letter));
  }
  [...key.answers].forEach((letter, i) => push(key.from + i, '', letter));
  const expected = key.day === 1 ? 95 : 90;
  if (rows.length !== expected || rows.some((r) => !r.annulled && !/^[A-E]$/.test(r.answer))) throw new Error(`Gabarito ${key.id} inválido.`);
  return rows;
}

function seed(db, dataDir) {
  const keys = readJson(path.join(dataDir, 'gabaritos.json')).gabaritos;
  const essays = readJson(path.join(dataDir, 'redacao.json')).temas;
  const provaDir = path.join(dataDir, 'provas');
  const provas = fs.existsSync(provaDir) ? fs.readdirSync(provaDir).filter((f) => f.endsWith('.json')).sort().map((f) => readJson(path.join(provaDir, f))) : [];
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec('DELETE FROM enem_questions; DELETE FROM enem_answers; DELETE FROM enem_exams; DELETE FROM enem_essays;');
    const exam = db.prepare('INSERT INTO enem_exams(id,year,day,booklet,color,source,has_questions) VALUES(?,?,?,?,?,?,?)');
    const answer = db.prepare('INSERT INTO enem_answers(exam_id,number,language,area,answer,annulled) VALUES(?,?,?,?,?,?)');
    const question = db.prepare('INSERT INTO enem_questions(exam_id,number,language,area,page,blocks,alternatives,search) VALUES(?,?,?,?,?,?,?,?)');
    const withQuestions = new Set(provas.map((p) => p.id));
    for (const key of keys) {
      exam.run(key.id, key.year, key.day, key.booklet, key.color, key.source, withQuestions.has(key.id) ? 1 : 0);
      for (const row of expandAnswerKey(key)) answer.run(key.id, row.number, row.language, row.area, row.answer, row.annulled ? 1 : 0);
    }
    for (const prova of provas) {
      if (!keys.some((k) => k.id === prova.id)) throw new Error(`A prova ${prova.id} não tem gabarito em gabaritos.json.`);
      for (const q of prova.questions) {
        const search = plain([...q.blocks.map((b) => b.text || b.alt || ''), ...q.alternatives.map((a) => a.text)].join(' '));
        question.run(prova.id, q.number, q.language || '', q.area, q.page ?? null, JSON.stringify(q.blocks), JSON.stringify(q.alternatives), search);
      }
    }
    const essay = db.prepare('INSERT INTO enem_essays(year,theme,page,source) VALUES(?,?,?,?)');
    for (const e of essays) essay.run(e.year, e.theme, e.page ?? null, e.source);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

const examOf = (r) => r && { id: r.id, year: r.year, day: r.day, booklet: r.booklet, color: r.color, source: r.source, hasQuestions: !!r.has_questions };
const answerOf = (r) => ({ number: r.number, language: r.language || null, area: r.area, answer: r.answer, annulled: !!r.annulled });
const questionOf = (r) => r && {
  examId: r.exam_id, number: r.number, language: r.language || null, area: r.area, page: r.page,
  blocks: JSON.parse(r.blocks), alternatives: JSON.parse(r.alternatives), answer: r.answer ?? null, annulled: !!r.annulled,
};

export function openEnemStore({ dataDir, enemDataDir = ENEM_DATA_DIR } = {}) {
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'enem.sqlite'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  const version = fingerprint(enemDataDir);
  if (db.prepare("SELECT value FROM meta WHERE key='data_version'").get()?.value !== version) {
    seed(db, enemDataDir);
    db.prepare("INSERT INTO meta(key,value) VALUES('data_version',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(version);
  }
  const q = (sql) => db.prepare(sql);
  const area = (value) => {
    if (value == null || value === '') return null;
    if (!ENEM_AREAS[value]) throw new Error('Área do ENEM inválida.');
    return value;
  };

  const answerKey = (examId, { area: wanted } = {}) => {
    const a = area(wanted);
    const rows = a ? q('SELECT * FROM enem_answers WHERE exam_id=? AND area=? ORDER BY number, language DESC').all(examId, a)
      : q('SELECT * FROM enem_answers WHERE exam_id=? ORDER BY number, language DESC').all(examId);
    return rows.map(answerOf);
  };

  return {
    dataVersion: version,
    figurePath(src) {
      const file = path.normalize(path.join(enemDataDir, 'figuras', String(src)));
      return file.startsWith(path.join(enemDataDir, 'figuras') + path.sep) && fs.existsSync(file) ? file : null;
    },
    years: () => q(`SELECT year, COUNT(*) AS booklets, MAX(has_questions) AS has_questions FROM enem_exams GROUP BY year ORDER BY year DESC`).all()
      .map((r) => ({ year: r.year, booklets: r.booklets, hasQuestions: !!r.has_questions, essay: q('SELECT theme FROM enem_essays WHERE year=?').get(r.year)?.theme || null })),
    exams: ({ year } = {}) => (year ? q('SELECT * FROM enem_exams WHERE year=? ORDER BY day, booklet').all(Number(year)) : q('SELECT * FROM enem_exams ORDER BY year DESC, day, booklet').all()).map(examOf),
    exam: (id) => examOf(q('SELECT * FROM enem_exams WHERE id=?').get(String(id))),
    answerKey,
    questions(examId, { area: wanted, search } = {}) {
      const a = area(wanted);
      const term = search ? `%${plain(search)}%` : null;
      const rows = q(`SELECT q.*, k.answer, k.annulled FROM enem_questions q
        LEFT JOIN enem_answers k ON k.exam_id=q.exam_id AND k.number=q.number AND k.language=q.language
        WHERE q.exam_id=? AND (? IS NULL OR q.area=?) AND (? IS NULL OR q.search LIKE ?) ORDER BY q.number, q.language DESC`)
        .all(examId, a, a, term, term);
      return rows.map(questionOf);
    },
    question(examId, number, language = null) {
      return questionOf(q(`SELECT q.*, k.answer, k.annulled FROM enem_questions q
        LEFT JOIN enem_answers k ON k.exam_id=q.exam_id AND k.number=q.number AND k.language=q.language
        WHERE q.exam_id=? AND q.number=? AND q.language=?`).get(examId, Number(number), language || ''));
    },
    essays: () => q('SELECT * FROM enem_essays ORDER BY year DESC').all().map((r) => ({ year: r.year, theme: r.theme, page: r.page, source: r.source })),
    // Confere respostas de um caderno: { "1": "B", "46": "C", ... } (nas questões 1–5, informe o idioma).
    // Anuladas contam como acerto para todos, como no ENEM; em branco não contam.
    check(examId, responses = {}, { language = 'ingles', area: wanted } = {}) {
      const key = answerKey(examId, { area: wanted }).filter((row) => !row.language || row.language === language);
      if (!key.length) throw new Error('Caderno do ENEM não encontrado.');
      const result = { total: key.length, correct: 0, wrong: 0, blank: 0, annulled: 0, byArea: {}, items: [] };
      for (const row of key) {
        const given = String(responses[row.number] ?? '').trim().toUpperCase() || null;
        const status = row.annulled ? 'annulled' : !given ? 'blank' : given === row.answer ? 'correct' : 'wrong';
        result[status === 'annulled' ? 'annulled' : status]++;
        const areaStats = (result.byArea[row.area] ||= { total: 0, correct: 0 });
        areaStats.total++;
        if (status === 'correct' || status === 'annulled') areaStats.correct++;
        result.items.push({ number: row.number, area: row.area, given, answer: row.answer, status });
      }
      result.percent = Math.round(((result.correct + result.annulled) / result.total) * 1000) / 10;
      return result;
    },
    close: () => db.close(),
  };
}
