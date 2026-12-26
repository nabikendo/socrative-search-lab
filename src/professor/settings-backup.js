// Ajustes › Backup e privacidade: backup e restauração, cópias automáticas, histórico de ações e
// anonimização de registros antigos. (Antes ficava na aba Ajuda.)
import { api, downloadFile } from '../lib/api.js';
import { backupSender } from '../lib/backup-file.js';
import { h, clear, toast, plural } from '../lib/dom.js';
import { askText, askYesNo } from '../lib/ask.js';
import { dateField } from '../lib/date-field.js';

const externalBackupKey = 'atlas.externalBackupAt';
const guard = (fn) => async (event) => { try { await fn(event); } catch (error) { toast(error.message || 'Algo deu errado.'); } };
const group = (title, ...children) => h('section', { class: 'settings-group' }, h('h2', { class: 'headline' }, title), h('div', { class: 'list' }, ...children));

export async function render(target) {
  let policy = { intervalMinutes: 5, keep: 20 };
  try { policy = await api('/api/backups/settings'); } catch { /* usa o padrão */ }
  const interval = h('select', { id: 'backup-interval', value: String(policy.intervalMinutes) }, [5, 15, 30, 60].map((n) => h('option', { value: String(n) }, `A cada ${n} minutos`)));
  const keep = h('select', { id: 'backup-keep', value: String(policy.keep) }, [10, 20, 60].map((n) => h('option', { value: String(n) }, `Manter ${n} cópias`)));
  const savePolicy = guard(async () => {
    await api('/api/backups/settings', { method: 'POST', body: { intervalMinutes: Number(interval.value), keep: Number(keep.value) } });
    toast('Cópias automáticas ajustadas.');
  });
  interval.addEventListener('change', savePolicy);
  keep.addEventListener('change', savePolicy);
  const lockBox = h('div', { class: 'stack-s' });
  await drawLock(lockBox);
  const audit = h('div', { class: 'stack-s' });
  const privacyStatus = h('p', { class: 'caption', 'aria-live': 'polite' }, 'Nada é alterado antes de você conferir a quantidade e confirmar.');
  const before = dateField({ label: 'Entregues antes de', required: true, value: defaultRetentionDate() });

  const draw = () => clear(target,
    group('Backup',
      h('p', { class: 'sub' }, 'Um único arquivo com turmas, provas, respostas e anexos. Guarde no pendrive ou na nuvem.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn', type: 'button', onclick: guard(async () => { toast(`Backup salvo: ${await downloadFile('/api/backup')}`); }) }, 'Baixar backup agora'),
        h('input', { type: 'file', id: 'restore-file', accept: '.atlas,application/json', hidden: true, onchange: guard(restore) }),
        h('label', { class: 'btn secondary', for: 'restore-file' }, 'Restaurar…'),
        h('button', { class: 'btn quiet', type: 'button', onclick: guard(async () => { if (!await askYesNo('Você já baixou e guardou uma cópia do Atlas em um pendrive ou na nuvem?')) return; localStorage.setItem(externalBackupKey, String(Date.now())); toast('Anotado.'); draw(); }) }, 'Já guardei uma cópia')),
      reminder(),
      h('p', { class: 'caption' }, 'Restaurar substitui o que está no Atlas agora; antes, uma cópia do estado atual é guardada.')),
    group('Senha das cópias', lockBox),
    group('Cópias automáticas',
      h('p', { class: 'sub' }, 'O Atlas guarda cópias sozinho enquanto há mudanças.'),
      h('div', { class: 'grid-2' }, h('label', { class: 'field' }, h('span', {}, 'Frequência'), interval), h('label', { class: 'field' }, h('span', {}, 'Quantidade'), keep))),
    group('Histórico de ações',
      h('p', { class: 'sub' }, 'Aberturas, encerramentos, reaberturas, exclusões e importações.'),
      h('div', {}, h('button', { class: 'btn secondary', type: 'button', onclick: guard(async () => {
        const { events } = await api('/api/audit?limit=50');
        clear(audit, events.length ? h('div', { class: 'list' }, events.map((e) => h('div', { class: 'list-row' }, h('span', { class: 'caption' }, new Date(e.createdAt).toLocaleString('pt-BR')), h('span', { class: 'grow' }, `${e.event} · ${e.detail}`)))) : h('p', { class: 'caption' }, 'Nenhuma ação registrada.'));
      }) }, 'Mostrar as últimas 50')),
      audit),
    group('Privacidade',
      h('p', { class: 'sub' }, 'Remove nomes e números de estudantes de provas entregues antes de uma data. Notas e respostas ficam. Não dá para desfazer.'),
      h('div', { class: 'row' }, h('label', { class: 'field' }, h('span', {}, 'Entregues antes de'), before),
        h('button', { class: 'btn danger', type: 'button', onclick: guard(async () => {
          if (!before.value) throw new Error('Escolha a data limite.');
          const preview = await api(`/api/privacy/anonymization/preview?before=${encodeURIComponent(before.value)}`);
          privacyStatus.textContent = `Seriam anonimizados ${preview.students} estudantes em ${preview.sessions} provas entregues.`;
          if (!preview.sessions) { toast('Não há provas entregues antes dessa data.'); return; }
          if (!await askYesNo(`Anonimizar nomes e números de ${preview.students} estudantes em ${preview.sessions} sessões? Não dá para desfazer.`, { danger: true })) return;
          const result = await api('/api/privacy/anonymization', { method: 'POST', body: { before: before.value } });
          privacyStatus.textContent = `Pronto: ${result.students} estudantes e ${result.sessions} sessões anonimizadas. Notas e respostas preservadas.`;
        }) }, 'Anonimizar…')),
      privacyStatus));
  draw();
}

