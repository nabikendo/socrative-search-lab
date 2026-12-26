import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.mjs';

let app, base, dir, admin;
const choice = { type: 'choice', text: '2+2?', options: ['3', '4'], correct: '4', weight: 1 };
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-desfazer-'));
  app = createApp({ dataDir: dir, pin: '123456', securePort: 0 });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${app.server.address().port}`;
  admin = (await call('/api/auth/login', 'POST', { pin: '123456' })).cookie;
});
after(async () => { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); });

async function call(url, method = 'GET', body, cookie = admin) {
  const res = await fetch(base + url, { method, headers: { connection: 'close', ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, cookie: res.headers.get('set-cookie')?.split(';')[0], data: await res.json() };
}
const makeExam = async (title, extra = {}) => (await call('/api/exams', 'POST', { title, questions: [choice], ...extra })).data.exam;
// Tudo o que o banco guarda de uma prova, para comparar antes e depois.
const everything = (id) => { const { rows, files } = app.store.captureExam(id); return JSON.parse(JSON.stringify({ rows, files: files.map(([name, bytes]) => [name, bytes.toString('hex')]) })); };

test('desfazer devolve o rascunho inteiro, com turma e documento', async () => {
  const group = app.store.saveClass('9º A', [{ number: '1', name: 'Ana' }]);
  const exam = await makeExam('Rascunho', { classId: group.id ?? app.store.listClasses()[0].id, durationMinutes: 50 });
  const upload = await fetch(`${base}/api/exams/${exam.id}/document?name=prova.pdf`, { method: 'POST', headers: { cookie: admin, connection: 'close' }, body: Buffer.from('%PDF-1.4\n%%EOF\n') });
  assert.equal(upload.status, 200);
  const before = everything(exam.id);
  assert.equal(before.files.length, 1);

  const gone = await call(`/api/exams/${exam.id}`, 'DELETE');
  assert.equal(gone.status, 200);
  assert.equal((await call(`/api/exams/${exam.id}`)).status, 404);
  assert.ok(!fs.existsSync(path.join(app.store.documentDir, before.files[0][0])), 'o anexo sai do disco ao excluir');

  const back = await call('/api/undo', 'POST', { token: gone.data.undo });
  assert.deepEqual([back.status, back.data.kind, back.data.id], [200, 'exam', exam.id]);
  assert.deepEqual(everything(exam.id), before);
});

test('desfazer devolve respostas, notas, anulações e histórico da prova aplicada', async () => {
  const exam = await makeExam('Aplicada');
  app.store.openExam(exam.id);
  const question = app.store.getExam(exam.id).questions[0].id;
  for (const [number, name] of [['1', 'Ana'], ['2', 'Bruno']]) {
    const session = app.store.createSession(exam.id, number, { name, className: '' });
    app.store.saveAnswer(session.id, question, '4');
    app.store.setGrade(session.id, question, 0.5);
  }
  app.store.closeExam(exam.id);
  app.store.addAudit('exam_closed', exam.id, 'Prova encerrada pelo professor.');
  app.store.annulQuestion(app.store.getExam(exam.id), question, 'credit', 'Enunciado com erro');
  const before = everything(exam.id);
  assert.equal(before.rows.answers.length, 2);

  const gone = await call(`/api/exams/${exam.id}?confirm=1`, 'DELETE');
  assert.equal(gone.data.removed.sessions, 2);
  assert.equal((await call('/api/undo', 'POST', { token: gone.data.undo })).status, 200);
  const now = everything(exam.id);
  // O histórico ganha a exclusão e a volta; o resto é idêntico.
  assert.deepEqual(now.rows.audit_log.map((row) => row.event), [...before.rows.audit_log.map((row) => row.event), 'exam_deleted', 'exam_restored']);
  assert.deepEqual({ ...now.rows, audit_log: [] }, { ...before.rows, audit_log: [] });
});

test('desfazer devolve a questão do banco com o mesmo código', async () => {
  const { question } = (await call('/api/question-bank', 'POST', { ...choice, topic: 'Contas' })).data;
  const gone = await call(`/api/question-bank/${question.bankId}`, 'DELETE');
  const bank = async () => (await call('/api/question-bank')).data.questions.find((item) => item.bankId === question.bankId);
  assert.equal(await bank(), undefined);
  assert.equal((await call('/api/undo', 'POST', { token: gone.data.undo })).data.kind, 'question');
  assert.deepEqual(await bank(), question);
});

test('só a última exclusão volta, uma vez, no prazo e com o professor conectado', async () => {
  const [one, two] = [await makeExam('Um'), await makeExam('Dois')];
  const first = (await call(`/api/exams/${one.id}`, 'DELETE')).data.undo;
  const second = (await call(`/api/exams/${two.id}`, 'DELETE')).data.undo;
  assert.equal((await call('/api/undo', 'POST', { token: first })).status, 410);
  assert.equal((await call('/api/undo', 'POST', { token: second }, '')).status, 401);
  assert.equal((await call('/api/undo', 'POST', { token: second })).status, 200);
  assert.equal((await call('/api/undo', 'POST', { token: second })).status, 410);

  const saved = app.store.captureExam(two.id);
  app.store.deleteExam(two.id);
  const token = app.store.offerUndo(saved, 5);
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(app.store.undoDelete(token), null, 'passado o prazo, nada fica na memória');
});

test('excluir a turma no meio do caminho não impede a prova de voltar', async () => {
  app.store.saveClass('Some', [{ number: '1', name: 'Ana' }]);
  const { id } = app.store.listClasses().find((item) => item.name === 'Some');
  const exam = await makeExam('Sem turma', { classId: id });
  const { undo } = (await call(`/api/exams/${exam.id}`, 'DELETE')).data;
  assert.equal((await call(`/api/classes/${id}`, 'DELETE')).status, 200);
  assert.equal((await call('/api/undo', 'POST', { token: undo })).status, 200);
  assert.equal(app.store.getExam(exam.id).classId, null);
});

test('restaurar um backup ou anonimizar apaga a exclusão pendente', async () => {
  const backup = app.store.exportBackup();
  for (const step of [() => app.store.restoreBackup(backup), () => app.store.anonymizeBefore('2000-01-01')]) {
    const exam = await makeExam('Antiga');
    const { undo } = (await call(`/api/exams/${exam.id}`, 'DELETE')).data;
    step();
    assert.equal(app.store.undoDelete(undo), null);
  }
});
