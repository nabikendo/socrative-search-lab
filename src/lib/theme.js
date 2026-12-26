import { DEFAULT_ICON, isAppIcon } from '../../shared/app-icons.js';

const KEY = 'atlas.theme';
const STYLE = 'atlas.style';
const ICON = 'atlas.icon';
const FONT = 'atlas.fontsize';
const CONTRAST = 'atlas.highcontrast';
const COMPACT = 'atlas.compact';
const PRESENT = 'atlas.presentation';
const themes = ['auto', 'light', 'dark'];
const sizes = ['small', 'medium', 'large'];
const styles = ['glass', 'material']; // Liquid Glass (Apple) ou Material 3 (Android)
const read = (key, fallback) => { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } };
const save = (key, value) => { try { localStorage.setItem(key, value); } catch { /* storage may be disabled */ } };
// No aplicativo Android, a aparência é do aparelho: escolhida nos Ajustes do app, na prova ou no painel, vale nos três.
const DEVICE_KEYS = { style: STYLE, icon: ICON, theme: KEY, fontSize: FONT, highContrast: CONTRAST, compact: COMPACT };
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
  const style = read(STYLE, 'glass');
  const icon = read(ICON, DEFAULT_ICON);
  return { style: styles.includes(style) ? style : 'glass', icon: isAppIcon(icon) ? icon : DEFAULT_ICON,
    theme: themes.includes(theme) ? theme : 'auto', fontSize: sizes.includes(fontSize) ? fontSize : 'medium',
    highContrast: read(CONTRAST, 'false') === 'true', compact: read(COMPACT, 'false') === 'true',
    presentation: read(PRESENT, 'false') === 'true' };
}
export const iconUrl = (id) => `/icones/${isAppIcon(id) ? id : DEFAULT_ICON}.png`;
// Material 3 no app Android 12 ou mais novo: as cores vêm do papel de parede do aparelho (Palette.java).
// Só entram papéis conhecidos e cores #rrggbb; nos outros aparelhos valem as cores de material.css.
const WALLPAPER_ROLES = ['primary', 'on-primary', 'primary-container', 'on-primary-container', 'secondary-container', 'on-secondary-container',
  'tertiary-container', 'on-tertiary-container', 'surface', 'surface-low', 'surface-container', 'surface-high', 'on-surface', 'on-surface-variant', 'outline', 'outline-variant'];
function applyWallpaperColors(root, style) {
  let palette = {};
  try { palette = style === 'material' ? JSON.parse(globalThis.AtlasApp?.palette?.() || '{}') || {} : {}; } catch { /* sem as cores do aparelho */ }
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const colors = palette[dark ? 'dark' : 'light'] || {};
  for (const role of WALLPAPER_ROLES) {
    if (/^#[0-9a-f]{6}$/i.test(colors[role])) root.style?.setProperty(`--m3-${role}`, colors[role]); else root.style?.removeProperty(`--m3-${role}`);
  }
}
export function applySavedTheme() {
  const settings = getAppearance();
  const root = document.documentElement;
  // app aberto com outro tema: "Automático" precisa dizer qual é o do sistema (o prefers-color-scheme é o do app)
  const system = settings.theme === 'auto' ? globalThis.AtlasApp?.systemTheme?.() : '';
  if (system === 'light' || system === 'dark') root.dataset.theme = system;
  else if (settings.theme === 'auto') root.removeAttribute('data-theme');
  else root.dataset.theme = settings.theme;
  root.dataset.style = settings.style;
  // no Android, o estilo Material usa a letra que a pessoa escolheu no celular, como os outros aplicativos
  root.toggleAttribute('data-android', /Android/i.test(globalThis.navigator?.userAgent || ''));
  applyWallpaperColors(root, settings.style);
  root.dataset.fontSize = settings.fontSize;
  root.toggleAttribute('data-high-contrast', settings.highContrast);
  root.toggleAttribute('data-compact', settings.compact);
  root.toggleAttribute('data-presentation', settings.presentation);
  // o ícone escolhido aparece na marca do Atlas e na aba do navegador
  for (const mark of document.querySelectorAll('[data-app-icon]')) mark[mark.tagName === 'LINK' ? 'href' : 'src'] = iconUrl(settings.icon);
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
  if (partial.style !== undefined && styles.includes(partial.style)) save(STYLE, partial.style);
  if (partial.icon !== undefined && isAppIcon(partial.icon)) save(ICON, partial.icon);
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
  globalThis.addEventListener?.('atlas:system-theme', applySavedTheme); // o celular trocou de claro para escuro
  applySavedTheme();
  for (const button of document.querySelectorAll('[data-theme-toggle]')) button.addEventListener('click', toggleTheme);
}
