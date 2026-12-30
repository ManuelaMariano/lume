// lume. — cartela de enfeites Y2K. Desenhos vetoriais originais, em uma grade de 100 × 100.
// Cada peça tem: sil (silhueta, que vira o contorno branco de adesivo), box (área ocupada) e nodes (o desenho).
import { clamp } from './utils.js';
import { lin, rad, circle, rrect, star, spark, heart } from './scene.js';

export const DECOR_GROUPS = { chrome: 'Cromados', cute: 'Fofos', y2k: 'Anos 2000', shine: 'Brilhos', pixel: 'Pixel art' };
export const DECOR_MIN = 22, DECOR_MAX = 170, DECOR_LIMIT = 40;

const CHROME = (x1 = 15, y1 = 10, x2 = 85, y2 = 92) => lin(x1, y1, x2, y2, [0, '#FFFFFF'], [0.2, '#C9CBE2'], [0.36, '#FFFFFF'], [0.52, '#8286A6'], [0.62, '#5F6286'], [0.74, '#D9DBF0'], [0.88, '#FFFFFF'], [1, '#A6A9C6']);
const CHROME_IN = (x1 = 80, y1 = 85, x2 = 25, y2 = 15) => lin(x1, y1, x2, y2, [0, '#FFFFFF'], [0.3, '#B9BCD8'], [0.5, '#F6F6FF'], [0.72, '#9FA3C4'], [1, '#F2F2FF']);
const EDGE = '#4C4E72';
const gl = (d, o = 0.9) => ({ d, fill: '#FFFFFF', o });
const ln = (d, stroke, sw = 2, o) => ({ d, stroke, sw, o });
const HEART = heart(50, 50, 40), STAR = star(50, 53, 41, 20.5);

// ---------- Pixel art: desenhos em texto, um caractere por quadradinho ----------
function pixels(rows, colors) {
  const h = rows.length, w = Math.max(...rows.map((r) => r.length)), s = 88 / Math.max(w, h), x0 = 50 - (w * s) / 2, y0 = 50 - (h * s) / 2, by = {};
  let sil = '';
  rows.forEach((row, y) => { for (let x = 0; x < row.length;) { const c = row[x]; let n = 1; while (row[x + n] === c) n++; if (c !== '.') { by[c] = (by[c] || '') + rrect(x0 + x * s, y0 + y * s, n * s + 0.25, s + 0.25); sil += rrect(x0 + x * s, y0 + y * s, n * s, s); } x += n; } });
  return { sil: [sil], box: [x0, y0, x0 + w * s, y0 + h * s], nodes: Object.entries(by).map(([c, d]) => ({ d, fill: colors[c] })) };
}

const sector = (a, w, r0, r1) => { const p = (q, r) => `${(50 + Math.cos(q) * r).toFixed(2)} ${(50 + Math.sin(q) * r).toFixed(2)}`; return `M${p(a, r0)}L${p(a, r1)}A${r1} ${r1} 0 0 1 ${p(a + w, r1)}L${p(a + w, r0)}A${r0} ${r0} 0 0 0 ${p(a, r0)}Z`; };
const CD_COLORS = ['#FFC2E8', '#E6C7FF', '#BFD0FF', '#BDF1F6', '#D3F8D8', '#FFF4BF', '#FFD8C2', '#FFFFFF'];

const gem = (cx, cy, r, a, b, c) => [
  { d: circle(cx, cy, r), fill: rad(cx, cy, r, '#FFFFFF', a, b), stroke: c, sw: r * 0.12 },
  { d: star(cx, cy, r * 0.92, r * 0.5, 8, 0), fill: lin(cx - r, cy - r, cx + r, cy + r, '#FFFFFF', a, b, '#FFFFFF'), o: 0.75 },
  { d: star(cx, cy, r * 0.5, r * 0.47, 4, 22.5), fill: lin(cx - r / 2, cy - r / 2, cx + r / 2, cy + r / 2, '#FFFFFF', a) },
  gl(circle(cx - r * 0.38, cy - r * 0.42, r * 0.2)),
];
const crystal = (cx, top, w, h, a, b, c) => {
  const l = cx - w / 2, r = cx + w / 2, s = top + h * 0.24, e = top + h, m1 = cx - w * 0.16, m2 = cx + w * 0.2;
  return [
    { d: `M${cx} ${top}L${r} ${s}V${e - h * 0.12}L${cx} ${e}L${l} ${e - h * 0.12}V${s}Z`, fill: lin(l, top, r, e, '#FFFFFF', a, b), stroke: c, sw: 1.6 },
    { d: `M${cx} ${top}L${m1} ${s + 3}V${e - 3}L${l} ${e - h * 0.12}V${s}Z`, fill: '#FFFFFF', o: 0.5 },
    { d: `M${m2} ${s + 3}L${r} ${s}V${e - h * 0.12}L${m2} ${e - 4}Z`, fill: b, o: 0.65 },
    ln(`M${l} ${s}L${m1} ${s + 3}H${m2}L${r} ${s}M${m1} ${s + 3}V${e - 3}M${m2} ${s + 3}V${e - 4}`, '#FFFFFF', 1.1, 0.9),
  ];
};
const bubble = (x, y, r) => [
  { d: circle(x, y, r), fill: rad(x, y, r, [0, 'rgba(255,255,255,.55)'], [0.6, 'rgba(214,232,255,.65)'], [0.85, 'rgba(226,186,255,.85)'], [1, 'rgba(255,168,224,.95)']), stroke: '#B58BE6', sw: 1.1 },
  gl(circle(x - r * 0.36, y - r * 0.4, r * 0.24, r * 0.17)), ln(`M${x + r * 0.2} ${y + r * 0.68}A${r * 0.72} ${r * 0.72} 0 0 0 ${x + r * 0.68} ${y + r * 0.2}`, '#FFFFFF', r * 0.13, 0.9),
];

