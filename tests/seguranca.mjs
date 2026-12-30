// lume. — testes de segurança: backup adulterado, mesclagem, cópia offline, aviso de privacidade e servidor local.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startServer } from '../tools/serve.mjs';
import { zipSync, strToU8 } from '../vendor/fflate.js';

const OUT = `${fileURLToPath(new URL('..', import.meta.url))}tests/output/`;
mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.PORT) || 8126, URL0 = `http://localhost:${PORT}/lume/`;
const server = await startServer(PORT);
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--no-sandbox'] });
const results = [];
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY, 'i') : null;
const assert = (c, msg) => { if (!c) throw new Error(msg); };
async function test(name, fn) {
  if (ONLY && !ONLY.test(name)) return;
  try { await fn(); results.push({ name, ok: true }); console.log(`✔ ${name}`); }
  catch (e) { const error = String(e.message || e).split('\n')[0]; results.push({ name, ok: false, error }); console.log(`✘ ${name}\n   ${error}`); }
}
async function open() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true, locale: 'pt-BR' });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  await page.goto(URL0, { waitUntil: 'networkidle' });
  await page.evaluate(async () => { const S = await import('./js/store.js'); await S.saveSettings({ onboarded: true, tutorialSeen: true, storageTipShown: true, animations: false }); });
  await page.reload({ waitUntil: 'networkidle' });
  return { ctx, page };
}
const openRestore = async (page, buffer) => {
  await page.goto(`${URL0}#/perfil`); await page.getByRole('button', { name: 'Restaurar backup' }).click();
  await page.setInputFiles('#restore-file', { name: 'backup.zip', mimeType: 'application/zip', buffer });
};

/** ZIP64 com campo extra ausente: na fflate 0.8.2 a leitura nunca terminava (GHSA-px8p-9vwx-vf98). */
function endlessZip() {
  const q = zipSync({ 'manifest.json': [strToU8('{}'), { level: 0 }] }), end = q.length - 22;
  const cd = new DataView(q.buffer, q.byteOffset).getUint32(end + 16, true);
  const out = new Uint8Array(end + 98), d = new DataView(out.buffer), u32 = (o, v) => d.setUint32(o, v, true);
  out.set(q.subarray(0, end)); u32(cd + 20, 0xFFFFFFFF);
  u32(end, 0x06064b50); u32(end + 24, 1); u32(end + 32, 1); u32(end + 48, cd);
  u32(end + 56, 0x07064b50); u32(end + 64, end); u32(end + 72, 1);
  out.set(q.subarray(end), end + 76); d.setUint16(end + 84, 0xFFFF, true); d.setUint16(end + 86, 0xFFFF, true); u32(end + 92, 0xFFFFFFFF);
  return Buffer.from(out);
}

await test('Servidor local: só neste computador, sem pastas ocultas e resistente a endereço inválido', async () => {
  const status = async (p) => (await fetch(`http://127.0.0.1:${PORT}${p}`)).status;
  assert(process.env.HOST || server.address().address === '127.0.0.1', `escuta em ${server.address().address}`);
  assert(await status('/lume/.git/config') === 403 && await status('/lume/.gitignore') === 403, 'serviu arquivo oculto');
  assert(await status('/lume/%') === 400, 'endereço inválido não deu 400');
  assert(await status('/lume/') === 200, 'servidor parou de responder');
});

await test('Backup adulterado é recusado sem travar o app', async () => {
  const { ctx, page } = await open();
  await openRestore(page, endlessZip());
  await page.getByText(/Não foi possível ler o ZIP/).waitFor();
  await ctx.close();
});

await test('Mesclar backup mantém a foto e a categoria que já existem e traz as novas', async () => {
  const { ctx, page } = await open();
  // Uma foto local; o backup traz outra imagem com o mesmo ID, uma foto nova e uma categoria padrão renomeada.
  const other = await page.evaluate(async () => {
    const { importPhoto } = await import('./js/photos.js'), { put } = await import('./js/database.js');
    const get = async (f) => (await fetch(`./assets/demo/${f}`)).blob();
    await put('photos', { ...(await importPhoto(new File([await get('show.jpg')], 'minha.jpg', { type: 'image/jpeg' }))), id: 'p1' });
    return [...new Uint8Array(await (await get('roda-gigante.jpg')).arrayBuffer())];
  });
  const json = (v) => strToU8(JSON.stringify(v)), jpg = [new Uint8Array(other), { level: 0 }];
  await openRestore(page, Buffer.from(zipSync({
    'manifest.json': json({ app: 'lume', kind: 'backup', format: 2, exportedAt: '2026-12-30T12:00:00.000Z' }),
    'data/photos.json': json([{ id: 'p1', file: 'photos/p1.jpg', name: 'trocada.jpg' }, { id: 'p2', file: 'photos/p2.jpg', name: 'nova.jpg' }]),
    'data/categories.json': json([{ id: 'cat-0', name: 'Trocada' }, { id: 'c-nova', name: 'Nova' }]),
    'data/memories.json': json([{ id: 'm1', title: 'Do backup', date: '2026-01-02', category: 'c-nova', coverPhotoId: 'p2', photoIds: ['p2'] }]),
    'photos/p1.jpg': jpg, 'photos/p2.jpg': jpg,
  })));
  await page.getByRole('button', { name: /Mesclar/ }).click();
  await page.getByText('Backup mesclado à sua coleção.').waitFor();
  const r = await page.evaluate(async () => {
    const { getAll } = await import('./js/database.js'), by = async (s) => Object.fromEntries((await getAll(s)).map((x) => [x.id, x.name || x.title]));
    return { photos: await by('photos'), cats: await by('categories'), mems: await by('memories') };
  });
  assert(r.photos.p1 === 'minha.jpg' && r.cats['cat-0'] === 'Shows', `trocou o que existia: ${r.photos.p1}, ${r.cats['cat-0']}`);
  assert(r.photos.p2 === 'nova.jpg' && r.cats['c-nova'] === 'Nova' && r.mems.m1 === 'Do backup', 'não trouxe os itens novos');
  await ctx.close();
});

await test('Offline: abrir um endereço inexistente ou outro arquivo não substitui o app', async () => {
  const { ctx, page } = await open();
  await page.evaluate(() => navigator.serviceWorker.ready); await page.reload({ waitUntil: 'networkidle' });
  assert(await page.evaluate(() => !!navigator.serviceWorker.controller), 'Service Worker não assumiu');
  const other = await ctx.newPage();
  for (const p of ['pagina-que-nao-existe', 'README.md']) { await other.goto(URL0 + p).catch(() => {}); await other.waitForTimeout(300); }
  await ctx.setOffline(true); await page.reload();
  await page.waitForSelector('#view-inicio:not([hidden])');
  await ctx.close();
});

await test('O diálogo de backup avisa sobre o local gravado nas fotos', async () => {
  const { ctx, page } = await open();
  await page.goto(`${URL0}#/perfil`); await page.getByRole('button', { name: /Fazer backup/ }).click();
  await page.getByText(/podem conter o local e a data/).waitFor();
  await page.screenshot({ path: `${OUT}aviso-backup.png` });
  await ctx.close();
});

writeFileSync(`${OUT}results-seguranca.json`, JSON.stringify({ when: new Date().toISOString(), browser: browser.version(), results }, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} testes passaram.`);
// Uma aba travada impediria o fechamento normal; o processo termina de qualquer jeito.
await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]); server.close(); process.exit(failed ? 1 : 0);
