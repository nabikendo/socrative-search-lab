import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import katex from 'katex';
import 'katex/contrib/mhchem';
import { createApp } from '../server.mjs';
import { QUESTION_PACKS } from '../lib/question-packs.mjs';
import { normalizeQuestions, scoreSession, studentQuestions } from '../shared/exam.js';
import { splitMath, parseBlocks } from '../shared/rich-text.js';

const questions = QUESTION_PACKS.flatMap((pack) => pack.questions);
const byId = new Map(questions.map((question) => [question.id, question]));
const allTexts = (q) => [q.text, ...(q.options || []), q.explanation];

test('questões prontas: ids únicos, tema, dificuldade, gabarito e resolução em todas', () => {
  assert.equal(byId.size, questions.length);
  for (const q of questions) {
    assert.match(q.id, /^[\w-]{1,40}$/, q.id);
    assert.ok(q.topic && q.explanation && ['easy', 'medium', 'hard'].includes(q.difficulty), q.id);
    if (q.type === 'choice') assert.ok(q.options.includes(q.correct), `${q.id}: gabarito fora das alternativas`);
    if (q.type === 'multi') assert.ok(q.correct.length > 1 && q.correct.length < q.options.length && q.correct.every((o) => q.options.includes(o)), q.id);
    if (q.type === 'numeric') assert.ok(Number.isFinite(q.correct), q.id);
    if (q.type === 'text') assert.equal(Math.max(...q.rubric.map((level) => level.score)), q.weight, q.id);
    assert.ok(!allTexts(q).some((text) => text?.includes('**')), `${q.id}: o Atlas não mostra negrito com **`);
  }
});

test('questões prontas passam inteiras pela validação do Atlas (nada é cortado)', () => {
  const clean = QUESTION_PACKS.flatMap((pack) => normalizeQuestions(pack.questions)); // um pacote por vez: a prova aceita até 100
  assert.equal(clean.length, questions.length);
  clean.forEach((q, i) => {
    const original = questions[i];
    assert.equal(q.id, original.id);
    assert.equal(q.text, original.text.trim());
    assert.equal(q.explanation, original.explanation);
    assert.deepEqual(q.options, original.options || []);
    assert.deepEqual(q.correct, original.type === 'numeric' ? String(original.correct) : original.correct);
  });
  assert.ok(!JSON.stringify(studentQuestions(clean)).includes('explanation'));
});

test('cada tema tem questões com equação, tabela e gráfico', () => {
  for (const topic of new Set(questions.map((q) => q.topic))) {
    const list = questions.filter((q) => q.topic === topic);
    const blocks = list.flatMap((q) => parseBlocks(q.text));
    assert.ok(list.some((q) => q.text.includes('\\ce{')), `${topic}: sem equação`);
    assert.ok(blocks.some((b) => b.type === 'table'), `${topic}: sem tabela`);
    assert.ok(blocks.some((b) => b.type === 'chart'), `${topic}: sem gráfico`);
  }
});

