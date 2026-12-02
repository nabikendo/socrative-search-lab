import { api } from '../lib/api.js';
import { h, clear, toast, plural } from '../lib/dom.js';
import { selectSection } from './settings.js';
import { askText, askYesNo } from '../lib/ask.js';

let root;
let timer;
let diagBox;
let backupPolicy={intervalMinutes:5,keep:20};
let desktopProfiles = null;
const externalBackupKey='atlas.externalBackupAt';

export function mount(el) { root = el; }
export async function activate() {
  try{backupPolicy=await api('/api/backups/settings');}catch{}
  desktopProfiles = await api('/api/desktop/profiles').catch(() => null);
  render();
  await refreshDiagnostics();
  timer = setInterval(refreshDiagnostics, 3000);
}
export function deactivate() { clearInterval(timer); }

const SAMPLE = [
  { type: 'choice', text: 'Qual partícula subatômica possui carga negativa?', options: ['Próton', 'Elétron', 'Nêutron'], correct: 'Elétron', weight: 2 },
  { type: 'choice', text: 'A ligação entre Na e Cl é classificada como:', options: ['Covalente', 'Metálica', 'Iônica'], correct: 'Iônica', weight: 2 },
  { type: 'choice', text: 'Qual é o número atômico do carbono?', options: ['4', '6', '8', '12'], correct: '6', weight: 2 },
  { type: 'text', text: 'Explique com suas palavras por que o NaCl conduz corrente elétrica dissolvido em água.', weight: 4 },
];

const guard = (fn) => async (event) => { try { await fn(event); } catch (error) { toast(error.message || 'Algo deu errado.'); } };
const goto = (tab) => window.dispatchEvent(new CustomEvent('atlas:goto', { detail: tab }));

function profileCard() {
  const active = desktopProfiles.profiles.find((profile) => profile.id === desktopProfiles.active);
  return h('div', { class: 'card stack-s' },
    h('h2', { class: 'headline' }, 'Perfis de professores'),
    h('p', { class: 'caption' }, `Perfil em uso: ${active?.name ?? 'Principal'}. Criar, editar, excluir e trocar de perfil ficam em Configurações › Perfis.`),
    h('button', { class: 'btn secondary', type: 'button', onclick: () => { selectSection('profiles'); goto('configuracoes'); } }, 'Gerenciar perfis'));
}

