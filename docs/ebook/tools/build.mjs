/**
 * Monta o HTML único do manual e gera o PDF A4 com numeração de páginas.
 *
 * Estratégia: capa e contracapa são renderizadas como páginas únicas de
 * 210×297 mm (sangria total) e o miolo é renderizado à parte, com rodapé
 * numerado. Os três PDFs são unidos com pdf-lib.
 *
 * Uso:
 *   NODE_PATH=/tmp/ltpdf/node_modules node docs/ebook/tools/build.mjs
 */
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const src = path.join(root, 'src');

const HEAD = '00-head.html';
const BODY_FRAGMENTS = [
  '01-cap1-2.html',
  '02-cap3-5.html',
  '03-cap6-7.html',
  '04-cap8-9.html',
  '05-cap10.html',
  '06-cap11-12.html',
];
const TAIL = '07-tail.html';

const EDGE_CANDIDATES = [
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];

const out = name => path.join(root, name);
const htmlPath = out('linha-tex-ebook.html');
const finalPdf = out('Linha-Tex-Manual.pdf');

const MARK_FRENTE = '<!-- ══════════════════ FRENTE';
const MARK_END = '<!-- ══════════════════ CONCLUSÃO';

function splitOnce(text, marker, label) {
  const i = text.indexOf(marker);
  if (i < 0) throw new Error(`Marcador não encontrado: ${label}`);
  return [text.slice(0, i), text.slice(i)];
}

async function render(browser, html, name, opts) {
  const file = path.join(root, `.build-${name}.html`);
  await writeFile(file, html, 'utf8');
  const page = await browser.newPage();
  await page.setViewport({ width: 1240, height: 1754 });
  await page.goto('file://' + file, { waitUntil: 'networkidle0', timeout: 120000 });
  await page.emulateMediaType('print');
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map(img =>
      img.complete ? Promise.resolve() : new Promise(r => { img.onload = img.onerror = r; })
    ));
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  const pdf = await page.pdf({
    path: path.join(root, `.build-${name}.pdf`),
    printBackground: true,
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
    ...opts,
  });
  await page.close();
  return pdf;
}

async function main() {
  const head = await readFile(path.join(src, HEAD), 'utf8');
  const [headTop, coverSection] = splitOnce(head, MARK_FRENTE, 'capa');
  const tail = await readFile(path.join(src, TAIL), 'utf8');
  const [tailBody, endSection] = splitOnce(tail, MARK_END, 'conclusão');

  // Preâmbulo (até <body>) e miolo (a partir da seção "Sobre este manual").
  const preamble = headTop.slice(0, headTop.indexOf('<body>') + '<body>'.length);
  const headRest = head.slice(head.indexOf(MARK_FRENTE));

  // Capa: página única, sangria total.
  const coverHtml = headTop.replace('  .cover{', '  .cover{ height:297mm;') + '\n</body>\n</html>\n';

  // Miolo: "Sobre este manual", sumário, capítulos, glossário e apêndices.
  const bodyParts = await Promise.all(
    BODY_FRAGMENTS.map(f => readFile(path.join(src, f), 'utf8'))
  );
  const bodyHtml = (preamble + headRest + bodyParts.join('\n') + tailBody + '\n</body>\n</html>\n')
    .replace('@page{ size:A4; margin:0; }', '@page{ size:A4; margin:0 0 16mm; }')
    .replace('.sheet{ padding:16mm 20mm 20mm; }', '.sheet{ padding:16mm 20mm 6mm; }');

  // Contracapa: página única.
  const endHtml = (preamble + endSection.slice(0, endSection.indexOf('</body>')) + '\n</body>\n</html>\n')
    .replace('  .end{', '  .end{ min-height:297mm;');

  const allHtml = preamble + headRest + bodyParts.join('\n') + tailBody + endSection;
  await writeFile(htmlPath, allHtml, 'utf8');
  console.log(`HTML único (referência): ${htmlPath}`);

  const executablePath = EDGE_CANDIDATES.find(p => existsSync(p));
  if (!executablePath) throw new Error('Nenhum navegador Chromium encontrado.');
  console.log(`Navegador: ${executablePath}`);

  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--font-render-hinting=none'],
  });

  try {
    await render(browser, coverHtml, 'cover', { width: '210mm', height: '297mm' });
    await render(browser, bodyHtml, 'body', { format: 'A4', preferCSSPageSize: true });
    await render(browser, endHtml, 'end', { width: '210mm', height: '297mm' });
  } finally {
    await browser.close();
  }

  const coverDoc = await PDFDocument.load(await readFile(out('.build-cover.pdf')));
  const bodyDoc = await PDFDocument.load(await readFile(out('.build-body.pdf')));
  const endDoc = await PDFDocument.load(await readFile(out('.build-end.pdf')));

  const pdf = await PDFDocument.create();
  for (const [doc, indices] of [[coverDoc, [0]], [bodyDoc, null], [endDoc, [0]]]) {
    const picks = indices === null ? doc.getPageIndices() : indices;
    const copied = await pdf.copyPages(doc, picks);
    copied.forEach(p => pdf.addPage(p));
  }

  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const pages = pdf.getPages();
  const total = pages.length;
  const mm = 2.834645669;
  const gray = rgb(0.42, 0.51, 0.45);
  const rule = rgb(0.87, 0.91, 0.88);

  pages.forEach((page, index) => {
    if (index === 0) return; // capa sem numeração
    const { width } = page.getSize();
    page.drawLine({
      start: { x: 20 * mm, y: 12 * mm },
      end: { x: width - 20 * mm, y: 12 * mm },
      thickness: 0.5,
      color: rule,
    });
    page.drawText('LINHA TEX · Manual oficial do sistema', {
      x: 20 * mm, y: 7.5 * mm, size: 7, font, color: gray,
    });
    const right = `página ${index + 1} de ${total}`;
    const w = font.widthOfTextAtSize(right, 7);
    page.drawText(right, { x: width - 20 * mm - w, y: 7.5 * mm, size: 7, font, color: gray });
  });

  pdf.setTitle('Linha Tex — Manual oficial do sistema');
  pdf.setSubject('Gestão da produção têxtil: funcionalidades, telas, indicadores e rotinas');
  pdf.setAuthor('Linha Tex');
  pdf.setCreator('Linha Tex · documentação do produto');
  pdf.setProducer('Chromium + pdf-lib');

  await writeFile(finalPdf, await pdf.save());
  console.log(`PDF final: ${finalPdf} (${total} páginas)`);
}

main().catch(err => {
  console.error('FALHA:', err);
  process.exit(1);
});
