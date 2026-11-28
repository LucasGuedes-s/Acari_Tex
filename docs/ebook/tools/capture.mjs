/**
 * Capturas reais do sistema para o manual.
 * Requer frontend em http://localhost:8080 e Edge instalado.
 *
 * Uso: NODE_PATH=/tmp/ltpdf/node_modules node docs/ebook/tools/capture.mjs
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const imgDir = path.join(root, 'img');
const BASE = 'http://localhost:8080';

const PAGES = [
  { route: '/Dashboard', file: '10-dashboard.png', wait: 2500 },
  { route: '/producao-funcionarios', file: '11-apontamento.png', wait: 3500 },
  { route: '/etapas', file: '12-etapas.png', wait: 2500 },
  { route: '/adicionar-peca', file: '13-adicionar-op.png', wait: 1500 },
  { route: '/Producao', file: '14-producao-geral.png', wait: 2000 },
  { route: '/relatorios', file: '15-relatorios.png', wait: 2000 },
  { route: '/MinhaEquipe', file: '16-funcionarios.png', wait: 2000 },
  { route: '/eficiencia', file: '17-chatbot.png', wait: 2500 },
];

const HIDE_INTERNAL = () => {
  document.querySelectorAll('a, button, li, div').forEach(el => {
    if (el.children.length < 3 && el.textContent.trim() === 'Controle Interno') {
      el.style.display = 'none';
    }
  });
};

async function main() {
  await mkdir(imgDir, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--font-render-hinting=none'],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle0', timeout: 60000 });
    await page.type('input[type="email"], input[placeholder*="mail" i]', 'admin@admin.com');
    await page.type('input[type="password"]', 'senha123');
    await Promise.all([
      page.click('button'),
      page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 30000 }).catch(() => {}),
    ]);
    await new Promise(r => setTimeout(r, 2500));
    console.log('Após login:', page.url());

    for (const item of PAGES) {
      await page.goto(BASE + item.route, { waitUntil: 'networkidle0', timeout: 60000 });
      await page.evaluate(HIDE_INTERNAL);
      await new Promise(r => setTimeout(r, item.wait));
      await page.evaluate(HIDE_INTERNAL);
      const info = await page.evaluate(() => ({
        title: document.title,
        h: document.documentElement.scrollHeight,
        text: document.body.innerText.slice(0, 120).replace(/\s+/g, ' '),
        auth: !!localStorage.getItem('token') || Object.keys(localStorage).length,
      }));
      await page.screenshot({ path: path.join(imgDir, item.file), fullPage: false });
      console.log(`${item.file} ← ${item.route} | ${info.text}`);
    }
  } finally {
    await browser.close();
  }
}

main().catch(err => { console.error('FALHA:', err); process.exit(1); });
