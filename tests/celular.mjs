// lume. — jornada completa por toque em celulares EMULADOS no Chromium (tela, toque, identificação, áreas seguras e
// processador 4x mais lento). Não substitui aparelho real: o menu de compartilhar é simulado e o motor é sempre o Chromium.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../tools/serve.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), OUT = `${ROOT}tests/output/`, demo = (f) => `${ROOT}assets/demo/${f}`;
mkdirSync(OUT, { recursive: true });
const BASE = Number(process.env.PORT) || 8140;
const PHONES = { 'Pixel 7': 'android', 'Galaxy S9+': 'android', 'iPhone 13': 'iphone', 'iPhone SE': 'iphone' };
const assert = (c, m) => { if (!c) throw new Error(m); };
const share = `window.__shared = []; window.__mode = 'ok'; navigator.canShare = (d) => !!d.files?.length;
  navigator.share = async (d) => { window.__shared.push(d.files.map((f) => f.type + ' ' + f.name)); if (window.__mode !== 'ok') throw new DOMException('teste', window.__mode); };`;
let failed = 0, passed = 0;

async function journey(name, kind, i) {
  const port = BASE + i, url = `http://localhost:${port}/lume/`, dir = mkdtempSync(join(tmpdir(), 'lume-cel-')), lines = [], errors = [];
  let server = await startServer(port), ctx, page, cdp, offline = false;
  const { defaultBrowserType, ...device } = devices[name];
  const start = async () => {
    ctx = await chromium.launchPersistentContext(dir, { ...device, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), locale: 'pt-BR', acceptDownloads: true, args: ['--no-sandbox'] });
    await ctx.addInitScript(share); page = ctx.pages()[0] || await ctx.newPage(); page.setDefaultTimeout(15000);
    page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !offline) errors.push(m.text()); });
    cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    if (name === 'iPhone 13') await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34 } });
    await page.goto(url); await page.waitForSelector('#view-inicio:not([hidden])');
  };
  const tap = (n, root = page) => root.getByRole('button', { name: n }).last().tap();
  const next = (n) => page.locator('.editor__nav').getByRole('button', { name: n }).tap();
  const album = async (count) => { await page.goto(`${url}#/ingressos`); await page.getByText(`${count} ${count > 1 ? 'memórias guardadas' : 'memória guardada'} ♡`).waitFor(); };
  const begin = async (title, file) => {
    await page.goto(`${url}#/inicio`); await page.getByText('Criar ingresso').first().tap(); await page.waitForSelector('#pick-files', { state: 'attached' });
    await page.setInputFiles('#pick-files', demo(file)); await page.waitForSelector('.cropper'); await next('Continuar');
    await page.fill('#f-title', title); await page.fill('#f-date', '2026-12-30'); await page.fill('#f-city', 'São Paulo');
  };
  const finish = async () => { await next('Continuar'); await next('Revisar'); await next('Guardar memória'); await page.waitForSelector('.modal .saved'); };
  const image = async () => { // devolve o tipo de entrega realmente usado
    const btn = page.locator('.modal').getByRole('button', { name: 'Salvar na galeria' });
    if (kind === 'iphone') { const n = await page.evaluate(() => window.__shared.length); await btn.tap(); await page.waitForFunction((n) => window.__shared.length > n, n); const s = await page.evaluate(() => window.__shared.at(-1)[0]); assert(/^image\/jpeg lume-.*\.jpg$/.test(s), s); return 'menu'; }
    const [d] = await Promise.all([page.waitForEvent('download'), btn.tap()]); const b = readFileSync(await d.path()); assert(b[0] === 0xFF && b.length > 50000, 'imagem inválida'); return 'download';
  };
  const step = async (n, fn) => {
    try { const note = await fn(); passed++; lines.push(`✔ ${n}${note ? ` — ${note}` : ''}`); }
    catch (e) { failed++; lines.push(`✘ ${n}\n   ${String(e.message).split('\n')[0]}`); await page?.screenshot({ path: `${OUT}falha-celular-${i}-${lines.length}.png` }).catch(() => {}); }
  };
  await start();
  await step('Primeira abertura e tutorial', async () => { const w = await page.evaluate(() => [innerWidth, screen.width]); assert(w[0] === w[1], `página mais larga que a tela: ${w}`); await tap(/Pular/); await page.locator('.modal').waitFor({ state: 'detached' }); });
  await step('Criar, personalizar e guardar por toque', async () => { await begin('Noite de show', 'show.jpg'); await finish(); });
  await step('Salvar na galeria', image);
  await step('Compartilhar e cancelar', async () => {
    const m = page.locator('.modal'), n = await page.evaluate(() => window.__shared.length);
    await tap('Compartilhar', m); await page.waitForFunction((n) => window.__shared.length > n, n);
    await page.evaluate(() => { window.__mode = 'AbortError'; }); await tap('Compartilhar', m); await page.getByText(/Compartilhamento cancelado/).waitFor(); await page.evaluate(() => { window.__mode = 'ok'; });
    await album(1);
  });
  await step('Fechar o navegador e abrir de novo', async () => { await ctx.close(); await start(); await album(1); });
  await step('Fechar no meio da criação e recuperar o rascunho', async () => {
    await begin('Fim de tarde', 'por-do-sol.jpg'); await page.waitForFunction(() => document.querySelector('.draft-status')?.textContent === 'Rascunho guardado');
    await ctx.close(); await start(); await page.getByText('Continue de onde parou').waitFor(); await tap('Continuar');
    // O rascunho reabre na etapa em que parou.
    await page.waitForFunction(() => document.querySelector('#f-title')?.value === 'Fim de tarde'); assert(await page.inputValue('#f-city') === 'São Paulo', 'cidade perdida'); await finish(); await album(2);
  });
  await step('Virar, ampliar, favoritar e editar', async () => {
    await page.locator('#view-ingressos .ticket__open').first().tap(); const m = page.locator('.modal'); await m.locator('.detail').waitFor();
    await tap('Virar', m); await tap('Ampliar', m); await page.keyboard.press('Escape'); await tap(/^Favorit/, m); await tap('Editar', m);
    await page.waitForSelector('#f-title'); await page.fill('#f-title', 'Título editado'); await finish(); await album(2); await page.getByText('Título editado').first().waitFor();
  });
  await step('Layout: sem rolagem lateral, botões de toque e áreas seguras', async () => {
    const small = [];
    for (const r of ['inicio', 'privacidade', 'acervo', 'ingressos', 'perfil', 'editor?nova=1']) {
      await page.goto(`${url}#/${r}`); await page.waitForTimeout(500);
      const o = await page.evaluate(() => ({ over: Math.max(document.documentElement.scrollWidth, innerWidth) - screen.width, small: [...document.querySelectorAll('main button, main .btn, .tabbar a')].filter((b) => b.offsetParent).map((b) => [b.getBoundingClientRect(), b]).filter(([x]) => Math.min(x.width, x.height) < 40).map(([x, b]) => `${(b.getAttribute('aria-label') || b.textContent).trim().slice(0, 25)} ${Math.round(x.width)}×${Math.round(x.height)}`) }));
      assert(o.over <= 0, `${r}: sobra ${o.over}px`); small.push(...o.small.map((s) => `${r}: ${s}`));
    }
    if (name === 'iPhone 13') { await page.goto(`${url}#/inicio`); await page.waitForTimeout(400); const t = await page.evaluate(() => { const a = document.querySelector('.tabbar a').getBoundingClientRect(), b = document.querySelector('.brand').getBoundingClientRect(); return [innerHeight - a.bottom, b.top]; }); assert(t[0] >= 34 && t[1] >= 47, `área segura: ${t}`); }
    return small.length ? `menores que 40 px: ${[...new Set(small)].join('; ')}` : '';
  });
  await step('Celular deitado', async () => {
    const v = page.viewportSize(); await page.setViewportSize({ width: v.height, height: v.width }); await album(2); await page.locator('#view-ingressos .ticket__open').first().tap(); await page.waitForTimeout(400);
    const o = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); await page.locator('.modal').getByRole('button', { name: 'Salvar na galeria' }).scrollIntoViewIfNeeded(); await page.setViewportSize(v); assert(o <= 0, `sobra ${o}px`);
  });
  if (kind === 'android') await step('Critérios de instalação na tela inicial', async () => {
    await page.goto(`${url}#/inicio`); const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors'); assert(!installabilityErrors.length, JSON.stringify(installabilityErrors));
    const m = await cdp.send('Page.getAppManifest'); assert(!m.errors.length && m.url, 'manifesto com erro');
  });
  await step('Sem internet: abrir, criar, guardar e salvar a imagem', async () => {
    await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForFunction(async () => (await (await caches.open((await caches.keys())[0])).keys()).length > 50);
    offline = true; server.closeAllConnections?.(); await new Promise((r) => server.close(r)); await ctx.close(); await start(); // servidor desligado e navegador reaberto
    await album(2); await begin('Sem sinal', 'margaridas.jpg'); await finish(); const how = await image(); await ctx.close(); await start(); await album(3); return how;
  });
  await step('Sem erros de console', async () => assert(!errors.length, errors.slice(0, 3).join(' | ')));
  await ctx.close().catch(() => {}); if (!offline) server.close(); rmSync(dir, { recursive: true, force: true });
  console.log(`\n── ${name} (emulado)\n${lines.join('\n')}`);
}
/** Instala o PWA de verdade no Chrome de computador, desliga o servidor e abre pelo atalho. Exige o Chrome completo. */
async function install() {
  if (!process.env.CHROME_PATH) { console.log('\n── Instalação do PWA: não executada (defina CHROME_PATH com o Chrome completo)'); return; }
  const server = await startServer(BASE + 9), url = `http://localhost:${BASE + 9}/lume/`;
  const dir = mkdtempSync(join(tmpdir(), 'lume-pwa-')), dbg = BASE + 1009;
  const chrome = spawn(process.env.CHROME_PATH, ['--no-sandbox', ...(process.env.DISPLAY ? [] : ['--headless=new']), '--no-first-run', '--enable-devtools-pwa-handler', `--remote-debugging-port=${dbg}`, `--user-data-dir=${dir}`, url], { stdio: 'ignore' });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), get = async (p) => (await fetch(`http://127.0.0.1:${dbg}/json/${p}`)).json();
  const send = (ws, method, params = {}) => new Promise((res, rej) => { // uma conversa curta com o Chrome por chamada
    const s = new WebSocket(ws); s.onopen = () => s.send(JSON.stringify({ id: 1, method, params })); s.onerror = () => rej(new Error(`${method}: conexão`));
    s.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id !== 1) return; s.close(); if (d.error) rej(new Error(`${method}: ${d.error.message}`)); else res(d.result); };
  });
  const run = async (ws, expression) => (await send(ws, 'Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;
  const until = async (fn, m) => { for (let k = 0; k < 60; k++) { const v = await fn().catch(() => null); if (v) return v; await wait(250); } throw new Error(m); };
  try {
    const page = await until(async () => (await get('list')).find((t) => t.type === 'page' && t.url.startsWith(url)), 'o Chrome não abriu'), root = (await get('version')).webSocketDebuggerUrl;
    await run(page.webSocketDebuggerUrl, 'navigator.serviceWorker.ready.then(() => true)');
    const { appId } = await send(page.webSocketDebuggerUrl, 'Page.getAppId');
    await send(root, 'PWA.install', { manifestId: appId, installUrlOrBundleUrl: url });
    await send(root, 'PWA.changeAppUserSettings', { manifestId: appId, displayMode: 'standalone' }); // o mesmo que marcar “Abrir em janela”
    server.closeAllConnections(); await new Promise((r) => server.close(r));
    await send(root, 'PWA.launch', { manifestId: appId });
    const app = (await until(async () => { for (const t of await get('list')) if (t.type === 'page' && await run(t.webSocketDebuggerUrl, "matchMedia('(display-mode: standalone)').matches")) return t; }, 'não abriu em janela própria')).webSocketDebuggerUrl;
    await until(() => run(app, "!!document.querySelector('#view-inicio:not([hidden])')"), 'o aplicativo não abriu sem internet');
    passed++; console.log('\n── Chrome de computador\n✔ Instalar o PWA, desligar o servidor e abrir pelo atalho, em janela própria');
  } catch (e) { failed++; console.log(`\n── Chrome de computador\n✘ Instalar o PWA\n   ${e.message.split('\n')[0]}`); } finally { chrome.kill(); await wait(500); rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
}
const only = process.env.ONLY && new RegExp(process.env.ONLY, 'i');
await Promise.all(Object.entries(PHONES).map(([n, k], i) => (!only || only.test(n) ? journey(n, k, i) : null)));
if (!only || only.test('instalar')) await install();
console.log(`\n${passed}/${passed + failed} etapas passaram.`);
process.exit(failed ? 1 : 0);
