import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => fs.readFileSync(path.join(base, relative), 'utf8');

test('painel do professor contém as seis abas e o visual compartilhado', () => {
  const page = read('professor.html');
  for (const tab of ['turma', 'prova', 'banco', 'enem', 'descritores', 'resultados', 'ajuda']) {
    assert.match(page, new RegExp('data-tab="'+tab+'"'));
    assert.match(page, new RegExp('id="tab-'+tab+'"'));
  }
  assert.match(page, /reference-redesign\.css/);
  assert.match(page, /id="settings-open"/);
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
  assert.match(bank, /api\('\/api\/exams'\)/);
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
    if (tab === 'configuracoes') assert.match(page, /id="settings-open"/, 'engrenagem ausente');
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

test('todas as telas usam o visual no padrão Apple (hig.css por último) e o celular tem a aba Mais', () => {
  for (const page of ['professor.html', 'prova.html', 'projetor.html', 'quiz.html', 'quiz-telao.html', 'teste.html', 'index.html']) {
    const links = [...read(page).matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((match) => match[1]);
    assert.equal(links.at(-1), '/src/styles/hig.css', `${page}: hig.css precisa ser a última folha de estilo`);
  }
  const page = read('professor.html');
  assert.match(page, /id="more-open"/);
  for (const tab of ['banco', 'enem', 'descritores', 'ajuda']) assert.match(page, new RegExp('class="tab-secondary" data-tab="' + tab + '"'));
  const css = read('src/styles/hig.css');
  assert.match(css, /prefers-reduced-transparency: reduce/);
  assert.match(css, /prefers-contrast: more/);
  assert.match(css, /prefers-color-scheme: dark/);
  assert.doesNotMatch(css, /radial-gradient/i, 'sem os degradês de fundo do tema antigo');
  assert.match(css, /--accent: var\(--hig-tint\)/, 'um só tom de destaque');
});