function render() {
  clear(root, h('div', { class: 'stack' },
    h('h1', { class: 'title' }, 'Ajuda'),
    h('div', { class: 'card stack-s' }, h('h2', { class: 'headline' }, 'Primeiros passos'), h('p', { class: 'caption' }, 'Reveja as dicas de boas-vindas: turma, prova, QR Code, acompanhamento ao vivo e IA.'),
      h('button', { class: 'btn secondary', type: 'button', onclick: () => window.dispatchEvent(new CustomEvent('atlas:welcome')) }, 'Rever boas-vindas')),
    desktopProfiles && profileCard(),

    h('div', { class: 'card stack-s' },
      h('h2', { class: 'headline' }, 'Primeiros passos'),
      h('ol', { class: 'howto' },
        h('li', {}, h('strong', {}, 'Importe a lista de alunos'), ' na aba ', h('a', { href: '#turma', onclick: (e) => { e.preventDefault(); goto('turma'); } }, 'Turma'), '. PDF do diário, planilha ou texto.'),
        h('li', {}, h('strong', {}, 'Crie a prova'), ' na aba ', h('a', { href: '#prova', onclick: (e) => { e.preventDefault(); goto('prova'); } }, 'Prova'), ': escreva as questões e marque a resposta certa para correção automática.'),
        h('li', {}, h('strong', {}, 'Abra para os alunos'), ' e mostre o código e o QR Code na tela. Os alunos precisam estar no mesmo Wi‑Fi.'),
        h('li', {}, h('strong', {}, 'Acompanhe'), ' em ', h('a', { href: '#resultados', onclick: (e) => { e.preventDefault(); goto('resultados'); } }, 'Resultados'), ' e dê nota às questões abertas.'),
        h('li', {}, h('strong', {}, 'Encerre'), ' a prova na aba Prova e baixe a planilha, se quiser.')),
      h('div', { class: 'row' },
        h('button', { class: 'btn secondary', onclick: guard(createSample) }, 'Criar prova de exemplo'),
        h('button', { class: 'btn quiet', onclick: guard(createTestStudents) }, 'Criar alunos de teste'))),

    h('div', { class: 'card stack-s' },
      h('div', { class: 'row between' }, h('h2', { class: 'headline' }, 'Testar a conexão'), h('button', { class: 'btn secondary', onclick: guard(refreshDiagnostics) }, 'Testar de novo')),
      h('p', { class: 'sub' }, 'Confira se os alunos conseguem entrar. A lista atualiza sozinha: peça a um aluno para abrir o endereço e veja o aparelho aparecer aqui. Antes da prova, os alunos também podem abrir o mesmo endereço terminado em /teste para checar a conexão.'),
      h('a',{class:'btn quiet',href:'/api/diagnostics/report.txt',download:''},'Salvar diagnóstico sem dados de alunos'),
      (diagBox = h('div', { class: 'checks' }, h('p', { class: 'caption' }, 'Verificando…')))),

    h('div', { class: 'card stack-s' },
      h('h2', { class: 'headline' }, 'Backup e restauração'),
      h('p', { class: 'sub' }, 'O backup é um único arquivo com a turma, as provas, as respostas e os anexos. Guarde em um pendrive ou na nuvem. O Atlas também faz cópias automáticas na pasta data/backups.'),
      h('div',{class:'row'},
        h('label',{class:'field'},h('span',{},'Intervalo de cópias automáticas'),h('select',{id:'backup-interval',value:String(backupPolicy.intervalMinutes)},...[5,15,30,60].map(n=>h('option',{value:String(n)},`${n} minutos`)))),
        h('label',{class:'field'},h('span',{},'Manter cópias automáticas'),h('select',{id:'backup-keep',value:String(backupPolicy.keep)},...[10,20,60].map(n=>h('option',{value:String(n)},`${n} cópias`)))),
        h('button',{class:'btn secondary',onclick:guard(async()=>{
          const settings={intervalMinutes:Number(root.querySelector('#backup-interval').value),keep:Number(root.querySelector('#backup-keep').value)};
          backupPolicy=(await api('/api/backups/settings',{method:'POST',body:settings})).settings;
          toast('Política de backup salva.');
        })},'Salvar política')),
      h('div', { class: 'row' },
        h('a', { class: 'btn secondary', href: '/api/backup', download: '' }, 'Baixar backup agora'),
        h('button',{class:'btn quiet',onclick:async()=>{if(!await askYesNo('Você já baixou e guardou uma cópia do Atlas em um pendrive ou nuvem?'))return;localStorage.setItem(externalBackupKey,String(Date.now()));toast('Lembrete de cópia externa atualizado.');render();}},'Registrar cópia externa'),
        h('input', { type: 'file', id: 'restore-file', accept: '.atlas,application/json', hidden: true, onchange: guard(restore) }),
        h('label', { class: 'btn quiet', for: 'restore-file' }, 'Restaurar de um backup…')),
      h('p', { class: 'caption' }, 'Restaurar substitui tudo o que está no Atlas agora. Uma cópia do estado atual fica guardada em data/backups antes da troca.'),
      backupReminder()),

    h('details',{class:'card stack-s'},h('summary',{class:'headline'},'Histórico de ações importantes'),h('button',{class:'btn quiet',onclick:guard(loadAudit)},'Carregar histórico'),h('div',{id:'audit-list',class:'stack-s'})),

    h('div',{class:'card stack-s'},h('h2',{class:'headline'},'Privacidade e prazo de retenção'),h('p',{class:'sub'},'Você pode remover nomes e números de estudantes de provas já entregues antes de uma data. Notas e respostas permanecem para fins pedagógicos. A alteração é irreversível.'),h('div',{class:'row'},h('label',{class:'field'},h('span',{},'Anonimizar registros entregues antes de'),h('input',{id:'privacy-before',type:'date',value:defaultRetentionDate()})),h('button',{class:'btn danger',onclick:guard(anonymizeOldStudents)},'Pré-visualizar e anonimizar')),h('p',{id:'privacy-status',class:'caption','aria-live':'polite'},'Nada será alterado até você revisar a quantidade e confirmar.')),

    h('div', { class: 'card stack-s' },
      h('h2', { class: 'headline' }, 'Dúvidas frequentes'),
      faq('Os alunos não conseguem abrir a página', 'Use “Testar a conexão” acima. Confira se o computador e os aparelhos estão no mesmo Wi‑Fi e se os alunos usam o endereço com números (192.168…), nunca “localhost”. No Windows, permita o Atlas no Firewall para Redes privadas.'),
      faq('Dois professores podem aplicar provas ao mesmo tempo?', 'Sim. Cada computador do professor tem seu próprio endereço e código de prova; os alunos usam o QR Code daquele professor. Um único endereço geral para toda a escola exige um servidor e um nome de rede configurados pela escola.'),
      faq('Esqueci o PIN', 'No aplicativo para Windows, abra o menu Atlas › Mostrar PIN do perfil principal. Na versão com janela preta, o PIN aparece nela e fica no arquivo data/pin.txt.'),
      faq('Como uso ChatGPT, Gemini, Claude ou outra IA?', 'Em Configurações › Inteligência artificial, cole a chave de API do provedor, clique em “Testar conexão”, escolha o modelo e salve. Depois escolha qual IA elabora e qual analisa as questões.'),
      faq('Quero testar o Atlas sem mexer nos meus dados', 'Em Configurações › Modo de teste, ative os dados fictícios. Uma faixa amarela avisa que o modo está ativo; ao sair, seus dados reais voltam intactos.'),
      faq('Apaguei algo por engano', 'Antes de cada limpeza o Atlas guarda uma cópia de segurança. Em Configurações › Dados e limpeza, baixe a cópia em “Backups de segurança” e use “Importar backup”.'),
      faq('Um aluno enviou sem querer', 'Em Resultados, abra o aluno e clique em “Reabrir para o aluno”.'),
      faq('Como importar a turma do SGE?', 'No Atlas instalado, aba Turma › Abrir o SGE. Entre com seu usuário e senha na janela do SGE (o Atlas não guarda a senha), abra Escolha a turma › Estudantes e clique em Ler a turma aberta no SGE. Confira a prévia antes de importar. Se a lista do SGE estiver dividida em páginas, mostre todos os registros antes de ler.'),
      faq('Onde estão as provas e os gabaritos do ENEM?', 'Na aba ENEM: escolha o ano e o caderno pela cor da capa. Você vê o gabarito oficial (de 2020 a 2025, todas as cores), as questões completas de 2023 com as figuras originais, confere as respostas de um aluno e consulta os temas e as 5 competências da redação.'),
      faq('Quero mudar uma prova que já tem respostas', 'As questões ficam travadas. Na aba Prova, use “Mais ações › Duplicar” e altere a cópia.'),
      faq('O PDF não aparece direito no celular do aluno', 'O Atlas desenha o PDF dentro da prova, então deve aparecer. Se uma página falhar, o aluno pode tocar em “Abrir em outra aba”. Um DOCX também funciona.'))));
}

