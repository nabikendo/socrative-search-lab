// Lê uma página de PDF do INEP e devolve linhas de texto e caixas de gráficos (imagens e desenhos vetoriais)
// em coordenadas de página com origem no canto superior esquerdo.
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

const multiply = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

function boxOf(m, x0, y0, x1, y1, height) {
  const pts = [apply(m, x0, y0), apply(m, x1, y0), apply(m, x0, y1), apply(m, x1, y1)];
  const xs = pts.map((p) => p[0]); const ys = pts.map((p) => height - p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

// Fonte Symbol (Adobe) sem tabela Unicode: as letras latinas representam letras gregas.
const SYMBOL_GREEK = Object.fromEntries([...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz']
  .map((c, i) => [c, 'ΑΒΧΔΕΦΓΗΙϑΚΛΜΝΟΠΘΡΣΤΥςΩΞΨΖαβχδεφγηιϕκλμνοπθρστυϖωξψζ'[i]]));
const fromSymbolFont = (text) => text.replace(/[A-Za-z]/g, (c) => SYMBOL_GREEK[c] || c);

export async function openPdf(data) {
  return getDocument({ data, verbosity: 0, isEvalSupported: false }).promise;
}

export async function readPage(doc, pageNumber) {
  const page = await doc.getPage(pageNumber);
  const { width, height } = page.getViewport({ scale: 1 });
  const text = await page.getTextContent();
  const ops = await page.getOperatorList();
  const family = (fontName) => { try { return page.commonObjs.get(fontName)?.name || ''; } catch { return ''; } };
  const items = text.items.filter((it) => it.str && it.str.trim()).map((it) => ({
    str: /Symbol/i.test(family(it.fontName)) ? fromSymbolFont(it.str) : it.str,
    font: it.fontName, family: family(it.fontName), size: Math.abs(it.transform[3]) || it.height,
    x0: it.transform[4], x1: it.transform[4] + it.width,
    y1: height - it.transform[5], y0: height - it.transform[5] - (Math.abs(it.transform[3]) || it.height),
  }));
  const graphics = [];
  let ctm = [1, 0, 0, 1, 0, 0];
  const stack = [];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i]; const args = ops.argsArray[i];
    if (fn === OPS.save) stack.push(ctm);
    else if (fn === OPS.restore) ctm = stack.pop() ?? ctm;
    else if (fn === OPS.transform) ctm = multiply(ctm, args);
    else if (fn === OPS.paintFormXObjectBegin) { stack.push(ctm); if (Array.isArray(args[0]) && args[0].length === 6) ctm = multiply(ctm, args[0]); }
    else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() ?? ctm;
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageMaskXObject) {
      graphics.push({ kind: 'image', ...boxOf(ctm, 0, 0, 1, 1, height) });
    } else if (fn === OPS.constructPath) {
      const minMax = args[2];
      if (minMax && Number.isFinite(minMax[0])) graphics.push({ kind: 'path', ...boxOf(ctm, minMax[0], minMax[1], minMax[2], minMax[3], height) });
    }
  }
  return { width, height, items, graphics };
}
