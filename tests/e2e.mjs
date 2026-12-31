// lume. — testes de aceitação automatizados (Playwright + Chromium).
// Uso: npm test   (ou: node tests/e2e.mjs)
// Variáveis: CHROME_PATH=/caminho/do/chrome para usar um Chrome instalado.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startServer } from '../tools/serve.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${ROOT}tests/output/`;
const FX = `${ROOT}tests/fixtures/`;
mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.PORT) || 8123;
const URL0 = `http://localhost:${PORT}/lume/`;
const server = await startServer(PORT);
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--no-sandbox'] });
const results = [];
const consoleErrors = [];

const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY, 'i') : null;
async function test(name, fn) {
  if (ONLY && !ONLY.test(name)) return;
  const t0 = Date.now();
  try { const note = await fn(); results.push({ name, ok: true, ms: Date.now() - t0, note: note || '' }); console.log(`✔ ${name}${note ? ' — ' + note : ''}`); }
  catch (e) {
    results.push({ name, ok: false, ms: Date.now() - t0, error: String(e.message || e).split('\n')[0] });
    console.log(`✘ ${name}\n   ${String(e.message || e).split('\n')[0]}`);
    try { await globalThis.__page?.screenshot({ path: `${OUT}falha-${process.env.PART || 'e2e'}-${results.length}.png` }); } catch {}
  }
}
const assert = (c, msg) => { if (!c) throw new Error(msg); };

async function newPage(viewport = { width: 412, height: 915 }, opts = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, acceptDownloads: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', ...opts });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
  if (process.env.DEBUG) page.on('console', (m) => console.log('   [console]', m.type(), m.text()));
  await page.goto(URL0, { waitUntil: 'networkidle' });
  await page.waitForSelector('#view-inicio:not([hidden])');
  return { ctx, page };
}
const skipTutorial = async (page) => { const b = page.getByRole('button', { name: 'Pular' }); try { await b.waitFor({ timeout: 2500 }); await b.click(); } catch {} };
const clickNav = (page, name) => page.locator('.editor__nav').getByRole('button', { name }).click();
const count = (page, store) => page.evaluate((s) => new Promise((res) => { const r = indexedDB.open('lume'); r.onsuccess = () => { const q = r.result.transaction(s).objectStore(s).count(); q.onsuccess = () => { res(q.result); r.result.close(); }; }; }), store);

async function createMemory(page, { file, title, city = '', desc = '', music = '', useSuggestion = false, date = '2026-08-08', open = true }) {
  await page.goto(`${URL0}#/editor`); await page.waitForSelector('#view-editor:not([hidden])');
  await page.setInputFiles('#pick-files', FX + file);
  await page.waitForSelector('.photo-strip__item');
  if (useSuggestion) await page.getByRole('button', { name: 'Usar esta data' }).click();
  await clickNav(page, 'Continuar');
  await page.fill('#f-title', title);
  if (!useSuggestion) await page.fill('#f-date', date);
  if (city) await page.fill('#f-city', city);
  if (desc) await page.fill('#f-desc', desc);
  if (music) await page.fill('#f-music', music);
  await clickNav(page, 'Continuar');
  await clickNav(page, 'Revisar');
  await clickNav(page, 'Guardar memória');
  await page.waitForSelector('.modal .saved');
  if (open) await openSaved(page);
}
/** Da janela “Sua memória foi guardada!” para o ingresso. */
async function openSaved(page) { await page.getByRole('button', { name: 'Abrir ingresso', exact: true }).click(); await page.waitForSelector('.modal .detail:not(.saved)'); }

// ======================================================================
const { ctx, page } = await newPage();
globalThis.__page = page;

await test('Primeira visita: mensagem inicial e tutorial que pode ser pulado', async () => {
  assert(await page.getByText('Toda coleção começa com uma lembrança.').isVisible(), 'mensagem de primeira visita ausente');
  await page.getByRole('button', { name: 'Pular' }).waitFor({ timeout: 3000 });
  await page.screenshot({ path: OUT + '01-inicio-primeira-visita.png' });
  await page.getByRole('button', { name: 'Pular' }).click();
  await page.waitForTimeout(300);
  assert((await page.locator('.modal').count()) === 0, 'tutorial não fechou');
});