test('fórmulas, tabelas e gráficos das questões prontas são desenhados sem erro', () => {
  const inline = (text, id) => {
    for (const part of splitMath(text)) {
      if (part.type === 'math') assert.doesNotThrow(() => katex.renderToString(part.value, { displayMode: part.display, throwOnError: true, strict: 'ignore' }), `${id}: ${part.value}`);
      else assert.doesNotMatch(part.value, /\$|\\ce|\\frac|\[\/?gr[aá]fico/, `${id}: fórmula ou gráfico virou texto`);
    }
  };
  for (const q of questions) for (const text of allTexts(q).filter(Boolean)) {
    for (const block of parseBlocks(text)) {
      if (block.type === 'text') inline(block.value, q.id);
      else if (block.type === 'table') {
        block.rows.flat().forEach((cell) => inline(cell, q.id));
        assert.ok(!block.rows.some((row) => row.length !== block.rows[0].length), q.id);
      } else { inline(block.title, q.id); block.points.forEach((point) => inline(point.label, q.id)); }
    }
  }
});

// ---------- Balanceamento: conta átomos e cargas de cada equação escrita com \ce ----------
function species(raw) {
  let text = raw.trim().replace(/\((?:s|l|g|aq)\)$/, '');
  let coefficient = 1;
  const lead = text.match(/^(\d+)(?=[A-Z([e])/);
  if (lead) { coefficient = Number(lead[1]); text = text.slice(lead[1].length); }
  if (text === 'e-') return { coefficient, atoms: {}, charge: -1 };
  let charge = 0;
  const sign = text.match(/\^(\d*)([+-])$/) || text.match(/()([+-])$/);
  if (sign) { charge = Number(sign[1] || 1) * (sign[2] === '+' ? 1 : -1); text = text.slice(0, sign.index); }
  const atoms = {};
  const stack = [atoms];
  const tokens = text.matchAll(/([A-Z][a-z]?)(\d*)|([([])|([)\]])(\d*)/g);
  let read = 0;
  for (const token of tokens) {
    read += token[0].length;
    if (token[1]) stack.at(-1)[token[1]] = (stack.at(-1)[token[1]] || 0) + Number(token[2] || 1);
    else if (token[3]) stack.push({});
    else { const group = stack.pop(); for (const [el, n] of Object.entries(group)) stack.at(-1)[el] = (stack.at(-1)[el] || 0) + n * Number(token[5] || 1); }
  }
  assert.equal(read, text.length, `não entendi a espécie "${raw}"`);
  return { coefficient, atoms, charge };
}
function balance(side) {
  const total = { carga: 0 };
  for (const item of side.split(/\s\+\s/)) {
    const { coefficient, atoms, charge } = species(item);
    total.carga += coefficient * charge;
    for (const [el, n] of Object.entries(atoms)) total[el] = (total[el] || 0) + coefficient * n;
  }
  return total;
}
const equations = (text) => [...String(text).matchAll(/\\ce\{((?:[^{}]|\{[^{}]*\})*)\}/g)].map((m) => m[1]).filter((ce) => /<=>|->/.test(ce));

test('toda equação química está balanceada em átomos e carga (menos a que pede o balanceamento)', () => {
  let checked = 0;
  for (const q of questions) for (const text of allTexts(q)) for (const equation of equations(text)) {
    const [left, right] = equation.split(/<=>|->/);
    if (q.id === 'qui2-cin-06' && text === q.text) { assert.notDeepEqual(balance(left), balance(right)); continue; }
    assert.deepEqual(balance(left), balance(right), `${q.id}: ${equation}`);
    checked += 1;
  }
  const arrows = questions.flatMap(allTexts).join('\n').match(/<=>|->/g).length;
  assert.equal(checked, arrows - 1, 'alguma equação ficou sem conferir');
});

// ---------- Gabaritos: refaz a conta com os números lidos do próprio enunciado ----------
const number = (text) => Number(String(text).replace(/[^\d,.−+-]/g, '').replace('−', '-').replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));
const points = (q) => parseBlocks(q.text).find((b) => b.type === 'chart').points.map((p) => p.value);
const table = (q) => parseBlocks(q.text).find((b) => b.type === 'table').rows.slice(1);
const column = (q, index) => table(q).map((row) => number(row[index]));
const find = (q, pattern) => number(q.text.match(pattern)[1]);

const SOLVERS = {
  'qui2-cin-02': (q) => { const [a, b] = points(q); return (a - b) / 10; },
  'qui2-cin-05': (q) => find(q, /média de (\d+) mol\/min/) * 3 / 2,
  'qui2-cin-06': (q) => find(q, /aquecedor, (\d+) mol/) * 2 / (find(q, /em (\d+) horas/) * 60),
  'qui2-cin-09': (q) => { const [a, b, c] = points(q); assert.equal(b / a, c / b); return c * (c / b); },
  'qui2-cin-13': (q) => { const mass = column(q, 1); return (mass[0] - mass[3]) / 44 / column(q, 0)[3]; },
  'qui2-eql-03': (q) => { const [h2, i2, hi] = column(q, 1); return hi ** 2 / (h2 * i2); },
  'qui2-eql-04': (q) => { const start = number(table(q)[0][1]); const x = number(table(q)[1][1]); return x * x / (start - x); },
  'qui2-eql-08': (q) => { const [vinegar, coffee] = points(q); return 10 ** -vinegar / 10 ** -coffee; },
  'qui2-eql-09': (q) => 14 + Math.log10(find(q, /concentração de ([\d,]+) mol/)),
  'qui2-eql-10': (q) => -Math.log10(find(q, /clorídrico ([\d,]+) mol/) * find(q, /retirou (\d+) mL/) / find(q, /até ([\d.]+) mL/)),
  'qui2-ele-01': () => 0 - 1 - 4 * -2,
  'qui2-ele-04': (q) => { const [cu, zn] = column(q, 1); return cu - zn; },
  'qui2-ele-06': (q) => { const [fe, cu] = [...q.text.matchAll(/= ([+-]0\{,\}\d+)/g)].map((m) => Number(m[1].replace('{,}', '.'))); return cu - fe; },
  'qui2-sol-01': (q) => find(q, /dissolveu (\d+) g/) / (find(q, /completar (\d+) mL/) / 1000),
  'qui2-sol-02': (q) => find(q, /60 °C, (\d+) g de/) - points(q)[1],
  'qui2-sol-03': (q) => find(q, /dissolvidos ([\d,]+) g/) / 40 / (find(q, /completar (\d+) mL/) / 1000),
  'qui2-sol-04': (q) => find(q, /ácido ([\d,]+) mol/) * find(q, /retirou (\d+) mL/) / find(q, /completar (\d+) mL/),
  'qui2-sol-05': (q) => find(q, /ce\{CaCl2\}\$ ([\d,]+) mol/) * 2,
  'qui2-sol-06': (q) => find(q, /NaOH\}\$ ([\d,]+) mol/) * find(q, /exatamente (\d+) mL/) / find(q, /titulação, (\d+) mL/),
  'qui2-ter-03': (q) => find(q, /queima completa de (\d+) g/) / 16 * 890,
  'qui2-ter-04': (q) => { const [one, two] = [...q.text.matchAll(/= -(\d+)\$/g)].map((m) => -Number(m[1])); return 2 * one - two; },
  'qui2-ter-05': (q) => { const [hh, clcl, hcl] = column(q, 1); return hh + clcl - 2 * hcl; },
  'qui2-ter-06': (q) => { const [propane, co2, water] = column(q, 1); return 3 * co2 + 4 * water - propane; },
  'qui2-ter-07': (q) => { const [gasoline, ethanol] = points(q); return find(q, /que (\d+) g de gasolina/) * gasoline / ethanol; },
  'qui1-ato-02': (q) => find(q, /atômico (\d+)/) - 2,
  'qui1-ato-04': (q) => { const [a, b] = points(q); assert.equal(a + b, 100); return (35 * a + 37 * b) / 100; },
  'qui1-ato-05': (q) => { const shells = [...q.text.matchAll(/(\d)[sp]\^(\d)/g)].map((m) => [Number(m[1]), Number(m[2])]); assert.equal(shells.reduce((n, [, e]) => n + e, 0), find(q, /atômico (\d+)/)); const last = Math.max(...shells.map(([n]) => n)); return shells.filter(([n]) => n === last).reduce((n, [, e]) => n + e, 0); },
  'qui1-lig-05': (q) => 8 - find(q, /tem (\d) elétrons/),
  'qui1-est-01': () => 2 * 1 + 32 + 4 * 16,
  'qui1-est-02': (q) => find(q, /partir de (\d+) mol/) * 2 / 3,
  'qui1-est-03': (q) => find(q, /completa de (\d+) g/) / 100 * 44,
  'qui1-est-04': (q) => { const [methane, oxygen, dioxide] = column(q, 1); return methane + oxygen - dioxide; },
  'qui1-est-05': (q) => { const masses = points(q); assert.deepEqual(masses.map((m, i) => m / (12 * (i + 1))), masses.map(() => 20 / 12)); return find(q, /completa de (\d+) g/) * masses[0] / 12; },
  'qui1-est-06': (q) => Math.min(find(q, /há (\d+) g/) / 2, find(q, /e (\d+) g de gás oxigênio/) / 32 * 2) * 18,
  'qui1-est-07': (q) => find(q, /Partindo de (\d+) g/) / 160 * 2 * 56 * find(q, /rendimento de (\d+)%/) / 100,
  'qui3-iso-06': (q) => 2 ** find(q, /tem (\d) carbonos/),
  'qui3-rea-03': (q) => find(q, /queima de (\d+) g/) / 46 * 2 * 44,
  'qui3-rea-06': (q) => find(q, /partir de (\d+) g/) / 884 * 92,
  'qui2-ele-12': (q) => { const [zn, cu] = table(q).map((row) => Math.abs(number(row[2]) - number(row[1]))); assert.ok(Math.abs(zn / 65 - cu / 63.5) < 1e-9); return zn / 65 * 2; },
};

test('gabaritos numéricos batem com a conta refeita, e só uma alternativa serve', () => {
  for (const [id, solve] of Object.entries(SOLVERS)) {
    const q = byId.get(id);
    const value = solve(q);
    const near = (a) => Math.abs(a - value) < 1e-6 * Math.max(1, Math.abs(value));
    if (q.type === 'numeric') assert.ok(near(q.correct), `${id}: ${value}`);
    else assert.deepEqual(q.options.filter((option) => near(number(option))), [q.correct], `${id}: ${value}`);
  }
  for (const q of questions.filter((entry) => entry.type === 'numeric')) assert.ok(SOLVERS[q.id], `${q.id}: falta refazer a conta`);
});

test('gabaritos que saem de comparar dados da tabela ou do gráfico', () => {
  // Energia de ativação e variação de entalpia
  const [reagents, complex, products] = points(byId.get('qui2-cin-07'));
  assert.equal(byId.get('qui2-cin-07').correct, `${complex - reagents} kJ e +${products - reagents} kJ`);
  // Maior variação de volume no primeiro intervalo
  const volume = points(byId.get('qui2-cin-03'));
  const steps = volume.slice(1).map((v, i) => v - volume[i]);
  assert.equal(steps.indexOf(Math.max(...steps)), 0);
  assert.match(byId.get('qui2-cin-03').correct, /^Entre 0 e 1 min/);
  // Menor energia de ativação
  const chart = parseBlocks(byId.get('qui2-cin-08').text).find((b) => b.type === 'chart');
  assert.match(chart.points.reduce((a, b) => (b.value < a.value ? b : a)).label, /catalase/);
  // Lei de velocidade: a única alternativa que reproduz as três velocidades com o mesmo k
  const rate = byId.get('qui2-cin-12');
  const runs = table(rate).map((row) => row.slice(1).map(number));
  const orders = rate.options.map((option) => [/\\ce\{NO\}\](\^2)?/, /\\ce\{Cl2\}\](\^2)?/].map((re) => { const m = option.match(re); return m ? (m[1] ? 2 : 1) : 0; }));
  const fits = orders.map(([no, cl]) => { const k = runs.map(([a, b, v]) => v / (a ** no * b ** cl)); return k.every((x) => Math.abs(x / k[0] - 1) < 1e-9); });
  assert.deepEqual(rate.options.filter((_, i) => fits[i]), [rate.correct]);
  // Fator na lei v = k[A]²[B]
  assert.equal(2 ** 2 * 0.5, 2); assert.equal(byId.get('qui2-cin-11').correct, 'dobra.');
  // Líquidos básicos: pH > 7
  const basic = table(byId.get('qui2-eql-07')).filter((row) => Number(row[1].match(/-(\d+)/)[1]) > 7).map((row) => row[0].toLowerCase());
  assert.equal(byId.get('qui2-eql-07').correct.toLowerCase(), basic.join(' e '));
  // Indicadores: um só valor de pH dá as três cores observadas
  const indicators = table(byId.get('qui2-eql-11')).map(([, change, seen]) => {
    const [, low, from, high, to] = change.match(/^(\w+) até pH ([\d,]+); (\w+) a partir de ([\d,]+)$/);
    return { low, high, seen, from: number(from), to: number(to) };
  });
  const color = ({ low, high, from, to }, pH) => pH <= from ? low : pH >= to ? high : 'intermediária';
  assert.deepEqual(byId.get('qui2-eql-11').options.filter((o) => indicators.every((i) => color(i, number(o)) === i.seen)), [byId.get('qui2-eql-11').correct]);
  // Maior ddp entre os pares, e todas as alternativas com a ddp certa do próprio par
  const pair = byId.get('qui2-ele-05');
  const E = Object.fromEntries(['prata', 'cobre', 'ferro', 'zinco'].map((metal, i) => [metal, points(pair)[i]]));
  const gaps = pair.options.map((option) => { const [, a, b, v] = option.toLowerCase().match(/(\w+) e (\w+), ([\d,]+)/); assert.ok(Math.abs(Math.abs(E[a] - E[b]) - number(v)) < 1e-9, option); return number(v); });
  assert.equal(pair.options[gaps.indexOf(Math.max(...gaps))], pair.correct);
  assert.equal(Math.max(...gaps), Math.round((Math.max(...Object.values(E)) - Math.min(...Object.values(E))) * 100) / 100);
  // Recipiente que não reage com Cu²⁺: único metal com potencial maior que o do cobre
  const metals = { Ag: 'prata.', Ni: 'níquel.', Fe: 'ferro.', Zn: 'zinco.', Al: 'alumínio.' };
  const rows = table(byId.get('qui2-ele-07')).map(([half, value]) => [half.match(/-> (\w+)/)[1], number(value)]);
  const copper = rows.find(([metal]) => metal === 'Cu')[1];
  assert.deepEqual(rows.filter(([, value]) => value > copper).map(([metal]) => metals[metal]), [byId.get('qui2-ele-07').correct]);
  // Metal de sacrifício: único com potencial menor que o do ferro
  const names = { Ag: 'Prata', Cu: 'Cobre', Sn: 'Estanho', Mg: 'Magnésio', Fe: 'Ferro' };
  const ions = table(byId.get('qui2-ele-08')).map(([ion, value]) => [ion.match(/\{(\w\w)/)[1], number(value)]);
  const iron = ions.find(([metal]) => metal === 'Fe')[1];
  assert.deepEqual(ions.filter(([, value]) => value < iron).map(([metal]) => names[metal]), [byId.get('qui2-ele-08').correct]);
});

