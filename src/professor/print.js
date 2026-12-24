import qrcode from 'qrcode-generator';
import { h } from '../lib/dom.js';
import { richText, mathReady } from '../lib/rich-text.js';

// Plano B para o dia em que a rede não colabora: imprime a prova (ou o gabarito) a partir do painel.
// `large`: letra ampliada (18 pt). A folha é igual às outras e não diz de quem é; `copies` repete a prova inteira.
export async function printExam(title, questions, { key = false, large = false, copies = 1 } = {}) {
  const letter = (index) => String.fromCharCode(65 + index);
  const isCorrect = (question, option) => Array.isArray(question.correct) ? question.correct.includes(option) : question.correct === option;
  const copy = () => h('div', { class: 'print-copy' },
    h('h1', {}, key ? `${title} — gabarito` : title),
    !key && h('p', { class: 'print-id' }, 'Nome: ________________________________   Nº: _____   Turma: __________   Data: ___/___/______'),
    questions.map((question, index) => h('section', { class: 'print-q' },
      h('p', {}, h('strong', {}, `${index + 1}. `), richText(question.text), question.weight ? ` (${String(question.weight).replace('.', ',')} pt)` : ''),
      question.image && h('img', { src: question.image, alt: '' }),
      ['choice', 'multi'].includes(question.type)
        ? h('ul', { class: 'print-opts' }, question.options.map((option, i) => h('li', {},
          key && isCorrect(question, option) ? h('strong', {}, `(X) ${letter(i)}) `, richText(option)) : [`(   ) ${letter(i)}) `, richText(option)])))
        : question.type === 'numeric'
          ? h('p', {}, key ? `Resposta: ${question.correct}` : 'Resposta: ______________________')
          : !key && [0, 1, 2, 3].map(() => h('div', { class: 'print-line' })))));
  const sheet = h('div', { id: 'print-sheet', class: large ? 'print-large' : '', dataset: { title: key ? `${title} — gabarito` : title } }, Array.from({ length: copies }, copy));
  await printSheet(sheet);
}

// Mostra a folha só na impressão; no app Android usa a impressão do sistema (window.print não existe lá).
export async function printSheet(sheet) {
  const done = () => { sheet.remove(); document.body.classList.remove('printing'); };
  document.body.append(sheet);
  document.body.classList.add('printing');
  await mathReady(); // fórmulas desenhadas antes de abrir a impressão
  addEventListener('afterprint', done, { once: true });
  setTimeout(done, 300_000);
  const app = globalThis.AtlasApp;
  if (app?.print) {
    const back = () => { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', back); setTimeout(done, 1000); } };
    document.addEventListener('visibilitychange', back);
    app.print(sheet.dataset.title || document.title);
    return;
  }
  print();
}

// Cartões de acesso: um por aluno, com QR Code que abre a prova já com o código e o número dele.
// Valem só para a prova aberta agora (o código muda a cada prova).
export async function printStudentCards({ title, code, url, students, className = '' }) {
  const cards = students.map((student) => {
    const link = `${url}#c=${encodeURIComponent(code)}&n=${encodeURIComponent(student.number)}`;
    const qr = qrcode(0, 'M');
    qr.addData(link);
    qr.make();
    return h('div', { class: 'print-card' },
      h('div', { class: 'print-card-qr', innerHTML: qr.createSvgTag({ cellSize: 3, margin: 0, scalable: true }) }),
      h('div', { class: 'print-card-text' },
        h('strong', {}, student.name),
        h('span', {}, `Nº ${student.number}${className ? ` · ${className}` : ''}`),
        h('span', { class: 'print-card-exam' }, title),
        h('span', {}, 'Aponte a câmera do celular para o QR Code.'),
        h('span', { class: 'print-card-code' }, `Sem câmera: ${url} · código ${code} · nº ${student.number}`)));
  });
  const sheet = h('div', { id: 'print-sheet', class: 'print-cards-sheet', dataset: { title: `${title} — cartões de acesso` } },
    h('h1', {}, `${title} — cartões de acesso`),
    h('p', { class: 'print-id' }, 'Recorte nas linhas tracejadas e entregue cada cartão ao aluno no início da prova. Os cartões valem só para esta prova.'),
    h('div', { class: 'print-cards' }, cards));
  await printSheet(sheet);
}
