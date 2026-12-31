// lume. — testes da v0.4: salvamento, rascunhos, falhas simuladas, galeria, álbum, backup e atualização.
// Tudo roda no Chromium. iPhone e Android aqui são EMULAÇÃO (tamanho de tela e identificação do navegador), não aparelhos.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync, rmSync, copyFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync, strFromU8 } from '../vendor/fflate.js';
import { startServer } from '../tools/serve.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), OUT = `${ROOT}tests/output/`, SHOW = `${ROOT}assets/demo/show.jpg`;
mkdirSync(OUT, { recursive: true });
const TMP = mkdtempSync(join(tmpdir(), 'lume-'));
const PART = process.env.PART || 'album', PORT = Number(process.env.PORT) || 8127, URL0 = `http://localhost:${PORT}/lume/`;
const server = await startServer(PORT);
const launch = { ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--no-sandbox'] };
const browser = await chromium.launch(launch);
const results = [], errors = [];
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY, 'i') : null;
const assert = (c, msg) => { if (!c) throw new Error(msg); };
async function test(name, fn) {
  if (ONLY && !ONLY.test(name)) return;
  const opened = [];
  try { const note = await fn(async (...a) => { const x = await open(...a); opened.push(x); return x; }); results.push({ name, ok: true, note }); console.log(`✔ ${name}${note ? ' — ' + note : ''}`); }
  catch (e) {
    const error = String(e.message || e).split('\n')[0]; results.push({ name, ok: false, error }); console.log(`✘ ${name}\n   ${error}`);
    await opened.at(-1)?.page.screenshot({ path: `${OUT}falha-${PART}-${results.length}.png` }).catch(() => {});
  }
  for (const x of opened) await x.ctx.close().catch(() => {});
}
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };
const watch = (page) => { page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); };
const quiet = (page) => page.evaluate(async () => { const S = await import('./js/store.js'); await S.saveSettings({ onboarded: true, tutorialSeen: true, storageTipShown: true, animations: false }); });
async function open(opts = {}, init) {
  const ctx = await browser.newContext({ ...PHONE, acceptDownloads: true, locale: 'pt-BR', ...opts });
  const page = await ctx.newPage(); watch(page);
  if (init) await page.addInitScript(init);
  await page.goto(URL0, { waitUntil: 'networkidle' }); await quiet(page); await page.reload({ waitUntil: 'networkidle' });
  return { ctx, page };
}
const nav = (page, name) => page.locator('.editor__nav').getByRole('button', { name }).click();
const draftSaved = (page) => page.waitForFunction(() => document.querySelector('.draft-status')?.textContent === 'Rascunho guardado');
/** Leva uma memória nova até a Revisão, sem guardar. */
async function fill(page, { title = 'Noite de show', file = SHOW, date = '2026-12-30', city = 'São Paulo', route = '#/editor?nova=1' } = {}) {
  await page.goto(URL0 + route); await page.waitForSelector('#pick-files', { state: 'attached' });
  await page.setInputFiles('#pick-files', file); await page.waitForSelector('.cropper');
  await nav(page, 'Continuar'); await page.fill('#f-title', title); await page.fill('#f-date', date); await page.fill('#f-city', city);
  await nav(page, 'Continuar'); await nav(page, 'Revisar');
}
const keep = async (page) => { await nav(page, 'Guardar memória'); await page.waitForSelector('.modal .saved'); };
const all = (page, store) => page.evaluate(async (s) => (await (await import('./js/database.js')).getAll(s)).map((x) => ({ ...x, blob: undefined, display: undefined, thumb: undefined, blobSize: x.blob?.size })), store);
const drafts = (page) => page.evaluate(async () => (await (await import('./js/database.js')).listDrafts()).length);
/** Memórias fictícias gravadas direto pelo app. */
const seed = (page, list) => page.evaluate(async (list) => {
  const { newMemory, saveMemory } = await import('./js/database.js'), { importPhoto } = await import('./js/photos.js'), S = await import('./js/store.js');
  const ids = [];
  for (const { file = 'show.jpg', ...m } of list) {
    const p = await importPhoto(new File([await (await fetch(`./assets/demo/${file}`)).blob()], file, { type: 'image/jpeg' }));
    ids.push((await saveMemory({ ...newMemory(), title: 'Noite de show', date: '2026-12-30', city: 'São Paulo', photoIds: [p.id], coverPhotoId: p.id, ...m }, [p])).id);
  }
  await S.loadAll(); return ids;
}, list);
/** Web Share simulado: registra os arquivos e responde como o teste pedir. */
const fakeShare = (mode) => `window.__shared = []; window.__mode = ${JSON.stringify(mode)};
  navigator.canShare = (d) => !!d.files?.length;
  navigator.share = async (d) => { window.__shared.push(d.files.map((f) => ({ name: f.name, type: f.type, size: f.size }))); if (window.__mode !== 'ok') { const m = window.__mode; if (m === 'NotAllowedError') window.__mode = 'ok'; throw new DOMException('teste', m); } };`;
