// lume. — testes da etapa Estilo (cores, texturas, enfeites), com dados fictícios e as fotos de demonstração.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startServer } from '../tools/serve.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), OUT = `${ROOT}tests/output/`;
mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.PORT) || 8125, URL0 = `http://localhost:${PORT}/lume/`;
const server = await startServer(PORT);
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--no-sandbox'] });
const results = [], errors = [], foreign = [];
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY, 'i') : null;
const assert = (c, msg) => { if (!c) throw new Error(msg); };
async function test(name, fn) {
  if (ONLY && !ONLY.test(name)) return;
  try { const note = await fn(); results.push({ name, ok: true, note }); console.log(`✔ ${name}${note ? ' — ' + note : ''}`); }
  catch (e) { const error = String(e.message || e).split('\n')[0]; results.push({ name, ok: false, error }); console.log(`✘ ${name}\n   ${error}`); }
}
async function open(width = 390, height = 844, touch = false) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, acceptDownloads: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', hasTouch: touch });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('request', (r) => { if (!/^(blob:|data:)/.test(r.url()) && !r.url().startsWith(URL0)) foreign.push(r.url()); });
  await page.goto(URL0, { waitUntil: 'networkidle' });
  await page.evaluate(async () => { const S = await import('./js/store.js'); await S.saveSettings({ onboarded: true, tutorialSeen: true, storageTipShown: true, animations: false }); });
  await page.reload({ waitUntil: 'networkidle' });
  return { ctx, page };
}
/** Ingresso fictício, não marcado como demonstração para poder entrar no backup. */
const seedTicket = (page, over = {}) => page.evaluate(async (over) => {
  const { newMemory, saveMemory } = await import('./js/database.js'), { importPhoto } = await import('./js/photos.js'), S = await import('./js/store.js');
  const { file = 'show.jpg', legacy, ...rest } = over;
  const blob = await (await fetch(`./assets/demo/${file}`)).blob();
  const p = await importPhoto(new File([blob], file, { type: 'image/jpeg' }));
  const m = { ...newMemory(), title: 'Noite de show', date: '2026-09-14', city: 'São Paulo', musicUrl: 'https://example.com/musica', photoIds: [p.id], coverPhotoId: p.id, ...rest };
  if (legacy) { delete m.decor; delete m.seed; }
  await saveMemory(m, [p]); await S.loadAll();
  return m.id;
}, over);
const toStyle = async (page, id) => {
  await page.goto(`${URL0}#/editor/${id}`); await page.waitForSelector('#f-title');
  await page.locator('.editor__nav').getByRole('button', { name: 'Continuar' }).click();
  await page.waitForSelector('.stage image[href]');
};
const nav = (page, name) => page.locator('.editor__nav').getByRole('button', { name }).click();
const tab = (page, name) => page.getByRole('tab', { name }).click();
const add = (page, name) => page.getByRole('button', { name: `Adicionar ${name}`, exact: true }).click();
const save = async (page) => { await nav(page, 'Revisar'); await nav(page, 'Salvar alterações'); await page.waitForSelector('.modal .detail'); await page.keyboard.press('Escape'); };
const stored = (page, id) => page.evaluate(async (id) => { const { get } = await import('./js/database.js'); return get('memories', id); }, id);
/** Impressão digital dos pixels do arquivo gerado. */
const print = (page, id, side = 'front', w = 1063) => page.evaluate(async ({ id, side, w }) => {
  const { get } = await import('./js/database.js'), S = await import('./js/store.js'), T = await import('./js/tickets.js');
  await S.loadAll();
  const c = await T.renderTicketCanvas(await get('memories', id), side, S.state.photos, w);
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', c.getContext('2d').getImageData(0, 0, c.width, c.height).data));
  return [...h].map((b) => b.toString(16).padStart(2, '0')).join('');
}, { id, side, w });

const A = await open(360, 780); const { page } = A;

