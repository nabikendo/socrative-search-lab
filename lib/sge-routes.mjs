// Importação de turmas pelo SGE (SEDUC-TO). Só existe no Atlas instalado (Electron), que abre a janela do
// SGE; e só no computador do professor: um aparelho da rede não pode abrir janelas nem ler o SGE dele.
export function registerSgeRoutes({ route, HttpError, sge, isLoopback, clientIp }) {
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
}