async function loadAudit(){const {events}=await api('/api/audit?limit=50');const list=root.querySelector('#audit-list');clear(list,...events.map(event=>h('div',{class:'notice'},h('strong',{},event.createdAt),h('div',{},`${event.event} · ${event.detail}`))));}
function defaultRetentionDate(){const date=new Date();date.setFullYear(date.getFullYear()-1);return date.toISOString().slice(0,10);}
async function anonymizeOldStudents(){const before=root.querySelector('#privacy-before').value;if(!before)throw new Error('Escolha a data limite.');const preview=await api(`/api/privacy/anonymization/preview?before=${encodeURIComponent(before)}`);const status=root.querySelector('#privacy-status');status.textContent=`Serão anonimizados ${preview.students} estudantes e ${preview.sessions} sessões antigas.`;if(!preview.sessions){toast('Não há provas entregues antes dessa data.');return;}if(!await askYesNo(`Anonimizar nomes e números de ${preview.students} estudantes em ${preview.sessions} sessões? A operação não pode ser desfeita.`))return;const result=await api('/api/privacy/anonymization',{method:'POST',body:{before}});status.textContent=`Concluído: ${result.students} estudantes e ${result.sessions} sessões anonimizadas. As respostas e notas foram preservadas.`;toast('Dados pessoais anonimizados.');}