// Asas da borboleta (lado esquerdo; o direito é espelhado)
const WING_T = 'M48 46C44 26 30 10 15 12C3 14 4 34 12 44C20 54 38 54 48 50Z', WING_B = 'M48 50C36 50 20 54 18 68C16 82 28 90 37 82C45 75 48 62 49 53Z';
const flipD = [-1, 0, 0, 1, 100, 0];
const wing = [
  { d: WING_T, fill: lin(8, 12, 48, 52, '#FF9AD9', '#D9A4FF', '#9CCBFF'), o: 0.82, stroke: '#A64FD8', sw: 1.8 },
  { d: WING_B, fill: lin(20, 88, 48, 50, '#8FE3FF', '#C9A6FF', '#FFA9E0'), o: 0.82, stroke: '#A64FD8', sw: 1.8 },
  ln('M47 48C36 40 24 30 13 21M47 49C34 45 22 42 11 38M47 52C38 58 30 68 27 80M48 53C42 62 38 72 37 81', '#FFFFFF', 1.3, 0.75),
  { d: 'M42 39C36 27 27 18 17 17C11 17 10 25 13 31C20 25 32 30 42 39Z', fill: lin(12, 16, 40, 40, 'rgba(255,255,255,.95)', 'rgba(255,255,255,.1)') },
  gl(circle(26, 64, 2.6)), gl(circle(12.5, 40.5, 1.8)), gl(circle(31, 76, 1.8)),
];
const BOW_L = 'M47 40C38 24 18 14 8 20C1 26 4 56 11 61C22 67 40 56 47 49Z', TAIL_L = 'M46 48C40 60 28 72 20 86L33 82L38 93C46 80 51 64 52 51Z';
const bowSide = [
  { d: TAIL_L, fill: lin(24, 88, 52, 50, '#FF9CCB', '#F0569F', '#C92E7B'), stroke: '#B32069', sw: 1.4 },
  ln('M46 54C41 66 34 76 30 82', '#FFD3E8', 2.2, 0.75),
  { d: BOW_L, fill: lin(8, 18, 34, 64, '#FFC3E0', '#FF7DB9', '#FFD9EC', '#EE4F9B'), stroke: '#B32069', sw: 1.4 },
  { d: 'M47 44C36 40 24 42 17 50C24 55 38 53 47 47Z', fill: '#C22872', o: 0.55 },
  ln('M45 41C36 31 24 24 14 25', '#FFFFFF', 3, 0.75), ln('M44 43C34 37 24 34 12 38', '#FFE3F1', 1.6, 0.7),
];
const petal = (i) => { const a = (-90 + i * 72) * (Math.PI / 180); return circle(50 + Math.cos(a) * 24, 50 + Math.sin(a) * 24, 18.5); };
const PETALS = [0, 1, 2, 3, 4].map(petal);
const LENS = (cx) => star(cx, 51, 25, 14.5, 5, -90);