// Senha das cópias .atlas: vale para as baixadas, a de cada prova e a de perfil excluído.
async function drawLock(box) {
  let lock;
  try { lock = await api('/api/backups/password'); }
  catch (error) { clear(box, h('p', { class: 'caption' }, error.message)); return; }
  const input = (label) => h('input', { type: 'password', autocomplete: 'new-password', 'aria-label': label });
  const form = (okLabel, onCancel) => {
    const first = input('Senha das cópias'); const second = input('Repita a senha');
    const save = guard(async () => {
      if (first.value.length < lock.minLength) throw new Error(`Use pelo menos ${lock.minLength} caracteres.`);
      if (first.value !== second.value) throw new Error('As duas senhas não estão iguais.');
      await api('/api/backups/password', { method: 'POST', body: { password: first.value } });
      toast('Pronto. As próximas cópias saem com senha.');
      await drawLock(box);
    });
    return h('form', { class: 'stack-s', onsubmit: (event) => { event.preventDefault(); save(event); } },
      h('div', { class: 'grid-2' }, h('label', { class: 'field' }, h('span', {}, `Senha (${lock.minLength} caracteres ou mais)`), first), h('label', { class: 'field' }, h('span', {}, 'Repita a senha'), second)),
      h('p', { class: 'notice warn' }, 'Anote a senha em um lugar seguro. Sem ela, ninguém abre a cópia, nem o Atlas.'),
      h('div', { class: 'row' }, h('button', { class: 'btn', type: 'submit' }, okLabel),
        onCancel && h('button', { class: 'btn quiet', type: 'button', onclick: onCancel }, 'Cancelar')));
  };
  if (lock.locked) {
    clear(box, h('p', { class: 'notice warn' }, 'O Atlas precisa da senha de novo. Até você digitar, nenhuma cópia sai deste computador.'), form('Salvar senha'), removeButton());
    return;
  }
  if (!lock.enabled) {
    clear(box, h('p', { class: 'sub' }, 'As cópias têm nomes, notas e respostas. Hoje quem pegar o arquivo consegue ler tudo.'), form('Criar senha'),
      h('p', { class: 'caption' }, 'Vale para o backup baixado, a cópia de cada prova e a de perfil excluído. Com senha, a planilha de notas deixa de ser gravada junto da cópia; baixe-a em Resultados quando precisar. As cópias que você já tem continuam sem senha.'));
    return;
  }
  clear(box, h('p', { class: 'sub' }, 'Ligada: as cópias saem com senha.'),
    h('div', { class: 'row' },
      h('button', { class: 'btn secondary', type: 'button', onclick: () => clear(box, h('p', { class: 'sub' }, 'A senha nova vale para as próximas cópias. As antigas continuam abrindo só com a senha antiga.'), form('Trocar senha', () => drawLock(box))) }, 'Trocar senha…'),
      removeButton()));

  function removeButton() {
    return h('button', { class: 'btn quiet', type: 'button', onclick: guard(async () => {
      if (!await askYesNo('As próximas cópias vão sair sem senha, com nomes e notas legíveis. As que já têm senha continuam com ela.', { title: 'Desligar a senha das cópias?', okLabel: 'Desligar', danger: true })) return;
      await api('/api/backups/password', { method: 'DELETE' });
      toast('As próximas cópias saem sem senha.');
      await drawLock(box);
    }) }, 'Desligar');
  }
}

