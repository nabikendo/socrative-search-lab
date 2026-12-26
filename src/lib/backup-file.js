import { api, ApiError } from './api.js';
import { askPassword } from './ask.js';

const base64url = (text) => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

// Envia um arquivo .atlas ao servidor. Se ele tiver senha, pergunta e tenta de novo; a senha certa vale para os
// próximos envios do mesmo arquivo (conferir e depois restaurar). Cancelar devolve null.
export function backupSender(raw) {
  let password = '';
  return async (path) => {
    let message = 'Digite a senha que você criou para as cópias.';
    for (;;) {
      try { return await api(path, { method: 'POST', raw, headers: password ? { 'x-atlas-senha': base64url(password) } : {} }); }
      catch (error) {
        if (!(error instanceof ApiError) || !['backup_password_required', 'backup_password_wrong'].includes(error.code)) throw error;
        if (error.code === 'backup_password_wrong') message = `${error.message} Tente de novo.`;
        password = await askPassword(message, { title: 'Esta cópia tem senha', okLabel: 'Abrir' });
        if (!password) return null;
      }
    }
  };
}