await test('Validação em português na etapa Informações', async () => {
  await page.goto(`${URL0}#/editor`);
  await clickNav(page, 'Continuar');
  assert(await page.getByText('Escolha pelo menos uma foto').isVisible(), 'sem aviso de foto obrigatória');
  await page.setInputFiles('#pick-files', FX + 'grande.png');
  await page.waitForSelector('.photo-strip__item');
  await clickNav(page, 'Continuar');
  await page.fill('#f-music', 'javascript:alert(1)');
  await clickNav(page, 'Continuar');
  assert(await page.getByText('Dê um título para a memória.').isVisible(), 'erro de título ausente');
  assert(await page.getByText('Informe a data do momento.').isVisible(), 'erro de data ausente');
  assert(await page.getByText('Link inválido').isVisible(), 'URL insegura aceita');
  assert((await page.locator('#f-title').getAttribute('aria-invalid')) === 'true', 'aria-invalid ausente');
  await page.getByRole('button', { name: 'Descartar' }).click();
  await page.getByRole('button', { name: 'Descartar', exact: true }).last().click();
});

await test('Arquivos inválidos e corrompidos são recusados com mensagem', async () => {
  await page.goto(`${URL0}#/editor`);
  await page.setInputFiles('#pick-files', [FX + 'corrompido.jpg', FX + 'texto.txt']);
  await page.waitForSelector('.toast--error');
  const msgs = await page.locator('.toast--error').allTextContents();
  assert(msgs.some((m) => /corrompid|não foi possível ler/i.test(m)), 'JPEG corrompido não sinalizado: ' + msgs.join(' | '));
  assert(msgs.some((m) => /não é JPEG, PNG ou WebP/.test(m)), 'TXT não recusado');
  assert((await page.locator('.photo-strip__item').count()) === 0, 'arquivo inválido entrou na memória');
});

await test('EXIF: orientação aplicada uma única vez e data sugerida', async () => {
  await page.goto(`${URL0}#/inicio`);
  await page.goto(`${URL0}#/editor`);
  await page.setInputFiles('#pick-files', FX + 'exif-orientacao-6.jpg');
  await page.waitForSelector('.photo-strip__item');
  await page.waitForSelector('.suggest');
  const txt = await page.locator('.suggest').textContent();
  assert(txt.includes('14.09.2026') && txt.includes('21:30'), 'data EXIF não sugerida: ' + txt);
  await page.waitForTimeout(400);
  // amostra o canvas do recorte: a seta amarela (topo central) deve apontar para cima
  const px = await page.evaluate(() => {
    const c = document.querySelector('.cropper__frame canvas'); const g = c.getContext('2d');
    const at = (fx, fy) => [...g.getImageData(Math.round(c.width * fx), Math.round(c.height * fy), 1, 1).data];
    return { topCenter: at(0.5, 0.12), bottomLeft: at(0.25, 0.9) };
  });
  assert(px.topCenter[0] > 200 && px.topCenter[1] > 180 && px.bottomLeft[1] < 120, 'orientação incorreta ' + JSON.stringify(px));
  await page.screenshot({ path: OUT + '02-editor-foto.png', fullPage: true });
  await page.getByRole('button', { name: 'Descartar' }).click();
  await page.getByRole('button', { name: 'Descartar', exact: true }).last().click();
});

await test('Criar memória com foto, data, cidade e história; persistir após recarregar', async () => {
  await createMemory(page, { file: 'exif-orientacao-6.jpg', title: 'Noite de show', city: 'São Paulo', desc: 'A primeira música começou e a pista inteira cantou junto.', music: 'https://example.com/musica', useSuggestion: true });
  if (process.env.DEBUG) console.log('   passo: detalhe aberto');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: OUT + '03-ingresso-salvo.png' });
  assert(await page.locator('.modal').getByRole('button', { name: 'Imprimir' }).isVisible(), '“Imprimir” não está visível no detalhe');
  await page.reload({ waitUntil: 'networkidle' });
  if (process.env.DEBUG) console.log('   passo: recarregou', page.url());
  await page.goto(`${URL0}#/ingressos`);
  await page.waitForSelector('main > section:not([hidden]) .ticket-card');
  assert((await count(page, 'memories')) === 1, 'memória não persistiu');
  const ph = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('lume'); r.onsuccess = () => { const q = r.result.transaction('photos').objectStore('photos').getAll(); q.onsuccess = () => res(q.result.map((p) => [p.width, p.height, p.takenAt])); }; }));
  assert(ph[0][0] === 800 && ph[0][1] === 1200, 'dimensões após orientação: ' + JSON.stringify(ph));
  return `foto ${ph[0][0]}×${ph[0][1]}, data ${ph[0][2]}`;
});

