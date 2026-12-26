import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// no Windows, o Git troca o fim das linhas; aqui as expressões procuram \n
const read = (relative) => fs.readFileSync(path.join(base, relative), 'utf8').replaceAll('\r\n', '\n');

test('painel do professor contém todas as telas e o visual compartilhado', () => {
  const page = read('professor.html');
  for (const tab of ['inicio', 'turma', 'prova', 'banco', 'enem', 'descritores', 'resultados']) assert.match(page, new RegExp('data-tab="'+tab+'"'));
  for (const tab of ['inicio', 'turma', 'prova', 'banco', 'enem', 'descritores', 'resultados', 'ajuda', 'configuracoes']) assert.match(page, new RegExp('id="tab-'+tab+'"'));
  assert.match(page, /reference-redesign\.css/);
});

test('tela do aluno conserva controles de prova e rascunho sem IDs duplicados', () => {
  const page = read('prova.html');
  const ids = [...page.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(ids).size, ids.length, 'IDs HTML duplicados confundem os eventos e o salvamento');
  for (const id of ['exam','q-card','grid','scratch','submit','submit-side','hud-label','progress-bar','save-state']) {
    assert.ok(ids.includes(id), 'controle ausente: '+id);
  }
  assert.match(page, /reference-redesign\.css/);
});

test('Banco mostra dados do sistema e não contém exemplos artificiais das referências', () => {
  const bank = read('src/professor/bank.js');
  assert.match(bank, /api\('\/api\/question-bank'\)/);
  assert.match(bank, /atlas\.bank\.pending/);
  assert.match(bank, /richText\(question\.explanation/, 'a resolução com fórmulas não pode aparecer como LaTeX cru');
  assert.doesNotMatch(bank, /Prof\. Ricardo|148 questões|Q-2041|68\.4%/);
});

test('layout é responsivo e mantém suporte a tema escuro', () => {
  assert.match(read('src/styles/reference-redesign.css'), /@media \(max-width:820px\)/);
  assert.match(read('src/styles/base.css'), /data-theme="dark"/);
});

test('cada aba registrada no main.js tem botão e seção no HTML (aba sem seção deixa as outras em branco)', () => {
  const page = read('professor.html');
  const main = read('src/professor/main.js');
  const registered = [...main.match(/const tabs = \{([^}]*)\}/)[1].matchAll(/(\w+):/g)].map((match) => match[1]);
  assert.deepEqual(registered.sort(), ['ajuda', 'banco', 'configuracoes', 'descritores', 'inicio', 'prova', 'resultados', 'turma']);
  for (const tab of registered) {
    if (tab === 'ajuda') assert.match(read('src/professor/settings.js'), /'atlas:goto', \{ detail: 'ajuda' \}/, 'Ajuda abre pelos Ajustes');
    else assert.match(page, new RegExp('data-tab="' + tab + '"'), 'botão ausente: ' + tab);
    assert.match(page, new RegExp('<section id="tab-' + tab + '"'), 'seção ausente: ' + tab);
  }
});


test('navegação do professor registra eventos em todos os botões de aba', () => {
  const main = read('src/professor/main.js');
  assert.ok(main.includes("for (const button of document.querySelectorAll('[data-tab]')) button.addEventListener"));
  assert.ok(!main.includes("for (const button of $('[data-tab]'))"));
});

test('painel do professor mostra aviso visível até iniciar (falha ao carregar não deixa tela branca)', () => {
  const page = read('professor.html');
  assert.match(page, /<main id="boot"[^>]*role="status"/);
  assert.ok(page.indexOf('id="boot"') < page.indexOf('id="login"'));
  assert.match(read('src/professor/main.js'), /document\.getElementById\('boot'\)\?\.remove\(\)/);
});

