// Importar várias turmas de um arquivo só (a lista que o SGE Diário exporta, por exemplo).
// Primeiro mostra o que vai mudar; só grava depois da confirmação, com uma cópia de segurança antes.
import { findClass, parseRosterRows } from '../shared/roster.js';

const MAX_CLASSES = 100;

export function planClasses(store, input) {
  if (!Array.isArray(input) || !input.length) throw new Error('Nenhuma turma no arquivo.');
  if (input.length > MAX_CLASSES) throw new Error(`O arquivo tem mais de ${MAX_CLASSES} turmas.`);
  const saved = store.listClasses({ includeArchived: true });
  const used = new Set();
  return input.map((item) => {
    const name = String(item?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
    const rows = parseRosterRows((Array.isArray(item?.roster) ? item.roster : []).map((r) => [r?.number, r?.name]));
    if (!name) throw new Error('Há alunos sem turma no arquivo.');
    if (!rows.length) throw new Error(`A turma ${name} está sem alunos.`);
    const existing = findClass(saved, name);
    if (existing && used.has(existing.id)) throw new Error(`Duas turmas do arquivo correspondem à turma ${existing.name}. Importe uma de cada vez.`);
    if (existing) used.add(existing.id);
    const before = existing ? store.classRoster(existing.id) : [];
    const was = new Map(before.map((r) => [String(r.number), r.name]));
    const now = new Map(rows.map((r) => [r.number, r.name]));
    const pick = (from, keep) => [...from].filter(keep).map(([number, studentName]) => ({ number, name: studentName }));
    const added = pick(now, ([number]) => !was.has(number));
    const removed = pick(was, ([number]) => !now.has(number));
    const renamed = pick(now, ([number, studentName]) => was.has(number) && was.get(number) !== studentName).map((r) => ({ ...r, from: was.get(r.number) }));
    const status = !existing ? 'created' : added.length || removed.length || renamed.length ? 'updated' : 'unchanged';
    return { name: existing?.name || name, classId: existing?.id || null, archived: !!existing?.archived, status, students: rows.length, added, removed, renamed, rows };
  });
}

export function importClasses(store, input, safetyBackup) {
  const plan = planClasses(store, input);
  const changes = plan.filter((item) => item.status !== 'unchanged');
  const backup = changes.length && safetyBackup ? safetyBackup() : null;
  for (const item of changes) {
    item.classId = store.saveClass(item.name, item.rows, item.classId).id;
    store.addAudit?.('class_file_import', item.classId, `${item.name}: ${item.students} estudantes importados de um arquivo`);
  }
  return { classes: plan.map(publicItem), backup: backup?.name || null };
}

export const publicItem = ({ rows: _rows, ...item }) => item;