await test('Virar o ingresso (CSS 3D) e mostrar o verso', async () => {
  await page.locator('main > section:not([hidden]) .ticket__open').first().click();
  await page.waitForSelector('.modal .flip');
  await page.locator('.modal .detail__primary').getByRole('button', { name: 'Virar' }).click();
  await page.waitForTimeout(900);
  assert(await page.locator('.modal .flip.is-flipped').count() === 1, 'não virou');
  const st = await page.evaluate(() => { const i = document.querySelector('.flip__inner'); const f = document.querySelector('.flip__face'); return [getComputedStyle(i).transformStyle, getComputedStyle(f).backfaceVisibility, getComputedStyle(document.querySelector('.flip')).perspective]; });
  assert(st[0] === 'preserve-3d' && st[1] === 'hidden' && st[2] !== 'none', 'propriedades 3D ausentes ' + st);
  await page.screenshot({ path: OUT + '04-verso.png' });
  await page.keyboard.press('Escape');
});

await test('Voltar do navegador fecha o detalhe', async () => {
  await page.locator('main > section:not([hidden]) .ticket__open').first().click();
  await page.waitForSelector('.modal .detail');
  await page.goBack(); await page.waitForTimeout(400);
  assert((await page.locator('.modal').count()) === 0, 'modal continuou aberto');
  assert((await page.evaluate(() => location.hash)).startsWith('#/ingressos'), 'rota errada');
});

await test('Favoritar pela estrela sem abrir os detalhes; foco volta ao gatilho', async () => {
  await page.locator('main > section:not([hidden]) .ticket__fav').first().click();
  await page.waitForTimeout(300);
  assert((await page.locator('.modal').count()) === 0, 'abriu detalhes');
  assert((await page.locator('main > section:not([hidden]) .ticket__fav').first().getAttribute('aria-pressed')) === 'true', 'não favoritou');
  await page.locator('main > section:not([hidden]) .ticket__open').first().focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('.modal .detail');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const focused = await page.evaluate(() => document.activeElement?.className);
  assert(String(focused).includes('ticket__open'), 'foco não restaurado: ' + focused);
});

await test('Título extenso, foto de baixa resolução e alerta de impressão', async () => {
  await page.goto(`${URL0}#/editor`);
  await page.setInputFiles('#pick-files', FX + 'baixa-resolucao.jpg');
  await page.waitForSelector('.cropper');
  await page.waitForTimeout(400);
  assert(await page.getByText(/pode sair borrada/).isVisible(), 'sem alerta de resolução no editor');
  await clickNav(page, 'Continuar');
  await page.fill('#f-title', 'Uma viagem inesquecível pelas montanhas de Minas Gerais com açaí, pão de queijo e muitas risadas');
  await page.waitForTimeout(400);
  assert((await page.locator('#f-title').inputValue()).length === 80, 'limite de 80 caracteres não aplicado');
  await page.fill('#f-date', '2025-12-31'); await page.fill('#f-city', 'Tiradentes');
  await page.waitForTimeout(500);
  assert(await page.getByText(/título é longo demais/).isVisible(), 'sem aviso de título longo');
  await clickNav(page, 'Continuar'); await clickNav(page, 'Revisar'); await clickNav(page, 'Guardar memória');
  await page.waitForSelector('.modal .saved'); await openSaved(page);
  await page.locator('.modal').getByRole('button', { name: 'Imprimir' }).click();
  await page.getByRole('radio', { name: /^Grande/ }).check();
  await page.waitForTimeout(500);
  assert(await page.getByText(/ppp neste tamanho/).first().isVisible(), 'sem alerta de ppp na impressão');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
});

await test('Buscar, filtrar por ano e favoritos', async () => {
  await page.goto(`${URL0}#/ingressos`); await page.waitForSelector('main > section:not([hidden]) .ticket-card');
  assert((await page.locator('main > section:not([hidden]) .ticket-card').count()) === 2, 'esperado 2 ingressos');
  await page.fill('input[type=search]', 'show'); await page.waitForTimeout(200);
  assert((await page.locator('main > section:not([hidden]) .ticket-card').count()) === 1, 'busca falhou');
  await page.fill('input[type=search]', ''); await page.waitForTimeout(200);
  await page.getByRole('button', { name: 'Favoritos', exact: true }).click(); await page.waitForTimeout(200);
  assert((await page.locator('main > section:not([hidden]) .ticket-card').count()) === 1, 'filtro de favoritos falhou');
  await page.getByRole('button', { name: 'Favoritos', exact: true }).click();
  await page.selectOption('select[aria-label="Filtrar por ano"]', '2025'); await page.waitForTimeout(200);
  assert((await page.locator('main > section:not([hidden]) .ticket-card').count()) === 1, 'filtro de ano falhou');
  await page.selectOption('select[aria-label="Filtrar por ano"]', '');
  const order = await page.locator('main > section:not([hidden]) .ticket-card .ticket__open').evaluateAll((b) => b.map((x) => x.getAttribute('aria-label')));
  assert(order[0].includes('2026') && order[1].includes('2025'), 'ordem não é do mais recente ao mais antigo');
});

