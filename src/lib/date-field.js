import { h, clear } from './dom.js';

// Campo de data (e hora) com calendário e relógio próprios, iguais no celular, no computador e nos dois estilos.
// O valor é o mesmo do campo nativo: 'AAAA-MM-DD' ou 'AAAA-MM-DDTHH:MM', no horário do aparelho.

const two = (n) => String(n).padStart(2, '0');
export const dayKey = (date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
/** '2026-12-26T09:05' → { day, hour, minute }; null se a data não existe (31/02, por exemplo). */
export function parseValue(value) {
  const [, y, m, d, hour, minute] = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(value || '') || [];
  if (!y) return null;
  const day = new Date(+y, +m - 1, +d);
  if (dayKey(day) !== `${y}-${m}-${d}` || +hour > 23 || +minute > 59) return null;
  return { day, hour: hour === undefined ? null : +hour, minute: minute === undefined ? null : +minute };
}
/** As semanas do mês, de domingo a sábado; null onde o dia é de outro mês. */
export function monthDays(year, month) {
  const cells = Array(new Date(year, month, 1).getDay()).fill(null);
  for (let day = 1, last = new Date(year, month + 1, 0).getDate(); day <= last; day++) cells.push(new Date(year, month, day));
  while (cells.length % 7) cells.push(null);
  return cells;
}
/** Número apontado no relógio. x e y vão de -1 a 1 a partir do centro. Horas: 1 a 12 por fora, 13 a 0 por dentro. */
export function clockValue(x, y, mode) {
  const turn = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1;
  if (mode === 'minute') return Math.round(turn * 60) % 60;
  const step = Math.round(turn * 12) % 12;
  return Math.hypot(x, y) < 0.64 ? (step ? step + 12 : 0) : step || 12;
}
/** Onde o número fica no relógio: { turn: volta (0 a 1), inner: anel de dentro }. */
export const clockPlace = (value, mode) => (mode === 'minute' ? { turn: value / 60, inner: false } : { turn: (value % 12) / 12, inner: value === 0 || value > 12 });

const WEEK = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const longDay = (date) => `${WEEK[date.getDay()]}, ${date.getDate()} de ${MONTHS[date.getMonth()]} de ${date.getFullYear()}`;
const shortDay = (date) => `${WEEK[date.getDay()].slice(0, 3)}., ${date.getDate()} de ${MONTHS[date.getMonth()].slice(0, 3)}.`;
export function describe(value) {
  const at = parseValue(value);
  if (!at) return '';
  return `${shortDay(at.day)} de ${at.day.getFullYear()}` + (at.hour === null ? '' : `, ${two(at.hour)}:${two(at.minute)}`);
}

/** Abre o calendário (e o relógio, com time). Resolve o valor novo, '' em Limpar ou undefined em Cancelar. */
export function pickDate({ value = '', time = false, label = 'Data', min = '', clearable = false } = {}) {
  return new Promise((resolve) => {
    const start = parseValue(value);
    const from = parseValue(min);
    const first = from?.day || null;
    const today = new Date();
    let day = start?.day || null;
    // Sem horário escolhido, o relógio começa uma hora depois do mínimo ou, sem ele, na próxima hora cheia.
    let hour = start?.hour ?? ((from?.hour ?? today.getHours()) + 1) % 24;
    let minute = start?.minute ?? from?.minute ?? 0;
    let view = 'day';
    let mode = 'hour';
    let timeSeen = !time || !!start;
    let focused = day || (first && first > today ? first : today);
    let month = new Date(focused.getFullYear(), focused.getMonth(), 1);

    const body = h('div', { class: 'date-body' });
    const head = h('div', { class: 'date-head' });
    const ok = h('button', { class: 'btn', type: 'button', onclick: () => next() });
    const dialog = h('dialog', { class: 'date-dialog', 'aria-label': label },
      h('p', { class: 'caption date-label' }, label), head, body,
      h('div', { class: 'date-actions' },
        clearable && value && h('button', { class: 'btn quiet', type: 'button', onclick: () => finish('') }, 'Limpar'),
        h('span', { class: 'grow' }),
        h('button', { class: 'btn quiet', type: 'button', onclick: () => finish(undefined) }, 'Cancelar'), ok));
    let done = false;
    const finish = (result) => { if (done) return; done = true; dialog.close(); dialog.remove(); resolve(result); };
    const next = () => {
      if (!day) return;
      if (!timeSeen) { show('time'); return; }
      finish(dayKey(day) + (time ? `T${two(hour)}:${two(minute)}` : ''));
    };
    const blocked = (date) => !!first && date < first;
    const show = (name) => { view = name; if (name === 'time') { timeSeen = true; mode = 'hour'; } draw(); if (name === 'time') head.querySelector('[role="spinbutton"]').focus(); };

    // ---- calendário
    const moveMonth = (step) => { month = new Date(month.getFullYear(), month.getMonth() + step, 1); draw(); };
    const focusDay = (date) => {
      focused = blocked(date) ? first : date;
      month = new Date(focused.getFullYear(), focused.getMonth(), 1);
      draw();
      body.querySelector('[tabindex="0"][data-day]')?.focus();
    };
    const keys = (event) => {
      const to = (days, months = 0) => {
        event.preventDefault();
        if (!months) { focusDay(new Date(focused.getFullYear(), focused.getMonth(), focused.getDate() + days)); return; }
        const last = new Date(focused.getFullYear(), focused.getMonth() + months + 1, 0);
        focusDay(new Date(last.getFullYear(), last.getMonth(), Math.min(focused.getDate(), last.getDate())));
      };
      const steps = { ArrowLeft: [-1], ArrowRight: [1], ArrowUp: [-7], ArrowDown: [7], Home: [-focused.getDay()], End: [6 - focused.getDay()],
        PageUp: [0, event.shiftKey ? -12 : -1], PageDown: [0, event.shiftKey ? 12 : 1] };
      if (steps[event.key]) to(...steps[event.key]);
    };
    const calendar = () => {
      const cells = monthDays(month.getFullYear(), month.getMonth());
      // Um só dia recebe o Tab; se o dia em foco não está neste mês, vale o primeiro que pode ser escolhido.
      const stop = cells.find((date) => date && dayKey(date) === dayKey(focused)) || cells.find((date) => date && !blocked(date));
      const cell = (date) => {
        if (!date) return h('span', { role: 'gridcell' });
        const chosen = !!day && dayKey(date) === dayKey(day);
        return h('button', { type: 'button', role: 'gridcell', class: 'date-day' + (dayKey(date) === dayKey(today) ? ' today' : ''), tabindex: date === stop ? '0' : '-1', dataset: { day: dayKey(date) },
          disabled: blocked(date), 'aria-selected': String(chosen), 'aria-label': longDay(date) + (dayKey(date) === dayKey(today) ? ', hoje' : ''),
          onclick: () => { day = date; focusDay(date); } }, String(date.getDate()));
      };
      const weeks = [];
      for (let i = 0; i < cells.length; i += 7) weeks.push(h('div', { role: 'row', class: 'date-week' }, cells.slice(i, i + 7).map(cell)));
      const title = `${MONTHS[month.getMonth()]} de ${month.getFullYear()}`;
      return [
        nav(title, 'Escolher o mês', () => { view = 'month'; draw(); }, 1, 'mês', !!first && new Date(month.getFullYear(), month.getMonth(), 0) < first),
        h('div', { role: 'grid', 'aria-label': title, class: 'date-grid', onkeydown: keys },
          h('div', { role: 'row', class: 'date-week date-names' }, WEEK.map((name) => h('span', { role: 'columnheader', 'aria-label': name }, name[0].toUpperCase()))), weeks),
      ];
    };
    const nav = (title, hint, toggle, months, unit, stopBack) => h('div', { class: 'date-nav' },
      h('button', { type: 'button', class: 'date-title', 'aria-expanded': String(view === 'month'), title: hint, onclick: toggle }, title),
      h('button', { type: 'button', class: 'date-arrow back', 'aria-label': `${unit === 'mês' ? 'Mês' : 'Ano'} anterior`, disabled: stopBack, onclick: () => moveMonth(-months) }),
      h('button', { type: 'button', class: 'date-arrow', 'aria-label': `Próximo ${unit}`, onclick: () => moveMonth(months) }));
    const monthList = () => {
      const year = month.getFullYear();
      return [nav(String(year), 'Voltar aos dias', () => { view = 'day'; draw(); }, 12, 'ano', !!first && year <= first.getFullYear()),
        h('div', { class: 'date-months' }, MONTHS.map((name, index) => h('button', { type: 'button', class: 'date-month', disabled: !!first && new Date(year, index + 1, 0) < first,
          'aria-pressed': String(index === month.getMonth()), onclick: () => { month = new Date(year, index, 1); view = 'day'; draw(); } }, name)))];
    };

    // ---- relógio
    const setTime = (value) => { if (mode === 'hour') hour = value; else minute = value; };
    const refreshTime = () => {
      const value = mode === 'hour' ? hour : minute;
      const { turn, inner } = clockPlace(value, mode);
      const face = body.querySelector('.clock-face');
      face.style.setProperty('--turn', `${turn}turn`);
      face.classList.toggle('inner', inner);
      for (const number of face.querySelectorAll('.clock-number')) {
        const own = Number(number.dataset.value);
        number.setAttribute('aria-pressed', String(own === value));
        // Minuto entre dois números (46, por exemplo): o vizinho some para não ficar atrás do ponteiro.
        number.classList.toggle('near', mode === 'minute' && own !== value && Math.min(Math.abs(own - value), 60 - Math.abs(own - value)) <= 2);
      }
      for (const box of head.querySelectorAll('[role="spinbutton"]')) {
        const own = box.dataset.mode === 'hour' ? hour : minute;
        box.textContent = two(own);
        box.setAttribute('aria-valuenow', String(own));
        box.setAttribute('aria-valuetext', `${own} ${box.dataset.mode === 'hour' ? 'horas' : 'minutos'}`);
      }
    };
    const setMode = (name) => { mode = name; draw(); head.querySelector(`[data-mode="${name}"]`).focus(); };
    const face = () => {
      const values = mode === 'hour' ? Array.from({ length: 24 }, (_, i) => i) : Array.from({ length: 12 }, (_, i) => i * 5);
      const point = (event) => {
        const box = el.getBoundingClientRect();
        setTime(clockValue(((event.clientX - box.left) / box.width) * 2 - 1, ((event.clientY - box.top) / box.height) * 2 - 1, mode));
        refreshTime();
      };
      const release = () => { el.classList.remove('dragging'); if (mode === 'hour') setMode('minute'); };
      const el = h('div', { class: 'clock-face', role: 'group', 'aria-label': mode === 'hour' ? 'Horas' : 'Minutos',
        onpointerdown: (event) => { if (event.button) return; event.preventDefault(); el.setPointerCapture(event.pointerId); point(event); },
        onpointermove: (event) => { if (!el.hasPointerCapture(event.pointerId)) return; el.classList.add('dragging'); point(event); },
        onpointerup: (event) => { if (el.hasPointerCapture(event.pointerId)) release(); },
        onpointercancel: () => el.classList.remove('dragging'), onmousedown: (event) => event.preventDefault() },
        h('i', { class: 'clock-hand', 'aria-hidden': 'true' }),
        values.map((value) => {
          const { turn, inner } = clockPlace(value, mode);
          // Leitor de tela e teclado chegam aqui como clique sem toque (detail 0); o dedo e o mouse são tratados no relógio.
          return h('button', { type: 'button', tabindex: '-1', class: 'clock-number' + (inner ? ' inner' : ''), dataset: { value }, style: `--at:${turn}turn`,
            'aria-label': `${value} ${mode === 'hour' ? 'horas' : 'minutos'}`, onclick: (event) => { if (event.detail) return; setTime(value); refreshTime(); if (mode === 'hour') setMode('minute'); } }, h('span', {}, two(value)));
        }));
      return el;
    };
    let typed = '';
    const timeKeys = (event) => {
      const top = mode === 'hour' ? 24 : 60;
      const value = mode === 'hour' ? hour : minute;
      const jump = { ArrowUp: 1, ArrowDown: -1, PageUp: mode === 'hour' ? 1 : 5, PageDown: mode === 'hour' ? -1 : -5 }[event.key];
      if (jump) { event.preventDefault(); typed = ''; setTime((value + jump + top) % top); refreshTime(); return; }
      if (event.key === 'Enter') { event.preventDefault(); next(); return; }
      if (!/^\d$/.test(event.key)) return;
      event.preventDefault();
      typed = Number(typed + event.key) < top ? typed + event.key : event.key;
      setTime(Number(typed));
      refreshTime();
      if (typed.length === 2 || Number(typed) * 10 >= top) { typed = ''; if (mode === 'hour') setMode('minute'); }
    };
    const timeBox = (name) => h('span', { role: 'spinbutton', tabindex: '0', class: 'time-box' + (mode === name ? ' on' : ''), dataset: { mode: name }, 'aria-label': name === 'hour' ? 'Hora' : 'Minutos',
      'aria-valuemin': '0', 'aria-valuemax': name === 'hour' ? '23' : '59', onclick: () => setMode(name), onfocus: () => { typed = ''; if (mode !== name) setMode(name); }, onkeydown: timeKeys });

    const draw = () => {
      const date = day ? shortDay(day) : 'Escolha o dia';
      clear(head, view !== 'time' ? h('p', { class: 'date-chosen', 'aria-live': 'polite' }, date) : h('div', { class: 'time-boxes' }, timeBox('hour'), h('span', { 'aria-hidden': 'true' }, ':'), timeBox('minute')),
        time && day && timeSeen && h('button', { type: 'button', class: 'filter-chip', 'aria-label': view === 'time' ? `Trocar o dia: ${longDay(day)}` : `Trocar a hora: ${two(hour)}:${two(minute)}`,
          onclick: () => show(view === 'time' ? 'day' : 'time') }, view === 'time' ? date : `${two(hour)}:${two(minute)}`));
      clear(body, view === 'time' ? face() : view === 'month' ? monthList() : calendar());
      if (view === 'time') refreshTime();
      ok.textContent = timeSeen ? 'OK' : 'Avançar';
      ok.disabled = !day;
    };
    dialog.addEventListener('cancel', (event) => { event.preventDefault(); finish(undefined); });
    dialog.addEventListener('click', (event) => { if (event.target === dialog) finish(undefined); });
    draw();
    document.body.append(dialog);
    dialog.showModal();
    body.querySelector('[data-day][tabindex="0"]')?.focus();
  });
}

/** Botão com cara de campo. Tem .value, como um <input>; onpick recebe o valor escolhido. */
export function dateField({ value = '', time = false, label, id, min, disabled = false, required = false, onpick } = {}) {
  let current = parseValue(value) ? value : '';
  const button = h('button', { type: 'button', class: 'date-button', disabled, 'aria-haspopup': 'dialog', onclick: async () => {
    const chosen = await pickDate({ value: current, time, label, min: typeof min === 'function' ? min() : min, clearable: !required });
    if (chosen === undefined) return;
    current = chosen;
    draw();
    onpick?.(current);
  } });
  const draw = () => {
    const text = describe(current);
    button.textContent = text || (time ? 'Escolher data e hora' : 'Escolher a data');
    button.classList.toggle('empty', !text);
    button.setAttribute('aria-label', `${label}: ${text || 'não escolhida'}`);
  };
  const el = h('div', { class: 'date-field', ...(id ? { id } : {}) }, button);
  Object.defineProperty(el, 'value', { get: () => current, set: (next) => { current = parseValue(next) ? next : ''; draw(); } });
  draw();
  return el;
}
