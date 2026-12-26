import { api } from '../lib/api.js';
import { h, clear, toast, plural } from '../lib/dom.js';
import { onPhone } from './phone.js';


let root;
let timer;
let diagBox;

export function mount(el) { root = el; }
export async function activate() {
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


function render() {
  clear(root, h('div', { class: 'stack' },
    h('button', { type: 'button', class: 'btn quiet back', onclick: () => goto('configuracoes') }, '‹ Configurações'),
    h('section', { class: 'card stack-s' },
      h('div', { class: 'row between' }, h('h2', { class: 'headline' }, 'Primeiros passos'),
        h('button', { class: 'btn quiet', type: 'button', onclick: () => window.dispatchEvent(new CustomEvent('atlas:welcome')) }, 'Rever boas-vindas')),
      h('ol', { class: 'howto' },
        h('li', {}, h('strong', {}, 'Traga suas turmas'), ' na aba ', h('a', { href: '#turma', onclick: (e) => { e.preventDefault(); goto('turma'); } }, 'Turma'), ': pelo SGE (todas de uma vez), pelo PDF do diário ou por planilha.'),
        h('li', {}, h('strong', {}, 'Crie a prova'), ' na aba ', h('a', { href: '#prova', onclick: (e) => { e.preventDefault(); goto('prova'); } }, 'Prova'), ' e marque a resposta certa para a correção automática.'),
        h('li', {}, h('strong', {}, 'Abra para os alunos'), ' e mostre o código e o QR Code. Todos no mesmo Wi‑Fi.'),
        h('li', {}, h('strong', {}, 'Acompanhe'), ' em ', h('a', { href: '#resultados', onclick: (e) => { e.preventDefault(); goto('resultados'); } }, 'Resultados'), ' e dê nota às questões abertas.')),
      h('div', { class: 'row' },
        h('button', { class: 'btn secondary', onclick: guard(createSample) }, 'Criar prova de exemplo'),
        h('button', { class: 'btn quiet', onclick: guard(createTestStudents) }, 'Criar alunos de teste'))),

    h('section', { class: 'card stack-s' },
      h('div', { class: 'row between' }, h('h2', { class: 'headline' }, 'Testar a conexão'), h('button', { class: 'btn secondary', onclick: guard(refreshDiagnostics) }, 'Testar de novo')),
      h('p', { class: 'sub' }, 'A lista se atualiza sozinha. Peça a um aluno para abrir o endereço (ou o mesmo endereço terminado em /teste) e veja o aparelho aparecer aqui.'),
      (diagBox = h('div', { class: 'checks' }, h('p', { class: 'caption' }, 'Verificando…'))),
      h('div', {}, h('a', { class: 'btn quiet', href: '/api/diagnostics/report.txt', download: '' }, 'Salvar diagnóstico (sem dados de alunos)'))),

    h('div', { class: 'card stack-s' },
      h('h2', { class: 'headline' }, 'Dúvidas frequentes'),
      faq('Os alunos não conseguem abrir a página', 'Use “Testar a conexão” acima. Confira se o computador e os aparelhos estão no mesmo Wi‑Fi e se os alunos usam o endereço com números (192.168…), nunca “localhost”. No Windows, permita o Atlas no Firewall para Redes privadas.'),
      faq('Dois professores podem aplicar provas ao mesmo tempo?', 'Sim. Cada computador do professor tem seu próprio endereço e código de prova; os alunos usam o QR Code daquele professor. Um único endereço geral para toda a escola exige um servidor e um nome de rede configurados pela escola.'),
      faq('Esqueci o PIN', 'No aplicativo para Windows, abra o menu Atlas › Mostrar PIN do perfil principal. Na versão com janela preta, o PIN aparece nela e fica no arquivo data/pin.txt.'),
      faq('Como uso ChatGPT, Gemini, Claude ou outra IA?', 'Em Configurações › Inteligência artificial, cole a chave de API do provedor, clique em “Testar conexão”, escolha o modelo e salve. Depois escolha qual IA elabora e qual analisa as questões.'),
      faq('Quero testar o Atlas sem mexer nos meus dados', 'Em Configurações › Modo de teste, ative os dados fictícios. Uma faixa amarela avisa que o modo está ativo; ao sair, seus dados reais voltam intactos.'),
      faq('Apaguei algo por engano', 'Antes de cada limpeza e de cada importação do SGE o Atlas guarda uma cópia de segurança. Em Configurações › Limpeza, baixe a cópia em “Backups de segurança” e restaure em Configurações › Backup e privacidade.'),
      faq('Onde ficam backup, histórico e privacidade?', 'Em Configurações › Backup e privacidade. Ali você também cria uma senha para as cópias.'),
      faq('Um aluno enviou sem querer', 'Em Resultados, abra o aluno e clique em “Reabrir para o aluno”.'),
      faq('Como importar as turmas do SGE?', 'No Atlas instalado, aba Turma › Importar do SGE. Entre com seu usuário e senha na janela do SGE (o Atlas não vê nem guarda a senha). Depois do login, o Atlas lê todas as suas turmas, uma por uma, e salva sozinho: turmas com o mesmo nome são atualizadas e as novas são criadas. Antes, ele guarda uma cópia de segurança. No fim, a janela do SGE fecha e o login é apagado.'),
      faq('Onde estão as provas e os gabaritos do ENEM?', 'Em Prova › ENEM: escolha o ano e o caderno pela cor da capa. Você vê o gabarito oficial (de 2020 a 2025, todas as cores), as questões completas de 2023 com as figuras originais, confere as respostas de um aluno e consulta os temas e as 5 competências da redação.'),
      faq('Como evito cola na prova em papel?', 'Na aba Prova, toque em ⋯ › Prova no papel › Versões A, B, C e D. Cada versão tem outra ordem de questões e alternativas, e a câmera reconhece a versão na hora de corrigir.'),
      faq('Como faço uma revisão com a turma no telão?', 'Na aba Prova, toque em ⋯ › Quiz ao vivo no telão. Os alunos entram pelo QR Code e respondem no celular. Não vale nota.'),
      faq('O que é a “Análise das questões”?', 'Fica em Resultados, com 10 provas entregues ou mais. Mostra quais questões separaram quem aprendeu de quem não aprendeu e quais podem estar com o gabarito errado.'),
      faq('Quero mudar uma prova que já tem respostas', 'As questões ficam travadas. Na aba Prova, toque em ⋯ › Duplicar e altere a cópia.'),
      faq('O PDF não aparece direito no celular do aluno', 'O Atlas desenha o PDF dentro da prova, então deve aparecer. Se uma página falhar, o aluno pode tocar em “Abrir em outra aba”. Um DOCX também funciona.'))));
}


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


// ---------- diagnóstico de rede
const row = (state, title, text) => h('div', { class: `check ${state}` }, h('span', { class: 'check-dot', 'aria-hidden': 'true' }), h('div', {}, h('div', { class: 'check-title' }, title), text && h('div', { class: 'caption' }, text)));

function checks(d) {
  const out = [row('ok', 'O Atlas está funcionando', `Este ${onPhone() ? 'celular' : 'computador'} está respondendo.`)];
  const reachable = d.urls.filter((u) => u.reachable);
  if (d.lan === false) {
    out.push(row('warn', 'O Atlas está só neste celular', 'Toque em Ligar o Atlas, no Início, para os alunos entrarem.'));
  } else if (!d.urls.length) {
    out.push(row('bad', 'Este computador não está conectado a uma rede', 'Conecte-o ao Wi‑Fi da sala (ou ligue o roteador) e teste de novo.'));
  } else if (!reachable.length) {
    out.push(row('warn', 'O endereço da rede não respondeu', `${d.urls.map((u) => `${u.url}/prova`).join(' · ')}. Pode ser um bloqueio do Firewall ou do antivírus deste computador. No aplicativo para Windows, use o menu Atlas › Liberar no Firewall do Windows.`));
  } else {
    out.push(row('ok', 'Endereço para os alunos', reachable.map((u) => `${u.url}/prova`).join(' · ')));
  }
  const bad = d.interfaces.filter((i) => i.virtual || i.linkLocal);
  if (bad.length && d.interfaces.length > bad.length) out.push(row('warn', 'Há redes virtuais neste computador', `Ignore endereços de ${bad.map((i) => i.name).join(', ')}. Use o que começa com 192.168 ou 10.`));
  if (d.port !== 80) out.push(row('warn', `O Atlas está usando a porta ${d.port}`, 'A porta 80 estava ocupada. Os endereços e o QR Code já incluem a porta; se os alunos digitarem à mão, precisam escrever o endereço completo com “:' + d.port + '”.'));
  if (d.exportDir) out.push(row('ok', 'Cópia automática ao encerrar a prova', `A cópia de cada prova é salva em ${d.exportDir}. Se essa pasta sincroniza com a nuvem, a cópia já fica fora do computador.`));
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
