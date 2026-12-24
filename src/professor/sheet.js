// Notas na planilha da turma: liga o Atlas à planilha Google do professor, mostra a prévia e envia.
// Sem ligar nada, também devolve a coluna de notas pronta para colar, na ordem da planilha.
import { api } from '../lib/api.js';
import { h, clear, toast, plural, formatScore } from '../lib/dom.js';
import { askYesNo } from '../lib/ask.js';
import { gradeColumn } from '../../shared/sheet-grades.js';

async function copy(text, done) {
  try { await navigator.clipboard.writeText(text); }
  catch { // painel aberto por http:// na rede: o navegador não libera navigator.clipboard
    const area = h('textarea', { value: text, style: 'position:fixed;opacity:0' });
    (document.querySelector('dialog[open]') || document.body).append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    if (!ok) { toast('Não consegui copiar. Selecione o texto e copie.'); return; }
  }
  toast(done);
}

export async function openSheetDialog(exam, results) {
  const body = h('div', { class: 'stack-s sheet-body', 'aria-live': 'polite' });
  const dialog = h('dialog', { class: 'paper-dialog sheet-dialog', 'aria-labelledby': 'sheet-title' },
    h('div', { class: 'stack' },
      h('div', { class: 'stack-s' }, h('h2', { id: 'sheet-title', class: 'headline' }, 'Notas na sua planilha'), h('p', { class: 'sub' }, exam.title)),
      body,
      h('div', { class: 'row paper-close' }, h('button', { class: 'btn quiet', type: 'button', onclick: () => dialog.close() }, 'Fechar'))));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();

  let sheet = { connected: false, column: 'Prov.', scale: 3 };
  const path = `/api/exams/${encodeURIComponent(exam.id)}/sheet`;
  const problem = (message, retry) => clear(body, h('p', { class: 'notice warn', role: 'alert' }, message),
    h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: retry }, 'Tentar de novo'), h('button', { class: 'btn quiet', type: 'button', onclick: connectForm }, 'Rever a ligação')), copyColumn());
  // Botão que trava enquanto trabalha e mostra o erro sem fechar a janela.
  const action = (label, kind, run) => {
    const el = h('button', { class: `btn ${kind}`.trim(), type: 'button', onclick: async () => {
      el.disabled = true;
      body.querySelector('.sheet-error')?.remove();
      try { await run(); }
      catch (error) { el.closest('.row, li, .card')?.after(h('p', { class: 'notice warn sheet-error', role: 'alert' }, error.message)); }
      finally { el.disabled = false; }
    } }, label);
    return el;
  };

  function connectForm() {
    const url = h('input', { type: 'url', placeholder: sheet.connected ? 'Já ligado. Cole outro endereço só para trocar.' : 'https://script.google.com/macros/s/…/exec', autocomplete: 'off', spellcheck: false });
    const column = h('input', { type: 'text', value: sheet.column, maxLength: 60 });
    const scale = h('input', { type: 'text', inputmode: 'decimal', value: formatScore(sheet.scale) });
    clear(body,
      h('p', {}, 'Faça isto uma vez, no computador, com a planilha das turmas aberta. O Atlas não pede sua senha do Google.'),
      h('ol', { class: 'sheet-steps' },
        h('li', {}, 'Na planilha, abra ', h('strong', {}, 'Extensões › Apps Script'), '.'),
        h('li', {}, 'Em Arquivos, toque em ', h('strong', {}, '+ › Script'), ' e cole o código no lugar do que aparecer. Não apague outros arquivos que já estejam lá. ',
          action('Copiar o código', 'secondary sm', async () => copy((await api('/api/sheet/script')).script, 'Código copiado.'))),
        h('li', {}, 'Salve e toque em ', h('strong', {}, 'Implantar › Nova implantação › App da Web'), '.'),
        h('li', {}, 'Escolha “Executar como: ', h('strong', {}, 'Eu'), '” e “Quem pode acessar: ', h('strong', {}, 'Qualquer pessoa'), '”. Só quem tem a chave do código consegue usar.'),
        h('li', {}, 'Autorize com a sua conta. Se o Google avisar que o app não foi verificado, é o código que você acabou de colar: toque em Avançado e continue. Depois copie o endereço do app da Web e cole aqui.')),
      h('label', { class: 'field' }, h('span', {}, 'Endereço do app da Web'), url),
      h('div', { class: 'class-grid' },
        h('label', { class: 'field' }, h('span', {}, 'Título da coluna da nota'), column),
        h('label', { class: 'field' }, h('span', {}, 'Nota máxima da prova'), scale)),
      h('div', { class: 'row' },
        action(sheet.connected ? 'Salvar' : 'Ligar à planilha', '', async () => {
          sheet = await api('/api/sheet', { method: 'PUT', body: { ...(url.value.trim() ? { url: url.value } : {}), column: column.value, scale: scale.value } });
          toast(`Ligado a “${sheet.title}”.`);
          await preview();
        }),
        sheet.connected && action('Desligar', 'quiet', async () => {
          if (!await askYesNo('O Atlas esquece o endereço e a chave. A planilha não muda. Para ligar de novo, será preciso colar um código novo.', { title: 'Desligar a planilha?', okLabel: 'Desligar' })) return;
          sheet = await api('/api/sheet', { method: 'DELETE' });
          connectForm();
        })),
      copyColumn());
  }

  async function preview(tab) {
    clear(body, h('p', { class: 'sub' }, 'Lendo a planilha…'));
    let plan;
    try { plan = await api(tab ? `${path}?${new URLSearchParams({ tab })}` : path); }
    catch (error) { problem(error.message, () => preview(tab)); return; }
    sheet = plan;
    const picker = h('select', { value: plan.tab, onchange: () => picker.value && preview(picker.value) },
      !plan.tab && h('option', { value: '' }, 'Escolha a aba da turma'), plan.tabs.map((name) => h('option', { value: name }, name)));
    const boxes = new Map();
    const send = action('', '', async () => {
      const items = plan.items.filter((item) => boxes.get(item)?.checked).map(({ number, before, grade }) => ({ number, before, grade }));
      const { written } = await api(path, { method: 'POST', body: { tab: plan.tab, items } });
      await preview(plan.tab);
      body.prepend(h('p', { class: 'notice ok', role: 'status' }, `${plural(written, 'nota gravada', 'notas gravadas')} em ${plan.tab}.`));
    });
    const count = () => {
      const total = [...boxes.values()].filter((box) => box.checked).length;
      send.textContent = total ? `Enviar ${plural(total, 'nota', 'notas')}` : 'Nenhuma nota para enviar';
      send.disabled = !total;
    };
    const line = (item) => {
      const box = item.state === 'same' ? null : h('input', { type: 'checkbox', checked: item.state === 'new', onchange: count });
      if (box) boxes.set(item, box);
      return h('label', { class: 'list-row' }, box, h('span', { class: 'num' }, item.number), h('span', { class: 'grow' }, item.name),
        item.state === 'change' && h('span', { class: 'badge warn' }, `já tem ${formatScore(item.before)}`),
        item.state === 'same' && h('span', { class: 'badge ok' }, 'já está lá'),
        h('span', { class: 'score' }, formatScore(item.grade)));
    };
    const changes = plan.items.filter((item) => item.state === 'change').length;
    const names = (list, text) => h('ul', { class: 'sub' }, list.map((item) => h('li', {}, `${item.number} · ${item.name}${text(item)}`)));
    clear(body,
      h('div', { class: 'row between' }, h('span', { class: 'caption' }, `${plan.title} · coluna ${plan.column} · até ${formatScore(plan.scale)}`), h('button', { class: 'btn quiet sm', type: 'button', onclick: connectForm }, 'Ajustar')),
      h('label', { class: 'field' }, h('span', {}, 'Aba'), picker),
      changes > 0 && h('p', { class: 'notice' }, `${plural(changes, 'aluno já tem outra nota', 'alunos já têm outra nota')} na planilha e ${changes === 1 ? 'está desmarcado' : 'estão desmarcados'}. Marque só se quiser trocar.`),
      plan.items.length > 0 && h('div', { class: 'list sheet-list' }, plan.items.map(line)),
      plan.tab && !plan.items.length && h('p', { class: 'notice warn' }, 'Nenhum aluno desta prova tem nota pronta nesta aba.'),
      plan.skipped.length > 0 && h('details', {}, h('summary', {}, `${plural(plan.skipped.length, 'aluno fica', 'alunos ficam')} de fora`), names(plan.skipped, (item) => `: ${item.why}`)),
      plan.absent.length > 0 && h('details', {}, h('summary', {}, `${plural(plan.absent.length, 'aluno da planilha não fez', 'alunos da planilha não fizeram')} esta prova`), names(plan.absent, () => '')),
      plan.items.length > 0 && h('div', { class: 'row' }, send));
    count();
  }

  // Alternativa sem ligar nada e sem Internet no Atlas: copiar e colar.
  function copyColumn() {
    const pasted = h('textarea', { rows: 4, placeholder: '1\tNome do aluno\n2\tNome do aluno' });
    const scale = h('input', { type: 'text', inputmode: 'decimal', value: formatScore(sheet.scale) });
    return h('details', { class: 'card stack-s' }, h('summary', {}, 'Ou copie e cole, sem ligar a planilha'),
      h('p', { class: 'caption' }, 'Na planilha, copie as colunas Nº e Aluno da turma e cole aqui. O Atlas devolve só as notas, na mesma ordem, para você colar na coluna da nota. Quem não tem nota fica em branco.'),
      h('label', { class: 'field' }, h('span', {}, 'Nº e Aluno'), pasted),
      h('label', { class: 'field' }, h('span', {}, 'Nota máxima da prova'), scale),
      action('Copiar as notas', 'secondary', async () => {
        const max = Number(scale.value.replace(',', '.'));
        if (!(max > 0)) { toast('Escreva a nota máxima da prova.'); return; }
        const { text, filled, students } = gradeColumn(results, pasted.value, max);
        if (!filled) { toast(students ? 'Nenhum destes alunos tem nota pronta nesta prova.' : 'Cole as colunas Nº e Aluno da planilha.'); return; }
        await copy(text, `${plural(filled, 'nota copiada', 'notas copiadas')} de ${students} alunos.`);
      }));
  }

  clear(body, h('p', { class: 'sub' }, 'Abrindo…'));
  try { sheet = await api('/api/sheet'); } catch (error) { problem(error.message, () => dialog.close()); return; }
  if (sheet.connected) await preview(); else connectForm();
}
