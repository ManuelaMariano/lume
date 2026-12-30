// Gera a comparação do estilo Y2K: original + quatro combinações, com a mesma foto, recorte, título, cidade e data.
// Uso: node tests/comparacao.mjs [pasta de saída]   (padrão: tests/output/comparacao)
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startServer } from '../tools/serve.mjs';
const OUT = process.argv[2] || fileURLToPath(new URL('output/comparacao', import.meta.url)); mkdirSync(OUT, { recursive: true });
const server = await startServer(8130), browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
await page.goto('http://localhost:8130/lume/', { waitUntil: 'networkidle' });
const files = await page.evaluate(async () => {
  const T = await import('./js/tickets.js'), { importPhoto } = await import('./js/photos.js');
  const ph = await importPhoto(new File([await (await fetch('./assets/demo/por-do-sol.jpg')).blob()], 'foto.jpg', { type: 'image/jpeg' })); ph.id = 'foto';
  const photos = new Map([['foto', ph]]);
  const base = { id: 'comparacao', number: 12, title: 'Fim de tarde', city: 'Ubatuba', date: '2026-08-08', coverPhotoId: 'foto', photoIds: ['foto'], crops: {}, seed: 20000808, stickers: ['star'], style: {}, theme: 'purple-dream' };
  const L = (kind, x, y, size, rot = 0, flip = false) => ({ kind, x, y, size, rot, flip });
  const looks = {
    '0-original': { name: 'Original' },
    '1-lilas-holografico': { name: 'Lilás holográfico, borboleta de gel e estrelas prateadas', texture: { kind: 'holo', intensity: 70, area: 'both' }, decor: [L('butterfly', 404, 66, 118, 12), L('star-puffy', 716, 216, 52, -10), L('star-puffy', 690, 262, 34, 14)] },
    '2-rosa-chiclete': { name: 'Rosa chiclete, glitter fino, laço de cetim e strass', theme: 'chiclete', texture: { kind: 'glitter', intensity: 60, area: 'both' }, decor: [L('bow', 412, 72, 124, 8), L('strass', 566, 266, 122, 0)] },
    '3-grafite-cromado': { name: 'Grafite cromado, coração de metal e dois detalhes pink', theme: 'grafite', texture: { kind: 'chrome', intensity: 75, area: 'both' }, decor: [L('heart-metal', 408, 230, 104, -12), L('heart-gel', 716, 214, 44, 12), L('flower', 392, 52, 58, -8)] },
    '4-azul-jeans': { name: 'Azul bebê jeans, CD furta-cor e cursor pixelado', theme: 'ceu-de-gel', texture: { kind: 'jeans', intensity: 60, area: 'both' }, decor: [L('cd', 402, 74, 116, 0), L('px-cursor', 716, 236, 62, 0)] },
  };
  const out = {}, W = 1500, H = W / 3, cs = [];
  for (const [k, v] of Object.entries(looks)) {
    const m = { ...base, ...(v.theme ? { theme: v.theme } : {}), style: v.texture ? { texture: v.texture } : {}, decor: (v.decor || []).map((d, z) => ({ ...d, id: `e${z}`, z })) };
    const c = await T.renderTicketCanvas(m, 'front', photos, W); cs.push([v.name, c]); out[k] = c.toDataURL('image/png').split(',')[1];
  }
  // Original à esquerda; as quatro combinações em duas colunas ao lado.
  const k = 0.62, w = W * k, h = H * k, gap = 46, cap = 50, pad = 60, s = document.createElement('canvas'); s.width = pad * 2 + w * 3 + gap * 2; s.height = pad * 2 + (h + cap) * 2 + gap;
  const g = s.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, s.width, s.height); g.fillStyle = '#330047'; g.font = '700 25px Poppins'; g.imageSmoothingQuality = 'high';
  cs.forEach(([name, c], i) => { const col = i ? 1 + ((i - 1) % 2) : 0, row = i ? Math.floor((i - 1) / 2) : 0.5, x = pad + col * (w + gap), y = pad + row * (h + cap + gap); g.fillText(name, x + 4, y + 26); g.drawImage(c, x, y + cap - 8, w, h); });
  out['comparacao'] = s.toDataURL('image/png').split(',')[1];
  const v = document.createElement('canvas'); v.width = 1080; v.height = 40 + cs.length * (333 + 74); const q = v.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, v.width, v.height); q.fillStyle = '#330047'; q.font = '700 27px Poppins'; q.imageSmoothingQuality = 'high';
  cs.forEach(([name, c], i) => { const y = 30 + i * 407; q.fillText(name, 42, y + 28); q.drawImage(c, 40, y + 44, 1000, 333); }); out['comparacao-celular'] = v.toDataURL('image/png').split(',')[1];
  return out;
});
for (const [n, d] of Object.entries(files)) writeFileSync(`${OUT}/${n}.png`, Buffer.from(d, 'base64'));
await browser.close(); server.close(); console.log(OUT);