const faq = (title, text) => h('details', { class: 'faq' }, h('summary', {}, title), h('p', { class: 'sub' }, text));

async function createSample() {
  const { exam } = await api('/api/exams', { method: 'POST', body: { title: 'Exemplo — ligações químicas', questions: SAMPLE } });
  toast('Prova de exemplo criada');
  goto('prova');
  return exam;
}
async function createTestStudents() {
  const { roster } = await api('/api/roster');
  if (roster.length) { toast('Você já tem uma lista de alunos. Nada foi alterado.'); return; }
  await api('/api/roster', { method: 'POST', body: { roster: [1, 2, 3].map((n) => ({ number: String(n), name: `Aluno de teste ${n}`, className: 'Teste' })) } });
  toast('Criei 3 alunos de teste (números 1, 2 e 3)');
}
async function restore(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  const verified=await api('/api/restore/verify',{method:'POST',raw:file});
  let result;
  if(await askYesNo(`Backup íntegro: ${verified.exams} provas e ${verified.students} registros de estudantes.\n\nSubstituir tudo troca todos os dados atuais pelos do backup. Para trazer só algumas turmas ou provas, escolha a outra opção.`, { title: 'Restaurar backup', okLabel: 'Substituir tudo', cancelLabel: 'Escolher turmas e provas' })) result=await api('/api/restore', { method: 'POST', raw: file });
  else{
    const menu=[...verified.classes.map((c,i)=>`T${i+1}: Turma ${c.name}`),...verified.examList.map((e,i)=>`P${i+1}: Prova ${e.title}`)].join('\n');
    const selected=await askText(`Restauração seletiva: digite os códigos separados por vírgula (ex.: T1,P2).\n\n${menu}`);if(!selected)return;
    const tokens=selected.toUpperCase().split(/[\s,;]+/).filter(Boolean);const classes=tokens.filter(x=>/^T\d+$/.test(x)).map(x=>verified.classes[Number(x.slice(1))-1]?.id).filter(Boolean);const exams=tokens.filter(x=>/^P\d+$/.test(x)).map(x=>verified.examList[Number(x.slice(1))-1]?.id).filter(Boolean);
    if(!classes.length&&!exams.length){toast('Nenhuma turma ou prova válida foi selecionada.');return;}
    const params=new URLSearchParams();for(const id of classes)params.append('class',id);for(const id of exams)params.append('exam',id);
    if(!await askYesNo(`Restaurar ${classes.length} turma(s) e ${exams.length} prova(s)? Os dados selecionados serão mesclados aos atuais. Continuar?`))return;
    result=await api(`/api/restore/selective?${params}`,{method:'POST',raw:file});
  }
  toast(`Backup restaurado: ${plural(result.exams, 'prova', 'provas')} e ${plural(result.students??result.classes, 'registro', 'registros')}`);
  setTimeout(() => location.reload(), 1200);
}

