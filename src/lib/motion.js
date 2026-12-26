// Movimento do painel: a tela que chega desliza pouco e aparece; a anterior só dá lugar. Curvas e tempos do Material 3
// ("emphasized decelerate"), usados nos dois estilos. Quem pede menos movimento no aparelho não vê nada disto.
export const ARRIVE = 'cubic-bezier(0.05, 0.7, 0.1, 1)';
// No estilo Material 3, o que muda de lugar passa um pouco do ponto e volta, como uma mola.
const SPRING = 'cubic-bezier(0.38, 1.21, 0.22, 1)';
const springy = () => document.documentElement.dataset.style === 'material';
const DURATION = 340;
const STEP = 32; // atraso entre um bloco e o seguinte
const STAGGERED = 7; // do oitavo em diante, entram juntos

export const still = () => typeof Element.prototype.animate !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Os blocos da tela: desce até o primeiro nível com mais de um filho. */
function blocks(root) {
  let level = root;
  for (let depth = 0; depth < 3 && level.children.length === 1; depth += 1) level = level.children[0];
  // um bloco ainda vazio não conta: a tela só começa a chegar quando tem o que mostrar
  return [...level.children].filter((el) => el.childNodes.length);
}
// Um transform prenderia a barra e o botão fixos da tela ao bloco que se move: esses só aparecem.
const holdsFixed = (el) => el.matches('.fab, .float-bar') || !!el.querySelector('.fab, .float-bar');

const running = new WeakMap();
/**
 * A tela de `root` chega vindo de `x`/`y` (em pixels). Muitas telas mostram o conteúdo antigo e o refazem logo depois,
 * quando o servidor responde: os blocos novos entram no mesmo ponto do movimento, sem recomeçar nem dar um salto.
 */
export function arrive(root, { x = 0, y = 0 } = {}) {
  running.get(root)?.();
  if (still()) return;
  const known = new WeakSet();
  let start = null;
  const play = () => {
    const items = blocks(root);
    if (!items.length) return;
    start ??= document.timeline.currentTime ?? 0;
    items.forEach((el, index) => {
      if (known.has(el)) return;
      known.add(el);
      const slide = !holdsFixed(el);
      const motion = el.animate(
        [{ opacity: 0, ...(slide ? { transform: `translate(${x}px, ${y}px)` } : {}) }, { opacity: 1, ...(slide ? { transform: 'none' } : {}) }],
        { duration: DURATION, delay: Math.min(index, STAGGERED) * STEP, easing: ARRIVE, fill: 'backwards' });
      motion.startTime = start;
    });
  };
  const watch = new MutationObserver(play);
  watch.observe(root, { childList: true, subtree: true });
  // primeira visita: a tela ainda está vazia, e o tempo só conta quando o conteúdo aparece
  const end = () => { watch.disconnect(); clearTimeout(timer); running.delete(root); };
  const timer = setTimeout(end, 1500);
  running.set(root, end);
  play();
}

/** Troca um texto (o título da tela) com uma passagem curta. */
export function swapText(el, text, { x = 0 } = {}) {
  if (el.textContent === text) return;
  el.textContent = text;
  if (!still()) el.animate([{ opacity: 0, transform: `translateX(${x}px)` }, { opacity: 1, transform: 'none' }], { duration: 260, easing: ARRIVE });
}

/** O número da tela aparece girando de leve, com uma mola: o único momento de festa do estilo Material 3. */
export function bloom(el) {
  if (!still() && springy()) el.animate([{ opacity: 0, transform: 'scale(0.6) rotate(-45deg)' }, { opacity: 1, transform: 'none' }], { duration: 560, easing: SPRING });
}

/** Menus crescem a partir do botão, e o que estava recolhido aparece descendo. Só ao toque: refazer a tela não repete. */
export function revealDetails() {
  document.addEventListener('click', (event) => {
    const details = event.target.closest?.('summary')?.parentElement;
    if (!details || details.open || still()) return;
    requestAnimationFrame(() => {
      if (!details.open) return;
      const [, ...content] = details.children;
      if (details.closest('.fab')) {
        [...(content[0]?.children ?? [])].reverse().forEach((el, index) => el.animate([{ opacity: 0, transform: 'translateY(16px) scale(0.9)' }, { opacity: 1, transform: 'none' }], { duration: springy() ? 460 : 260, delay: index * 28, easing: springy() ? SPRING : ARRIVE, fill: 'backwards' }));
        return;
      }
      const isMenu = details.matches('.menu, .kebab');
      for (const el of content) {
        if (isMenu) el.style.transformOrigin = el.getBoundingClientRect().top < details.getBoundingClientRect().top ? 'bottom center' : 'top center';
        el.animate([{ opacity: 0, transform: isMenu ? 'scale(0.92)' : 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: isMenu ? (springy() ? 340 : 200) : 260, easing: isMenu && springy() ? SPRING : ARRIVE });
      }
    });
  });
}