const D = {
  // ----- Cromados -----
  'star-puffy': { label: 'Estrela inflada', group: 'chrome', size: 84, box: [4, 7, 96, 93], sil: [STAR], silW: 11, nodes: [
    { d: STAR, fill: CHROME(), stroke: EDGE, sw: 12.5 }, { d: STAR, fill: CHROME(), stroke: CHROME(), sw: 10 },
    { d: star(50, 53, 29, 15.5), fill: CHROME_IN(), stroke: CHROME_IN(), sw: 7, o: 0.9 },
    { d: 'M50 17C53 30 58 38 68 41C58 41 47 42 41 50C43 39 47 29 50 17Z', fill: '#FFFFFF', o: 0.95 }, gl('M17 43C22 41 28 42 33 45C27 46 21 46 17 43Z', 0.9), gl(spark(76, 31, 10)), gl(circle(66, 72, 3.4, 2.2), 0.8)] },
  'heart-metal': { label: 'Coração de metal', group: 'chrome', size: 80, box: [5, 8, 95, 92], sil: [HEART], silW: 6, nodes: [
    { d: HEART, fill: CHROME(), stroke: EDGE, sw: 6.5 }, { d: HEART, fill: CHROME(), stroke: CHROME(), sw: 4 },
    { d: heart(50, 48, 28), fill: CHROME_IN(), stroke: 'rgba(255,255,255,.9)', sw: 2 },
    { d: 'M25 43C24 31 31 26 39 28C33 31 29 36 28 45Z', fill: '#FFFFFF', o: 0.95 }, { d: 'M52 78C64 70 74 60 78 48C78 62 66 75 52 84Z', fill: '#FFFFFF', o: 0.8 }, gl(spark(75, 27, 11))] },
  bolt: { label: 'Raio', group: 'chrome', size: 78, box: [15, 4, 85, 96], sil: ['M58 8L22 55H45L38 92L78 41H54L68 8Z'], silW: 5, nodes: [
    { d: 'M58 8L22 55H45L38 92L78 41H54L68 8Z', fill: CHROME(25, 8, 75, 92), stroke: EDGE, sw: 6 }, { d: 'M58 8L22 55H45L38 92L78 41H54L68 8Z', fill: CHROME(25, 8, 75, 92), stroke: CHROME(25, 8, 75, 92), sw: 3.4 },
    { d: 'M58 14L32 50H51L46 78L69 46H48L61 14Z', fill: CHROME_IN(70, 85, 35, 12), o: 0.9 }, ln('M56 14L30 49', '#FFFFFF', 3, 0.95), gl(spark(69, 24, 10))] },
  moon: { label: 'Lua', group: 'chrome', size: 74, box: [10, 7, 84, 93], sil: ['M62 11A40 40 0 1 0 80 71A33 33 0 0 1 62 11Z'], silW: 5, nodes: [
    { d: 'M62 11A40 40 0 1 0 80 71A33 33 0 0 1 62 11Z', fill: CHROME(12, 20, 78, 84), stroke: EDGE, sw: 5.5 }, { d: 'M62 11A40 40 0 1 0 80 71A33 33 0 0 1 62 11Z', fill: CHROME(12, 20, 78, 84), stroke: CHROME(12, 20, 78, 84), sw: 3 },
    { d: 'M46 17A34 34 0 0 0 40 80A42 42 0 0 1 46 17Z', fill: CHROME_IN(50, 85, 20, 20) }, ln('M24 33A31 31 0 0 0 23 62', '#FFFFFF', 3.6, 0.95), gl(spark(30, 74, 8)), gl(spark(56, 14, 6))] },
  planet: { label: 'Planeta com anel', group: 'chrome', size: 92, box: [2, 19, 98, 81], sil: [circle(50, 50, 28), 'M12 68C-2 60 24 38 52 30C80 22 98 24 94 33C90 46 66 60 48 66C32 71 18 72 12 68Z'], silW: 5, nodes: [
    ln('M28 45C16 54 8 63 12 67C18 74 44 68 66 56C86 46 96 34 91 30C87 26 78 28 70 31', EDGE, 7), ln('M28 45C16 54 8 63 12 67C18 74 44 68 66 56C86 46 96 34 91 30C87 26 78 28 70 31', CHROME(5, 70, 95, 28), 4.6),
    { d: circle(50, 50, 27), fill: { k: 'r', p: [50, 50, 28, 40, 38], s: [[0, '#FFFFFF'], [0.3, '#D8CCF5'], [0.62, '#8E86C4'], [0.8, '#F1ECFF'], [1, '#8F8AB8']] }, stroke: EDGE, sw: 1.6 },
    ln('M27 42C36 45 58 40 71 33M25 55C36 58 62 50 76 42', '#FFFFFF', 2.4, 0.5),
    ln('M21 52C12 60 9 64 12 67C18 74 44 68 66 56C76 51 84 45 88 40', EDGE, 7), ln('M21 52C12 60 9 64 12 67C18 74 44 68 66 56C76 51 84 45 88 40', CHROME(5, 70, 95, 28), 4.6),
    gl(circle(40, 36, 6, 4)), gl(spark(71, 66, 7)), ln('M20 66C34 67 52 60 64 54', '#FFFFFF', 1.4, 0.9)] },
  // ----- Fofos -----
  butterfly: { label: 'Borboleta translúcida', group: 'cute', size: 96, box: [3, 9, 97, 88], sil: [WING_T, WING_B, 'M47 28H53V74H47Z', 'M52 46C56 26 70 10 85 12C97 14 96 34 88 44C80 54 62 54 52 50Z', 'M52 50C64 50 80 54 82 68C84 82 72 90 63 82C55 75 52 62 51 53Z'], silW: 3, nodes: [
    ...wing, { g: wing, tf: flipD },
    ln('M49 34C46 25 42 20 37 17M51 34C54 25 58 20 63 17', '#7A35B5', 1.8), { d: circle(36.5, 16.5, 2), fill: '#7A35B5' }, { d: circle(63.5, 16.5, 2), fill: '#7A35B5' },
    { d: 'M50 32C54 32 54 40 53 48C54 58 52 70 50 74C48 70 46 58 47 48C46 40 46 32 50 32Z', fill: lin(46, 32, 54, 74, '#F0D6FF', '#A45BE0', '#6A25A8') }, gl(circle(49, 38, 1.2, 2.6))] },
  bow: { label: 'Laço de cetim', group: 'cute', size: 104, box: [3, 16, 97, 95], sil: [BOW_L, TAIL_L, 'M53 40C62 24 82 14 92 20C99 26 96 56 89 61C78 67 60 56 53 49Z', 'M54 48C60 60 72 72 80 86L67 82L62 93C54 80 49 64 48 51Z', circle(50, 45, 9)], silW: 3, nodes: [
    ...bowSide, { g: bowSide, tf: flipD },
    { d: rrect(41, 35, 18, 20, 7), fill: lin(41, 36, 59, 54, '#FFD0E6', '#FF7CB8', '#D93A86'), stroke: '#B32069', sw: 1.4 }, ln('M46 39C44 43 44 48 46 51', '#FFFFFF', 2.2, 0.8), ln('M53 38C54 43 54 48 53 52', '#C22872', 1.3, 0.6)] },
  cherries: { label: 'Cerejas', group: 'cute', size: 80, box: [8, 6, 92, 94], sil: [circle(29, 70, 20), circle(69, 73, 20), 'M56 13C44 24 32 38 29 54M56 13C62 28 68 40 69 56', 'M56 14C66 4 84 6 90 16C80 26 64 24 56 14Z'], silW: 4, nodes: [
    ln('M56 13C44 24 32 38 29 54M56 13C62 28 68 40 69 56', '#1E6B3A', 5), ln('M56 13C44 24 32 38 29 54M56 13C62 28 68 40 69 56', '#5CC46E', 2.4),
    { d: 'M56 14C66 4 84 6 90 16C80 26 64 24 56 14Z', fill: lin(58, 8, 86, 24, '#B6F29A', '#3FAE5A', '#1F7A44'), stroke: '#1E6B3A', sw: 1.6 }, ln('M60 14C70 13 78 14 84 16', '#EBFFE0', 1.4, 0.8),
    ...[[29, 70], [69, 73]].flatMap(([x, y]) => [{ d: circle(x, y, 19), fill: { k: 'r', p: [x, y, 20, x - 6, y - 7], s: [[0, '#FF8FA8'], [0.35, '#F0224F'], [0.75, '#B4042F'], [0.92, '#7D0022'], [1, '#C93A5E']] }, stroke: '#6E0020', sw: 1.6 }, { d: circle(x - 7, y - 8, 5.5, 4), fill: '#FFFFFF', o: 0.92 }, gl(circle(x + 1.5, y - 12, 1.7)), ln(`M${x - 8} ${y + 13}A15 15 0 0 0 ${x + 13} ${y + 7}`, '#FF9DB4', 2.2, 0.7), { d: circle(x, y - 15.5, 4, 1.6), fill: '#6E0020', o: 0.55 }])] },
  flower: { label: 'Flor de cinco pétalas', group: 'cute', size: 72, box: [7, 7, 93, 90], sil: PETALS, silW: 3, nodes: [
    ...PETALS.map((d) => ({ d, stroke: '#C2187A', sw: 3.2 })), ...PETALS.map((d, i) => { const a = (-90 + i * 72) * (Math.PI / 180), x = 50 + Math.cos(a) * 24, y = 50 + Math.sin(a) * 24; return { d, fill: rad(x, y, 21, '#FFF0F9', '#FF9FD6', '#F0529F') }; }),
    ...PETALS.map((_, i) => { const a = (-90 + i * 72) * (Math.PI / 180); return gl(circle(50 + Math.cos(a) * 28 - 4, 50 + Math.sin(a) * 28 - 5, 4.4, 3.2), 0.85); }),
    { d: circle(50, 50, 13), fill: { k: 'r', p: [50, 50, 13.5, 46, 45], s: [[0, '#FFFBD8'], [0.5, '#FFD94A'], [1, '#F09A1A']] }, stroke: '#D9780F', sw: 1.4 }, gl(circle(45.5, 45, 3.6, 2.6))] },
  'heart-gel': { label: 'Coração de gel', group: 'cute', size: 72, box: [7, 10, 93, 90], sil: [HEART], silW: 3, nodes: [
    { d: HEART, fill: { k: 'r', p: [50, 52, 44, 50, 74], s: [[0, '#FFC0E6'], [0.45, '#FF6DBE'], [0.85, '#E81C90'], [1, '#B80F72']] }, stroke: '#B80F72', sw: 2.4 },
    { d: 'M18 38C18 22 34 14 44 24C48 28 52 28 56 24C66 14 82 22 82 38C74 48 60 44 50 46C40 48 26 50 18 38Z', fill: lin(50, 16, 50, 50, 'rgba(255,255,255,.95)', 'rgba(255,255,255,.12)') },
    { d: 'M34 66C42 74 58 74 66 66C62 74 55 80 50 84C45 80 38 74 34 66Z', fill: '#FFE3F4', o: 0.75 }, gl(circle(28, 30, 4, 2.6)), gl(circle(40, 60, 1.8)), gl(circle(60, 57, 2.6), 0.6)] },
  // ----- Anos 2000 -----
  cd: { label: 'CD furta-cor', group: 'y2k', size: 92, box: [5, 5, 95, 95], sil: [circle(50, 50, 43)], silW: 3, nodes: [
    { d: circle(50, 50, 43), fill: '#E4E3F2', stroke: '#8D8AB0', sw: 1.8 },
    ...Array.from({ length: 32 }, (_, i) => ({ d: sector((i * Math.PI) / 16, Math.PI / 16 + 0.012, 15, 42), fill: CD_COLORS[i % 8 < 5 ? i % 8 : (i * 3) % 8], o: 0.9 })),
    ...[0.35, 3.5].map((a) => ({ d: sector(a, 0.5, 15, 42), fill: rad(50, 50, 42, 'rgba(255,255,255,.95)', 'rgba(255,255,255,.75)') })),
    ...[1.95, 5.1].map((a) => ({ d: sector(a, 0.32, 15, 42), fill: '#7C6BC0', o: 0.22 })),
    ln([20, 26, 32, 37].map((r) => circle(50, 50, r)).join(''), '#FFFFFF', 0.8, 0.6),
    { d: circle(50, 50, 15), fill: 'rgba(255,255,255,.85)', stroke: '#A9A6CC', sw: 1.4 }, { d: circle(50, 50, 10), fill: '#DDDBEF', stroke: '#A9A6CC', sw: 1 }, { d: circle(50, 50, 6), fill: '#FFFFFF', stroke: '#8D8AB0', sw: 1.4 }, gl(spark(73, 25, 11))] },
  camera: { label: 'Câmera digital', group: 'y2k', size: 92, box: [5, 17, 95, 85], sil: [rrect(8, 28, 84, 54, 11), rrect(18, 20, 20, 14, 4)], silW: 3, nodes: [
    { d: rrect(18, 21, 20, 14, 4), fill: CHROME(18, 20, 38, 34), stroke: EDGE, sw: 1.6 },
    { d: rrect(8, 28, 84, 54, 11), fill: lin(8, 28, 92, 82, '#FFFFFF', '#CFCBE6', '#F4F2FF', '#B7B2D6', '#E9E6F8'), stroke: '#5F5A86', sw: 2 },
    { d: rrect(8.5, 68, 83, 5), fill: '#B58BE6', o: 0.8 }, { d: rrect(15, 36, 19, 10, 3), fill: lin(15, 36, 34, 46, '#FFFFFF', '#D8E6FF', '#FFFFFF'), stroke: '#8D8AB0', sw: 1.3 }, { d: circle(24, 58, 3.4), fill: '#F0529F', stroke: '#8D8AB0', sw: 1 },
    { d: circle(60, 55, 23), fill: CHROME(38, 33, 82, 77), stroke: '#5F5A86', sw: 1.6 }, { d: circle(60, 55, 17), fill: '#2B2140' },
    { d: circle(60, 55, 14), fill: { k: 'r', p: [60, 55, 14, 55, 49], s: [[0, '#D9B8FF'], [0.4, '#7A3FC4'], [0.8, '#2A0B47'], [1, '#14051F']] }, stroke: '#9A84D0', sw: 1.4 },
    gl(circle(55, 49, 3.8, 2.9)), gl(circle(65, 61, 1.5), 0.7), ln('M16 32.5H84', '#FFFFFF', 2, 0.9), gl(spark(24, 41, 9))] },
  flip: { label: 'Celular flip', group: 'y2k', size: 96, box: [22, 2, 78, 98], sil: [rrect(27, 6, 46, 44, 9), rrect(27, 51, 46, 44, 9)], silW: 3, nodes: [
    { d: rrect(27, 6, 46, 44, 9), fill: lin(27, 6, 73, 50, '#FFD6EE', '#FF8CC8', '#FFC2E3', '#E75AA8'), stroke: '#A81F6C', sw: 1.8 }, { d: rrect(27, 51, 46, 44, 9), fill: lin(27, 51, 73, 95, '#FFC2E3', '#FF8CC8', '#E75AA8'), stroke: '#A81F6C', sw: 1.8 },
    { d: rrect(33, 47, 34, 7, 3.5), fill: CHROME(33, 47, 67, 54), stroke: '#7D5A8C', sw: 1 },
    { d: rrect(33, 13, 34, 28, 3), fill: lin(33, 13, 67, 41, '#C9F0FF', '#8FB4FF', '#C79BFF'), stroke: '#6E3F9C', sw: 1.8 }, { d: heart(50, 28, 7.5), fill: '#FFFFFF', o: 0.95 }, { d: 'M34 14H52L38 40H34Z', fill: '#FFFFFF', o: 0.32 }, ln('M45 9.5H55', '#A81F6C', 1.8),
    { d: circle(50, 62, 5.2), fill: CHROME(45, 57, 55, 67), stroke: '#7D5A8C', sw: 1 }, ...[37, 63].map((x) => ({ d: circle(x, 62, 3.6, 2.4), fill: '#FFF0F8', stroke: '#C2408A', sw: 0.9 })),
    { d: [71, 78.5, 86].flatMap((y) => [33.5, 45, 56.5].map((x) => rrect(x, y, 10, 5, 2))).join(''), fill: '#FFF0F8', stroke: '#C2408A', sw: 0.9 }, ln('M31 14V40', '#FFFFFF', 2, 0.85)] },
  headphones: { label: 'Fone com fio', group: 'y2k', size: 92, box: [6, 5, 94, 96], sil: ['M20 56C14 4 86 4 80 56', rrect(10, 46, 19, 30, 8), rrect(71, 46, 19, 30, 8), 'M20 76C20 98 44 94 48 84C52 74 64 76 62 88'], silW: 7, openSil: true, nodes: [
    ln('M20 76C20 98 44 94 48 84C52 74 64 76 62 88', '#5B3A8C', 4.2), ln('M20 76C20 98 44 94 48 84C52 74 64 76 62 88', '#D9BEFF', 2), { d: rrect(59, 85, 6, 8, 1.5), fill: CHROME(59, 85, 65, 93), stroke: EDGE, sw: 1 },
    ln('M20 56C14 4 86 4 80 56', EDGE, 9.5), ln('M20 56C14 4 86 4 80 56', CHROME(16, 14, 84, 60), 7), ln('M26 36C32 18 50 15 62 20', '#FFFFFF', 2, 0.95),
    ...[[10, 1], [71, 0]].flatMap(([x, l]) => [{ d: rrect(x, 46, 19, 30, 8), fill: lin(x, 46, x + 19, 76, '#E9D6FF', '#A765EA', '#7209B7'), stroke: '#4B0A7E', sw: 1.8 }, { d: rrect(l ? x + 14 : x - 1, 49, 6, 24, 3), fill: '#3A2350' }, { d: star(x + (l ? 7.5 : 11.5), 61, 5, 2.4), fill: '#FFFFFF' }, ln(`M${x + 4} 53V60`, '#FFFFFF', 2, 0.8)])] },
  glasses: { label: 'Óculos de estrela', group: 'y2k', size: 100, box: [1, 22, 99, 77], sil: [LENS(27), LENS(73), 'M38 44C44 38 56 38 62 44'], silW: 6, nodes: [
    ln('M38 46C44 39 56 39 62 46', '#B80F72', 6), ln('M38 46C44 39 56 39 62 46', '#FF9FD6', 3),
    ...[27, 73].flatMap((x) => [{ d: LENS(x), fill: '#FF5DB4', stroke: '#B80F72', sw: 8.5 }, { d: LENS(x), fill: '#FF5DB4', stroke: '#FF8CCB', sw: 5.5 }, { d: star(x, 51, 20, 12), fill: lin(x - 16, 34, x + 16, 70, '#7A2FC0', '#C95FE0', '#FFB0DD') }, { d: `M${x - 11} 47L${x + 2} 38L${x + 5} 42L${x - 9} 54Z`, fill: '#FFFFFF', o: 0.65 }, ln(`M${x - 21} 44.5L${x - 9} 43`, '#FFFFFF', 1.8, 0.9)]), gl(spark(88, 34, 8))] },
  // ----- Brilhos -----
  crystals: { label: 'Cristais', group: 'shine', size: 76, box: [9, 5, 91, 93], sil: ['M50 9L64 28V82L50 90L36 82V28Z', 'M25 34L36 47V80L25 87L14 80V47Z', 'M75 28L86 42V80L75 87L64 80V42Z'], silW: 4, nodes: [
    ...crystal(25, 34, 22, 53, '#FFC8EC', '#F58CCB', '#B0408A'), ...crystal(75, 28, 22, 59, '#C6E6FF', '#85B4F7', '#3F68B8'), ...crystal(50, 9, 28, 81, '#E4CEFF', '#AE83EE', '#6A35B0'), gl(spark(61, 21, 9)), gl(spark(20, 48, 6))] },
  strass: { label: 'Fileira de strass', group: 'shine', size: 120, box: [1, 38, 99, 62], sil: [10.5, 30.2, 50, 69.8, 89.5].map((x) => circle(x, 50, 9)), silW: 1.5, nodes: [
    ln('M8 50H92', '#9A9CB8', 3), ...[[10.5, 0], [30.2, 1], [50, 2], [69.8, 1], [89.5, 0]].flatMap(([x, i]) => gem(x, 50, 8.8, ['#E9EBFF', '#FFD0EC', '#E3CCFF'][i], ['#A3A8D2', '#F07FC0', '#A878EC'][i], ['#7377A0', '#B8468C', '#7440B8'][i])), gl(spark(53, 45, 5)), gl(spark(13, 46, 4.4)), gl(spark(86.5, 46, 4.4))] },
  'star-set': { label: 'Conjunto de estrelinhas', group: 'shine', size: 84, box: [5, 7, 95, 93], sil: [star(35, 38, 25, 12.5), star(74, 30, 14, 7), star(68, 72, 18, 9, 5, -76), star(24, 78, 10, 5, 5, -100)], silW: 6, nodes: [
    [35, 38, 25, -90, '#FFFFFF', '#C9CBE2', '#8286A6', '#5F6286'], [74, 30, 14, -90, '#FFF0F9', '#FF9FD6', '#F0529F', '#B80F72'], [68, 72, 18, -76, '#F8F0FF', '#CDA6FF', '#9A5BE8', '#5F1FA8'], [24, 78, 10, -100, '#F0F8FF', '#A8D2FF', '#5B93EE', '#2549A8']].flatMap(([x, y, R, rot, a, b, c, e]) => [{ d: star(x, y, R, R / 2, 5, rot), fill: e, stroke: e, sw: 5 }, { d: star(x, y, R, R / 2, 5, rot), fill: lin(x - R, y - R, x + R, y + R, a, b, a, c), stroke: b, sw: 2.6 }, gl(circle(x - R * 0.14, y - R * 0.3, R * 0.16, R * 0.24))]) },
  sparkle: { label: 'Brilho de quatro pontas', group: 'shine', size: 46, box: [5, 5, 95, 95], sil: [spark(50, 50, 42, 0.2)], silW: 4, nodes: [
    { d: spark(50, 50, 42, 0.2), fill: '#5F6286', stroke: '#5F6286', sw: 5 }, { d: spark(50, 50, 42, 0.2), fill: CHROME(22, 18, 78, 84), stroke: '#ECEBFA', sw: 2.4 }, { d: 'M50 13C51 38 60 47 82 50C60 49 49 42 50 13Z', fill: '#FFFFFF', o: 0.95 }, gl(circle(50, 50, 5))] },
  bubbles: { label: 'Bolhinhas', group: 'shine', size: 80, box: [6, 6, 94, 94], sil: [circle(38, 58, 27), circle(72, 32, 17), circle(75, 74, 12), circle(36, 19, 9), circle(90, 54, 0.1)], silW: 3, nodes: [...bubble(38, 58, 26), ...bubble(72, 32, 16), ...bubble(75, 74, 11), ...bubble(36, 19, 8)] },
  // ----- Pixel art -----
  'px-cursor': { label: 'Cursor de computador', group: 'pixel', size: 60, ...pixels(['K..........', 'KK.........', 'KWK........', 'KWWK.......', 'KWWWK......', 'KWWWWK.....', 'KWWWWWK....', 'KWWWWWWK...', 'KWWWWWWWK..', 'KWWWWWWWWK.', 'KWWWWWKKKKK', 'KWWLWWK....', 'KWLKLWWK...', 'KLK.KWWK...', 'KK...KWWK..', '.....KLLK..', '......KK...'], { K: '#2B1140', W: '#FFFFFF', L: '#CDBBFF' }) },
  'px-heart': { label: 'Coração pixelado', group: 'pixel', size: 62, ...pixels(['..KKK...KKK..', '.KPPPK.KPPPK.', 'KPWWPPKPPPPDK', 'KPWPPPPPPPPDK', 'KPPPPPPPPPPDK', 'KPPPPPPPPPDDK', '.KPPPPPPPDDK.', '..KPPPPPDDK..', '...KPPPDDK...', '....KPDDK....', '.....KDK.....', '......K......'], { K: '#7A0A4C', P: '#FF54AE', W: '#FFFFFF', D: '#D61E84' }) },
  'px-smile': { label: 'Carinha sorridente', group: 'pixel', size: 62, ...pixels(['....KKKKK....', '..KKYYYYYKK..', '.KYWWYYYYYYK.', '.KYWYYYYYYYK.', 'KYYYKYYYKYYOK', 'KYYYKYYYKYYOK', 'KYYYYYYYYYYOK', 'KYPYYYYYYYPOK', 'KYYKYYYYYKYOK', '.KYYKKKKKYOK.', '.KYYYYYYYOOK.', '..KKOOOOOKK..', '....KKKKK....'], { K: '#4A2A00', Y: '#FFE14D', W: '#FFFFFF', O: '#F5AE1B', P: '#FF8FC0' }) },
  'px-mail': { label: 'Envelope', group: 'pixel', size: 68, ...pixels(['KKKKKKKKKKKKKKK', 'KLWWWWWWWWWWWLK', 'KWLWWWWWWWWWLWK', 'KWWLWWWWWWWLWWK', 'KWWWLWPPPWLWWWK', 'KWWWWPPPPPWWWWK', 'KWWWLWPPPWLWWWK', 'KWWLWWWPWWWLWWK', 'KWLWWWWWWWWWLWK', 'KLWWWWWWWWWWWLK', 'KKKKKKKKKKKKKKK'], { K: '#3D1A6E', W: '#F6EEFF', L: '#B58BE6', P: '#F0408F' }) },
  'px-star': { label: 'Estrela de videogame', group: 'pixel', size: 66, ...pixels(['.......K.......', '......KCK......', '......KCK......', '.....KCWLK.....', '.....KCWLK.....', 'KKKKKKCWLKKKKKK', 'KCCCCCCWLLLLLPK', '.KCWWWWWLLLLPK.', '..KCCCWLLLLPK..', '...KCCLLLLPK...', '...KCCLLLLPK...', '..KCCLLLLLPPK..', '..KCLLLPLLLPK..', '.KCLLPPKPPLLPK.', '.KLPPKK.KKPPPK.', 'KPKKK.....KKKPK', 'KK...........KK'], { K: '#2A1466', W: '#FFFFFF', C: '#9BF3FF', L: '#C9A6FF', P: '#FF7CC8' }) },
};
export const DECOR = D;