await test('Ingresso antigo abre sem textura, sem enfeites e com as cores originais', async () => {
  const id = await seedTicket(page, { legacy: true, stickers: ['star', 'heart'], theme: 'midnight' });
  const r = await page.evaluate(async (id) => {
    const { get } = await import('./js/database.js'), T = await import('./js/tickets.js');
    const m = await get('memories', id), l = T.layoutTicket(m);
    return { ops: l.front.map((o) => o.t), same: T.resolveColors(m) === T.THEMES.midnight, keys: Object.keys(m) };
  }, id);
  assert(!r.ops.includes('scene') && r.same && !r.keys.includes('decor'), JSON.stringify(r));
  const before = await print(page, id);
  await toStyle(page, id); await save(page);
  assert(before === await print(page, id), 'abrir e salvar mudou o desenho');
  const m = await stored(page, id); assert(!m.style.texture && !m.style.colors && !m.decor.length, 'ganhou estilo novo sozinho');
});

let main;
await test('Fluxo completo em 360 px: paleta, cor própria, textura, dois laços iguais e brilhos perto da data', async () => {
  main = await seedTicket(page);
  await toStyle(page, main);
  await page.getByRole('radio', { name: 'Chiclete' }).check();
  await page.getByText('Ajustar cores').click();
  await page.locator('#cor-border').fill('#2549e9');
  await tab(page, 'Texturas'); await page.getByRole('radio', { name: 'Glitter fino' }).check();
  await page.getByLabel('Intensidade da textura').fill('60');
  await tab(page, 'Enfeites');
  await add(page, 'Laço de cetim'); await add(page, 'Laço de cetim'); await add(page, 'Brilho de quatro pontas'); await add(page, 'Brilho de quatro pontas');
  await page.waitForTimeout(150);
  assert((await page.locator('.stage__hit').count()) === 4, 'esperava 4 enfeites');
  assert(await page.locator('.stage__panel').isHidden(), 'controles abriram ao adicionar');
  // arrasta o primeiro laço
  const drag = async () => { const b = await page.locator('.stage__hit').first().boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x - 40, b.y - 10, { steps: 6 }); await page.mouse.up(); };
  await drag();
  assert(await page.locator('.stage__panel').isHidden(), 'arrastar abriu os controles');
  // um toque abre os controles
  await page.locator('.stage__hit').first().click();
  assert(await page.locator('.stage__panel').isVisible(), 'toque não abriu os controles');
  await page.getByLabel('Tamanho do enfeite').fill('80'); await page.getByLabel('Rotação do enfeite').fill('-20');
  await page.getByRole('button', { name: 'Espelhar' }).click();
  await page.screenshot({ path: OUT + 'estilo-360-controles.png' });
  await page.getByRole('button', { name: 'Concluir' }).click();
  assert(await page.locator('.stage__panel').isHidden(), 'controles não sumiram ao concluir');
  await save(page);
  const m = await stored(page, main), bows = m.decor.filter((l) => l.kind === 'bow'), sp = m.decor.filter((l) => l.kind === 'sparkle');
  assert(m.theme === 'chiclete' && m.style.colors.border === '#2549E9' && m.style.texture.kind === 'glitter' && m.style.texture.intensity === 60, 'estilo não gravado: ' + JSON.stringify(m.style));
  assert(bows.length === 2 && bows[0].id !== bows[1].id && Math.hypot(bows[0].x - bows[1].x, bows[0].y - bows[1].y) > 60, 'laços não ficaram separados');
  assert(bows[0].size === 80 && bows[0].rot === -20 && bows[0].flip === true, 'controles não gravados ' + JSON.stringify(bows[0]));
  assert(sp.length === 2 && sp.every((l) => l.x > 660 && l.x < 757 && l.y > 150), 'brilhos longe da data ' + JSON.stringify(sp));
  assert(m.seed > 0 && m.decor.every((l, i) => l.z === i), 'semente ou ordem ausente');
});

