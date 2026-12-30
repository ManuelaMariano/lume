// lume. — MODELO CENTRAL DO INGRESSO.
// Um único cálculo de layout (unidades 900×300, proporção 3:1) alimenta:
//  • a tela (SVG vetorial),  • PNG/JPEG (Canvas),  • impressão e PDF (Canvas em 300 ppp).
// Qualquer ajuste visual do ingresso deve ser feito aqui.
import { formatDateDots, formatDateLong, hashString, seededRandom, safeHttpUrl, urlHost } from './utils.js';
import { STAR_PATH } from './art.js';
import qrcode from '../vendor/qrcode.js';
import { croppedPhotoURL, getBitmap, renderCroppedPhoto, DEFAULT_CROP } from './photos.js';
import { isHex, mix, contrast, readable, isDark } from './color.js';
import { sceneToSVG, sceneToCanvas } from './scene.js';
import { textureNodes, TEXTURES, TEXTURE_AREAS, DEFAULT_INTENSITY } from './textures.js';
import { sanitizeDecor, decorNodes, decorMatrix, settle } from './decor.js';

export const TW = 900, TH = 300; // unidades do ingresso
export const PHOTO_ASPECT = 448 / 276;

export const THEMES = {
  'purple-dream': { name: 'Purple Dream', paper: '#DCC5FF', paperBack: '#EBDDFF', stub: '#FFFFFF', border: '#7209B7', ink: '#330047', accent: '#7209B7', soft: '#931DDB' },
  'pink-gloss': { name: 'Pink Gloss', paper: '#FFD1EC', paperBack: '#FFE4F4', stub: '#FFFFFF', border: '#C2187A', ink: '#4A0030', accent: '#C2187A', soft: '#E0479E' },
  'blue-pop': { name: 'Blue Pop', paper: '#CFE2FF', paperBack: '#E2EEFF', stub: '#FFFFFF', border: '#1E56D8', ink: '#0A1F4D', accent: '#1E56D8', soft: '#3D7BF2' },
  'silver-star': { name: 'Silver Star', paper: '#E4E4EC', paperBack: '#F0F0F5', stub: '#FFFFFF', border: '#6E6E82', ink: '#1F1F2B', accent: '#56566A', soft: '#8A8AA0' },
  midnight: { name: 'Midnight', paper: '#2A0A3E', paperBack: '#1E062D', stub: '#F2EAFF', border: '#931DDB', ink: '#F2EAFF', accent: '#C9A2FF', soft: '#B57BFF', stubInk: '#330047' },
  lavender: { name: 'Lavender', paper: '#F2EAFF', paperBack: '#F8F3FF', stub: '#FFFFFF', border: '#931DDB', ink: '#330047', accent: '#7209B7', soft: '#931DDB' },
  // Paletas da cartela Y2K (v0.3). `detail` colore pino, picote e número; nos temas acima esses itens seguem o original.
  chiclete: { name: 'Chiclete', paper: '#FFD6ED', paperBack: '#FFE9F5', stub: '#FFF5FB', border: '#DD157D', ink: '#5A0033', accent: '#C00F6B', soft: '#DD157D', detail: '#DD157D', stubInk: '#5A0033' },
  'uva-eletrica': { name: 'Uva Elétrica', paper: '#8427FF', paperBack: '#EBD6FF', stub: '#EBD6FF', border: '#5310B8', ink: '#FFFFFF', inkBack: '#2E0A66', accent: '#6A14DB', soft: '#EBD6FF', detail: '#EBD6FF', stubInk: '#3A0A85' },
  'ceu-de-gel': { name: 'Céu de Gel', paper: '#C2E8FF', paperBack: '#E0F3FF', stub: '#F4FBFF', border: '#2549E9', ink: '#0B1C6B', accent: '#2549E9', soft: '#2549E9', detail: '#2549E9', stubInk: '#0B1C6B' },
  cereja: { name: 'Cereja', paper: '#81002D', paperBack: '#FFE6F0', stub: '#FFD4E7', border: '#540019', ink: '#FFEAF3', inkBack: '#4A0019', accent: '#81002D', soft: '#FFD4E7', detail: '#FFD4E7', stubInk: '#81002D' },
  piscina: { name: 'Água de Piscina', paper: '#55E4DF', paperBack: '#D3F8F6', stub: '#EFFFFE', border: '#00435C', ink: '#00303F', accent: '#00435C', soft: '#00435C', detail: '#00435C', stubInk: '#00435C' },
  'cyber-lime': { name: 'Cyber Lime', paper: '#C5FF36', paperBack: '#EEFFC4', stub: '#151318', border: '#151318', ink: '#151318', accent: '#3E5200', soft: '#151318', detail: '#151318', stubInk: '#C5FF36' },
  pessego: { name: 'Pêssego Pop', paper: '#FFD4B5', paperBack: '#FFEBDD', stub: '#FFF8F2', border: '#FF6259', ink: '#5C1A12', accent: '#B8322A', soft: '#FF6259', detail: '#D9433A', stubInk: '#5C1A12' },
  menta: { name: 'Menta', paper: '#CCF7DD', paperBack: '#E7FCEF', stub: '#F8FFFA', border: '#155B53', ink: '#0E3F39', accent: '#155B53', soft: '#155B53', detail: '#155B53', stubInk: '#0E3F39' },
  perola: { name: 'Pérola', paper: '#FFFDF7', paperBack: '#FFFEFB', stub: '#BEAEF8', border: '#BEAEF8', ink: '#3B2A7A', accent: '#6A50CC', soft: '#BEAEF8', detail: '#8E78EA', stubInk: '#2A1C5E' },
  grafite: { name: 'Grafite', paper: '#24242C', paperBack: '#EDEEF6', stub: '#DFE1EF', border: '#8D90A8', ink: '#F5F6FC', inkBack: '#24242C', accent: '#4A4B60', soft: '#DFE1EF', detail: '#DFE1EF', stubInk: '#24242C' },
  'pink-noturno': { name: 'Pink Noturno', paper: '#17101E', paperBack: '#FFE3F5', stub: '#FF54C3', border: '#FF54C3', ink: '#FFE9F7', inkBack: '#17101E', accent: '#B01380', soft: '#FF54C3', detail: '#FF54C3', stubInk: '#17101E' },
  'por-do-sol': { name: 'Pôr do Sol', paper: '#FF995B', paperBack: '#FFE4D3', stub: '#FFEFE4', border: '#D5268B', ink: '#4A0A2E', accent: '#B31671', soft: '#D5268B', detail: '#A3125F', stubInk: '#4A0A2E' },
};
/** Cores que a pessoa pode trocar uma a uma em “Ajustar cores”. */
export const COLOR_PARTS = { paper: 'Fundo', stub: 'Canhoto', border: 'Borda', ink: 'Texto', accent: 'Detalhes' };