const cache = new Map();
/** Desenho completo da peça: sombra leve, contorno branco recortado e ilustração (grade 100 × 100). */
export function decorNodes(kind) {
  if (!cache.has(kind)) {
    const s = D[kind], w = (s.silW || 0) + 7, open = s.openSil ? null : undefined;
    const outline = (color, extra, tf) => ({ g: s.sil.map((d) => ({ d, fill: open === null ? undefined : color, stroke: color, sw: w + extra })), tf });
    cache.set(kind, [outline('#D9CCE8', 1.6, [1, 0, 0, 1, 0.9, 1.6]), outline('#FFFFFF', 0), ...s.nodes]);
  }
  return cache.get(kind);
}

/** Matriz que leva a grade 100 × 100 da peça às coordenadas do ingresso. x, y = centro. */
export function decorMatrix(l) {
  const k = l.size / 100, a = (l.rot * Math.PI) / 180, c = Math.cos(a) * k, s = Math.sin(a) * k, f = l.flip ? -1 : 1;
  const m = [c * f, s * f, -s, c];
  return [...m, l.x - 50 * (m[0] + m[2]), l.y - 50 * (m[1] + m[3])].map((v) => Math.round(v * 1e4) / 1e4);
}

/** Distâncias do centro às bordas da peça (contorno incluído), já girada e espelhada. */
export function decorExtent(l) {
  const [a, b, c, d, e, f] = decorMatrix({ ...l, x: 0, y: 0 }), [x0, y0, x1, y1] = D[l.kind].box, p = 6;
  const pts = [[x0 - p, y0 - p], [x1 + p, y0 - p], [x0 - p, y1 + p], [x1 + p, y1 + p]].map(([x, y]) => [a * x + c * y + e, b * x + d * y + f]);
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  return { l: -Math.min(...xs), r: Math.max(...xs), t: -Math.min(...ys), b: Math.max(...ys) };
}