await test('Reabrir e restaurar backup em outro perfil mantém posições, cores, textura e pixels', async () => {
  const before = await stored(page, main), h1 = await print(page, main);
  await page.reload({ waitUntil: 'networkidle' });
  assert(h1 === await print(page, main), 'o desenho mudou ao reabrir');
  await toStyle(page, main); await save(page);
  assert(h1 === await print(page, main), 'o desenho mudou ao editar sem alterar nada');
  await page.goto(`${URL0}#/perfil`); await page.getByRole('button', { name: /Fazer backup/ }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Baixar o arquivo' }).click()]);
  await dl.saveAs(OUT + 'backup-estilo.zip');
  const B = await open(390);
  await B.page.goto(`${URL0}#/perfil`); await B.page.getByRole('button', { name: 'Restaurar backup' }).click();
  await B.page.setInputFiles('#restore-file', OUT + 'backup-estilo.zip');
  await B.page.getByRole('button', { name: 'Mesclar com a coleção atual' }).click();
  await B.page.getByText('Backup mesclado').waitFor({ timeout: 15000 });
  const after = await stored(B.page, main);
  for (const k of ['theme', 'decor', 'seed', 'stickers', 'crops']) assert(JSON.stringify(after[k]) === JSON.stringify(before[k]), `${k} mudou: ${JSON.stringify(after[k])}`);
  for (const k of ['texture', 'colors', 'font', 'border']) assert(JSON.stringify(after.style[k]) === JSON.stringify(before.style[k]), `style.${k} mudou`);
  assert(h1 === await print(B.page, main), 'pixels diferentes depois da restauração');
  await B.ctx.close();
  return 'pixels idênticos';
});

await test('Backup: campos inválidos são descartados e o formato antigo continua legível', async () => {
  const r = await page.evaluate(async () => {
    const { zipSync, strToU8 } = await import('./vendor/fflate.js'), { readBackup } = await import('./js/backup.js');
    const mk = async (format, extra) => { const j = (o) => strToU8(JSON.stringify(o)); const z = zipSync({ 'manifest.json': j({ app: 'lume', kind: 'backup', format }), 'data/memories.json': j([{ id: 'a', title: 'T', date: '2026-01-01', ...extra }]) }); return (await readBackup(new File([z], 'x.zip', { type: 'application/zip' }))).memories[0]; };
    const old = await mk(1, { theme: 'pink-gloss', stickers: ['star'] });
    const bad = await mk(2, { seed: -4, theme: 'constructor', style: { colors: { paper: 'url(x)', ink: '#12345G', stub: '#abcdef' }, texture: { kind: 'toString', intensity: 9e9 } }, decor: [{ id: 'x', kind: 'constructor', x: 1, y: 1 }, { id: 'y"><script>', kind: 'bow', x: 1, y: 1 }, { id: 'ok', kind: 'bow', x: 1e9, y: 'a', size: 9999, rot: 999, flip: 'sim' }, { id: 'ok', kind: 'cd', x: 9, y: 9 }] });
    return { old, bad };
  });
  assert(!('decor' in r.old) && !r.old.style.texture && !r.old.style.colors && r.old.theme === 'pink-gloss', 'backup antigo ganhou estilo');
  const b = r.bad;
  assert(b.theme === 'purple-dream' && !b.style.texture && JSON.stringify(b.style.colors) === '{"stub":"#ABCDEF"}' && !('seed' in b), JSON.stringify(b));
  assert(b.decor.length === 1 && b.decor[0].kind === 'bow' && b.decor[0].x === 900 && b.decor[0].y === 150 && b.decor[0].size === 170 && b.decor[0].rot === 180 && b.decor[0].flip === false, JSON.stringify(b.decor));
});

await test('Desfazer, Remover enfeites e Voltar às cores do tema não apagam o resto', async () => {
  await toStyle(page, main);
  const look = () => page.evaluate(async () => { const g = document.querySelector('.stage svg.ticket-svg'); return { decor: g.querySelectorAll('.ticket-decor').length, tex: g.querySelectorAll('.ticket-texture').length, paper: g.querySelector('path[fill]').getAttribute('fill') }; });
  await tab(page, 'Enfeites'); await page.getByRole('button', { name: 'Remover enfeites' }).click(); await page.waitForTimeout(100);
  let s = await look(); assert(s.decor === 0 && s.tex === 1 && s.paper === '#FFD6ED', 'Remover enfeites apagou outra coisa ' + JSON.stringify(s));
  await page.getByRole('button', { name: 'Desfazer' }).click(); await page.waitForTimeout(100);
  s = await look(); assert(s.decor === 4, 'Desfazer não trouxe os enfeites');
  await tab(page, 'Cores'); await page.getByText('Ajustar cores').click();
  await page.locator('#cor-paper').fill('#c2e8ff'); await page.waitForTimeout(100);
  s = await look(); assert(s.paper === '#C2E8FF' && s.decor === 4 && s.tex === 1, 'mudar a cor mexeu na textura ou nos enfeites');
  await page.getByRole('button', { name: 'Voltar às cores do tema' }).click(); await page.waitForTimeout(100);
  s = await look(); assert(s.paper === '#FFD6ED' && s.decor === 4 && s.tex === 1, 'voltar às cores apagou outra coisa');
  await tab(page, 'Texturas'); await page.getByRole('radio', { name: 'Liso' }).check(); await page.waitForTimeout(100);
  s = await look(); assert(s.tex === 0 && s.decor === 4, 'Liso não retirou só a textura');
  await page.getByRole('button', { name: 'Descartar' }).click(); await page.getByRole('button', { name: 'Descartar', exact: true }).last().click();
});

await test('Conta-gotas lê a cor da própria foto, sem rede', async () => {
  const id = await seedTicket(page, { file: 'por-do-sol.jpg' });
  await toStyle(page, id); await page.getByText('Ajustar cores').click();
  let reqs = 0; const count = (r) => { if (!r.url().startsWith('blob:')) reqs++; }; page.on('request', count);
  await page.getByRole('button', { name: 'Pegar da foto a cor: Fundo' }).click();
  const cv = page.locator('.dropper canvas'); await cv.waitFor(); await page.waitForTimeout(300);
  const box = await cv.boundingBox(); await cv.click({ position: { x: box.width * 0.5, y: box.height * 0.15 } }); await page.waitForTimeout(150);
  const r = await page.evaluate(() => { const c = document.querySelector('.dropper canvas'); return { px: [...c.getContext('2d').getImageData(c.width * 0.5, c.height * 0.15, 1, 1).data].slice(0, 3), hex: document.querySelector('#cor-paper').value, paper: document.querySelector('.stage svg.ticket-svg path[fill]').getAttribute('fill') }; });
  page.off('request', count);
  const rgb = [1, 3, 5].map((i) => parseInt(r.hex.slice(i, i + 2), 16));
  assert(rgb.every((v, i) => Math.abs(v - r.px[i]) < 14), `cor ${r.hex} ≠ pixel ${r.px}`);
  assert(r.paper.toLowerCase() === r.hex, 'a prévia não mudou'); assert(reqs === 0, `${reqs} requisições durante o conta-gotas`);
  await page.getByRole('button', { name: 'Descartar' }).click(); await page.getByRole('button', { name: 'Descartar', exact: true }).last().click();
  return r.hex;
});

await test('Enfeites nunca cobrem textos, códigos, picote ou área de corte (peças, tamanhos e títulos variados)', async () => {
  const r = await page.evaluate(async () => {
    const T = await import('./js/tickets.js'), D = await import('./js/decor.js'), { seededRandom } = await import('./js/utils.js');
    const rnd = seededRandom(42), titles = ['Oi', 'Noite de show', 'Uma viagem inesquecível pelas montanhas de Minas Gerais com açaí e pão de queijo'], kinds = Object.keys(D.DECOR);
    let n = 0, moved = 0, bad = 0, lost = 0;
    for (const title of titles) for (const barcode of [true, false]) for (const font of ['poppins', 'doto']) {
      const m = { id: 'x', number: 3, title, city: 'São José do Rio Preto', date: '2026-09-14', theme: 'menta', stickers: ['star'], style: { font, barcode }, decor: [] };
      for (let i = 0; i < 40; i++) m.decor.push({ id: `d${i}`, kind: kinds[(i + n) % kinds.length], x: rnd() * 900, y: rnd() * 300, size: 22 + rnd() * 148, rot: rnd() * 360 - 180, flip: rnd() < 0.5, z: i });
      const l = T.layoutTicket(m), got = l.front.filter((o) => o.layer).map((o) => o.layer);
      lost += 40 - got.length;
      got.forEach((g, i) => { n++; if (Math.hypot(g.x - m.decor[i].x, g.y - m.decor[i].y) > 1) moved++; const e = D.decorExtent(g); if (g.x - e.l < 9.8 || g.x + e.r > 890.2 || g.y - e.t < 9.8 || g.y + e.b > 290.2 || l.guards.some((b) => g.x + e.r > b.x + 0.1 && g.x - e.l < b.x + b.w - 0.1 && g.y + e.b > b.y + 0.1 && g.y - e.t < b.y + b.h - 0.1)) bad++; });
    }
    return { n, moved, bad, lost };
  });
  assert(r.bad === 0 && r.lost === 0, JSON.stringify(r));
  return `${r.n} posições sorteadas, ${r.moved} corrigidas, 0 invasões`;
});

await test('Leitura: contraste do texto sobre todas as paletas e texturas (9 × 3 cm a 300 ppp)', async () => {
  const r = await page.evaluate(async () => {
    const T = await import('./js/tickets.js'), X = await import('./js/textures.js'), S = await import('./js/scene.js'), C = await import('./js/color.js');
    const W = 1063, k = W / 900, c = document.createElement('canvas'); c.width = W; c.height = 354; const ctx = c.getContext('2d', { willReadFrequently: true });
    const worst = { 35: [99], 100: [99] };
    for (const theme of Object.keys(T.THEMES)) for (const kind of Object.keys(X.TEXTURES)) for (const intensity of [35, 100]) {
      const m = { id: 'x', title: 'Noite de show', city: 'São Paulo', date: '2026-09-14', theme, seed: 5, stickers: [], style: { texture: { kind, intensity, area: 'both' } } };
      const l = T.layoutTicket(m), q = l.theme; ctx.setTransform(k, 0, 0, k, 0, 0); ctx.fillStyle = q.paper; ctx.fillRect(0, 0, 900, 300);
      const tx = l.front.find((o) => o.texture); if (tx) S.sceneToCanvas(ctx, tx.nodes);
      // 5% piores pixels atrás dos textos (desconsidera grãos isolados)
      const v = []; for (const b of l.guards.slice(0, 4)) { const d = ctx.getImageData(b.x * k, b.y * k, b.w * k, b.h * k).data; for (let i = 0; i < d.length; i += 28) v.push(C.contrast(C.toHex([d[i], d[i + 1], d[i + 2]]), q.ink)); }
      v.sort((a, b) => a - b); const p = v[Math.floor(v.length * 0.05)]; if (p < worst[intensity][0]) worst[intensity] = [Math.round(p * 10) / 10, theme, kind];
    }
    return worst;
  });
  assert(r[35][0] >= 4.5, `suave: ${r[35]}`); assert(r[100][0] >= 3, `máxima: ${r[100]}`);
  return `pior caso suave ${r[35].join(' ')}; máxima ${r[100].join(' ')}`;
});

await test('Prévia (SVG) e arquivo (Canvas) mostram o mesmo desenho; coleção e detalhe também', async () => {
  const r = await page.evaluate(async (id) => {
    const T = await import('./js/tickets.js'), S = await import('./js/store.js'); await S.loadAll();
    const base = S.state.memories.find((m) => m.id === id), W = 900, out = {};
    for (const kind of ['holo', 'glitter', 'chrome', 'pearl', 'gel', 'jeans', 'gingham', 'stars', 'hearts', 'zebra']) {
      const m = { ...base, coverPhotoId: '', style: { ...base.style, texture: { kind, intensity: 70, area: 'both' } } };
      const svg = T.renderTicketSVG(m, 'front', S.state.photos); svg.setAttribute('width', W); svg.setAttribute('height', 300); svg.querySelectorAll('text').forEach((t) => t.remove());
      const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg)); await img.decode();
      const a = document.createElement('canvas'); a.width = W; a.height = 300; const g = a.getContext('2d'); g.drawImage(img, 0, 0, W, 300);
      const c = await T.renderTicketCanvas(m, 'front', S.state.photos, W);
      const p = g.getImageData(0, 0, W, 300).data, q = c.getContext('2d').getImageData(0, 0, W, 300).data; let s = 0, n = 0;
      for (let y = 4; y < 296; y++) for (let x = 4; x < 896; x++) { if (x > 480 && x < 762 && y > 30 && y < 270) continue; if (x > 868) continue; const i = (y * W + x) * 4; if (p[i + 3] < 250 || q[i + 3] < 250) continue; s += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]); n += 3; }
      out[kind] = Math.round((s / n) * 100) / 100;
    }
    return out;
  }, main);
  assert(Object.values(r).every((v) => v < 2.5), 'diferença média alta: ' + JSON.stringify(r));
  await page.goto(`${URL0}#/ingressos`);
  const card = page.locator(`main > section:not([hidden]) [data-id="${main}"]`); await card.waitFor();
  const sig = (sel) => page.evaluate((s) => { const g = document.querySelector(s); return [...g.querySelectorAll('.ticket-texture path, .ticket-decor > g')].map((n) => (n.getAttribute('d') || n.getAttribute('transform'))).join('').length + ':' + g.querySelectorAll('.ticket-decor').length; }, sel);
  const s1 = await sig(`main > section:not([hidden]) [data-id="${main}"] svg.ticket-svg`);
  await card.locator('.ticket__open').click(); await page.waitForSelector('.modal .detail');
  const s2 = await sig('.modal .flip__face--front svg.ticket-svg');
  assert(s1 === s2 && s1.endsWith(':4'), `coleção ${s1} ≠ detalhe ${s2}`);
  await page.keyboard.press('Escape');
  return 'diferença média por canal (0–255): ' + Object.entries(r).map(([k, v]) => `${k} ${v}`).join(', ');
});