await test('Duplicar compartilha fotos; excluir preserva fotos usadas por outro ingresso', async () => {
  const photosBefore = await count(page, 'photos');
  await page.locator('main > section:not([hidden]) .ticket__open').first().click(); await page.waitForSelector('.modal .detail');
  await page.locator('.modal').getByRole('button', { name: 'Duplicar' }).click();
  await page.waitForTimeout(800);
  assert((await count(page, 'memories')) === 3, 'duplicação falhou');
  assert((await count(page, 'photos')) === photosBefore, 'duplicação copiou fotos');
  await page.locator('.modal').getByRole('button', { name: 'Excluir' }).click();
  await page.getByRole('dialog', { name: 'Excluir ingresso?' }).getByRole('button', { name: 'Excluir' }).click();
  await page.waitForTimeout(600);
  assert((await count(page, 'memories')) === 2, 'exclusão falhou');
  assert((await count(page, 'photos')) === photosBefore, 'foto compartilhada foi apagada');
});

await test('Editar ingresso existente preservando dados', async () => {
  await page.goto(`${URL0}#/ingressos`); await page.waitForSelector('main > section:not([hidden]) .ticket-card');
  await page.locator('main > section:not([hidden]) .ticket__open').first().click(); await page.waitForSelector('.modal .detail');
  await page.locator('.modal').getByRole('button', { name: 'Editar' }).click();
  await page.waitForSelector('#f-title');
  await page.fill('#f-city', 'Rio de Janeiro');
  await clickNav(page, 'Continuar');
  await page.getByRole('radio', { name: 'Pink Gloss' }).check();
  await clickNav(page, 'Revisar'); await clickNav(page, 'Guardar memória');
  await page.waitForSelector('.modal .detail');
  const m = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('lume'); r.onsuccess = () => { const q = r.result.transaction('memories').objectStore('memories').getAll(); q.onsuccess = () => res(q.result.filter((x) => x.city === 'Rio de Janeiro')); }; }));
  assert(m.length === 1 && m[0].theme === 'pink-gloss' && m[0].description, 'edição não gravada corretamente');
  await page.keyboard.press('Escape');
});

await test('Exportar PNG, JPEG, stories e post com dimensões corretas', async () => {
  const dims = await page.evaluate(async () => {
    const { exportBlob } = await import('./js/export.js');
    const { state } = await import('./js/store.js');
    const m = state.memories[0];
    const out = {};
    for (const [f, back] of [['png', false], ['jpeg', false], ['story', true], ['post', false], ['png', true]]) {
      const b = await exportBlob(m, f, { withBack: back });
      const bmp = await createImageBitmap(b);
      out[`${f}${back ? '+verso' : ''}`] = `${bmp.width}x${bmp.height} ${b.type}`;
    }
    return out;
  });
  assert(dims.png === '2700x900 image/png' && dims.jpeg === '2700x900 image/jpeg' && dims['story+verso'] === '1080x1920 image/png' && dims.post === '1080x1080 image/png' && dims['png+verso'] === '2700x1860 image/png', JSON.stringify(dims));
  const ex = await page.evaluate(async () => {
    const { exportBlob } = await import('./js/export.js'); const { state } = await import('./js/store.js');
    const b = new Uint8Array(await (await exportBlob(state.memories.find((m) => m.title === 'Noite de show') || state.memories[0], 'jpeg')).arrayBuffer());
    const s = String.fromCharCode(...b.slice(0, 4000)); return s.includes('Exif') || s.includes('GPS');
  });
  assert(!ex, 'JPEG exportado contém EXIF');
  return JSON.stringify(dims);
});

