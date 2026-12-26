// Ícones do Atlas que o professor pode escolher em Configurações › Aparência.
// Os desenhos ficam em build/icones/<id>.svg; "node scripts/icones.mjs" gera os arquivos de cada sistema.
export const APP_ICONS = [
  { id: 'prova', name: 'Prova' },
  { id: 'globo', name: 'Globo' },
  { id: 'aurora', name: 'Aurora' },
  { id: 'lupa', name: 'Lupa' },
  { id: 'coruja', name: 'Coruja' },
  { id: 'tsuru', name: 'Tsuru' },
];
export const DEFAULT_ICON = 'prova';
export const isAppIcon = (id) => APP_ICONS.some((icon) => icon.id === id);
