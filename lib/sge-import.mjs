// Importação de TODAS as turmas do SGE (SEDUC-TO) de uma vez.
//
// O professor só entra no SGE (usuário e senha no próprio site). Assim que o login termina, o Atlas percorre o
// seletor de turmas do SGE, abre "Estudantes" de cada turma, lê a lista e salva: a turma com o mesmo nome é
// atualizada; as outras são criadas. Antes da primeira gravação o Atlas guarda uma cópia de segurança. No fim a
// janela do SGE fecha e o login é apagado. Nada é enviado ao SGE: só leitura.
import { rosterFromPage } from '../shared/sge-roster.js';

const plain = (text) => String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
// "33.03 - ENSINO MÉDIO - MATUTINO" → "33.03"; usado só para achar uma turma já salva com o nome curto.
const shortName = (name) => String(name ?? '').split(/\s+[-–/|]\s+/)[0].trim();

export function matchClass(classes, sgeName) {
  const full = plain(sgeName);
  const short = plain(shortName(sgeName));
  return classes.find((c) => plain(c.name) === full) || (short && short !== full ? classes.find((c) => plain(c.name) === short) : null) || null;
}

export function createSgeImporter({ sge, store, safetyBackup, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), loginTimeoutMs = 15 * 60_000 }) {
  let job = null;
  let ticket = 0;

  const snapshot = () => job && { ...job, results: job.results.map((r) => ({ ...r })) };

  async function waitForLogin(id) {
    const end = Date.now() + loginTimeoutMs;
    while (Date.now() < end) {
      if (id !== ticket) return null;
      if (!sge.isOpen()) throw Object.assign(new Error('A janela do SGE foi fechada antes do login. Clique em “Importar do SGE” para tentar de novo.'), { code: 'sge_closed' });
      const classes = await sge.listClasses().catch(() => null);
      if (classes?.length) return classes;
      await sleep(1500);
    }
    throw Object.assign(new Error('O login no SGE não terminou a tempo. Tente de novo.'), { code: 'sge_login_timeout' });
  }

  async function run(id) {
    try {
      sge.open();
      const found = await waitForLogin(id);
      if (!found) return;
      // a mesma turma pode aparecer mais de uma vez no seletor (componentes diferentes): uma leitura por nome
      const seen = new Set();
      const classes = found.filter((c) => { const key = plain(c.name); if (!key || seen.has(key)) return false; seen.add(key); return true; });
      Object.assign(job, { phase: 'reading', total: classes.length, done: 0 });
      let backup = null;
      for (const item of classes) {
        if (id !== ticket || job.phase === 'cancelled') return;
        job.current = item.name;
        try {
          const page = await sge.readClass(item.value);
          const parsed = rosterFromPage(page);
          if (!parsed.rows.length) throw new Error('A lista de estudantes veio vazia.');
          const existing = matchClass(store.listClasses({ includeArchived: true }), item.name);
          const before = existing ? store.classRoster(existing.id) : [];
          const same = existing && before.length === parsed.rows.length
            && parsed.rows.every((r, i) => before[i] && String(before[i].number) === String(r.number) && before[i].name === r.name);
          const notes = [];
          if (parsed.partial) notes.push(`o SGE mostrou ${parsed.partial.shown} de ${parsed.partial.total}`);
          if (parsed.numbered) notes.push('sem número de chamada no SGE: números pela ordem da lista');
          if (parsed.skipped) notes.push(`${parsed.skipped} transferido(s) ou remanejado(s) fora da lista`);
          if (same) { job.results.push({ name: existing.name, status: 'unchanged', students: before.length, notes }); continue; }
          if (!backup && safetyBackup) backup = safetyBackup();
          const saved = store.saveClass(existing?.name || shortName(item.name) || item.name, parsed.rows, existing?.id || null);
          const was = new Set(before.map((r) => String(r.number)));
          const now = new Set(parsed.rows.map((r) => String(r.number)));
          job.results.push({
            name: saved.name, classId: saved.id, status: existing ? 'updated' : 'created', students: saved.students, notes,
            added: [...now].filter((n) => !was.has(n)).length, removed: [...was].filter((n) => !now.has(n)).length,
          });
          store.addAudit?.('sge_import', saved.id, `${saved.name}: ${saved.students} estudantes lidos do SGE`);
        } catch (error) {
          const empty = error.code === 'sge_roster_not_found' && /tabela \d+: [01] linha/.test(error.diagnostic || '');
          job.results.push({ name: shortName(item.name) || item.name, status: 'error', message: empty ? 'O SGE não mostrou estudantes nesta turma.' : error.code === 'sge_roster_not_found' ? 'A página Estudantes desta turma não tinha a lista no formato esperado.' : error.message, diagnostic: error.diagnostic || '' });
        } finally { job.done++; }
      }
      Object.assign(job, { phase: 'done', current: '', backup: backup?.name || null, finishedAt: new Date().toISOString() });
    } catch (error) {
      if (id === ticket) Object.assign(job, { phase: 'error', current: '', message: error.message, code: error.code || 'sge_import_failed' });
    } finally {
      // o login do SGE não fica guardado: a janela fecha (e apaga a sessão) quando a leitura acaba
      if (id === ticket && job.phase !== 'login') sge.close();
    }
  }

  return {
    status: () => snapshot(),
    start() {
      if (job && (job.phase === 'login' || job.phase === 'reading')) { sge.open(); return snapshot(); }
      const id = ++ticket;
      job = { phase: 'login', total: 0, done: 0, current: '', results: [], startedAt: new Date().toISOString() };
      run(id);
      return snapshot();
    },
    cancel() {
      if (job && (job.phase === 'login' || job.phase === 'reading')) { ticket++; Object.assign(job, { phase: 'cancelled', current: '' }); sge.close(); }
      return snapshot();
    },
  };
}
