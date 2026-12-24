/**
 * Atlas: recebe as notas da prova nesta planilha.
 * Só o Atlas que tem a chave abaixo consegue ler a lista e gravar notas, e só na coluna escolhida.
 * @OnlyCurrentDoc
 */
const ATLAS_CHAVE = '__CHAVE__';

function doPost(e) {
  let resposta;
  try { resposta = atlasAtender_(JSON.parse(e.postData.contents)); }
  catch (erro) { resposta = { ok: false, code: 'script', message: String((erro && erro.message) || erro) }; }
  resposta.atlas = 1;
  return ContentService.createTextOutput(JSON.stringify(resposta)).setMimeType(ContentService.MimeType.JSON);
}

function atlasAtender_(pedido) {
  if (pedido.key !== ATLAS_CHAVE) return { ok: false, code: 'key' };
  // Num script preso à planilha isto funciona no app da Web e pede acesso só a ela. A documentação do Google não garante;
  // openById seria o caminho documentado, mas exigiria acesso a todas as planilhas da conta. Se falhar, o Atlas avisa.
  let planilha = null;
  try { planilha = SpreadsheetApp.getActiveSpreadsheet(); } catch (erro) { /* tratado abaixo */ }
  if (!planilha) return { ok: false, code: 'active' };
  if (pedido.action === 'tabs') {
    const abas = planilha.getSheets().filter(function (aba) { return atlasTabela_(aba, pedido.column); });
    return { ok: true, title: planilha.getName(), tabs: abas.map(function (aba) { return aba.getName(); }) };
  }
  const aba = planilha.getSheetByName(pedido.tab);
  const tabela = aba && atlasTabela_(aba, pedido.column);
  if (!tabela) return { ok: false, code: 'tab' };
  if (pedido.action === 'read') return { ok: true, rows: atlasLinhas_(aba, tabela) };
  if (pedido.action !== 'write') return { ok: false, code: 'action' };

  const trava = LockService.getDocumentLock();
  trava.waitLock(10000);
  try {
    const linhas = {};
    atlasLinhas_(aba, tabela).forEach(function (linha) { linhas[linha.row] = linha; });
    // Confere tudo antes de gravar: se alguém mexeu na planilha no meio do caminho, nada é gravado.
    const mudou = pedido.items.some(function (item) {
      const linha = linhas[item.row];
      return !linha || linha.name !== item.sheetName || String(linha.value) !== String(item.before) || typeof item.grade !== 'number';
    });
    if (mudou) return { ok: false, code: 'changed' };
    if (pedido.items.some(function (item) { return aba.getRange(item.row, tabela.nota).getFormula(); })) return { ok: false, code: 'formula' };
    pedido.items.forEach(function (item) { aba.getRange(item.row, tabela.nota).setValue(item.grade); });
    SpreadsheetApp.flush();
    return { ok: true, written: pedido.items.length };
  } finally { trava.releaseLock(); }
}

function atlasTexto_(valor) {
  return String(valor).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Procura, nas primeiras linhas, o cabeçalho com Nº, Aluno e a coluna da nota.
function atlasTabela_(aba, coluna) {
  const altura = Math.min(15, aba.getLastRow());
  const largura = aba.getLastColumn();
  if (!altura || !largura) return null;
  const topo = aba.getRange(1, 1, altura, largura).getDisplayValues();
  for (let i = 0; i < topo.length; i++) {
    const titulos = topo[i].map(atlasTexto_);
    const achar = function (nomes) { return titulos.findIndex(function (titulo) { return nomes.indexOf(titulo) >= 0; }) + 1; };
    const numero = achar(['n', 'no', 'num', 'numero']);
    const nome = achar(['aluno', 'alunos', 'aluna', 'estudante', 'estudantes', 'nome']);
    const nota = achar([atlasTexto_(coluna)]);
    if (numero && nome && nota) return { linha: i + 1, numero: numero, nome: nome, nota: nota, largura: largura };
  }
  return null;
}

function atlasLinhas_(aba, tabela) {
  const total = aba.getLastRow() - tabela.linha;
  if (total < 1) return [];
  return aba.getRange(tabela.linha + 1, 1, total, tabela.largura).getValues()
    .map(function (celulas, i) {
      return { row: tabela.linha + 1 + i, number: String(celulas[tabela.numero - 1]).trim(), name: String(celulas[tabela.nome - 1]).trim(), value: celulas[tabela.nota - 1] };
    })
    .filter(function (linha) { return /^\d+$/.test(linha.number) && linha.name; });
}