/** Cores finais do ingresso: tema + ajustes. Sem ajustes, devolve o tema exatamente como foi definido. */
export function resolveColors(m) {
  const th = Object.hasOwn(THEMES, m.theme) ? THEMES[m.theme] : THEMES['purple-dream'], c = m.style?.colors;
  const own = Object.fromEntries(Object.keys(COLOR_PARTS).filter((k) => isHex(c?.[k])).map((k) => [k, c[k].toUpperCase()]));
  if (!Object.keys(own).length) return th;
  const out = { ...th, ...own };
  if (own.paper) out.paperBack = mix(own.paper, '#FFFFFF', isDark(own.paper) ? 0.9 : 0.5);
  // Quem não foi escolhido à mão acompanha o fundo novo, para o texto continuar legível.
  if (!own.ink) out.ink = readable(th.ink, out.paper);
  out.inkBack = readable(own.ink || th.inkBack || th.ink, out.paperBack);
  if (own.accent) { out.soft = own.accent; out.detail = own.accent; } else if (own.paper) out.detail = readable(th.detail || th.ink, out.paper, 3);
  out.accent = readable(out.accent, out.paperBack);
  if (own.stub) out.stubInk = readable(th.stubInk || '#111111', own.stub, 7);
  return out;
}
/** O texto escolhido tem contraste suficiente sobre o papel? */
export function lowContrast(m) { const c = resolveColors(m); return contrast(c.ink, c.paper) < 4.5; }

/** Semente fixa do ingresso: os brilhos ficam no mesmo lugar ao reabrir e ao imprimir. */
export const seedOf = (m) => (Number.isInteger(m.seed) && m.seed > 0 ? m.seed : hashString(m.id || 'lume'));
/** Acabamento válido ou null (liso). */
export function textureOf(m) {
  const t = m.style?.texture;
  if (!t || t.kind === 'none' || !Object.hasOwn(TEXTURES, t.kind)) return null;
  return { kind: t.kind, intensity: typeof t.intensity === 'number' && Number.isFinite(t.intensity) ? Math.min(100, Math.max(5, Math.round(t.intensity))) : DEFAULT_INTENSITY, area: Object.hasOwn(TEXTURE_AREAS, t.area) ? t.area : 'both' };
}
export const FONTS = {
  poppins: { label: 'Clássica', family: 'Poppins', weight: 800, style: 'normal' },
  italic: { label: 'Itálica', family: 'Poppins', weight: 800, style: 'italic' },
  doto: { label: 'Digital', family: 'Doto', weight: 900, style: 'normal' },
};
export const STICKERS = {
  star: { label: 'Estrela na foto' },
  sparkles: { label: 'Brilhos' },
  heart: { label: 'Coração' },
};
export const BORDERS = { regular: { label: 'Normal', w: 6 }, fine: { label: 'Fina', w: 3 }, bold: { label: 'Grossa', w: 10 } };

