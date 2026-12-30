// A gota das abas no celular: segurar ou arrastar na barra levanta a gota, ela acompanha o dedo e, ao soltar, abre a aba
// debaixo dela. Um toque curto continua sendo um clique comum no botão. Ideia do Material Glass (nazrielnr, Apache 2.0).
const HOLD = 180; // milissegundos que separam um toque de segurar
const SLOP = 8; // pixels que separam um toque de arrastar

/** Índice da caixa com o centro mais perto de x. */
export function nearest(boxes, x) {
  let best = -1; let gap = Infinity;
  boxes.forEach(({ left, width }, index) => {
    const distance = Math.abs(left + width / 2 - x);
    if (distance < gap) { gap = distance; best = index; }
  });
  return best;
}

/** Esquerda da gota: centro no dedo, sem passar da primeira nem da última aba. */
export const follow = (boxes, x, width) => Math.min(Math.max(x - width / 2, boxes[0].left), boxes.at(-1).left + boxes.at(-1).width - width);

/** `enabled` diz se a gota pode subir agora, `pick` recebe o botão escolhido e `settle` devolve a gota ao lugar. */
export function holdDroplet(bar, { enabled, pick, settle }) {
  const drop = bar.querySelector('.droplet');
  let touch = null;
  const measure = () => [...bar.querySelectorAll('button')].filter((button) => button.offsetWidth)
    .map((button) => ({ button, left: button.offsetLeft, top: button.offsetTop, width: button.offsetWidth }));
  const move = (x) => {
    const { boxes } = touch;
    const at = boxes[nearest(boxes, x)];
    drop.style.transform = `translate(${follow(boxes, x, at.width)}px, ${at.top}px) scale(1.14, 1.3)`;
    if (at.button === touch.over) return;
    touch.over?.classList.remove('over');
    at.button.classList.add('over');
    touch.over = at.button;
  };
  const lift = () => {
    if (!touch || touch.held) return;
    touch.held = true;
    touch.boxes = measure();
    if (!touch.boxes.length) { touch = null; return; }
    bar.setPointerCapture?.(touch.id);
    bar.classList.add('held');
    move(touch.x);
  };
  const end = (chosen) => {
    if (!touch) return;
    clearTimeout(touch.timer);
    const { held, over } = touch;
    touch = null;
    if (!held) return;
    bar.classList.remove('held');
    over?.classList.remove('over');
    // o clique que o navegador manda depois de soltar não pode abrir a aba outra vez
    const swallow = (event) => { event.stopPropagation(); event.preventDefault(); };
    bar.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => bar.removeEventListener('click', swallow, { capture: true }), 0);
    if (chosen && over) pick(over); else settle();
  };
  bar.addEventListener('pointerdown', (event) => {
    if (touch || !event.isPrimary || event.button !== 0 || !enabled()) return;
    touch = { id: event.pointerId, x: event.clientX - bar.getBoundingClientRect().left, startX: event.clientX, startY: event.clientY, timer: setTimeout(lift, HOLD) };
  });
  bar.addEventListener('pointermove', (event) => {
    if (event.pointerId !== touch?.id) return;
    touch.x = event.clientX - bar.getBoundingClientRect().left;
    const dx = Math.abs(event.clientX - touch.startX); const dy = Math.abs(event.clientY - touch.startY);
    if (touch.held) move(touch.x);
    else if (dy > SLOP && dy > dx) end(false);
    else if (dx > SLOP) lift();
  });
  bar.addEventListener('pointerup', (event) => { if (event.pointerId === touch?.id) end(true); });
  bar.addEventListener('pointercancel', (event) => { if (event.pointerId === touch?.id) end(false); });
}