await test('Layout de impressão: P, M e G em A4 retrato e paisagem', async () => {
  const r = await page.evaluate(async () => {
    const { computeLayout } = await import('./js/print.js');
    const o = {};
    for (const orientation of ['portrait', 'landscape']) for (const w of [90, 150, 180]) { const l = computeLayout({ orientation, margin: 10, gap: 4, w, count: 23 }); o[`${orientation}-${w}`] = `${l.cols}x${l.rows}=${l.perPage}, ${l.pages}p`; }
    const big = computeLayout({ orientation: 'portrait', margin: 10, gap: 4, w: 200, count: 1 });
    o.err = big.error ? 'erro ok' : 'sem erro';
    const L = computeLayout({ orientation: 'portrait', margin: 10, gap: 4, w: 90, count: 40 });
    o.semCorte = L.slots.every((s) => s.y + s.h <= 297 - 10 + 0.001 && s.x + s.w <= 210 - 10 + 0.001) ? 'ok' : 'cortado';
    return o;
  });
  const exp = { 'portrait-90': '2x8=16, 2p', 'portrait-150': '1x5=5, 5p', 'portrait-180': '1x4=4, 6p', 'landscape-90': '2x5=10, 3p', 'landscape-150': '1x3=3, 8p', 'landscape-180': '1x3=3, 8p', err: 'erro ok', semCorte: 'ok' };
  for (const k in exp) assert(r[k] === exp[k], `${k}: ${r[k]} ≠ ${exp[k]}`);
  return JSON.stringify(r);
});

await test('PDF com dimensões físicas reais (mm) nos três tamanhos e frente e verso', async () => {
  const out = {};
  for (const [w, label] of [[90, 'p'], [150, 'm'], [180, 'g']]) {
    const b64 = await page.evaluate(async ({ w, label }) => {
      const P = await import('./js/print.js'); const { state } = await import('./js/store.js');
      const L = P.computeLayout({ orientation: 'portrait', margin: 10, gap: 4, w, count: 2 });
      const blob = await P.withPrintConfig({ size: label, sides: 'both', copies: 1, flip: 'side', cutLines: true, orientation: 'portrait', margin: 10, gap: 4 }, () => P.buildPDF(state.memories.slice(0, 2), L));
      const u8 = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (const x of u8) s += String.fromCharCode(x); return btoa(s);
    }, { w, label });
    const file = `${OUT}pdf-${label}.pdf`; writeFileSync(file, Buffer.from(b64, 'base64'));
    out[label] = await inspectPDF(file);
  }
  const mm = (pt) => Math.round((pt / 72) * 25.4 * 10) / 10;
  for (const [label, w] of [['p', 90], ['m', 150], ['g', 180]]) {
    const r = out[label];
    assert(Math.abs(mm(r.pageW) - 210) < 0.2 && Math.abs(mm(r.pageH) - 297) < 0.2, `${label}: página não é A4 (${mm(r.pageW)}×${mm(r.pageH)})`);
    assert(r.images.length >= 4, `${label}: imagens ausentes`);
    assert(r.images.every((im) => Math.abs(mm(im.w) - w) < 0.2 && Math.abs(mm(im.h) - w / 3) < 0.2), `${label}: ingresso com tamanho errado ${JSON.stringify(r.images.map((i) => [mm(i.w), mm(i.h)]))}`);
    assert(r.pages >= 2, `${label}: frente e verso deveria ter 2+ páginas`);
  }
  return Object.entries(out).map(([k, v]) => `${k}: ${v.pages} pág., ingresso ${mm(v.images[0].w)}×${mm(v.images[0].h)} mm`).join('; ');
});

await test('Diálogo de impressão: prévia real e window.print com CSS de impressão', async () => {
  await page.goto(`${URL0}#/ingressos`); await page.waitForSelector('main > section:not([hidden]) .ticket-card');
  await page.getByRole('button', { name: 'Selecionar' }).click();
  await page.locator('main > section:not([hidden]) .ticket__select').nth(0).click(); await page.locator('main > section:not([hidden]) .ticket__select').nth(1).click();
  await page.locator('.selection-bar').getByRole('button', { name: 'Imprimir' }).click();
  await page.waitForSelector('.print-preview .sheet');
  await page.getByRole('radio', { name: /^Pequeno/ }).check();
  await page.getByRole('radio', { name: 'Frente e verso' }).check();
  await page.waitForTimeout(1500);
  const sheets = await page.locator('.print-preview .sheet').count();
  assert(sheets === 2, `prévia deveria ter 2 páginas, tem ${sheets}`);
  await page.screenshot({ path: OUT + '05-impressao.png' });
  await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
  await page.locator('.print-config').getByRole('button', { name: 'Imprimir' }).click();
  await page.waitForFunction(() => window.__printed > 0, null, { timeout: 15000 });
  const info = await page.evaluate(() => ({ sheets: document.querySelectorAll('#print-root .sheet').length, w: document.querySelector('#print-root .sheet').style.width, item: document.querySelector('#print-root .sheet__item').style.width, page: document.getElementById('lume-page-style').textContent }));
  assert(info.sheets === 2 && info.w === '210mm' && info.item === '90mm' && info.page.includes('A4 portrait'), JSON.stringify(info));
  await page.emulateMedia({ media: 'print' });
  const vis = await page.evaluate(() => [getComputedStyle(document.querySelector('.tabbar')).display, getComputedStyle(document.getElementById('print-root')).display]);
  assert(vis[0] === 'none' && vis[1] === 'block', 'CSS de impressão não oculta a interface ' + vis);
  await page.pdf({ path: OUT + 'print-emulado.pdf', preferCSSPageSize: true, printBackground: true }).catch(() => {});
  await page.emulateMedia({ media: 'screen' });
  await page.keyboard.press('Escape');
  return JSON.stringify(info);
});