// ---------- Contorno com picote e recortes semicirculares ----------
function shapePath(perfX) {
  const r = 22, n = 14, pn = 12, L = 3, R = 897, T = 3, B = 297;
  return `M${L + r} ${T}H${perfX - pn}A${pn} ${pn} 0 0 0 ${perfX + pn} ${T}H${R - r}A${r} ${r} 0 0 1 ${R} ${T + r}` +
    `V${150 - n}A${n} ${n} 0 0 0 ${R} ${150 + n}V${B - r}A${r} ${r} 0 0 1 ${R - r} ${B}` +
    `H${perfX + pn}A${pn} ${pn} 0 0 0 ${perfX - pn} ${B}H${L + r}A${r} ${r} 0 0 1 ${L} ${B - r}` +
    `V${150 + n}A${n} ${n} 0 0 0 ${L} ${150 - n}V${T + r}A${r} ${r} 0 0 1 ${L + r} ${T}Z`;
}
const roundRectPath = (x, y, w, h, r) =>
  `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;

const ICON_PATHS = {
  pin: ['M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z', 'M14.3 10a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 0 1 4.6 0z'],
  clock: ['M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z', 'M12 7.5V12l3 2'],
  people: ['M12.2 9a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 0 1 6.4 0z', 'M3.5 19c.9-3 3-4.5 5.5-4.5s4.6 1.5 5.5 4.5', 'M19.5 9.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z', 'M16.5 14.6c2 .2 3.4 1.6 4 4'],
  music: ['M9 18V6l11-2v12', 'M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z', 'M20 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z'],
  heart: ['M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z'],
};

// ---------- Medição de texto (compartilhada) ----------
let mctx;
const fontStr = (f) => `${f.style === 'italic' ? 'italic ' : ''}${f.weight} ${f.size}px "${f.family}"`;
function measure(text, f) {
  mctx = mctx || document.createElement('canvas').getContext('2d');
  mctx.font = fontStr(f);
  const w = mctx.measureText(text).width;
  return w + (f.ls || 0) * Math.max(0, [...text].length - 1);
}
function ellipsize(text, f, maxW) {
  if (measure(text, f) <= maxW) return { text, cut: false };
  let lo = 0, hi = text.length;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (measure(text.slice(0, mid).trimEnd() + '…', f) <= maxW) lo = mid; else hi = mid - 1; }
  return { text: text.slice(0, lo).trimEnd() + '…', cut: true };
}
/** Quebra em linhas; palavras maiores que a largura são partidas por caractere. */
function wrap(text, f, maxW) {
  const lines = [];
  for (const para of String(text).split(/\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = '';
    for (let w of words) {
      while (measure(w, f) > maxW) {
        let i = w.length; while (i > 1 && measure(w.slice(0, i), f) > maxW) i--;
        if (line) { lines.push(line); line = ''; }
        lines.push(w.slice(0, i)); w = w.slice(i);
      }
      const cand = line ? `${line} ${w}` : w;
      if (measure(cand, f) <= maxW) line = cand; else { lines.push(line); line = w; }
    }
    lines.push(line);
  }
  while (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

function barcodeBars(seedStr, y0, h) {
  const rnd = seededRandom(hashString(seedStr || 'lume'));
  const bars = []; let y = y0;
  while (y < y0 + h - 2) {
    const bh = [1.6, 2.4, 3.4, 5][Math.floor(rnd() * 4)];
    const gap = [1.6, 2.4, 3.2][Math.floor(rnd() * 3)];
    if (y + bh > y0 + h) break;
    bars.push({ y, h: bh }); y += bh + gap;
  }
  return bars;
}

export function memoryCode(m) {
  return m.demo ? 'DEMO' : `Nº ${String(m.number || 0).padStart(4, '0')}`;
}

function qrMatrix(url) {
  try {
    const q = qrcode(0, 'M'); q.addData(url); q.make();
    const n = q.getModuleCount();
    return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => q.isDark(r, c)));
  } catch { return null; }
}

/**
 * Calcula o layout completo. Retorna { front, back, warnings }.
 * Cada lado é uma lista de operações de desenho em unidades 900×300.
 */
export function layoutTicket(m, { categoryName = '', backStub = 'left' } = {}) {
  const th = resolveColors(m);
  const st = { font: 'poppins', filter: 'none', border: 'regular', barcode: true, qr: true, chrome: true, ...(m.style || {}) };
  const tf = FONTS[st.font] || FONTS.poppins;
  const bw = (BORDERS[st.border] || BORDERS.regular).w;
  const warnings = [];
  const stubInk = th.stubInk || '#111111';
  // Nas paletas novas o canhoto pode ter a cor da borda; nesse caso a marca usa a tinta do canhoto.
  const brandInk = th.detail && contrast(th.border, th.stub) < 3 ? stubInk : th.border;

  // ----- FRENTE -----
  const F = [];
  const perfF = 768;
  F.push({ t: 'shape', d: shapePath(perfF), paper: th.paper, stub: th.stub, stubSide: 'right', perfX: perfF, stroke: th.border, sw: bw });
  F.push({ t: 'photo', slot: m.coverPhotoId || null, x: 12, y: 12, w: 448, h: 276, r: 18, clipShape: shapePath(perfF) });
  const stickers = m.stickers || [];
  if (stickers.includes('star')) F.push({ t: 'star', x: 24, y: 22, size: 58, chrome: st.chrome, color: th.paper, fav: true });
  if (stickers.includes('sparkles')) { F.push({ t: 'star', x: 392, y: 214, size: 44, chrome: st.chrome, color: th.paper }); F.push({ t: 'star', x: 370, y: 250, size: 22, chrome: st.chrome, color: th.paper }); }
  if (stickers.includes('heart')) F.push({ t: 'icon', name: 'heart', x: 694, y: 20, size: 28, color: th.soft, fill: th.soft });

  const guard = []; // caixas de texto e códigos: nada de enfeite por cima, nem partículas de textura por baixo
  const detail = th.detail || th.ink;
  const x0 = 488, maxW = 756 - x0;
  const title = (m.title || 'Sem título').trim();
  const sizes = tf.family === 'Doto' ? [50, 44, 38, 33, 29, 25] : [64, 58, 52, 46, 40, 35, 31, 27];
  let tl = null, tsize = sizes[sizes.length - 1];
  for (const s of sizes) {
    const f = { ...tf, size: s, ls: tf.family === 'Poppins' ? -s * 0.03 : 0 };
    const lines = wrap(title, f, maxW);
    if (lines.length <= (s >= 52 ? 2 : 3)) { tl = lines; tsize = s; break; }
  }
  const tfont = { ...tf, size: tsize, ls: tf.family === 'Poppins' ? -tsize * 0.03 : 0 };
  if (!tl) {
    const lines = wrap(title, tfont, maxW);
    tl = lines.slice(0, 3);
    tl[2] = ellipsize(lines.slice(2).join(' '), tfont, maxW).text;
    warnings.push('O título é longo demais para a frente e foi abreviado. O texto completo aparece no verso.');
  }
  const place = (m.city || m.location || '').trim();
  const dateTxt = formatDateDots(m.date);
  const lh = tsize * 1.0;
  const cityF = { family: 'Poppins', weight: 600, size: 26, style: 'normal' };
  const dateF = { family: 'Doto', weight: 900, size: 33, style: 'normal', ls: 1 };
  const blockH = tl.length * lh + (place ? 18 + 30 : 0) + (dateTxt ? (place ? 12 : 20) + 34 : 0);
  let y = (TH - blockH) / 2 + tsize * 0.8;
  tl.forEach((line, i) => F.push({ t: 'text', x: x0, y: y + i * lh, text: line, font: tfont, fill: th.ink }));
  tl.forEach((line, i) => guard.push({ x: x0 - 2, y: y + i * lh - tsize * 0.76, w: measure(line, tfont) + 6, h: tsize * 1.02 }));
  y += (tl.length - 1) * lh;
  if (place) {
    y += 18 + 28;
    F.push({ t: 'icon', name: 'pin', x: x0 - 2, y: y - 24, size: 29, color: detail });
    const c = ellipsize(place, cityF, maxW - 36);
    F.push({ t: 'text', x: x0 + 36, y, text: c.text, font: cityF, fill: th.ink });
    guard.push({ x: x0 - 2, y: y - 25, w: measure(c.text, cityF) + 42, h: 33 });
  }
  if (dateTxt) {
    y += (place ? 12 : 20) + 34;
    // Data em matriz de pontos; os separadores são desenhados como pontos redondos (legíveis em qualquer tamanho).
    let dx = x0;
    const dy = y;
    dateTxt.split('.').forEach((part, i, arr) => {
      F.push({ t: 'text', x: dx, y, text: part, font: dateF, fill: th.ink, opacity: 0.88 });
      dx += measure(part, dateF);
      if (i < arr.length - 1) { F.push({ t: 'dot', x: dx + 6, y: y - 3, r: 3, fill: th.ink, opacity: 0.88 }); dx += 13; }
    });
    guard.push({ x: x0 - 2, y: dy - 26, w: dx - x0 + 6, h: 31, date: true });
  }
  F.push({ t: 'perf', x: perfF, y1: 22, y2: 278, color: th.detail || th.border });
  if (st.barcode) F.push({ t: 'barcode', x: 790, w: 74, bars: barcodeBars(m.id, 26, 248), color: stubInk });
  else F.push({ t: 'text', x: 832, y: 160, text: 'lume.', font: { family: 'Poppins', weight: 800, style: 'italic', size: 34 }, fill: brandInk, anchor: 'middle' });
  F.push({ t: 'text', x: 880, y: 232, text: memoryCode(m), font: { family: 'Doto', weight: 900, size: 13, style: 'normal', ls: 1.5 }, fill: stubInk, anchor: 'middle', rotate: -90, opacity: 0.75 });

  // Acabamento: entra logo depois do papel, portanto atrás da foto, dos textos e do código de barras.
  const tex = textureOf(m);
  const codeW = measure(memoryCode(m), { family: 'Doto', weight: 900, size: 13, style: 'normal', ls: 1.5 });
  const codes = [st.barcode ? { x: 788, y: 24, w: 78, h: 252 } : { x: 784, y: 130, w: 96, h: 42 }, { x: 872, y: 230 - codeW / 2, w: 16, h: codeW + 4 }];
  if (tex) {
    const nodes = [], seed = seedOf(m), opt = { accent: th.accent === th.paper ? th.border : (th.detail || th.accent), intensity: tex.intensity, seed };
    if (tex.area !== 'stub') {
      const bx = Math.max(...guard.map((b) => b.x + b.w)), y0 = Math.min(...guard.map((b) => b.y)), y1 = Math.max(...guard.map((b) => b.y + b.h));
      // O papel aparece em volta da foto e na coluna do texto.
      const veils = [{ x: x0, y: y0, w: bx - x0, h: y1 - y0 }], photo = { x: 17, y: 17, w: 438, h: 266 };
      nodes.push({ clip: 'M0 0H768V300H0Z', g: textureNodes(tex.kind, { ...opt, region: { x: 0, y: 0, w: 768, h: 300 }, base: th.paper, avoid: [...guard, photo], veils }) });
    }
    if (tex.area !== 'paper') nodes.push({ clip: 'M768 0H900V300H768Z', g: textureNodes(tex.kind, { ...opt, accent: contrast(opt.accent, th.stub) < 1.6 ? stubInk : opt.accent, region: { x: 768, y: 0, w: 132, h: 300 }, base: th.stub, avoid: codes.slice(1), veils: st.barcode ? [{ x: 790, y: 26, w: 74, h: 248 }, codes[1]] : codes, veilMin: 0.4 }) });
    F.splice(1, 0, { t: 'scene', nodes, clip: shapePath(perfF), texture: tex.kind });
  }

  // Enfeites: a posição guardada é respeitada; se um texto mudou e passou a ocupar o lugar, a peça encosta no espaço livre mais próximo.
  const guards = [...guard, ...codes, { x: 755, y: 0, w: 26, h: 300, perf: true }, { x: 0, y: 132, w: 20, h: 36 }, { x: 880, y: 132, w: 20, h: 36 },
    ...[[0, 0], [874, 0], [0, 274], [874, 274]].map(([x, yy]) => ({ x, y: yy, w: 26, h: 26 })),
    ...(stickers.includes('star') ? [{ x: 28, y: 26, w: 50, h: 50, fav: true }] : [])];
  for (const l of sanitizeDecor(m.decor)) {
    const fit = [l, { ...l, size: Math.min(l.size, 100) }].find((q) => settle(q, guards));
    if (!fit) continue;
    const layer = { ...fit, ...settle(fit, guards) };
    F.push({ t: 'scene', layer, nodes: [{ tf: decorMatrix(layer), g: decorNodes(l.kind) }] });
  }

  // ----- VERSO -----
  // Na tela (virada lateral), o canhoto fica à esquerda, como no papel virado de lado.
  // Na impressão frente e verso com virada pela borda superior, use backStub: 'right'.
  const B = [];
  const inkB = th.inkBack || th.ink;
  const stubRight = backStub === 'right';
  const perfB = stubRight ? 768 : 132;
  const stubCx = stubRight ? 832 : 68;
  B.push({ t: 'shape', d: shapePath(perfB), paper: th.paperBack, stub: th.stub, stubSide: stubRight ? 'right' : 'left', perfX: perfB, stroke: th.border, sw: bw });
  B.push({ t: 'perf', x: perfB, y1: 22, y2: 278, color: th.border });
  const url = safeHttpUrl(m.musicUrl);
  const qr = st.qr && url ? qrMatrix(url) : null;
  if (qr) {
    B.push({ t: 'rect', x: stubCx - 52, y: 70, w: 104, h: 104, r: 10, fill: '#FFFFFF' });
    B.push({ t: 'qr', x: stubCx - 47, y: 75, size: 94, m: qr, color: stubInk === '#111111' || contrast(stubInk, '#FFFFFF') < 7 ? '#1a0026' : stubInk });
    B.push({ t: 'text', x: stubCx, y: 198, text: 'aponte a câmera', font: { family: 'Poppins', weight: 600, size: 12, style: 'normal' }, fill: stubInk, anchor: 'middle', opacity: 0.7 });
  } else if (st.barcode) {
    B.push({ t: 'barcode', x: stubCx - 34, w: 68, bars: barcodeBars(`${m.id}-b`, 26, 214), color: stubInk });
  }
  B.push({ t: 'text', x: stubCx, y: 276, text: 'lume.', font: { family: 'Poppins', weight: 800, style: 'italic', size: 22 }, fill: brandInk, anchor: 'middle' });

  const extras = (m.photoIds || []).filter((id) => id && id !== m.coverPhotoId).slice(0, 2);
  const extrasX = stubRight ? 18 : 718;
  const bx0 = stubRight ? (extras.length ? 202 : 32) : 158;
  const bRight = stubRight ? 742 : (extras.length ? 700 : 872);
  const bW = bRight - bx0;
  if (extras.length === 1) B.push({ t: 'photo', slot: extras[0], x: extrasX, y: 18, w: 164, h: 264, r: 14, extra: true, clipShape: shapePath(perfB) });
  if (extras.length === 2) extras.forEach((id, i) => B.push({ t: 'photo', slot: id, x: extrasX, y: 18 + i * 136, w: 164, h: 128, r: 14, extra: true, clipShape: shapePath(perfB) }));

  const head = [memoryCode(m), categoryName || m.category].filter(Boolean).join('  ·  ').toUpperCase();
  let by = 46;
  B.push({ t: 'text', x: bx0, y: by, text: head, font: { family: 'Poppins', weight: 700, size: 15, style: 'normal', ls: 1.6 }, fill: th.accent });
  const btf = { ...tf, size: tf.family === 'Doto' ? 29 : 33, ls: tf.family === 'Poppins' ? -0.7 : 0 };
  const btl = wrap(title, btf, bW);
  const btShow = btl.slice(0, 2);
  if (btl.length > 2) { btShow[1] = ellipsize(btl.slice(1).join(' '), btf, bW).text; warnings.push('O título completo não coube no verso; ele aparece por inteiro na tela e na página complementar do PDF.'); }
  btShow.forEach((l, i) => B.push({ t: 'text', x: bx0, y: by + 38 + i * 34, text: l, font: btf, fill: inkB }));
  by += 38 + (btShow.length - 1) * 34 + 10;

  const metaF = { family: 'Poppins', weight: 600, size: 18, style: 'normal' };
  const metas = [];
  const longDate = formatDateLong(m.date);
  if (longDate) metas.push(['clock', m.time ? `${longDate} · ${m.time.replace(':', 'h')}` : longDate]);
  const where = [m.location, m.city].map((s) => (s || '').trim()).filter(Boolean).join(' · ');
  if (where) metas.push(['pin', where]);
  if (m.people?.length) metas.push(['people', m.people.join(', ')]);
  if (url) metas.push(['music', urlHost(url)]);
  for (const [ic, txt] of metas) {
    by += 27;
    B.push({ t: 'icon', name: ic, x: bx0 - 1, y: by - 18, size: 22, color: th.accent });
    B.push({ t: 'text', x: bx0 + 29, y: by, text: ellipsize(txt, metaF, bW - 29).text, font: metaF, fill: inkB });
  }
  const bodyF = { family: 'Poppins', weight: 500, size: 17, style: 'normal' };
  const quoteF = { family: 'Poppins', weight: 600, size: 17, style: 'italic' };
  const maxY = 286, blh = 23;
  let bodyLines = [];
  if (m.description?.trim()) bodyLines = wrap(m.description.trim(), bodyF, bW).map((t) => ({ t, f: bodyF }));
  if (m.quote?.trim()) bodyLines.push(...wrap(`“${m.quote.trim()}”`, quoteF, bW).map((t) => ({ t, f: quoteF, q: true })));
  if (bodyLines.length) {
    by += 12;
    const room = Math.max(0, Math.floor((maxY - by) / blh));
    let shown = bodyLines.slice(0, room);
    if (bodyLines.length > room) {
      if (shown.length) { const last = shown[shown.length - 1]; shown[shown.length - 1] = { ...last, t: ellipsize(`${last.t} …`, last.f, bW).text }; }
      warnings.push('A história não cabe inteira no verso impresso. Na tela ela aparece completa; o PDF ganha uma página complementar com o texto integral.');
    }
    shown.forEach((ln, i) => B.push({ t: 'text', x: bx0, y: by + 16 + i * blh, text: ln.t, font: ln.f, fill: inkB, opacity: ln.q ? 0.85 : 0.92 }));
  }
  return { front: F, back: B, warnings: [...new Set(warnings)], theme: th, overflow: warnings.length > 0, guards };
}

// ======================================================================
// Renderização em SVG (tela)
// ======================================================================
const NS = 'http://www.w3.org/2000/svg';
const sv = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) n.setAttribute(k, v); return n; };
let svgUid = 0;

/**
 * Gera <svg> do lado pedido. `photos` = Map id→registro de foto. Carrega fotos assíncronas.
 * opts.favorite: realça a estrela (apenas na tela).
 */
export function renderTicketSVG(memory, side, photos, { favorite = false, label, categoryName } = {}) {
  const lay = layoutTicket(memory, { categoryName });
  const ops = side === 'back' ? lay.back : lay.front;
  const uid = `t${++svgUid}`;
  const svg = sv('svg', { viewBox: `0 0 ${TW} ${TH}`, class: `ticket-svg ticket-svg--${side}`, role: 'img', 'aria-label': label || ticketAltText(memory, side) });
  const defs = sv('defs'); svg.append(defs);
  defs.innerHTML = `<linearGradient id="${uid}chr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".28" stop-color="#b9b9c6"/><stop offset=".5" stop-color="#ffffff"/><stop offset=".72" stop-color="#7c7c8c"/><stop offset="1" stop-color="#e9e9f2"/></linearGradient>
  <linearGradient id="${uid}fav" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6ff"/><stop offset=".45" stop-color="#d7a6ff"/><stop offset="1" stop-color="#8a2be2"/></linearGradient>
  <filter id="${uid}glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
  let shapeD = '';
  for (const op of ops) {
    if (op.t === 'shape') {
      shapeD = op.d;
      const cp = sv('clipPath', { id: `${uid}shape` }); cp.append(sv('path', { d: op.d })); defs.append(cp);
      svg.append(sv('path', { d: op.d, fill: op.paper }));
      const g = sv('g', { 'clip-path': `url(#${uid}shape)` });
      g.append(op.stubSide === 'right' ? sv('rect', { x: op.perfX, y: 0, width: TW - op.perfX, height: TH, fill: op.stub }) : sv('rect', { x: 0, y: 0, width: op.perfX, height: TH, fill: op.stub }));
      svg.append(g);
      svg.__stroke = sv('path', { d: op.d, fill: 'none', stroke: op.stroke, 'stroke-width': op.sw, 'stroke-linejoin': 'round' });
    } else if (op.t === 'scene') {
      const g = sv('g', { 'clip-path': op.clip ? `url(#${uid}shape)` : null, class: op.texture ? 'ticket-texture' : 'ticket-decor', 'data-layer': op.layer?.id });
      sceneToSVG(op.nodes, g, defs); svg.append(g);
    } else if (op.t === 'photo') {
      const id = `${uid}p${op.x}${op.y}`;
      const cp = sv('clipPath', { id }); cp.append(sv('path', { d: roundRectPath(op.x, op.y, op.w, op.h, op.r) })); defs.append(cp);
      const outer = sv('g', { 'clip-path': `url(#${uid}shape)` });
      const g = sv('g', { 'clip-path': `url(#${id})` });
      g.append(sv('rect', { x: op.x, y: op.y, width: op.w, height: op.h, fill: '#b9a2dc' }));
      const photo = op.slot && photos?.get(op.slot);
      if (photo) {
        const img = sv('image', { x: op.x, y: op.y, width: op.w, height: op.h, preserveAspectRatio: 'none' });
        g.append(img);
        const crop = memory.crops?.[op.slot] || DEFAULT_CROP;
        img.dataset.key = `${op.slot}|${JSON.stringify(crop)}|${memory.style?.filter || 'none'}`; // permite reaproveitar a imagem na prévia
        croppedPhotoURL(photo, crop, memory.style?.filter || 'none', Math.round(op.w * 2), Math.round(op.h * 2))
          .then((u) => img.setAttribute('href', u)).catch(() => {});
      } else {
        g.append(sv('path', { d: `M${op.x + op.w / 2 - 30} ${op.y + op.h / 2 + 20}l22-26 16 18 12-12 22 20z`, fill: '#fff', opacity: '.6' }));
      }
      outer.append(g); svg.append(outer);
    } else if (op.t === 'star') {
      const k = op.size / 100;
      const g = sv('g', { transform: `translate(${op.x} ${op.y}) scale(${k})`, class: op.fav ? 'ticket-fav-star' : null });
      const isFav = op.fav && favorite;
      const fill = isFav ? `url(#${uid}fav)` : op.chrome ? `url(#${uid}chr)` : op.color;
      g.append(sv('path', { d: STAR_PATH, fill, stroke: isFav ? '#6a00b8' : '#6f6f80', 'stroke-opacity': isFav ? '.9' : '.55', 'stroke-width': 2.2 / k > 6 ? 6 : 2.2 / k, filter: isFav ? `url(#${uid}glow)` : null }));
      if (op.chrome || isFav) g.append(sv('path', { d: 'M50 10C52 36 60 44 84 50 60 48 52 40 50 10Z', fill: '#fff', opacity: '.7' }));
      svg.append(g);
    } else if (op.t === 'text') {
      const f = op.font;
      const tAttrs = { x: op.x, y: op.y, fill: op.fill, 'font-family': `${f.family}, sans-serif`, 'font-weight': f.weight, 'font-style': f.style, 'font-size': f.size, 'letter-spacing': f.ls || null, 'text-anchor': op.anchor === 'middle' ? 'middle' : null, opacity: op.opacity ?? null };
      if (op.rotate) { tAttrs.transform = `rotate(${op.rotate} ${op.x} ${op.y})`; tAttrs['dominant-baseline'] = 'middle'; }
      const t = sv('text', tAttrs); t.textContent = op.text; svg.append(t);
    } else if (op.t === 'icon') {
      const k = op.size / 24;
      const g = sv('g', { transform: `translate(${op.x} ${op.y}) scale(${k})`, fill: op.fill || 'none', stroke: op.color, 'stroke-width': 2.1, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      ICON_PATHS[op.name].forEach((d) => g.append(sv('path', { d })));
      svg.append(g);
    } else if (op.t === 'perf') {
      svg.append(sv('line', { x1: op.x, y1: op.y1, x2: op.x, y2: op.y2, stroke: op.color, 'stroke-width': 3.6, 'stroke-linecap': 'round', 'stroke-dasharray': '0 9' }));
    } else if (op.t === 'barcode') {
      const g = sv('g', { fill: op.color });
      op.bars.forEach((b) => g.append(sv('rect', { x: op.x, y: b.y.toFixed(2), width: op.w, height: b.h })));
      svg.append(g);
    } else if (op.t === 'dot') {
      svg.append(sv('circle', { cx: op.x, cy: op.y, r: op.r, fill: op.fill, opacity: op.opacity ?? null }));
    } else if (op.t === 'rect') {
      svg.append(sv('path', { d: roundRectPath(op.x, op.y, op.w, op.h, op.r), fill: op.fill }));
    } else if (op.t === 'qr') {
      const n = op.m.length, cell = op.size / n;
      let d = '';
      op.m.forEach((row, r) => row.forEach((on, c) => { if (on) d += `M${(op.x + c * cell).toFixed(2)} ${(op.y + r * cell).toFixed(2)}h${cell.toFixed(2)}v${cell.toFixed(2)}h-${cell.toFixed(2)}z`; }));
      svg.append(sv('path', { d, fill: op.color, 'shape-rendering': 'crispEdges' }));
    }
  }
  if (svg.__stroke) svg.append(svg.__stroke);
  return svg;
}

export function ticketAltText(m, side = 'front') {
  if (side === 'back') return `Verso do ingresso ${m.title || ''}. ${m.description || ''}`.trim();
  return `Ingresso “${m.title || 'Sem título'}”${m.city ? `, ${m.city}` : ''}${m.date ? `, ${formatDateDots(m.date)}` : ''}`;
}

// ======================================================================
// Renderização em Canvas (PNG, JPEG, impressão, PDF)
// ======================================================================
export async function ensureFonts() {
  if (!document.fonts) return;
  const specs = ['800 40px Poppins', 'italic 800 40px Poppins', '600 20px Poppins', '500 20px Poppins', '700 20px Poppins', 'italic 600 20px Poppins', '900 30px Doto'];
  await Promise.all(specs.map((s) => document.fonts.load(s, 'lume ÁÉçã 0123').catch(() => {})));
  await document.fonts.ready;
}

/**
 * Desenha um lado do ingresso num canvas com largura widthPx.
 * quality: 'original' usa o arquivo original (impressão/exportação).
 */
export async function renderTicketCanvas(memory, side, photos, widthPx, { quality = 'original', categoryName, background, backStub = 'left' } = {}) {
  await ensureFonts();
  const lay = layoutTicket(memory, { categoryName, backStub });
  const ops = side === 'back' ? lay.back : lay.front;
  const k = widthPx / TW;
  const c = document.createElement('canvas');
  c.width = Math.round(widthPx); c.height = Math.round(widthPx / 3);
  const ctx = c.getContext('2d');
  if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.scale(k, k);
  const chrome = (size) => {
    const g = ctx.createLinearGradient(0, 0, 100, 100);
    [[0, '#ffffff'], [0.28, '#b9b9c6'], [0.5, '#ffffff'], [0.72, '#7c7c8c'], [1, '#e9e9f2']].forEach(([o, col]) => g.addColorStop(o, col));
    return g;
  };
  let stroke = null, shape = null;
  for (const op of ops) {
    if (op.t === 'shape') {
      shape = new Path2D(op.d);
      ctx.fillStyle = op.paper; ctx.fill(shape);
      ctx.save(); ctx.clip(shape); ctx.fillStyle = op.stub;
      if (op.stubSide === 'right') ctx.fillRect(op.perfX, 0, TW - op.perfX, TH); else ctx.fillRect(0, 0, op.perfX, TH);
      ctx.restore();
      stroke = op;
    } else if (op.t === 'scene') {
      ctx.save(); if (op.clip) ctx.clip(shape); sceneToCanvas(ctx, op.nodes); ctx.restore();
    } else if (op.t === 'photo') {
      ctx.save(); ctx.clip(shape); ctx.clip(new Path2D(roundRectPath(op.x, op.y, op.w, op.h, op.r)));
      ctx.fillStyle = '#b9a2dc'; ctx.fillRect(op.x, op.y, op.w, op.h);
      const photo = op.slot && photos?.get(op.slot);
      if (photo) {
        const bmp = await getBitmap(photo, quality);
        const pw = Math.max(1, Math.round(op.w * k)), ph = Math.max(1, Math.round(op.h * k));
        const { canvas } = renderCroppedPhoto(bmp, memory.crops?.[op.slot] || DEFAULT_CROP, memory.style?.filter || 'none', pw, ph);
        ctx.drawImage(canvas, op.x, op.y, op.w, op.h);
      }
      ctx.restore();
    } else if (op.t === 'star') {
      ctx.save(); ctx.translate(op.x, op.y); ctx.scale(op.size / 100, op.size / 100);
      const p = new Path2D(STAR_PATH);
      ctx.fillStyle = op.chrome ? chrome() : op.color; ctx.fill(p);
      ctx.strokeStyle = 'rgba(111,111,128,.55)'; ctx.lineWidth = Math.min(6, 2.2 / (op.size / 100)); ctx.stroke(p);
      if (op.chrome) { ctx.globalAlpha = 0.7; ctx.fillStyle = '#fff'; ctx.fill(new Path2D('M50 10C52 36 60 44 84 50 60 48 52 40 50 10Z')); }
      ctx.restore();
    } else if (op.t === 'text') {
      ctx.save();
      const f = op.font;
      ctx.font = fontStr(f); ctx.fillStyle = op.fill; ctx.globalAlpha = op.opacity ?? 1;
      ctx.textAlign = op.anchor === 'middle' ? 'center' : 'left';
      if ('letterSpacing' in ctx) ctx.letterSpacing = `${f.ls || 0}px`;
      if (op.rotate) { ctx.translate(op.x, op.y); ctx.rotate((op.rotate * Math.PI) / 180); ctx.textBaseline = 'middle'; ctx.fillText(op.text, 0, 0); }
      else { ctx.textBaseline = 'alphabetic'; ctx.fillText(op.text, op.x, op.y); }
      ctx.restore();
    } else if (op.t === 'icon') {
      ctx.save(); ctx.translate(op.x, op.y); ctx.scale(op.size / 24, op.size / 24);
      ctx.strokeStyle = op.color; ctx.lineWidth = 2.1; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ICON_PATHS[op.name].forEach((d) => { const p = new Path2D(d); if (op.fill) { ctx.fillStyle = op.fill; ctx.fill(p); } ctx.stroke(p); });
      ctx.restore();
    } else if (op.t === 'perf') {
      ctx.fillStyle = op.color;
      for (let yy = op.y1; yy <= op.y2; yy += 9) { ctx.beginPath(); ctx.arc(op.x, yy, 1.8, 0, Math.PI * 2); ctx.fill(); }
    } else if (op.t === 'barcode') {
      ctx.fillStyle = op.color; op.bars.forEach((b) => ctx.fillRect(op.x, b.y, op.w, b.h));
    } else if (op.t === 'dot') {
      ctx.save(); ctx.globalAlpha = op.opacity ?? 1; ctx.fillStyle = op.fill; ctx.beginPath(); ctx.arc(op.x, op.y, op.r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    } else if (op.t === 'rect') {
      ctx.fillStyle = op.fill; ctx.fill(new Path2D(roundRectPath(op.x, op.y, op.w, op.h, op.r)));
    } else if (op.t === 'qr') {
      const n = op.m.length, cell = op.size / n;
      ctx.fillStyle = op.color;
      op.m.forEach((row, r) => row.forEach((on, cc) => { if (on) ctx.fillRect(op.x + cc * cell, op.y + r * cell, cell + 0.02, cell + 0.02); }));
    }
  }
  if (stroke) { ctx.strokeStyle = stroke.stroke; ctx.lineWidth = stroke.sw; ctx.lineJoin = 'round'; ctx.stroke(shape); }
  return c;
}

/** Texto integral para página complementar / leitura acessível. */
export function fullTextOf(m, categoryName) {
  const parts = [m.title, [formatDateLong(m.date), m.time].filter(Boolean).join(' · '), [m.location, m.city].filter(Boolean).join(' · '),
    categoryName || m.category, m.people?.length ? `Com: ${m.people.join(', ')}` : '', m.description, m.quote ? `“${m.quote}”` : '', safeHttpUrl(m.musicUrl)];
  return parts.filter(Boolean);
}