await test('PNG, JPEG, Stories, Post, PDF e A4 frente e verso saem com o estilo novo', async () => {
  const r = await page.evaluate(async (id) => {
    const { exportBlob } = await import('./js/export.js'), { state } = await import('./js/store.js'), P = await import('./js/print.js');
    const m = state.memories.find((x) => x.id === id), files = {}, dims = {};
    const b64 = async (b) => { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
    for (const f of ['png', 'jpeg', 'story', 'post']) { const b = await exportBlob(m, f, { withBack: f === 'story' }); const i = await createImageBitmap(b); dims[f] = `${i.width}x${i.height}`; files[`estilo-${f}.${f === 'jpeg' ? 'jpg' : 'png'}`] = await b64(b); }
    files['estilo.pdf'] = await b64(await exportBlob(m, 'pdf'));
    const cfg = { size: 'p', sides: 'both', copies: 1, flip: 'side', cutLines: true, orientation: 'portrait', margin: 10, gap: 4 };
    files['estilo-a4-frente-verso.pdf'] = await b64(await P.withPrintConfig(cfg, () => P.buildPDF([m], P.computeLayout({ ...cfg, w: 90, count: 1 }))));
    return { dims, files };
  }, main);
  for (const [n, d] of Object.entries(r.files)) { const buf = Buffer.from(d, 'base64'); assert(buf.length > 20000, `${n} vazio`); writeFileSync(OUT + n, buf); }
  assert(r.dims.png === '2700x900' && r.dims.jpeg === '2700x900' && r.dims.story === '1080x1920' && r.dims.post === '1080x1080', JSON.stringify(r.dims));
});

await test('Favorito funciona sem a estrela decorativa e não entra no arquivo', async () => {
  const id = await seedTicket(page, { stickers: [], title: 'Sem estrela' }), h = await print(page, id);
  await page.reload({ waitUntil: 'networkidle' }); await page.goto(`${URL0}#/ingressos`);
  const card = page.locator(`main > section:not([hidden]) [data-id="${id}"]`); await card.locator('.ticket__fav').click(); await page.waitForTimeout(300);
  assert((await card.locator('.ticket__fav').getAttribute('aria-pressed')) === 'true', 'não favoritou');
  assert(await card.locator('.ticket__fav svg').isVisible(), 'favorito sem sinal visível');
  assert(h === await print(page, id), 'favoritar mudou o arquivo');
});

await test('Edição em 390 px e no computador: três grupos sem rolagem lateral, toque e ampliação', async () => {
  for (const [w, h, touch] of [[360, 780, true], [390, 844, true], [1280, 860, false]]) {
    const B = await open(w, h, touch), id = await seedTicket(B.page, { file: 'margaridas.jpg', title: 'Piquenique no parque com todo mundo' });
    await toStyle(B.page, id);
    for (const t of ['Cores', 'Texturas', 'Enfeites']) { await tab(B.page, t); await B.page.waitForTimeout(80); const o = await B.page.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(o <= 0, `${w}px ${t}: ${o}px de rolagem lateral`); }
    await add(B.page, 'CD furta-cor'); await B.page.waitForTimeout(120);
    const hit = B.page.locator('.stage__hit').first(); if (touch) await hit.tap(); else await hit.click();
    assert(await B.page.locator('.stage__panel').isVisible(), `${w}px: controles não abriram`);
    const before = await B.page.locator('.stage__ticket').boundingBox(); await B.page.getByRole('button', { name: 'Ampliar' }).click();
    assert((await B.page.locator('.stage__ticket').boundingBox()).width > before.width * 1.4, 'não ampliou');
    const fits = await B.page.evaluate(() => { const p = document.querySelector('.stage__panel').getBoundingClientRect(), n = document.querySelector('.editor__nav').getBoundingClientRect(); return n.top - p.bottom; });
    assert(fits >= 0, `${w}px: controles cobertos pela barra (${fits}px)`);
    await B.page.screenshot({ path: `${OUT}estilo-${w}-ampliado.png` });
    await B.ctx.close();
  }
});

await test('Teclado: mover, pular o texto e remover um enfeite', async () => {
  await toStyle(page, main); await tab(page, 'Enfeites');
  const hit = page.locator('.stage__hit').first(); await hit.focus();
  const x = () => hit.evaluate((b) => parseFloat(b.style.left)); const x0 = await x();
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(80); assert((await x()) < x0, 'seta não moveu');
  await page.keyboard.press('Enter'); assert(await page.locator('.stage__panel').isVisible(), 'Enter não abriu os controles');
  await page.keyboard.press('Delete'); await page.waitForTimeout(80); assert((await page.locator('.stage__hit').count()) === 3, 'Delete não removeu');
  await page.getByRole('button', { name: 'Descartar' }).click(); await page.getByRole('button', { name: 'Descartar', exact: true }).last().click();
});

await test('Offline: a etapa Estilo funciona sem rede', async () => {
  const B = await open(390), id = await seedTicket(B.page);
  await B.page.evaluate(() => navigator.serviceWorker.ready); await B.page.reload({ waitUntil: 'networkidle' });
  await B.ctx.setOffline(true); await B.page.reload(); await toStyle(B.page, id);
  await tab(B.page, 'Texturas'); await B.page.getByRole('radio', { name: 'Zebra' }).check(); await tab(B.page, 'Enfeites'); await add(B.page, 'Cerejas'); await save(B.page);
  const m = await stored(B.page, id); assert(m.style.texture.kind === 'zebra' && m.decor[0].kind === 'cherries', 'não salvou offline');
  await B.ctx.setOffline(false); await B.ctx.close();
});

await test('Nenhuma requisição para fora do site e nenhum erro no console', async () => { assert(!foreign.length, foreign[0]); assert(!errors.length, errors[0]); });

writeFileSync(OUT + 'results-estilo.json', JSON.stringify({ when: new Date().toISOString(), browser: browser.version(), results }, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} testes passaram. Erros de console: ${errors.length}`);
await browser.close(); server.close(); process.exit(failed ? 1 : 0);