const SAFE = { x0: 10, y0: 10, x1: 890, y1: 290 }; // 1 mm ou mais até o corte, no menor tamanho de impressão
const hits = (x, y, e, b) => x + e.r > b.x && x - e.l < b.x + b.w && y + e.b > b.y && y - e.t < b.y + b.h;

/**
 * Posição permitida mais próxima da desejada: dentro da área segura e fora das caixas protegidas
 * (textos, códigos, picote e recortes). Retorna { x, y } ou null se a peça não couber em lugar nenhum.
 */
export function settle(l, boxes) {
  const e = decorExtent(l), X0 = SAFE.x0 + e.l, X1 = SAFE.x1 - e.r, Y0 = SAFE.y0 + e.t, Y1 = SAFE.y1 - e.b;
  if (X0 > X1 || Y0 > Y1) return null;
  const free = (x, y) => !boxes.some((b) => hits(x, y, e, b));
  const x = clamp(l.x, X0, X1), y = clamp(l.y, Y0, Y1);
  if (free(x, y)) return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
  // O ponto livre mais próximo encosta sempre na borda de alguma caixa: basta testar essas linhas.
  const xs = new Set([x, X0, X1]), ys = new Set([y, Y0, Y1]);
  for (const b of boxes) { xs.add(b.x - e.r - 0.1); xs.add(b.x + b.w + e.l + 0.1); ys.add(b.y - e.b - 0.1); ys.add(b.y + b.h + e.t + 0.1); }
  let best = null, bd = Infinity;
  for (const px of xs) for (const py of ys) {
    if (px < X0 || px > X1 || py < Y0 || py > Y1) continue;
    const q = (px - l.x) ** 2 + (py - l.y) ** 2;
    if (q < bd && free(px, py)) { bd = q; best = { x: Math.round(px * 10) / 10, y: Math.round(py * 10) / 10 }; }
  }
  return best;
}
/** A peça ocupa a mesma área de outra? Usado só para sugerir lugares livres; sobrepor continua permitido. */
export function overlaps(a, b) {
  const e = decorExtent(b);
  return hits(a.x, a.y, decorExtent(a), { x: b.x - e.l + 3, y: b.y - e.t + 3, w: e.l + e.r - 6, h: e.t + e.b - 6 });
}