test('entregar logo após responder espera a gravação em andamento (sem falso "respostas não salvas")', () => {
  const code = read('src/prova.js');
  // flush() chamado durante outra gravação devolve a mesma promessa, em vez de retornar na hora
  assert.match(code, /function flush\(\) \{\s*if \(state\.flushing\) return state\.flushPromise;/);
  assert.match(code, /await flush\(\);\s*if \(Object\.keys\(state\.pending\)\.length\)/);
});

test('todas as telas usam o visual no padrão Apple, com o Material 3 por cima como opção', () => {
  for (const page of ['professor.html', 'prova.html', 'projetor.html', 'quiz.html', 'quiz-telao.html', 'teste.html', 'index.html']) {
    const links = [...read(page).matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((match) => match[1]);
    assert.deepEqual(links.slice(-2), ['/src/styles/hig.css', '/src/styles/material.css'], `${page}: hig.css e material.css fecham as folhas de estilo`);
  }
  const css = read('src/styles/hig.css');
  assert.match(css, /prefers-reduced-transparency: reduce/);
  assert.match(css, /prefers-contrast: more/);
  assert.match(css, /prefers-color-scheme: dark/);
  assert.doesNotMatch(css, /radial-gradient/i, 'sem os degradês de fundo do tema antigo');
  assert.doesNotMatch(css, /--hig-(wash|hero|grouped):[^;]*gradient/i, 'fundo e cartão de destaque de uma cor só');
  assert.match(css, /--accent: var\(--hig-tint\)/, 'um só tom de destaque');
  // material.css só vale no estilo Material 3: nenhuma regra solta muda o estilo Liquid Glass
  const material = read('src/styles/material.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '').replace(/@media[^{]*\{/g, '');
  for (const [, selector] of material.matchAll(/([^{}]+)\{[^{}]*\}/g)) for (const part of selector.split(/,(?![^(]*\))/)) assert.match(part, /data-style="material"/, part.trim());
});

test('estilo Material 3: as peças novas entram no lugar das que existiam e o Liquid Glass não muda', () => {
  const hig = read('src/styles/hig.css');
  const material = read('src/styles/material.css');
  assert.doesNotMatch(material, /var\(--m3-(on-)?tertiary-container\)/, 'o tom lilás do Material 3 não volta aos fundos');
  // no Liquid Glass: o menu "Exportar" de sempre, sem botão + e sem segundo botão de exportar
  assert.match(hig, /\.split \{ display: contents; \}/);
  assert.match(hig, /\.split-more, html:root \.btn\.m3-only \{ display: none; \}/);
  // o botão + é do celular; no computador, as mesmas ações ficam ao lado da busca: nunca os dois juntos
  assert.match(hig, /\n\.fab \{ display: none; \}\n@media \(max-width: 720px\) \{\n  html:root #app \.fab \{ display: block;/);
  assert.match(hig, /@media \(max-width: 720px\) \{ html:root \.desk-only \{ display: none !important; \} \}/);
  const bank = read('src/professor/bank.js');
  assert.match(bank, /moreMenu\(moreActions\(\)\)/);
  assert.match(bank, /fabMenu\(\[\.\.\.moreActions\(\), questions\.length > 0 && menuItem\('Montar prova'/);
  assert.match(read('src/professor/results.js'), /splitMenu\(h\('a', \{ class: 'btn secondary m3-only', href: `\/api\/exams\/\$\{id\}\/export\.xlsx`/);
  // onda e forma só se mexem se a pessoa não pediu menos movimento
  assert.match(read('src/styles/base.css'), /prefers-reduced-motion: reduce\) \{ \* \{ transition: none !important; animation: none !important; \} \}/);
});

test('menus: a lista aberta não é cortada pelo cartão, nem coberta pela barra de salvar, nem sai da tela', () => {
  const hig = read('src/styles/hig.css');
  assert.match(hig, /\.atlas-bank-question:has\(details\.menu\[open\]\) \{ overflow: visible; \}/);
  const layer = (selector) => Number(hig.match(new RegExp(`${selector} \\{[^}]*z-index: (\\d+)`))[1]);
  assert.ok(layer('html:root \\.menu-list') > layer('\\.float-bar:not\\(\\[hidden\\]\\)'));
  assert.match(read('src/lib/menu.js'), /list\.style\.translate = shift/);
});

test('barra de baixo: Início, Turma, Provas, Resultados e Ajustes; Banco, ENEM e Descritores abrem por Provas', () => {
  const page = read('professor.html');
  const rail = page.split('class="rail-tabs"')[1].split('</nav>')[0];
  const buttons = [...rail.matchAll(/<button[^>]*>/g)].map((match) => match[0]);
  const names = (list) => list.map((button) => button.match(/data-tab="(\w+)"/)[1]);
  assert.deepEqual(names(buttons.filter((button) => !button.includes('tab-secondary'))), ['inicio', 'turma', 'prova', 'resultados', 'configuracoes']);
  assert.deepEqual(names(buttons.filter((button) => button.includes('tab-secondary'))), ['banco', 'enem', 'descritores']);
  const exam = read('src/professor/exam.js');
  for (const tab of ['banco', 'enem', 'descritores']) assert.match(exam, new RegExp(`goto\\('${tab}'\\)`), `sem caminho para ${tab} no celular`);
  assert.match(page, /id="search-open"/);
  assert.doesNotMatch(page, /more-open/);
});

test('cabeçalho único: voltar, título, número e ações ficam em professor.html, e cada tela só diz o que mostrar', () => {
  const page = read('professor.html');
  for (const id of ['page-back', 'page-title', 'page-count', 'page-actions']) assert.match(page, new RegExp(`id="${id}"`), id);
  const main = read('src/professor/main.js');
  assert.match(main, /window\.addEventListener\('atlas:header'/);
  // o Voltar do Android faz o mesmo que a seta da tela
  assert.match(main, /window\.atlasBack = /);
  for (const file of ['exam', 'results', 'roster', 'enem', 'settings']) assert.match(read(`src/professor/${file}.js`), /setHeader\('/, file);
});

test('nada sumiu na limpeza: cada função continua num menu ou numa tela', () => {
  const screens = { exam: read('src/professor/exam.js'), results: read('src/professor/results.js'), bank: read('src/professor/bank.js') };
  const expected = {
    exam: ['Abrir para os alunos', 'Pausar turma', 'Retomar prova', 'Encerrar prova', 'Cancelar agendamento', 'Salvar agendamento', 'Ensaiar prova salva', 'Quiz ao vivo no telão', 'Imprimir prova', 'Imprimir gabarito',
      'Imprimir com letra maior', 'Versões A, B, C e D', 'Imprimir folhas de resposta', 'Corrigir folhas pela câmera', 'Duplicar', 'Duplicar como nova versão', 'Criar segunda chamada', 'Excluir', 'Adicionar questão', 'Questão aberta',
      'Redação ENEM', 'Colar várias questões em texto', 'Salvar no banco de questões', 'Embaralhar para cada aluno', 'Mostrar feedback após cada questão', 'Simulado do ENEM', 'As questões estão em um PDF', 'Fórmula', 'Gráfico', 'Tabela'],
    results: ['Planilha (CSV)', 'Planilha (XLSX)', 'Planilha no formato da escola', 'Notas na planilha', 'Relatório para impressão', 'Avisar quando entregarem', 'Corrigir folhas pela câmera', 'Anular questão', 'Programar devolutiva', 'Comparar avaliações', 'Baixar relatório individual em PDF'],
    bank: ['Nova questão', 'Montar prova', 'Questões prontas', 'Importar questões de PDF', 'Ver provas salvas', 'Favoritar', 'Editar', 'Excluir', 'Adicionar à prova', 'Dificuldade', 'Habilidade'],
  };
  for (const [screen, labels] of Object.entries(expected)) for (const label of labels) assert.ok(screens[screen].includes(label), `${screen}: ${label}`);
});

test('ícone do Atlas nas páginas: imagem pronta e leve, com tamanho definido', () => {
  // Um desenho SVG com sombras e desfoques, sem tamanho, tomava a tela nas boas-vindas e pesava no WebView do celular.
  const files = fs.readdirSync(path.join(base, 'public/icones'));
  assert.equal(files.length, 6);
  for (const file of files) {
    assert.match(file, /^[a-z]+\.png$/);
    assert.ok(fs.statSync(path.join(base, 'public/icones', file)).size < 60_000, `${file} pesado demais`);
  }
  assert.match(read('src/styles/hig.css'), /html:root \.atlas-brand-icon \{ width: 40px; height: 40px;/);
  for (const page of ['professor.html', 'prova.html', 'quiz.html', 'index.html']) assert.doesNotMatch(read(page), /icones\/\w+\.svg/);
});

test('borda do vidro é uma sombra interna, sem degradê recortado em cápsula', () => {
  // Essa combinação derrubava a placa de vídeo do emulador do Android ao abrir o painel (Chromium 113).
  const css = read('src/styles/hig.css');
  const rims = css.match(/--glass-rim: [^;]+;/g);
  assert.equal(rims.length, 5);
  for (const rim of rims) assert.match(rim, /^--glass-rim: inset 0 0 0 1px /);
  assert.doesNotMatch(css, /mask-composite|background: var\(--glass-rim\)/);
});

test('as cores do Material 3 no app Android são as mesmas da página, no claro e no escuro', () => {
  const css = fs.readFileSync(new URL('../src/styles/material.css', import.meta.url), 'utf8');
  const java = fs.readFileSync(new URL('../android/app/src/main/java/br/com/atlas/provas/Palette.java', import.meta.url), 'utf8');
  const roles = [...java.match(/ROLES = \{([^}]+)\}/)[1].matchAll(/"([a-z-]+)"/g)].map((match) => match[1]);
  for (const [name, selector] of [['LIGHT', 'html:root[data-style="material"] {'], ['DARK', 'html:root[data-style="material"][data-theme="dark"] {']]) {
    const colors = [...java.match(new RegExp(`${name} = \\{([^}]+)\\}`))[1].matchAll(/0xFF([0-9A-F]{6})/g)].map((match) => `#${match[1].toLowerCase()}`);
    const start = css.indexOf(selector); const block = css.slice(start, css.indexOf('}', start));
    assert.equal(colors.length, roles.length);
    roles.forEach((role, i) => assert.equal(block.match(new RegExp(`--m3-${role}: (#[0-9a-f]{6});`))?.[1], colors[i], `${name} ${role}`));
  }
});