function defaultRetentionDate() { const date = new Date(); date.setFullYear(date.getFullYear() - 1); return date.toISOString().slice(0, 10); }

function reminder() {
  const last = Number(localStorage.getItem(externalBackupKey) || 0);
  const days = last ? Math.floor((Date.now() - last) / 86400000) : null;
  if (days !== null && days < 30) return h('p', { class: 'caption' }, `Última cópia fora deste computador: há ${plural(days, 'dia', 'dias')}.`);
  return h('p', { class: 'notice warn' }, days === null ? 'Guarde uma cópia também fora deste computador.' : `A última cópia externa foi há ${days} dias. Baixe e guarde uma atual.`);
}

async function restore(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  const send = backupSender(file);
  const verified = await send('/api/restore/verify');
  if (!verified) return;
  let result;
  if (await askYesNo(`Backup íntegro: ${verified.exams} provas e ${verified.students} registros de estudantes.\n\nSubstituir tudo troca todos os dados atuais pelos do backup. Para trazer só algumas turmas ou provas, escolha a outra opção.`, { title: 'Restaurar backup', okLabel: 'Substituir tudo', cancelLabel: 'Escolher turmas e provas' })) result = await send('/api/restore');
  else {
    const menu = [...verified.classes.map((c, i) => `T${i + 1}: Turma ${c.name}`), ...verified.examList.map((e, i) => `P${i + 1}: Prova ${e.title}`)].join('\n');
    const selected = await askText(`Restauração seletiva: digite os códigos separados por vírgula (ex.: T1,P2).\n\n${menu}`);
    if (!selected) return;
    const tokens = selected.toUpperCase().split(/[\s,;]+/).filter(Boolean);
    const classes = tokens.filter((x) => /^T\d+$/.test(x)).map((x) => verified.classes[Number(x.slice(1)) - 1]?.id).filter(Boolean);
    const exams = tokens.filter((x) => /^P\d+$/.test(x)).map((x) => verified.examList[Number(x.slice(1)) - 1]?.id).filter(Boolean);
    if (!classes.length && !exams.length) { toast('Nenhuma turma ou prova válida foi selecionada.'); return; }
    const params = new URLSearchParams();
    for (const id of classes) params.append('class', id);
    for (const id of exams) params.append('exam', id);
    if (!await askYesNo(`Restaurar ${classes.length} turma(s) e ${exams.length} prova(s)? Os dados selecionados serão mesclados aos atuais.`)) return;
    result = await send(`/api/restore/selective?${params}`);
  }
  if (!result) return;
  toast(`Backup restaurado: ${plural(result.exams, 'prova', 'provas')} e ${plural(result.students ?? result.classes, 'registro', 'registros')}`);
  setTimeout(() => location.reload(), 1200);
}