/** Posições prontas. `date` é a caixa da data (para os brilhinhos ao lado dela). */
export const DECOR_SPOTS = {
  'photo-tl': 'Foto: alto esquerdo', 'photo-tr': 'Foto: alto direito', 'photo-bl': 'Foto: baixo esquerdo', 'photo-br': 'Foto: baixo direito',
  date: 'Perto da data', 'text-tr': 'Texto: alto direito', 'text-br': 'Texto: baixo direito',
  top: 'Borda de cima', bottom: 'Borda de baixo', left: 'Borda esquerda', between: 'Entre foto e texto',
};
function spotPoints(spot, e, date) {
  const L = SAFE.x0 + e.l, T = SAFE.y0 + e.t, B = SAFE.y1 - e.b, R = 474 - e.r, TR = 753 - e.r, w = e.l + e.r + 2, h = e.t + e.b + 2;
  if (spot === 'date') {
    const x = date.x + date.w + e.l + 4, y = date.y + date.h / 2 + (e.t - e.b) / 2;
    return [[x, y], [TR, y - h], [x + w, y], [TR, y + h], [x, y - h], [TR - w, y + h]];
  }
  return [{ 'photo-tl': [L, T], 'photo-tr': [R, T], 'photo-bl': [L, B], 'photo-br': [R, B], 'text-tr': [TR, T], 'text-br': [TR, B], top: [236, T], bottom: [236, B], left: [L, 150], between: [R, 150] }[spot]];
}
/** Leva a peça a uma posição pronta, desviando dos textos e, se der, das outras peças. */
export function placeAt(l, spot, boxes, others = []) {
  const date = boxes.find((b) => b.date) || { x: 488, y: 230, w: 0, h: 30 };
  let first = null;
  for (const [x, y] of spotPoints(spot, decorExtent(l), date)) {
    const at = settle({ ...l, x, y }, boxes);
    if (!at) continue;
    first = first || at;
    if (!others.some((o) => overlaps({ ...l, ...at }, o))) return { ...at, clear: true };
  }
  return first;
}
/** Primeiro lugar livre para uma peça nova. Brilhos pequenos começam perto da data. */
export function firstSpot(l, boxes, others) {
  const order = ['photo-br', 'photo-tr', 'photo-bl', 'photo-tl', 'bottom', 'top', 'text-br', 'date'];
  if (l.size <= 50) order.unshift('date');
  let any = null;
  for (const s of order) { const at = placeAt(l, s, boxes, others); if (at?.clear) return at; any = any || at; }
  return any;
}

const num = (v, a, b, d) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : d);
/** Lista de enfeites confiável (rascunhos, banco e backup): tipos conhecidos, números nos limites, IDs únicos, ordem contínua. */
export function sanitizeDecor(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list.filter((l) => l && typeof l === 'object' && Object.hasOwn(D, l.kind) && typeof l.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(l.id) && !seen.has(l.id) && seen.add(l.id))
    .map((l, i) => ({ id: l.id, kind: l.kind, x: num(l.x, 0, 900, 236), y: num(l.y, 0, 300, 150), size: num(l.size, DECOR_MIN, DECOR_MAX, D[l.kind].size), rot: num(l.rot, -180, 180, 0), flip: l.flip === true, z: num(l.z, 0, 9999, i) }))
    .sort((a, b) => a.z - b.z).slice(0, DECOR_LIMIT).map((l, z) => ({ ...l, z }));
}