const noShare = 'delete Navigator.prototype.share; delete Navigator.prototype.canShare;';
const dims = (buf) => { // JPEG (SOF) ou PNG (IHDR)
  if (buf[0] === 0x89) return `${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}`;
  for (let i = 2; i < buf.length;) { const m = buf[i + 1]; if (m >= 0xC0 && m <= 0xC3) return `${buf.readUInt16BE(i + 7)}x${buf.readUInt16BE(i + 5)}`; i += 2 + buf.readUInt16BE(i + 2); }
  return '?';
};
const grab = async (page, click) => { const [d] = await Promise.all([page.waitForEvent('download'), click()]); return { name: d.suggestedFilename(), buf: readFileSync(await d.path()) }; };

const GROUPS = {
  salvar: async () => {
    await test('Causa do erro: o arquivo da foto some ou muda antes de guardar, e a memória é salva mesmo assim', async () => {
      // Perfil em disco: é nele que o Chrome recusava com “Failed to write blobs”.
      for (const how of ['some', 'muda']) {
        const ctx = await chromium.launchPersistentContext(join(TMP, `perfil-${how}`), { ...launch, ...PHONE });
        try {
          const page = ctx.pages()[0] || await ctx.newPage(); watch(page);
          await page.goto(URL0, { waitUntil: 'networkidle' }); await quiet(page); await page.reload();
          const f = join(TMP, `foto-${how}.jpg`); copyFileSync(SHOW, f);
          await fill(page, { file: f });
          if (how === 'some') rmSync(f); else writeFileSync(f, 'outro conteúdo');
          await keep(page);
          const size = await page.evaluate(async () => (await (await import('./js/database.js')).getAll('photos'))[0].blob.arrayBuffer().then((b) => b.byteLength));
          assert(size === readFileSync(SHOW).length, `foto gravada com ${size} bytes`);
        } finally { await ctx.close(); }
      }
    });
    await test('Conexão com o banco encerrada pelo sistema: reabre sozinho e guarda', async (open) => {
      const { page } = await open({}, () => { const o = IDBFactory.prototype.open; IDBFactory.prototype.open = function (...a) { const r = o.apply(this, a); r.addEventListener('success', () => { window.__db = r.result; }); return r; }; });
      await fill(page); await page.evaluate(() => window.__db.close()); await keep(page);
      assert((await all(page, 'memories')).length === 1, 'não gravou');
    });
    await test('Guardar, atualizar a página, fechar e reabrir o navegador (perfil em disco)', async () => {
      const dir = join(TMP, 'perfil-reabrir');
      let ctx = await chromium.launchPersistentContext(dir, { ...launch, ...PHONE }), page = ctx.pages()[0]; watch(page);
      await page.goto(URL0, { waitUntil: 'networkidle' }); await quiet(page); await page.reload();
      await fill(page); await keep(page);
      await page.goto(`${URL0}#/ingressos`); await page.reload(); await page.waitForSelector('#view-ingressos .ticket-card image[href]');
      await fill(page, { title: 'Pela metade' }); await draftSaved(page);
      await ctx.close();
      ctx = await chromium.launchPersistentContext(dir, { ...launch, ...PHONE }); page = ctx.pages()[0]; watch(page);
      try {
        await page.goto(`${URL0}#/ingressos`); await page.waitForSelector('#view-ingressos .ticket-card image[href]');
        await page.goto(`${URL0}#/inicio`); await page.getByRole('button', { name: 'Continuar “Pela metade”' }).click();
        await page.getByText('Sua memória estava guardada.').waitFor(); await page.waitForSelector('#view-editor image[href]');
      } finally { await ctx.close(); }
    });
    await test('Seis memórias seguidas, com toque duplo em Guardar: nenhuma duplicada', async (open) => {
      const { page } = await open();
      for (let i = 1; i <= 6; i++) {
        await fill(page, { title: `Memória ${i}`, date: `2026-0${i}-10` });
        await page.locator('.editor__nav .btn--primary').evaluate((b) => { b.click(); b.click(); b.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
        await page.waitForSelector('.modal .saved');
      }
      const m = await all(page, 'memories');
      assert(m.length === 6 && new Set(m.map((x) => x.number)).size === 6 && (await all(page, 'photos')).length === 6, `${m.length} memórias`);
      assert(await drafts(page) === 0, 'sobrou rascunho');
    });
    await test('Armazenamento indisponível desde o início: dá para criar e baixar a imagem, com aviso', async (open) => {
      const { page } = await open();
      await page.addInitScript(() => { IDBFactory.prototype.open = () => { throw new DOMException('bloqueado', 'SecurityError'); }; });
      await page.reload(); await page.getByText('O navegador não deixou abrir suas memórias agora').waitFor();
      const skip = page.getByRole('button', { name: 'Pular' }); if (await skip.waitFor({ timeout: 1500 }).then(() => true, () => false)) await skip.click();
      await fill(page); await nav(page, 'Guardar memória'); await page.getByText('Nada foi perdido.').waitFor();
      const f = await grab(page, () => page.getByRole('button', { name: 'Salvar imagem no dispositivo' }).click());
      assert(dims(f.buf) === '2700x900', dims(f.buf));
    });
  },
  rascunho: async () => {
    await test('Rascunho: recarregar no meio da edição traz fotos, textos, cores e enfeites', async (open) => {
      const { page } = await open();
      await page.goto(`${URL0}#/editor`); await page.setInputFiles('#pick-files', SHOW); await page.waitForSelector('.cropper');
      await nav(page, 'Continuar'); await page.fill('#f-title', 'Interrompida'); await page.fill('#f-date', '2026-12-30'); await page.fill('#f-desc', 'História longa');
      await nav(page, 'Continuar'); await page.getByRole('radio', { name: 'Chiclete' }).check(); await page.getByRole('tab', { name: 'Enfeites' }).click(); await page.getByRole('button', { name: /^Adicionar / }).first().click();
      await draftSaved(page); await page.reload();
      await page.getByText('Sua memória estava guardada.').waitFor();
      assert((await page.locator('.steps [aria-current]').textContent()).includes('Estilo'), 'não voltou à etapa');
      await nav(page, 'Revisar'); await keep(page);
      const [m] = await all(page, 'memories');
      assert(m.title === 'Interrompida' && m.description === 'História longa' && m.theme === 'chiclete' && m.decor.length === 1, JSON.stringify(m));
      assert(await drafts(page) === 0, 'rascunho não foi limpo após guardar');
    });
    await test('Rascunho de edição volta sem alterar o ingresso; outra memória não o apaga; descartar limpa', async (open) => {
      const { page } = await open(); const [id] = await seed(page, [{}]);
      await page.goto(`${URL0}#/editor/${id}`); await page.fill('#f-title', 'Mudou'); await draftSaved(page);
      await page.goto(`${URL0}#/editor?nova=1`); await page.setInputFiles('#pick-files', SHOW); await page.waitForSelector('.cropper'); await draftSaved(page);
      assert(await drafts(page) === 2, 'deveria haver dois rascunhos');
      assert((await all(page, 'memories'))[0].title === 'Noite de show', 'alterou o ingresso guardado');
      await page.goto(`${URL0}#/editor/${id}`); assert(await page.inputValue('#f-title') === 'Mudou', 'edição perdida');
      await page.reload(); await page.waitForSelector('#f-title'); assert(await page.inputValue('#f-title') === 'Mudou', 'edição perdida ao recarregar');
      await page.goto(`${URL0}#/inicio`); await page.getByRole('button', { name: /^Descartar o rascunho/ }).first().click();
      await page.getByRole('dialog').getByRole('button', { name: 'Descartar', exact: true }).click(); await page.waitForTimeout(300);
      assert(await drafts(page) === 1, 'descartar não limpou só um');
    });
    await test('Falta de espaço simulada: nada se perde, imagem sai e a nova tentativa grava uma vez', async (open) => {
      const { page } = await open(); await fill(page); await draftSaved(page);
      await page.evaluate(() => { window.__put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { throw new DOMException('cheio', 'QuotaExceededError'); }; });
      await nav(page, 'Guardar memória'); await page.getByText('Nada foi perdido.').waitFor();
      assert(await page.locator('.save-problem').getByText(/sem espaço/).isVisible(), 'sem explicação');
      const f = await grab(page, () => page.getByRole('button', { name: 'Salvar imagem no dispositivo' }).click());
      assert(f.name === 'lume-noite-de-show-2026-12-30.jpg' && dims(f.buf) === '2700x900', `${f.name} ${dims(f.buf)}`);
      await page.getByRole('button', { name: 'Recuperar rascunho' }).click(); await page.waitForSelector('.cropper');
      await nav(page, 'Continuar'); assert(await page.inputValue('#f-title') === 'Noite de show', 'texto perdido');
      await nav(page, 'Continuar'); await nav(page, 'Revisar'); await nav(page, 'Guardar memória'); await page.getByText('Nada foi perdido.').waitFor();
      await page.evaluate(() => { IDBObjectStore.prototype.put = window.__put; });
      await page.locator('.save-problem').getByRole('button', { name: 'Tentar novamente' }).click(); await page.waitForSelector('.modal .saved');
      assert((await all(page, 'memories')).length === 1 && await drafts(page) === 0, 'gravação duplicada ou rascunho esquecido');
    });
    await test('Limite real de armazenamento: o próprio Chromium recusa por falta de espaço', async () => {
      const ctx = await chromium.launchPersistentContext(join(TMP, 'perfil-cota'), { ...launch, ...PHONE }), page = ctx.pages()[0]; watch(page);
      try {
        // O limite precisa valer antes do primeiro acesso ao banco: o app (~3 MB) e o rascunho (5 MB) já o ultrapassam, e a gravação seguinte é recusada.
        const cdp = await ctx.newCDPSession(page), origin = new URL(URL0).origin;
        await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 7.9e6 });
        await page.goto(URL0, { waitUntil: 'networkidle' }); await quiet(page); await page.reload();
        const heavy = join(TMP, 'pesada.jpg'); writeFileSync(heavy, Buffer.concat([readFileSync(SHOW), Buffer.alloc(5e6, 7)])); // JPEG válido de 5 MB
        await fill(page, { file: heavy }); await draftSaved(page);
        await nav(page, 'Guardar memória'); await page.getByText('Nada foi perdido.').waitFor();
        assert(/sem espaço/.test(await page.locator('.save-problem .field__hint').textContent()), 'motivo errado');
        assert((await all(page, 'memories')).length === 0, 'gravou pela metade');
        const f = await grab(page, () => page.getByRole('button', { name: 'Salvar imagem no dispositivo' }).click()); assert(dims(f.buf) === '2700x900', 'imagem errada');
        await page.reload(); await page.getByText('Sua memória estava guardada.').waitFor(); await page.waitForSelector('#view-editor image[href]');
      } finally { await ctx.close(); }
    });
    await test('Navegador que recusa Blobs: guarda os bytes e a foto volta igual', async (open) => {
      const { page } = await open(); await fill(page); await draftSaved(page);
      await page.evaluate(() => { const o = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (v, ...r) { const p = v?.value?.blob ? v.value : v; if (p?.blob instanceof Blob) throw new DOMException('Error preparing Blob/File data', 'UnknownError'); return o.call(this, v, ...r); }; });
      await keep(page); await page.reload();
      const ok = await page.evaluate(async () => { const p = (await (await import('./js/database.js')).getAll('photos'))[0]; return p.blob instanceof Blob && p.blob.size === p.size && !!(await createImageBitmap(p.blob)); });
      assert(ok, 'foto ilegível');
    });
    await test('Gravação que não se confirma na releitura não vira “guardada”', async (open) => {
      const { page } = await open(); await fill(page); await draftSaved(page);
      await page.evaluate(() => { const o = IDBObjectStore.prototype.get; window.__get = o; IDBObjectStore.prototype.get = function (k) { return o.call(this, this.name === 'memories' && this.transaction.mode === 'readonly' ? 'nada' : k); }; });
      await nav(page, 'Guardar memória'); await page.getByText('Nada foi perdido.').waitFor();
      await page.evaluate(() => { IDBObjectStore.prototype.get = window.__get; });
      await page.locator('.save-problem').getByRole('button', { name: 'Tentar novamente' }).click(); await page.waitForSelector('.modal .saved');
      assert((await all(page, 'memories')).length === 1, 'duplicou');
    });
  },
  fotos: async () => {
    await test('Fotografias grandes: 9000 × 6000 é otimizada; 4000 × 3000 e fotos antigas ficam intactas', async (open) => {
      const { page } = await open();
      const r = await page.evaluate(async () => {
        const { importPhoto } = await import('./js/photos.js'), out = {};
        const make = async (w, h, type) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), k = g.createLinearGradient(0, 0, w, h); k.addColorStop(0, '#f0f'); k.addColorStop(1, '#0ff'); g.fillStyle = k; g.fillRect(0, 0, w, h); return new File([await new Promise((x) => c.toBlob(x, type, 0.95))], `g.${type.split('/')[1]}`, { type }); };
        for (const [w, h, t] of [[9000, 6000, 'image/jpeg'], [4000, 3000, 'image/jpeg'], [5000, 5000, 'image/webp'], [3000, 9000, 'image/png']]) { const f = await make(w, h, t), p = await importPhoto(f); out[`${w}x${h} ${t.slice(6)}`] = `${p.width}x${p.height}${p.size === f.size ? ' original' : ' otimizada'}`; if (p.thumb.size > 200000) throw new Error('miniatura grande'); }
        return out;
      });
      assert(r['9000x6000 jpeg'] === '4096x2731 otimizada' && r['4000x3000 jpeg'] === '4000x3000 original' && r['3000x9000 png'] === '1365x4096 otimizada', JSON.stringify(r));
      return JSON.stringify(r);
    });
    await test('HEIC sem suporte no navegador é recusado com orientação', async (open) => {
      const { page } = await open();
      const m = await page.evaluate(async () => { const { importPhoto } = await import('./js/photos.js'); return importPhoto(new File([new Uint8Array(500)], 'IMG_1.HEIC', { type: 'image/heic' })).then(() => '', (e) => e.message); });
      assert(/não abre fotos HEIC/.test(m), m);
    });
    await test('Imagem exportada corresponde ao ingresso na tela (com textura, cores e enfeites)', async (open) => {
      const { page } = await open({ viewport: { width: 1000, height: 900 }, deviceScaleFactor: 1 });
      await seed(page, [{ theme: 'chiclete', style: { font: 'poppins', filter: 'none', border: 'bold', barcode: true, qr: true, chrome: true, texture: { kind: 'gingham', intensity: 50, area: 'both' } }, decor: [{ id: 'd1', kind: 'bow', x: 440, y: 40, size: 70, rot: 10, flip: false, z: 0 }] }]);
      await page.goto(`${URL0}#/ingressos`); await page.locator('#view-ingressos .ticket__open').first().click(); await page.waitForSelector('.modal image[href]'); await page.waitForTimeout(400);
      await page.addStyleTag({ content: '.ticket-svg{filter:none!important}' });
      const shot = await page.locator('.modal .flip').screenshot();
      const f = await grab(page, () => page.locator('.modal').getByRole('button', { name: 'Salvar na galeria' }).click());
      writeFileSync(`${OUT}exportado.jpg`, f.buf); writeFileSync(`${OUT}na-tela.png`, shot);
      const diff = await page.evaluate(async ([a, b]) => {
        const px = async (s, t) => { const i = await createImageBitmap(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], { type: t })), c = document.createElement('canvas'); c.width = 450; c.height = 150; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 450, 150); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, 450, 150); return g.getImageData(0, 0, 450, 150).data; };
        const p = await px(a, 'image/png'), q = await px(b, 'image/jpeg'); let s = 0; for (let i = 0; i < p.length; i += 4) s += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]); return s / (p.length * 0.75);
      }, [shot.toString('base64'), f.buf.toString('base64')]);
      assert(diff < 6, `diferença média ${diff.toFixed(2)}`);
      return `diferença média ${diff.toFixed(2)} em 255`;
    });
    await test('Foto com original ilegível ainda exporta e entra no backup', async (open) => {
      const { page } = await open(); await seed(page, [{}]);
      const r = await page.evaluate(async () => {
        const { state } = await import('./js/store.js'), { exportBlob } = await import('./js/export.js'), { buildBackup } = await import('./js/backup.js');
        await new Promise((r) => setTimeout(r, 600)); // o app relê o banco logo depois de gravar e trocaria a foto alterada aqui
        const p = [...state.photos.values()][0]; p.blob = new Blob(['x'], { type: 'image/jpeg' }); p.blob.arrayBuffer = () => Promise.reject(new Error('NotReadableError'));
        return [(await exportBlob(state.memories[0], 'jpeg')).size, (await buildBackup()).missing.length];
      });
      assert(r[0] > 50000 && r[1] === 1, JSON.stringify(r));
    });
  },
  galeria: async () => {
    const detail = async (page) => { await page.goto(`${URL0}#/ingressos`); await page.locator('#view-ingressos .ticket__open').first().click(); await page.waitForSelector('.modal .detail'); };
    const gallery = (page) => page.locator('.modal').getByRole('button', { name: 'Salvar na galeria' });
    await test('Android (emulado): download direto, com orientação', async (open) => {
      const { page } = await open(devices['Pixel 7'], noShare); await seed(page, [{}]); await detail(page);
      const f = await grab(page, () => gallery(page).click());
      assert(f.name === 'lume-noite-de-show-2026-12-30.jpg' && dims(f.buf) === '2700x900', f.name);
      const t = await page.locator('.toast').last().textContent(); assert(/Download iniciado/.test(t) && /Downloads/.test(t), t);
    });
    await test('iPhone (emulado, compartilhamento simulado): abre o menu com o JPEG; cancelar não perde nada', async (open) => {
      const { page } = await open({ ...devices['iPhone 13'], defaultBrowserType: undefined }, fakeShare('ok')); await seed(page, [{}]); await detail(page);
      await gallery(page).click(); await page.getByText(/Se você escolheu “Salvar Imagem”/).waitFor();
      const [s] = await page.evaluate(() => window.__shared); assert(s[0].type === 'image/jpeg' && s[0].name.endsWith('.jpg'), JSON.stringify(s));
      await page.evaluate(() => { window.__mode = 'AbortError'; }); await gallery(page).click(); await page.getByText(/fechou o menu antes de salvar/).waitFor();
      await page.locator('.modal').getByRole('button', { name: 'Compartilhar' }).click(); await page.getByText(/Compartilhamento cancelado/).waitFor();
      assert((await all(page, 'memories')).length === 1, 'memória sumiu');
      await page.evaluate(() => { window.__mode = 'NotAllowedError'; }); await gallery(page).click(); // o navegador exige outro toque
      const sheet = page.getByRole('dialog', { name: 'Sua imagem está pronta' }); await sheet.waitFor(); await sheet.getByRole('button', { name: 'Salvar na galeria' }).click();
      await sheet.waitFor({ state: 'detached' });
    });
    await test('iPhone (emulado) sem compartilhamento: imagem para tocar e segurar', async (open) => {
      const { page } = await open({ ...devices['iPhone 13'], defaultBrowserType: undefined }, noShare); await seed(page, [{}]); await detail(page);
      await gallery(page).click(); await page.getByText('Toque e segure na imagem').waitFor();
      assert(await page.locator('.ready-image').evaluate((i) => i.decode().then(() => i.naturalWidth)) === 2700, 'imagem errada');
    });
    await test('Mais formatos: JPEG padrão, PNG, Stories, Quadrado, frente e verso', async (open) => {
      const { page } = await open({ viewport: { width: 1280, height: 900 } }, noShare); await seed(page, [{}]); await detail(page);
      await page.getByRole('button', { name: 'Mais formatos' }).click(); const dlg = page.getByRole('dialog', { name: 'Mais formatos' });
      assert(await dlg.getByRole('radio', { name: /^JPEG/ }).isChecked() && await dlg.getByRole('radio', { name: 'Somente frente' }).isChecked(), 'padrão errado');
      const got = [];
      for (const [fmt, side] of [['JPEG', 0], ['PNG', 0], ['Stories', 0], ['Quadrado', 0], ['Quadrado', 1], ['Stories', 1], ['PNG', 1], ['JPEG', 1]]) {
        await dlg.getByRole('radio', { name: side ? 'Frente e verso' : 'Somente frente' }).check(); await dlg.getByRole('radio', { name: new RegExp(`^${fmt}`) }).check();
        await dlg.getByRole('button', { name: 'Baixar', disabled: false }).waitFor(); await page.waitForFunction(() => /·/.test(document.querySelector('.share-preview + .field__hint').textContent));
        const f = await grab(page, () => dlg.getByRole('button', { name: 'Baixar' }).click()); got.push(`${f.name} ${dims(f.buf)}`);
      }
      const want = ['.jpg 2700x900', '.png 2700x900', '-stories.png 1080x1920', '-quadrado.png 1080x1080', '-quadrado-frente-e-verso.png 1080x1080', '-stories-frente-e-verso.png 1080x1920', '-frente-e-verso.png 2700x1860', '-frente-e-verso.jpg 2700x1860'];
      want.forEach((w, i) => assert(got[i] === `lume-noite-de-show-2026-12-30${w}`, `${got[i]} ≠ ${w}`));
    });
    await test('Janela depois de guardar: as quatro opções funcionam', async (open) => {
      const { page } = await open({}, noShare); await fill(page); await keep(page); const m = page.locator('.modal .saved');
      await page.getByRole('dialog', { name: /Sua memória foi guardada!/ }).waitFor();
      assert(dims((await grab(page, () => m.getByRole('button', { name: 'Salvar na galeria' }).click())).buf) === '2700x900', 'imagem errada');
      await m.getByRole('button', { name: 'Compartilhar' }).waitFor();
      await m.getByRole('button', { name: 'Criar outra memória' }).click(); await page.waitForSelector('.dropzone'); assert(!(await page.locator('.photo-strip__item').count()), 'não começou vazia');
      await fill(page, { title: 'Outra' }); await keep(page); await m.getByRole('button', { name: 'Ver meu álbum' }).click(); await page.getByText('2 memórias guardadas ♡').waitFor();
    });
  },
  album: async () => {
    const LIST = [{ title: 'Show da banda', date: '2026-12-30', category: 'cat-0' }, { title: 'Praia', date: '2026-12-02', city: 'Ubatuba', category: 'cat-2', file: 'por-do-sol.jpg' }, { title: 'Piquenique', date: '2025-07-17', location: 'Jardim Botânico', category: 'cat-3', favorite: true, file: 'margaridas.jpg' }];
    await test('Meu álbum: contagem, meses, busca por título e local, categoria, favoritos, ordem, grade e lista', async (open) => {
      const { page } = await open(); await seed(page, LIST); await page.goto(`${URL0}#/album`); const v = page.locator('#view-ingressos');
      await v.getByText('3 memórias guardadas ♡').waitFor(); const names = () => v.locator('.ticket-caption b').allTextContents(), n = async (k, m) => { await page.waitForTimeout(80); const x = await names(); assert(x.length === k, `${m}: ${x}`); };
      assert((await v.locator('.album-page__title').allTextContents()).join('|') === 'Dezembro de 20262 memórias|Julho de 20251 memória', 'agrupamento');
      const q = v.getByRole('searchbox'); await q.fill('PRAIA'); await n(1, 'título'); await q.fill('botanico'); await n(1, 'local'); await q.fill('ubatuba'); await n(1, 'cidade'); await q.fill('zzz'); await v.getByRole('button', { name: 'Mostrar todas' }).click(); await n(3, 'limpar');
      await v.getByLabel('Filtrar por categoria').selectOption('cat-2'); await n(1, 'categoria'); await v.getByLabel('Filtrar por categoria').selectOption(''); await v.getByRole('button', { name: 'Favoritos', exact: true }).click(); await n(1, 'favoritos'); await v.getByRole('button', { name: 'Favoritos', exact: true }).click();
      await v.getByLabel('Ordem das datas').selectOption('old'); await page.waitForTimeout(80); assert((await names())[0] === 'Piquenique', 'ordem'); await v.getByLabel('Ordem das datas').selectOption('new');
      await v.getByRole('button', { name: 'Ver em grade' }).click(); assert(await v.locator('.ticket-list--grid').count() === 1, 'grade'); await page.reload(); await v.locator('.ticket-list--grid').waitFor(); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}album-grade.png` });
    });
    await test('Ampliar, virar, excluir com confirmação', async (open) => {
      const { page } = await open(); await seed(page, LIST); await page.goto(`${URL0}#/ingressos`); await page.locator('#view-ingressos .ticket__open').first().click();
      await page.getByRole('button', { name: 'Ampliar' }).click(); await page.locator('.zoom').getByRole('button', { name: 'Virar' }).click(); assert(await page.locator('.zoom .flip.is-flipped').count() === 1, 'não virou');
      const box = await page.locator('.zoom .flip').boundingBox(); assert(box.height > 600 && box.x >= 0 && box.x + box.width <= 390, JSON.stringify(box));
      await page.keyboard.press('Escape'); await page.locator('.modal .detail').waitFor(); await page.getByRole('button', { name: 'Excluir' }).click();
      const c = page.getByRole('dialog', { name: 'Excluir ingresso?' }); await c.getByRole('button', { name: 'Cancelar' }).click(); assert((await all(page, 'memories')).length === 3, 'excluiu sem confirmar');
      await page.getByRole('button', { name: 'Excluir' }).click(); await c.getByRole('button', { name: 'Excluir' }).click(); await page.getByText('2 memórias guardadas').waitFor();
    });
    await test('Baixar fotos do álbum: ZIP com uma imagem por ingresso, sem nomes repetidos', async (open) => {
      const { page } = await open({}, noShare); await seed(page, [...LIST, LIST[0]]); await page.goto(`${URL0}#/ingressos`);
      await page.getByRole('button', { name: 'Baixar fotos do álbum' }).click(); await page.getByRole('button', { name: 'Preparar imagens' }).click();
      const f = await grab(page, () => page.getByRole('button', { name: 'Baixar o ZIP' }).click()), z = unzipSync(f.buf), names = Object.keys(z);
      assert(/^lume-fotos-do-album-/.test(f.name) && names.length === 4 && names.includes('lume-show-da-banda-2026-12-30-2.jpg') && names.every((k) => dims(Buffer.from(z[k])) === '2700x900'), names.join());
    });
    await test('Backup: compartilhar pelo menu, restaurar, mesclar duas vezes sem duplicar, limites absurdos ignorados', async (open) => {
      const a = await open({}, fakeShare('ok')); await seed(a.page, [{ ...LIST[0], theme: 'cereja', decor: [{ id: 'd', kind: 'bow', x: 440, y: 40, size: 70, rot: 0, flip: false, z: 0 }] }, LIST[1]]);
      const before = await all(a.page, 'memories'); await a.page.goto(`${URL0}#/perfil`); await a.page.getByRole('button', { name: /Fazer backup do Lume/ }).click();
      const f = await grab(a.page, () => a.page.getByRole('button', { name: 'Baixar o arquivo' }).click());
      await a.page.getByRole('button', { name: /Fazer backup do Lume/ }).click(); await a.page.getByRole('button', { name: /Drive, iCloud/ }).click(); await a.page.waitForFunction(() => window.__shared.length === 1);
      const z = unzipSync(f.buf); assert(JSON.parse(strFromU8(z['manifest.json'])).counts.memories === 2, 'manifesto');
      const b = await open(); await seed(b.page, [{ title: 'Local' }]);
      for (let i = 0; i < 2; i++) { await b.page.goto(`${URL0}#/perfil`); await b.page.getByRole('button', { name: /Restaurar backup/ }).click(); await b.page.setInputFiles('#restore-file', { name: f.name, mimeType: 'application/zip', buffer: f.buf }); await b.page.getByRole('button', { name: /Mesclar/ }).click(); await b.page.getByRole('dialog').waitFor({ state: 'detached' }); }
      const after = await all(b.page, 'memories'); assert(after.length === 3 && (await all(b.page, 'photos')).length === 3, `${after.length} memórias`);
      for (const m of before) { const r = after.find((x) => x.id === m.id); assert(r.theme === m.theme && JSON.stringify(r.decor || []) === JSON.stringify(m.decor || []), 'personalização perdida'); }
    });
    await test('Atualizar da versão anterior: ingressos, fotos e perfil do banco v1 continuam e o banco segue na versão 1', async (open) => {
      const { ctx, page } = await open(); const [id] = await seed(page, [{ title: 'Antigo' }]);
      // Estado de quem vem da v0.3.1: cache antigo do app e registros sem os campos novos.
      await page.evaluate(async (id) => { const { get, put } = await import('./js/database.js'); const m = await get('memories', id); delete m.decor; delete m.seed; await put('memories', m); await caches.open('lume-app-0.3.1'); await (await caches.open('outro-site')).put('/x', new Response('1')); const r = await navigator.serviceWorker.getRegistration(); await r?.unregister(); }, id);
      await page.reload({ waitUntil: 'networkidle' }); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForFunction(async () => !(await caches.has('lume-app-0.3.1')));
      const s = await page.evaluate(async () => ({ keys: await caches.keys(), v: (await indexedDB.databases()).find((d) => d.name === 'lume').version }));
      assert(s.v === 1 && s.keys.includes('outro-site'), JSON.stringify(s)); await page.goto(`${URL0}#/ingressos`); await page.waitForSelector('#view-ingressos .ticket-card image[href]');
      await ctx.setOffline(true); await page.reload(); await page.waitForSelector('#view-ingressos .ticket-card image[href]'); // offline: criar, guardar e exportar
      await fill(page, { title: 'Sem internet' }); await keep(page); assert((await all(page, 'memories')).length === 2, 'não gravou offline');
      assert(dims((await grab(page, () => page.locator('.saved').getByRole('button', { name: 'Salvar na galeria' }).click())).buf) === '2700x900', 'não exportou offline');
    });
    await test('Telas de 320 a 1440 px: sem rolagem lateral em álbum, detalhe, editor, falha e perfil', async (open) => {
      for (const [width, height] of [[320, 568], [360, 740], [390, 844], [820, 1180], [1440, 900]]) {
        const { ctx, page } = await open({ viewport: { width, height } }, noShare); await seed(page, [{ title: 'Aniversário da Bia no sítio com muita gente' }, LIST[1]]);
        const check = async (w) => { const o = await page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('.modal__dialog, .editor__body')].map((d) => d.scrollWidth - d.clientWidth))); assert(o <= 0, `${width}px ${w}: ${o}px`); };
        for (const view of ['Ver em grade', 'Ver em lista']) { await page.goto(`${URL0}#/ingressos`); await page.getByRole('button', { name: view }).click(); await check(view); }
        await page.locator('#view-ingressos .ticket__open').first().click(); await check('detalhe'); await page.keyboard.press('Escape'); await page.goto(`${URL0}#/perfil`); await check('perfil');
        await fill(page); await page.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('x', 'QuotaExceededError'); }; }); await nav(page, 'Guardar memória'); await page.getByText('Nada foi perdido.').waitFor(); await check('falha'); await ctx.close();
      }
    });
  },
};
const picked = process.env.GROUP ? process.env.GROUP.split(',') : Object.keys(GROUPS);
for (const g of picked) await GROUPS[g]();

writeFileSync(`${OUT}results-${PART}.json`, JSON.stringify({ when: new Date().toISOString(), browser: browser.version(), results, errors }, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} testes passaram. Erros de console: ${new Set(errors).size}`);
if (errors.length) console.log([...new Set(errors)].slice(0, 8).join('\n'));
await browser.close(); server.close(); rmSync(TMP, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