test('gabaritos das questões novas que saem de comparar dados', () => {
  // Isótopos: mesmo número de prótons e nêutrons diferentes. Só um par serve.
  const isotopes = byId.get('qui1-ato-01');
  const particles = Object.fromEntries(table(isotopes).map(([name, p, n]) => [name, [number(p), number(n)]]));
  assert.deepEqual(isotopes.options.filter((option) => { const [a, b] = option.split(' e ').map((name) => particles[name]); return a[0] === b[0] && a[1] !== b[1]; }), [isotopes.correct]);
  // Cátion de sódio
  const sodium = byId.get('qui1-ato-07');
  const [mass, z] = [23, 11];
  assert.deepEqual(sodium.correct, [`Tem ${z} prótons.`, `Tem ${mass - z} nêutrons.`, `Tem o mesmo número de elétrons que o neônio (Z = ${z - 1}).`]);
  // Grande salto na energia de ionização: depois do 3º elétron
  const jumps = column(byId.get('qui1-tab-07'), 1);
  const ratios = jumps.slice(1).map((value, i) => value / jumps[i]);
  assert.equal(byId.get('qui1-tab-07').correct, `Grupo ${10 + ratios.indexOf(Math.max(...ratios)) + 1}`);
  // Ordem de eletronegatividade (escala de Pauling)
  const pauling = { K: 0.82, Si: 1.9, S: 2.58, O: 3.44, F: 3.98 };
  assert.equal(byId.get('qui1-tab-05').correct, Object.keys(pauling).sort((a, b) => pauling[a] - pauling[b]).join(', '));
  // Iônico: não conduz sólido e conduz fundido
  assert.deepEqual(table(byId.get('qui1-lig-02')).filter(([, , solid, melted]) => solid === 'não' && melted === 'sim').map(([name]) => name), [byId.get('qui1-lig-02').correct]);
  // Suco mais concentrado
  const juices = table(byId.get('qui2-sol-07')).map(([name, sugar, volume]) => [name, number(sugar) / number(volume)]);
  assert.equal(juices.reduce((a, b) => (b[1] > a[1] ? b : a))[0], byId.get('qui2-sol-07').correct);
  // Variação de entalpia
  const [reagents, products] = points(byId.get('qui2-ter-02'));
  assert.equal(byId.get('qui2-ter-02').correct, `−${reagents - products} kJ, exotérmica`);
  // Alcano com 8 carbonos, e fórmulas dos isômeros
  assert.equal(byId.get('qui3-fun-05').correct, `$\\ce{C8H${2 * 8 + 2}}$`);
  for (const [a, b] of [['CH3CH2OH', 'CH3OCH3'], ['CH3CH2CH2CH3', 'CH3CH(CH3)CH3']]) assert.deepEqual(species(a).atoms, species(b).atoms);
  assert.equal(points(byId.get('qui3-iso-05'))[1], byId.get('qui3-iso-05').correct.split(/, | e /).length);
  // Massas molares dadas nos enunciados
  const molar = { H: 1, C: 12, O: 16, Na: 23, S: 32, Cl: 35.5, Ca: 40, Fe: 56 };
  for (const [formula, value] of [['CaCO3', 100], ['CO2', 44], ['Fe2O3', 160], ['H2SO4', 98], ['NaOH', 40], ['CH4', 16], ['C2H6O', 46], ['C57H104O6', 884], ['C3H8O3', 92]]) {
    assert.equal(Object.entries(species(formula).atoms).reduce((sum, [el, n]) => sum + molar[el] * n, 0), value, formula);
  }
});

