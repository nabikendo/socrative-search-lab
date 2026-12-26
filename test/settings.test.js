import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { DEFAULT_ICON, isAppIcon } from '../shared/app-icons.js';

const source = readFileSync(new URL('../src/lib/theme.js', import.meta.url), 'utf8')
  .replace(/^import [^\n]*\n/m, '')
  .replace(/export (function|const) /g, '$1 ');
function harness(initial = {}, AtlasApp) {
  const values = new Map(Object.entries(initial));
  const attrs = new Map();
  const root = {
    dataset: {},
    style: { colors: {}, setProperty(name, value) { this.colors[name] = value; }, removeProperty(name) { delete this.colors[name]; } },
    setAttribute(key,value) { attrs.set(key,value); },
    removeAttribute(key) { attrs.delete(key); if(key==='data-theme')delete this.dataset.theme; },
    toggleAttribute(key,on) { if(on)attrs.set(key,'');else attrs.delete(key); }
  };
  const document = { documentElement:root, querySelectorAll:(selector)=>selector==='[data-app-icon]'?marks:[] };
  const marks = [{ tagName: 'IMG' }, { tagName: 'LINK' }];
  const localStorage = { getItem:key=>values.get(key)??null, setItem:(key,value)=>values.set(key,value) };
  const window = { dispatchEvent(){} };
  const context = vm.createContext({ DEFAULT_ICON, isAppIcon, AtlasApp, document, localStorage, window, CustomEvent:class { constructor(type,options){this.type=type;this.detail=options.detail;} } });
  vm.runInContext(source+'\nthis.api={getAppearance,setAppearance,applySavedTheme,toggleTheme,initializeThemeButton,isDeviceAppearance}',context);
  return { ...context.api,root,attrs,values,marks };
}
test('theme cycle light → dark → auto → light',()=>{
  const h=harness({'atlas.theme':'light'});
  assert.equal(h.toggleTheme(),'dark');assert.equal(h.root.dataset.theme,'dark');
  assert.equal(h.toggleTheme(),'auto');assert.equal(h.root.dataset.theme,undefined);
  assert.equal(h.toggleTheme(),'light');assert.equal(h.root.dataset.theme,'light');
});
test('appearance persists across new sessions',()=>{
  const h=harness();h.setAppearance({theme:'dark',fontSize:'large',highContrast:true,compact:true});
  const next=harness(Object.fromEntries(h.values));
  next.applySavedTheme();
  assert.equal(next.root.dataset.theme,'dark');
  assert.equal(next.root.dataset.fontSize,'large');
  assert.equal(next.attrs.has('data-high-contrast'),true);
  assert.equal(next.attrs.has('data-compact'),true);
});
test('automatic mode leaves OS color scheme in control',()=>{
  const h=harness({'atlas.theme':'auto'});
  h.applySavedTheme();
  assert.equal(h.root.dataset.theme,undefined);
});
test('presentation independent of selected theme',()=>{
  const h=harness({'atlas.theme':'light'});
  h.setAppearance({presentation:true});
  assert.equal(h.root.dataset.theme,'light');
  assert.equal(h.attrs.has('data-presentation'),true);
});

// O app Android guarda a aparência do aparelho e conversa com a página por AtlasApp (ver Appearance.java).
function phone(chosen = {}, system = '') {
  const app = { chosen: { ...chosen }, appearance: () => JSON.stringify(app.chosen), setAppearance: (json) => { Object.assign(app.chosen, JSON.parse(json)); }, systemTheme: () => system };
  return app;
}
test('no app Android, a escolha feita na tela inicial vale na página, mesmo com outra guardada nela', () => {
  const h = harness({ 'atlas.theme': 'light' }, phone({ theme: 'dark', fontSize: 'large' }));
  h.initializeThemeButton();
  assert.equal(h.root.dataset.theme, 'dark');
  assert.equal(h.root.dataset.fontSize, 'large');
});
test('no app Android, o que nunca foi escolhido no aparelho segue a página', () => {
  const h = harness({ 'atlas.theme': 'dark' }, phone({ compact: true }));
  h.initializeThemeButton();
  assert.equal(h.root.dataset.theme, 'dark');
  assert.equal(h.attrs.has('data-compact'), true);
});
test('mudar na prova ou no painel guarda no aparelho; a preferência do servidor e o modo apresentação, não', () => {
  const app = phone();
  const h = harness({}, app);
  h.setAppearance({ theme: 'light', fontSize: 'large', highContrast: true, compact: false, presentation: true }, { remember: false });
  assert.deepEqual(app.chosen, {});
  h.setAppearance({ theme: 'dark', presentation: true });
  assert.deepEqual(app.chosen, { theme: 'dark' });
  assert.equal(h.isDeviceAppearance('presentation'), false);
});
test('app aberto no escuro com o sistema no claro: voltar para Automático mostra o claro', () => {
  const h = harness({}, phone({ theme: 'dark' }, 'light'));
  h.initializeThemeButton();
  assert.equal(h.root.dataset.theme, 'dark');
  h.setAppearance({ theme: 'auto' });
  assert.equal(h.root.dataset.theme, 'light');
});
test('app Android antigo ou resposta estranha: a página continua como antes', () => {
  for (const app of [{ download() {} }, { appearance: () => 'x', setAppearance() {} }, { appearance: () => 'null', setAppearance() {} }]) {
    const h = harness({ 'atlas.theme': 'dark' }, app);
    h.initializeThemeButton();
    h.setAppearance({ fontSize: 'small' });
    assert.equal(h.root.dataset.theme, 'dark');
    assert.equal(h.root.dataset.fontSize, 'small');
  }
});

test('estilo e ícone: começam em Liquid Glass e Prova, valem na hora e recusam valor desconhecido', () => {
  const h = harness();
  h.applySavedTheme();
  assert.equal(h.root.dataset.style, 'glass');
  assert.equal(h.marks[0].src, '/icones/prova.png');
  h.setAppearance({ style: 'material', icon: 'globo' });
  assert.equal(h.root.dataset.style, 'material');
  assert.equal(h.marks[0].src, '/icones/globo.png');
  assert.equal(h.marks[1].href, '/icones/globo.png');
  const strange = harness({ 'atlas.style': 'outro', 'atlas.icon': '../segredo' });
  strange.applySavedTheme();
  assert.equal(strange.root.dataset.style, 'glass');
  assert.equal(strange.marks[0].src, '/icones/prova.png');
});
test('Material 3 no Android usa as cores do papel de parede; só papéis e cores válidos entram', () => {
  const app = phone({ style: 'material', theme: 'dark' });
  app.palette = () => JSON.stringify({ dark: { primary: '#aabbcc', surface: 'url(//x)', outro: '#ffffff' }, light: { primary: '#112233' } });
  const h = harness({}, app);
  h.initializeThemeButton();
  assert.deepEqual(h.root.style.colors, { '--m3-primary': '#aabbcc' });
  h.setAppearance({ theme: 'light' });
  assert.deepEqual(h.root.style.colors, { '--m3-primary': '#112233' });
  h.setAppearance({ style: 'glass' });
  assert.deepEqual(h.root.style.colors, {});
});