function backupReminder(){const last=Number(localStorage.getItem(externalBackupKey)||0);const days=last?Math.floor((Date.now()-last)/86400000):null;return h('p',{class:`notice ${days===null||days>=30?'warn':''}`},days===null?'Lembrete: mantenha uma cópia recente também fora deste computador.':days>=30?`A última cópia externa foi marcada há ${days} dias. Baixe e guarde uma cópia atual.`:`Cópia externa marcada há ${days} dia(s).`);}

// ---------- diagnóstico de rede
const row = (state, title, text) => h('div', { class: `check ${state}` }, h('span', { class: 'check-dot', 'aria-hidden': 'true' }), h('div', {}, h('div', { class: 'check-title' }, title), text && h('div', { class: 'caption' }, text)));

function checks(d) {
  const out = [row('ok', 'O Atlas está funcionando', 'Este computador está respondendo.')];
  const reachable = d.urls.filter((u) => u.reachable);
  if (!d.urls.length) {
    out.push(row('bad', 'Este computador não está conectado a uma rede', 'Conecte-o ao Wi‑Fi da sala (ou ligue o roteador) e teste de novo.'));
  } else if (!reachable.length) {
    out.push(row('warn', 'O endereço da rede não respondeu', `${d.urls.map((u) => `${u.url}/prova`).join(' · ')}. Pode ser um bloqueio do Firewall ou do antivírus deste computador. No aplicativo para Windows, use o menu Atlas › Liberar no Firewall do Windows.`));
  } else {
    out.push(row('ok', 'Endereço para os alunos', reachable.map((u) => `${u.url}/prova`).join(' · ')));
  }
  const bad = d.interfaces.filter((i) => i.virtual || i.linkLocal);
  if (bad.length && d.interfaces.length > bad.length) out.push(row('warn', 'Há redes virtuais neste computador', `Ignore endereços de ${bad.map((i) => i.name).join(', ')}. Use o que começa com 192.168 ou 10.`));
  if (d.port !== 80) out.push(row('warn', `O Atlas está usando a porta ${d.port}`, 'A porta 80 estava ocupada. Os endereços e o QR Code já incluem a porta; se os alunos digitarem à mão, precisam escrever o endereço completo com “:' + d.port + '”.'));
  if (d.exportDir) out.push(row('ok', 'Cópia automática ao encerrar a prova', `Planilha e backup são salvos em ${d.exportDir}. Se essa pasta sincroniza com a nuvem, a cópia já fica fora do computador.`));
  out.push(d.examOpen ? row('ok', 'Há uma prova aberta') : row('warn', 'Nenhuma prova está aberta', 'Os alunos verão “Aguarde”. Abra a prova na aba Prova.'));
  out.push(d.students ? row('ok', plural(d.students, 'aluno na lista', 'alunos na lista')) : row('warn', 'A lista de alunos está vazia', 'Importe a turma na aba Turma (ou crie alunos de teste acima).'));
  const first = reachable[0]?.url || d.urls[0]?.url;
  if (d.devices.length) out.push(row('ok', `${plural(d.devices.length, 'aparelho de aluno conectado', 'aparelhos de alunos conectados')}`, 'Viram a página nos últimos 60 segundos. Está tudo certo.'));
  else out.push(row('warn', 'Nenhum aparelho de aluno conectou ainda', `Peça a um aluno para abrir ${first ? `${first}/prova` : 'o endereço acima'} (ou ler o QR Code). Se o endereço respondeu aqui mas o aluno não consegue, quase sempre é o Firewall do computador ou um Wi‑Fi diferente.`));
  return out;
}

async function refreshDiagnostics() {
  if (!diagBox || root.hidden) return;
  try { clear(diagBox, ...checks(await api('/api/diagnostics'))); }
  catch { clear(diagBox, row('bad', 'Não consegui falar com o Atlas', 'Verifique se o Atlas continua aberto neste computador (no pacote com janela preta, ela precisa ficar aberta).')); }
}