// ---------- API: guardar no Banco, sem repetir, e usar numa prova ----------
let app, base, admin;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-pacotes-'));
const call = async (url, { method = 'GET', body, cookie = admin } = {}) => {
  const res = await fetch(base + url, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body && JSON.stringify(body) });
  return { status: res.status, headers: res.headers, data: await res.json() };
};
before(async () => {
  app = createApp({ dataDir: dir, pin: '123456' });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${app.server.address().port}`;
  const login = await call('/api/auth/login', { method: 'POST', body: { pin: '123456' }, cookie: null });
  admin = login.headers.get('set-cookie').split(';')[0];
});
after(async () => { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('questões prontas só aparecem para o professor', async () => {
  assert.equal((await call('/api/question-packs', { cookie: null })).status, 401);
  assert.equal((await call('/api/question-packs/quimica-2serie', { method: 'POST', body: { topics: ['Eletroquímica'] }, cookie: null })).status, 401);
});

test('copia o tema escolhido para o Banco, sem duplicar nem desfazer edições', async () => {
  const pack = (await call('/api/question-packs')).data.packs.find((entry) => entry.id === 'quimica-2serie');
  const topic = pack.topics.find((entry) => entry.name === 'Eletroquímica');
  assert.equal(topic.inBank, 0);
  assert.equal((await call(`/api/question-packs/${pack.id}`, { method: 'POST', body: { topics: [] } })).status, 400);
  assert.equal((await call('/api/question-packs/nao-existe', { method: 'POST', body: { topics: ['x'] } })).status, 404);

  const first = await call(`/api/question-packs/${pack.id}`, { method: 'POST', body: { topics: ['Eletroquímica'] } });
  assert.equal(first.data.added, topic.count);
  let bank = (await call('/api/question-bank')).data.questions;
  assert.equal(bank.length, topic.count);
  assert.ok(bank.every((q) => q.topic === 'Eletroquímica'));
  assert.deepEqual(bank.map((q) => q.id), questions.filter((q) => q.topic === 'Eletroquímica').map((q) => q.id), 'ordem do pacote');

  const edited = await call(`/api/question-bank/${bank[0].bankId}`, { method: 'PUT', body: { ...bank[0], text: 'Enunciado que o professor mudou' } });
  assert.equal(edited.status, 200);
  await call(`/api/question-bank/${bank[1].bankId}`, { method: 'DELETE' });
  const again = await call(`/api/question-packs/${pack.id}`, { method: 'POST', body: { topics: ['Eletroquímica'] } });
  assert.deepEqual([again.data.added, again.data.skipped], [1, topic.count - 1]);
  bank = (await call('/api/question-bank')).data.questions;
  assert.equal(bank.length, topic.count);
  assert.ok(bank.some((q) => q.text === 'Enunciado que o professor mudou'));
});

test('questões do Banco entram numa prova e o gabarito delas tira nota máxima', async () => {
  for (const pack of QUESTION_PACKS) await call(`/api/question-packs/${pack.id}`, { method: 'POST', body: { topics: [...new Set(pack.questions.map((q) => q.topic))] } });
  const bank = (await call('/api/question-bank')).data.questions.filter((q) => byId.has(q.id));
  assert.equal(bank.length, questions.length);
  for (const pack of QUESTION_PACKS) {
    const { data } = await call('/api/exams', { method: 'POST', body: { title: pack.title, questions: pack.questions.map((q) => ({ ...q, bankId: 'b-1' })) } });
    const exam = (await call(`/api/exams/${data.exam.id}`)).data.exam;
    const answers = Object.fromEntries(exam.questions.map((q) => [q.id, q.type === 'multi' ? JSON.stringify(q.correct) : q.type === 'numeric' ? String(q.correct).replace('.', ',') : q.correct ?? '']));
    const grades = Object.fromEntries(exam.questions.filter((q) => q.type === 'text').map((q) => [q.id, q.weight]));
    const result = scoreSession({ questions: exam.questions }, answers, grades);
    assert.equal(result.score, result.max, pack.id);
    assert.equal(result.pending, 0);
  }
});