await test('Acervo: álbum, visualização com EXIF (sem GPS) e abrir ingresso pela foto', async () => {
  await page.goto(`${URL0}#/acervo`); await page.waitForSelector('main > section:not([hidden]) .thumb-grid .thumb');
  await page.getByRole('button', { name: 'Novo álbum' }).click();
  await page.fill('#album-name', 'Favoritas de 2026');
  await page.getByRole('button', { name: 'Criar álbum' }).click();
  await page.waitForTimeout(400);
  await page.locator('main > section:not([hidden]) .thumb-grid .thumb').first().click();
  await page.waitForSelector('.viewer');
  const exif = await page.locator('.exif').textContent();
  await page.selectOption('.viewer select', { label: 'Favoritas de 2026' });
  await page.waitForTimeout(400);
  assert((await count(page, 'albums')) === 1, 'álbum não criado');
  await page.screenshot({ path: OUT + '06-acervo-foto.png' });
  const open = page.locator('.viewer').getByRole('button', { name: /Abrir “/ }).first();
  await open.click();
  await page.waitForSelector('.modal .detail');
  assert(!/GPS|latitude|longitude/i.test(exif), 'GPS exposto');
  return exif;
});

await test('Backup ZIP e restauração num perfil limpo', async () => {
  await page.goto(`${URL0}#/perfil`); await page.waitForSelector('#h-perfil');
  await page.getByRole('button', { name: /Fazer backup/ }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Baixar o arquivo' }).click()]);
  const zipPath = OUT + 'backup-teste.zip'; await dl.saveAs(zipPath);
  const clean = await newPage(); await skipTutorial(clean.page);
  await clean.page.goto(`${URL0}#/perfil`);
  // ZIP inválido primeiro: nada deve mudar
  await clean.page.getByRole('button', { name: 'Restaurar backup' }).click();
  await clean.page.setInputFiles('#restore-file', FX + 'corrompido.jpg');
  await clean.page.waitForSelector('.notice--error');
  await clean.page.keyboard.press('Escape');
  await clean.page.getByRole('button', { name: 'Restaurar backup' }).click();
  await clean.page.setInputFiles('#restore-file', zipPath);
  await clean.page.getByRole('button', { name: 'Mesclar com a coleção atual' }).click();
  await clean.page.waitForSelector('.toast', { timeout: 15000 });
  await clean.page.waitForTimeout(600);
  const c = [await count(clean.page, 'memories'), await count(clean.page, 'photos'), await count(clean.page, 'albums')];
  const o = [await count(page, 'memories'), await count(page, 'photos'), await count(page, 'albums')];
  assert(JSON.stringify(c) === JSON.stringify(o), `restaurado ${c} ≠ original ${o}`);
  await clean.page.goto(`${URL0}#/ingressos`); await clean.page.waitForSelector('main > section:not([hidden]) .ticket-card image[href]');
  // restaurar ZIP inválido sobre coleção existente não apaga nada
  await clean.page.goto(`${URL0}#/perfil`);
  await clean.page.getByRole('button', { name: 'Restaurar backup' }).click();
  await clean.page.setInputFiles('#restore-file', FX + 'texto.txt');
  await clean.page.waitForSelector('.notice--error');
  assert((await count(clean.page, 'memories')) === c[0], 'ZIP inválido alterou dados');
  await clean.ctx.close();
  return `ingressos/fotos/álbuns: ${c.join('/')}`;
});

await test('Demonstração separada dos dados reais; rolagem até o último ingresso', async () => {
  const d = await newPage(); await skipTutorial(d.page);
  await d.page.getByRole('button', { name: 'Ver demonstração' }).click();
  await d.page.waitForSelector('.demo-banner', { timeout: 15000 });
  await d.page.waitForTimeout(1500);
  await d.page.screenshot({ path: OUT + '07-inicio-demo.png' });
  await d.page.goto(`${URL0}#/ingressos`); await d.page.waitForSelector('main > section:not([hidden]) .ticket-card');
  await d.page.waitForTimeout(1200);
  await d.page.screenshot({ path: OUT + '08-ingressos-demo.png' });
  await d.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await d.page.waitForTimeout(300);
  const ov = await d.page.evaluate(() => { const last = [...document.querySelectorAll('main > section:not([hidden]) .ticket-card')].pop().getBoundingClientRect(); const bar = document.querySelector('.tabbar').getBoundingClientRect(); return [last.bottom, bar.top]; });
  assert(ov[0] <= ov[1], `barra cobre o último ingresso (${ov})`);
  await d.page.goto(`${URL0}#/perfil`);
  assert(await d.page.getByText('Os números não incluem a demonstração.').isVisible(), 'estatística mistura demo');
  const stat = await d.page.locator('.stat b').first().textContent();
  assert(stat === '0', 'demo contada como ingresso real');
  await d.page.goto(`${URL0}#/acervo`); await d.page.waitForTimeout(800);
  await d.page.screenshot({ path: OUT + '09-acervo-demo.png' });
  await d.page.goto(`${URL0}#/perfil`); await d.page.waitForTimeout(500);
  await d.page.screenshot({ path: OUT + '10-perfil.png', fullPage: true });
  await d.ctx.close();
});

await test('Responsividade: sem rolagem horizontal de 320 a 1440 px', async () => {
  const notes = [];
  for (const vp of [{ width: 320, height: 640 }, { width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
    const r = await newPage(vp); await skipTutorial(r.page);
    await r.page.getByRole('button', { name: 'Ver demonstração' }).click(); await r.page.waitForSelector('.demo-banner', { timeout: 15000 });
    for (const route of ['inicio', 'ingressos', 'acervo', 'perfil']) {
      await r.page.goto(`${URL0}#/${route}`); await r.page.waitForTimeout(400);
      const over = await r.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert(over <= 0, `${vp.width}px /${route}: ${over}px de rolagem horizontal`);
    }
    await r.page.goto(`${URL0}#/ingressos`); await r.page.waitForTimeout(900);
    await r.page.screenshot({ path: `${OUT}11-ingressos-${vp.width}.png` });
    notes.push(vp.width);
    await r.ctx.close();
  }
  return notes.join(', ') + ' px';
});

await test('Acessibilidade básica: botões com nome, imagens com alt, foco visível', async () => {
  await page.goto(`${URL0}#/ingressos`); await page.waitForSelector('main > section:not([hidden]) .ticket-card');
  const bad = await page.evaluate(() => [...document.querySelectorAll('button, a[href]')].filter((b) => b.offsetParent && !(b.getAttribute('aria-label') || b.textContent.trim() || b.querySelector('img[alt]:not([alt=""])'))).map((b) => b.outerHTML.slice(0, 80)));
  assert(!bad.length, 'sem nome acessível: ' + bad.join(' | '));
  const imgs = await page.evaluate(() => [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length);
  assert(imgs === 0, `${imgs} imagens sem alt`);
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  assert(outline !== 'none', 'foco sem contorno visível');
});

await test('Offline: app abre sem rede depois do primeiro carregamento (Service Worker)', async () => {
  const o = await newPage(); await skipTutorial(o.page);
  await o.page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await o.page.reload({ waitUntil: 'networkidle' });
  const ctl = await o.page.evaluate(() => !!navigator.serviceWorker.controller);
  assert(ctl, 'SW não controla a página');
  const cached = await o.page.evaluate(async () => (await caches.keys()).join(','));
  await o.ctx.setOffline(true);
  await o.page.reload({ waitUntil: 'load' });
  await o.page.waitForSelector('#view-inicio:not([hidden])', { timeout: 10000 });
  assert(await o.page.getByRole('button', { name: 'Criar ingresso' }).first().isVisible(), 'interface não carregou offline');
  await o.ctx.setOffline(false); await o.ctx.close();
  return `cache: ${cached}`;
});

await test('Manifesto PWA com escopo relativo e ícones', async () => {
  const man = JSON.parse(readFileSync(ROOT + 'manifest.webmanifest', 'utf8'));
  assert(man.scope === './' && man.start_url.startsWith('./') && man.display === 'standalone', 'manifesto inválido');
  for (const i of man.icons) { const r = await page.request.get(URL0 + i.src); assert(r.ok(), 'ícone ausente ' + i.src); }
  assert(man.icons.some((i) => i.purpose === 'maskable'), 'sem ícone adaptável');
});

await test('Aviso de onde ficam os dados no primeiro ingresso; lembrete de backup some após o backup', async () => {
  const b = await newPage(); await skipTutorial(b.page);
  globalThis.__page = b.page;
  await createMemory(b.page, { file: 'grande.png', title: 'Primeira', date: '2026-01-01', open: false });
  assert(await b.page.locator('.first-save-tip').isVisible(), 'aviso do primeiro ingresso ausente');
  await b.page.keyboard.press('Escape');
  await createMemory(b.page, { file: 'grande.png', title: 'Segunda', date: '2026-01-02', open: false });
  assert((await b.page.locator('.first-save-tip').count()) === 0, 'aviso repetido no segundo ingresso');
  await b.page.keyboard.press('Escape');
  await b.page.goto(`${URL0}#/inicio`); await b.page.waitForTimeout(400);
  assert((await b.page.locator('.backup-reminder').count()) === 0, 'lembrete com só 2 ingressos');
  await createMemory(b.page, { file: 'grande.png', title: 'Terceira', date: '2026-01-03' });
  await b.page.keyboard.press('Escape');
  await b.page.goto(`${URL0}#/inicio`); await b.page.waitForSelector('.backup-reminder');
  await b.page.screenshot({ path: OUT + '12-lembrete-backup.png' });
  await b.page.locator('.backup-reminder').getByRole('button', { name: 'Fazer backup do Lume' }).click();
  const [dl] = await Promise.all([b.page.waitForEvent('download'), b.page.getByRole('button', { name: 'Baixar o arquivo' }).click()]);
  assert(/lume-backup-\d{4}-\d{2}-\d{2}\.zip/.test(dl.suggestedFilename()), 'nome do arquivo: ' + dl.suggestedFilename());
  await b.page.waitForTimeout(500);
  assert((await b.page.locator('.backup-reminder').count()) === 0, 'lembrete continuou após o backup');
  await b.page.goto(`${URL0}#/perfil`);
  assert(await b.page.getByText(/Último backup: hoje/).isVisible(), 'data do último backup não aparece no Perfil');
  globalThis.__page = page;
  await b.ctx.close();
});

await test('Segurança: conteúdo do usuário tratado como texto (sem XSS)', async () => {
  await createMemory(page, { file: 'grande.png', title: '<img src=x onerror="window.__xss=1">', city: '<script>window.__xss=2</script>', desc: '"><svg onload="window.__xss=3">', date: '2024-01-01' });
  await page.waitForTimeout(800);
  assert(!(await page.evaluate(() => window.__xss)), 'XSS executado');
  await page.keyboard.press('Escape');
});

assert(true);
writeFileSync(`${OUT}results${process.env.PART ? '-' + process.env.PART : ''}.json`, JSON.stringify({ when: new Date().toISOString(), browser: browser.version(), results, consoleErrors: [...new Set(consoleErrors)] }, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} testes passaram. Erros de console: ${new Set(consoleErrors).size}`);
if (consoleErrors.length) console.log([...new Set(consoleErrors)].slice(0, 10).join('\n'));
await ctx.close(); await browser.close(); server.close();
process.exit(failed ? 1 : 0);

// ---------- Inspeção de PDF (pdf.js) ----------
async function inspectPDF(file) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), isEvalSupported: false }).promise;
  const p1 = await doc.getPage(1);
  const [, , pageW, pageH] = p1.view;
  const ops = await p1.getOperatorList();
  const images = [];
  let stack = [[1, 0, 0, 1, 0, 0]];
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  ops.fnArray.forEach((fn, i) => {
    if (fn === pdfjs.OPS.save) stack.push([...stack[stack.length - 1]]);
    else if (fn === pdfjs.OPS.restore) stack.pop();
    else if (fn === pdfjs.OPS.transform) stack[stack.length - 1] = mul(stack[stack.length - 1], ops.argsArray[i]);
    else if (fn === pdfjs.OPS.paintImageXObject) { const m = stack[stack.length - 1]; images.push({ w: Math.abs(m[0]), h: Math.abs(m[3]) }); }
  });
  // conta imagens também na página 2 (verso)
  const p2 = doc.numPages > 1 ? await doc.getPage(2) : null;
  if (p2) { const o2 = await p2.getOperatorList(); stack = [[1, 0, 0, 1, 0, 0]]; o2.fnArray.forEach((fn, i) => { if (fn === pdfjs.OPS.save) stack.push([...stack[stack.length - 1]]); else if (fn === pdfjs.OPS.restore) stack.pop(); else if (fn === pdfjs.OPS.transform) stack[stack.length - 1] = mul(stack[stack.length - 1], o2.argsArray[i]); else if (fn === pdfjs.OPS.paintImageXObject) { const m = stack[stack.length - 1]; images.push({ w: Math.abs(m[0]), h: Math.abs(m[3]) }); } }); }
  return { pages: doc.numPages, pageW, pageH, images };
}
