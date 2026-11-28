/**
 * Capturas complementares: dashboard limpo, apontamento com grade,
 * detalhe de OP, análise do profissional e chatbot.
 *
 * Uso: NODE_PATH=/tmp/ltpdf/node_modules node docs/ebook/tools/capture2.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const here = path.dirname(fileURLToPath(import.meta.url));
const imgDir = path.resolve(here, '..', 'img');
const BASE = 'http://localhost:8080';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const HIDE = () => {
  document.querySelectorAll('a, button, li, div').forEach(el => {
    if (el.children.length < 3 && el.textContent.trim() === 'Controle Interno') el.style.display = 'none';
  });
  document.querySelectorAll('*').forEach(el => {
    if (el.children.length === 0 && /^Lucas G$/.test(el.textContent.trim())) {
      let p = el;
      for (let i = 0; i < 4 && p; i++) p = p.parentElement;
      if (p) p.style.visibility = 'hidden';
    }
  });
};

async function shot(page, file) {
  await page.evaluate(HIDE);
  await sleep(400);
  await page.screenshot({ path: path.join(imgDir, file) });
  console.log('OK', file);
}

async function main() {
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
    await page.click('button');
    await sleep(4000);
    console.log('login →', page.url());

    // ── Dashboard ────────────────────────────────────────────
    await page.goto(`${BASE}/Dashboard`, { waitUntil: 'networkidle0' });
    await page.evaluate(HIDE);
    await page.keyboard.press('Escape');
    await sleep(1200);
    const dash = await page.evaluate(() => {
      const bell = [...document.querySelectorAll('button')].find(b => /Notifica/i.test(b.getAttribute('aria-label') || '') || /sino/i.test(b.className));
      return { selects: document.querySelectorAll('select').length, buttons: [...document.querySelectorAll('button')].map(b => b.innerText.trim()).filter(Boolean).slice(0, 12) };
    });
    console.log('dashboard:', JSON.stringify(dash));
    await shot(page, '10-dashboard.png');

    // ── Apontamento: selecionar OP para abrir a grade ────────
    await page.goto(`${BASE}/producao-funcionarios`, { waitUntil: 'networkidle0' });
    await sleep(2500);
    const selects = await page.$$('select');
    console.log('selects no apontamento:', selects.length);
    if (selects.length) {
      const opts = await page.evaluate(() => [...document.querySelectorAll('select')].map(s => [...s.options].map(o => ({ v: o.value, t: o.text }))));
      console.log('options:', JSON.stringify(opts).slice(0, 800));
      const firstWithOp = opts.findIndex(list => list.some(o => o.t && o.t !== 'Selecione uma OP'));
      if (firstWithOp >= 0) {
        const value = opts[firstWithOp].find(o => o.t && o.t !== 'Selecione uma OP').v;
        await page.select(`select:nth-of-type(${firstWithOp + 1})`, value).catch(async () => {
          const all = await page.$$('select');
          await all[firstWithOp].select(value);
        });
        await sleep(3000);
      }
    }
    const grid = await page.evaluate(() => ({
      rows: document.querySelectorAll('table tbody tr').length,
      inputs: document.querySelectorAll('input[type="number"]').length,
      text: document.body.innerText.slice(0, 200).replace(/\s+/g, ' '),
    }));
    console.log('apontamento:', JSON.stringify(grid).slice(0, 500));
    await shot(page, '11-apontamento.png');

    // ── Detalhe de OP ───────────────────────────────────────
    await page.goto(`${BASE}/relatorios`, { waitUntil: 'networkidle0' });
    await sleep(1500);
    const opened = await page.evaluate(() => {
      const btn = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '⋮' || b.className.includes('menu'));
      if (btn) { btn.click(); return true; }
      return false;
    });
    await sleep(800);
    const hasDetalhar = await page.evaluate(() => {
      const el = [...document.querySelectorAll('button, a, li, div')].find(e => e.children.length === 0 && e.textContent.trim() === 'Detalhar');
      if (el) { el.click(); return true; }
      return false;
    });
    await sleep(2500);
    console.log('detalhar:', opened, hasDetalhar, '→', page.url());
    await shot(page, '18-detalhe-op.png');

    // ── Análise do profissional ─────────────────────────────
    await page.goto(`${BASE}/MinhaEquipe`, { waitUntil: 'networkidle0' });
    await sleep(2000);
    const clicked = await page.evaluate(() => {
      const el = [...document.querySelectorAll('button, a')].find(e => /Ver desempenho/i.test(e.textContent));
      if (el) { el.click(); return true; }
      return false;
    });
    await sleep(3000);
    console.log('ver desempenho:', clicked, '→', page.url());
    await shot(page, '19-analise.png');

    // ── Chatbot ─────────────────────────────────────────────
    await page.goto(`${BASE}/eficiencia`, { waitUntil: 'networkidle0' });
    await sleep(2000);
    await shot(page, '17-chatbot.png');
  } finally {
    await browser.close();
  }
}

main().catch(err => { console.error('FALHA:', err); process.exit(1); });
