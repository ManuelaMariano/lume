// Gera as capturas de tela do README a partir da versão atual (com a demonstração).
// Uso: node tests/screenshots.mjs   (CHROME_PATH opcional)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startServer } from '../tools/serve.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${ROOT}docs/screenshots/`; mkdirSync(OUT, { recursive: true });
const server = await startServer(8124);
const URL0 = 'http://localhost:8124/lume/';
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--no-sandbox'] });
async function shoot(viewport, list) {
  const page = await (await browser.newContext({ viewport, deviceScaleFactor: 2, locale: 'pt-BR' })).newPage();
  await page.goto(URL0, { waitUntil: 'networkidle' });
  await page.evaluate(async () => { const S = await import('./js/store.js'); await S.saveSettings({ onboarded: true, tutorialSeen: true }); const { loadDemo } = await import('./js/demo.js'); await loadDemo(); });
  await page.addStyleTag({ content: '#toasts{display:none!important} *{animation:none!important;transition:none!important}' });
  for (const [name, fn] of list) { await fn(page); await page.waitForTimeout(900); await page.screenshot({ path: `${OUT}${name}.png` }); }
  await page.context().close();
}
const go = (h) => async (p) => { await p.goto(URL0 + h); await p.waitForSelector('main > section:not([hidden])'); };
await shoot({ width: 412, height: 915 }, [
  ['inicio', go('#/inicio')],
  ['ingressos', go('#/ingressos')],
  ['detalhe', async (p) => { await go('#/ingressos')(p); await p.locator('main > section:not([hidden]) .ticket__open').first().click(); }],
  ['verso', async (p) => { await p.locator('.modal .detail__primary').getByRole('button', { name: 'Virar' }).click(); }],
  ['impressao', async (p) => { await p.keyboard.press('Escape'); await p.locator('main > section:not([hidden]) .ticket__open').first().click(); await p.locator('.modal').getByRole('button', { name: 'Imprimir' }).click(); await p.getByRole('radio', { name: /^Pequeno/ }).check(); await p.waitForSelector('.print-preview .sheet'); await p.locator('.print-preview').scrollIntoViewIfNeeded(); }],
  ['acervo', go('#/acervo')],
  ['editor', async (p) => { await p.keyboard.press('Escape'); await go('#/ingressos')(p); await p.locator('main > section:not([hidden]) .ticket__open').nth(1).click(); await p.locator('.modal').getByRole('button', { name: 'Editar' }).click(); await p.locator('.editor__nav').getByRole('button', { name: 'Continuar' }).click(); }],
  ['perfil', go('#/perfil')],
]);
await shoot({ width: 1280, height: 860 }, [['desktop-ingressos', go('#/ingressos')], ['desktop-inicio', go('#/inicio')]]);
await browser.close(); server.close();
console.log('capturas em docs/screenshots/');
