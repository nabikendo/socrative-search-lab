const KEY = 'atlas.theme';
const FONT = 'atlas.fontsize';
const CONTRAST = 'atlas.highcontrast';
const COMPACT = 'atlas.compact';
const PRESENT = 'atlas.presentation';
const themes = ['auto', 'light', 'dark'];
const sizes = ['small', 'medium', 'large'];
const read = (key, fallback) => { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } };
const save = (key, value) => { try { localStorage.setItem(key, value); } catch { /* storage may be disabled */ } };
// No aplicativo Android, a aparência é do aparelho: escolhida nos Ajustes do app, na prova ou no painel, vale nos três.
const DEVICE_KEYS = { theme: KEY, fontSize: FONT, highContrast: CONTRAST, compact: COMPACT };
export function isDeviceAppearance(field) { return field in DEVICE_KEYS && typeof globalThis.AtlasApp?.setAppearance === 'function'; }
export function deviceAppearance() {
  let chosen = {};
  try { chosen = JSON.parse(globalThis.AtlasApp?.appearance?.() || '{}') || {}; } catch { /* app antigo ou resposta estranha: segue a página */ }
  return Object.fromEntries(Object.keys(DEVICE_KEYS).filter((field) => chosen[field] !== undefined).map((field) => [field, chosen[field]]));
}
export function rememberOnDevice(partial) {
  const own = Object.fromEntries(Object.entries(partial).filter(([field]) => isDeviceAppearance(field)));
  if (Object.keys(own).length) globalThis.AtlasApp.setAppearance(JSON.stringify(own));
}
function adoptDeviceAppearance() {
  for (const [field, value] of Object.entries(deviceAppearance())) save(DEVICE_KEYS[field], String(value));
}
export function getAppearance() {
  const theme = read(KEY, 'auto');
  const fontSize = read(FONT, 'medium');
  return { theme: themes.includes(theme) ? theme : 'auto', fontSize: sizes.includes(fontSize) ? fontSize : 'medium',
    highContrast: read(CONTRAST, 'false') === 'true', compact: read(COMPACT, 'false') === 'true',
    presentation: read(PRESENT, 'false') === 'true' };
}
export function applySavedTheme() {
  const settings = getAppearance();
  const root = document.documentElement;
  // app aberto com outro tema: "Automático" precisa dizer qual é o do sistema (o prefers-color-scheme é o do app)
  const system = settings.theme === 'auto' ? globalThis.AtlasApp?.systemTheme?.() : '';
  if (system === 'light' || system === 'dark') root.dataset.theme = system;
  else if (settings.theme === 'auto') root.removeAttribute('data-theme');
  else root.dataset.theme = settings.theme;
  root.dataset.fontSize = settings.fontSize;
  root.toggleAttribute('data-high-contrast', settings.highContrast);
  root.toggleAttribute('data-compact', settings.compact);
  root.toggleAttribute('data-presentation', settings.presentation);
  for (const control of document.querySelectorAll('[data-theme-toggle]')) {
    control.textContent = 'Tema: ' + ({ auto: 'Automático', light: 'Claro', dark: 'Escuro' }[settings.theme]);
    control.setAttribute('aria-label', 'Tema atual: ' + settings.theme);
  }
  window.dispatchEvent(new CustomEvent('atlas:appearance-changed', { detail: settings }));
  return settings;
}
// remember: false quando a mudança não foi escolha de quem usa este aparelho (preferência vinda do servidor).
export function setAppearance(partial, { remember = true } = {}) {
  if (remember) rememberOnDevice(partial);
  if (partial.theme !== undefined && themes.includes(partial.theme)) save(KEY, partial.theme);
  if (partial.fontSize !== undefined && sizes.includes(partial.fontSize)) save(FONT, partial.fontSize);
  for (const [field, key] of [['highContrast', CONTRAST], ['compact', COMPACT], ['presentation', PRESENT]]) {
    if (typeof partial[field] === 'boolean') save(key, String(partial[field]));
  }
  return applySavedTheme();
}
export function toggleTheme() {
  const current = getAppearance().theme;
  return setAppearance({ theme: themes[(themes.indexOf(current) + 1) % themes.length] }).theme;
}
export function initializeThemeButton() {
  adoptDeviceAppearance();
  applySavedTheme();
  for (const button of document.querySelectorAll('[data-theme-toggle]')) button.addEventListener('click', toggleTheme);
}
