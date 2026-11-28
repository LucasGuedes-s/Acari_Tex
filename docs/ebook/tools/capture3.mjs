/**
 * Ajustes de captura: apontamento em dia com produção, análise carregada
 * e detalhe de uma OP existente.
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
  await sleep(500);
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

    // Apontamento em um dia com produção
    await page.goto(`${BASE}/producao-funcionarios`, { waitUntil: 'networkidle0' });
    await sleep(2500);
    const changed = await page.evaluate(() => {
      const input = document.querySelector('input[type="date"]');
      if (!input) return false;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, '2026-11-10');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    });
    await sleep(4000);
    const opts = await page.evaluate(() => [...document.querySelectorAll('select')].map(s => [...s.options].map(o => ({ v: o.value, t: o.text }))));
    const idx = opts.findIndex(list => list.some(o => o.t && o.t !== 'Selecione uma OP'));
    if (idx >= 0) {
      const val = opts[idx].find(o => o.t && o.t !== 'Selecione uma OP').v;
      const all = await page.$$('select');
      await all[idx].select(val);
      await sleep(3500);
    }
    console.log('data alterada:', changed, '| selects:', opts.length);
    await shot(page, '11-apontamento.png');

    // Detalhe de OP
    await page.goto(`${BASE}/relatorios`, { waitUntil: 'networkidle0' });
    await sleep(2000);
    const href = await page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].map(x => x.getAttribute('href')).filter(h => h && /pecas\/\d+/.test(h));
      return a[0] || null;
    });
    console.log('href OP:', href);
    if (href) {
      await page.goto(BASE + href, { waitUntil: 'networkidle0' });
      await sleep(6000);
      await shot(page, '18-detalhe-op.png');
    }

    // Análise do profissional
    await page.goto(`${BASE}/equipe/profissional/admin@admin.com`, { waitUntil: 'networkidle0' });
    await sleep(9000);
    const txt = await page.evaluate(() => document.body.innerText.slice(0, 160).replace(/\s+/g, ' '));
    console.log('análise:', txt);
    await shot(page, '19-analise.png');
  } finally {
    await browser.close();
  }
}

main().catch(err => { console.error('FALHA:', err); process.exit(1); });
