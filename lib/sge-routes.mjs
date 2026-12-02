// Importação de turmas pelo SGE (SEDUC-TO). Só existe no Atlas instalado (Electron), que abre a janela do
// SGE; e só no computador do professor: um aparelho da rede não pode abrir janelas nem ler o SGE dele.
import { createSgeImporter } from './sge-import.mjs';

export function registerSgeRoutes({ route, HttpError, sge, isLoopback, clientIp, store, safetyBackup }) {
  const importer = sge && sge.listClasses ? createSgeImporter({ sge, store, safetyBackup }) : null;
  const local = (req) => {
    if (!sge) throw new HttpError(404, 'sge_unavailable', 'A importação do SGE funciona no Atlas instalado (Windows ou Linux).');
    if (!isLoopback(clientIp(req))) throw new HttpError(403, 'sge_local_only', 'Use a importação do SGE no computador em que o Atlas está instalado.');
  };
  route('GET', '/api/sge/status', { admin: true }, ({ req }) => ({ available: !!sge && isLoopback(clientIp(req)), open: !!sge?.isOpen() }));
  route('POST', '/api/sge/open', { admin: true }, ({ req }) => { local(req); sge.open(); return { ok: true }; });
  route('POST', '/api/sge/read', { admin: true }, async ({ req }) => {
    local(req);
    try { return { page: await sge.read() }; }
    catch (error) { throw new HttpError(409, error.code || 'sge_read_failed', error.message); }
  });
  // Importar todas as turmas: o professor entra no SGE; o Atlas lê e salva turma por turma sozinho.
  route('POST', '/api/sge/import-all', { admin: true }, ({ req }) => { local(req); if (!importer) throw new HttpError(404, 'sge_unavailable', 'Atualize o Atlas para importar todas as turmas.'); return { job: importer.start() }; });
  route('GET', '/api/sge/import-all', { admin: true }, () => ({ job: importer?.status() || null }));
  route('POST', '/api/sge/import-all/cancel', { admin: true }, ({ req }) => { local(req); return { job: importer?.cancel() || null }; });
}
