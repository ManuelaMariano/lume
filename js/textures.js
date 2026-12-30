// lume. — acabamentos do papel. Tudo é desenho vetorial estático (sem animação nem imagem externa),
// para aparecer igual na tela, no arquivo baixado e no papel comum.
import { hashString, seededRandom } from './utils.js';
import { mix, alpha, isDark } from './color.js';
import { lin, rad, circle, rrect, spark, star, heart } from './scene.js';

export const TEXTURES = {
  none: { label: 'Liso' },
  holo: { label: 'Holográfico' },
  glitter: { label: 'Glitter fino' },
  chrome: { label: 'Cromado' },
  pearl: { label: 'Perolado' },
  gel: { label: 'Gel translúcido' },
  jeans: { label: 'Jeans' },
  gingham: { label: 'Xadrez' },
  stars: { label: 'Estrelado' },
  hearts: { label: 'Corações' },
  zebra: { label: 'Zebra' },
};
export const TEXTURE_AREAS = { both: { label: 'Papel e canhoto' }, paper: { label: 'Só o papel' }, stub: { label: 'Só o canhoto' } };
export const DEFAULT_INTENSITY = 35;

const f = (v) => Math.round(v * 10) / 10;
const HOLO = ['#E3B8FF', '#FFB6E1', '#FFE3F4', '#B3DCFF', '#B9F3F0', '#CDBBFF'];

/** Pontos distribuídos sem amontoar: uma grade com variação, sempre igual para a mesma semente. */
function scatter(r, step, rnd, avoid, pad, jitter = 0.8) {
  const pts = [];
  let row = 0;
  for (let y = r.y + step / 2; y < r.y + r.h; y += step, row++) {
    for (let x = r.x + (row % 2 ? step : step / 2); x < r.x + r.w; x += step) {
      const px = x + (rnd() - 0.5) * step * jitter, py = y + (rnd() - 0.5) * step * jitter, q = rnd(), a = rnd();
      if (avoid.some((b) => px > b.x - pad && px < b.x + b.w + pad && py > b.y - pad && py < b.y + b.h + pad)) continue;
      pts.push({ x: px, y: py, q, a });
    }
  }
  return pts;
}

const GEN = {
  holo({ r, base, t, rnd, dark }) {
    const k = (dark ? 0.5 : 0.95) * t, off = rnd() * 60, out = [];
    const L = r.h * 1.5, stops = [];
    for (let i = 0; i <= 12; i++) stops.push([i / 12, alpha(HOLO[i % HOLO.length], k * (i % 3 === 2 ? 0.45 : 0.95))]);
    out.push({ d: rrect(r.x, r.y, r.w, r.h), fill: { k: 'l', p: [r.x - off, r.y, r.x - off + Math.max(r.w, L), r.y + Math.max(r.w, L) * 0.55], s: stops } });
    // Leque de luz, como a face de um CD, saindo de um ponto fora do papel.
    const cx = r.x + r.w - r.h * 0.1, cy = r.y - r.h * 0.35, R = r.h * 2.2;
    let a = 0.5 + rnd() * 0.08;
    for (let i = 0; a < 2.9; i++) {
      const w = 0.05 + rnd() * 0.09, p = (q) => `${f(cx + Math.cos(q) * R)} ${f(cy + Math.sin(q) * R)}`;
      const c = i % 3 === 0 ? '#FFFFFF' : HOLO[(i * 2) % HOLO.length];
      out.push({ d: `M${f(cx)} ${f(cy)}L${p(a)}L${p(a + w)}Z`, fill: { k: 'r', p: [cx, cy, R], s: [[0, alpha(c, 0)], [0.2, alpha(c, k * 0.8)], [0.75, alpha(c, k * 0.55)], [1, alpha(c, 0)]] } });
      a += w + 0.06 + rnd() * 0.16;
    }
    for (let i = 0; i < Math.ceil(r.w / 90); i++) {
      const x = r.x + ((i + rnd()) * r.w) / Math.ceil(r.w / 90), w = 3 + rnd() * 9;
      out.push({ d: `M${f(x)} ${r.y}h${f(w)}l${f(-r.h * 0.55)} ${r.h}h${f(-w)}Z`, fill: alpha('#FFFFFF', k * 0.6) });
    }
    return out;
  },
  glitter({ r, base, accent, t, rnd, avoid, dark }) {
    const tones = [['#FFFFFF', 0.95], [mix(base, '#FFFFFF', 0.6), 0.9], [accent, 0.55], [mix(accent, '#FFFFFF', 0.45), 0.85], [mix(base, '#000000', dark ? 0 : 0.28), 0.5], ['#FFD9F4', 0.9], ['#CFE6FF', 0.9]];
    const paths = tones.map(() => ''), big = [];
    for (const p of scatter(r, 6.6 - t * 1.8, rnd, avoid, 1, 1.4)) {
      const s = 0.5 + p.q ** 3 * 2.1, i = Math.floor(rnd() * tones.length), c = Math.cos(p.a * 6.3) * s, q = Math.sin(p.a * 6.3) * s;
      paths[i] += `M${f(p.x + c)} ${f(p.y + q)}L${f(p.x - q)} ${f(p.y + c)}L${f(p.x - c)} ${f(p.y - q)}L${f(p.x + q)} ${f(p.y - c)}Z`;
      if (p.q > 0.985) big.push(spark(p.x, p.y, 4 + p.a * 5));
    }
    const o = 0.55 + t * 0.45;
    return [...paths.map((d, i) => ({ d, fill: tones[i][0], o: tones[i][1] * o })), { d: big.join('') || 'M0 0', fill: '#FFFFFF', stroke: alpha(accent, 0.35), sw: 0.5, o }];
  },
  chrome({ r, base, t, rnd, dark }) {
    const hi = mix(base, '#FFFFFF', dark ? 0.66 : 0.92), lo = mix(base, dark ? '#000000' : '#2C2A4A', dark ? 0.6 : 0.42), k = 0.25 + t * 0.75, sh = rnd() * 0.05;
    const s = [[0, 0.7, hi], [0.12, 0.35, lo], [0.24, 0.9, hi], [0.33, 0.1, hi], [0.46, 0.75, lo], [0.52, 1, hi], [0.64, 0.25, hi], [0.78, 0.7, lo], [0.86, 0.9, hi], [1, 0.45, lo]];
    const out = [{ d: rrect(r.x, r.y, r.w, r.h), fill: { k: 'l', p: [r.x + r.w / 2, r.y, r.x + r.w / 2 + r.h * 0.06, r.y + r.h], s: s.map(([o, a, c]) => [Math.min(1, o + (o && o < 1 ? sh : 0)), alpha(c, a * k)]) } }];
    // Filetes ondulados de metal líquido
    const wave = (y, h, ph) => {
      const pts = [], n = Math.max(3, Math.round(r.w / 40)), y0 = (i) => y + Math.sin(ph + i * 0.9) * 13, step = r.w / n;
      let d = `M${f(r.x)} ${f(y0(0))}`;
      for (let i = 1; i <= n; i++) { const x = r.x + i * step; d += `C${f(x - step * 0.6)} ${f(y0(i - 1))} ${f(x - step * 0.4)} ${f(y0(i))} ${f(x)} ${f(y0(i))}`; pts.unshift(i); }
      d += `L${f(r.x + r.w)} ${f(y0(n) + h * 0.4)}`;
      for (const i of pts) { const x = r.x + (i - 1) * step, th = (j) => y0(j) + h * (0.55 + 0.45 * Math.sin(ph * 2 + j * 1.7)); d += `C${f(x + step * 0.6)} ${f(th(i))} ${f(x + step * 0.4)} ${f(th(i - 1))} ${f(x)} ${f(th(i - 1))}`; }
      return `${d}Z`;
    };
    for (let i = 0; i < 6; i++) {
      const y = r.y + 14 + i * (r.h / 6) + rnd() * 14, h = 7 + rnd() * 15, ph = rnd() * 6;
      out.push({ d: wave(y, h, ph), fill: lin(r.x, y - 14, r.x, y + h + 14, alpha(i % 2 ? lo : hi, 0.1 * k), alpha(i % 2 ? lo : hi, 0.75 * k), alpha(hi, 0.2 * k)) });
      out.push({ d: wave(y + h * 0.5, 1.6, ph), fill: alpha('#FFFFFF', (dark ? 0.35 : 0.85) * k) });
    }
    return out;
  },
  pearl({ r, base, t, rnd, dark }) {
    const k = (dark ? 0.34 : 1) * t, out = [], cs = ['#FFD3EC', '#CFF3F2', '#FFF3D2', '#DCCBFF', '#FFFFFF', '#CFE2FF'];
    out.push({ d: rrect(r.x, r.y, r.w, r.h), fill: lin(r.x, r.y, r.x + r.w, r.y + r.h, alpha('#FFFFFF', 0.6 * k), alpha('#E9D6FF', 0.5 * k), alpha('#FFFFFF', 0.55 * k), alpha('#D3F1F4', 0.5 * k), alpha('#FFE4F2', 0.6 * k)) });
    const n = Math.max(5, Math.round((r.w * r.h) / 9000));
    for (let i = 0; i < n; i++) {
      const x = r.x + rnd() * r.w, y = r.y + rnd() * r.h, R = 45 + rnd() * 75, c = cs[i % cs.length];
      out.push({ d: circle(x, y, R), fill: rad(x, y, R, [0, alpha(c, k)], [0.55, alpha(c, k * 0.55)], [1, alpha(c, 0)]) });
    }
    // Veios de madrepérola
    for (let i = 0; i < 9; i++) {
      const y = r.y + ((i + rnd()) * r.h) / 9, a = 10 + rnd() * 22, w = r.w;
      out.push({ d: `M${f(r.x)} ${f(y)}C${f(r.x + w * 0.3)} ${f(y - a)} ${f(r.x + w * 0.6)} ${f(y + a)} ${f(r.x + w)} ${f(y - a * 0.4)}`, stroke: alpha(i % 2 ? '#FFFFFF' : cs[(i * 2) % 6], 0.75 * k), sw: 2 + rnd() * 6 });
    }
    return out;
  },
  gel({ r, base, t, rnd, dark }) {
    const k = 0.2 + t * 0.8, deep = mix(base, dark ? '#000000' : '#4A1E7A', 0.35);
    // No papel inteiro, o reflexo fica na coluna dos textos (à direita da foto).
    const x = r.w > 500 ? 458 : r.x, w = r.x + r.w - x;
    const out = [
      { d: rrect(r.x, r.y, r.w, r.h), fill: lin(x, r.y, x, r.y + r.h, [0, alpha('#FFFFFF', 0.25 * k)], [0.45, alpha(deep, 0.1 * k)], [0.6, alpha(deep, 0.32 * k)], [1, alpha('#FFFFFF', (dark ? 0.25 : 0.65) * k)]) },
      { d: rrect(x + 10, r.y + 12, w - 20, r.h * 0.36, Math.min(46, (w - 20) / 2.2, r.h * 0.17)), fill: lin(x, r.y + 12, x, r.y + 12 + r.h * 0.36, alpha('#FFFFFF', (dark ? 0.5 : 0.95) * k), alpha('#FFFFFF', 0.12 * k)) },
      { d: rrect(x + 22, r.y + r.h - 34, w - 44, 14, 7), fill: lin(x, 0, x + w, 0, alpha('#FFFFFF', 0), alpha('#FFFFFF', (dark ? 0.35 : 0.8) * k), alpha('#FFFFFF', 0)) },
    ];
    for (let i = 0; i < Math.round(w / 22); i++) {
      const bx = x + 8 + rnd() * (w - 16), by = r.y + r.h * (0.5 + rnd() * 0.46), R = 1.8 + rnd() * 5;
      out.push({ d: circle(bx, by, R), fill: rad(bx, by, R, [0, alpha('#FFFFFF', 0.05 * k)], [0.75, alpha('#FFFFFF', 0.25 * k)], [1, alpha('#FFFFFF', (dark ? 0.4 : 0.85) * k)]) }, { d: circle(bx - R * 0.35, by - R * 0.35, R * 0.22), fill: alpha('#FFFFFF', 0.9 * k) });
    }
    return out;
  },
  jeans({ r, base, accent, t, rnd, dark }) {
    const k = 0.3 + t * 0.7, lo = dark ? mix(base, '#000000', 0.6) : mix(base, accent, 0.6), hi = mix(base, '#FFFFFF', dark ? 0.38 : 0.85);
    let a = '', b = '', slub = '', fade = '';
    for (let x = r.x - r.h; x < r.x + r.w; x += 4.6) { a += `M${f(x)} ${r.y + r.h}l${r.h} ${-r.h}`; b += `M${f(x + 2.3)} ${r.y + r.h}l${r.h} ${-r.h}`; }
    for (let y = r.y + 1.5; y < r.y + r.h; y += 3) for (let x = r.x + rnd() * 30; x < r.x + r.w; x += 14 + rnd() * 46) { const l = 5 + rnd() * 20; if (rnd() < 0.5) slub += `M${f(x)} ${f(y)}h${f(l)}`; else fade += `M${f(x)} ${f(y)}h${f(l)}`; }
    const box = rrect(r.x, r.y, r.w, r.h);
    return [
      { d: box, fill: alpha(lo, 0.3 * k) },
      { d: a, stroke: alpha(lo, 0.75 * k), sw: 1.7 }, { d: b, stroke: alpha(hi, 0.7 * k), sw: 1 },
      { d: slub, stroke: alpha(hi, 0.65 * k), sw: 0.8 }, { d: fade, stroke: alpha(lo, 0.5 * k), sw: 0.8 },
      { d: box, fill: rad(r.x + r.w / 2, r.y + r.h / 2, Math.max(r.w, r.h) * 0.62, alpha(hi, 0.4 * k), alpha(hi, 0)) },
    ];
  },
  gingham({ r, base, accent, t }) {
    const c = accent, k = 0.08 + t * 0.4, s = 9;
    let v = '', h = '';
    for (let x = Math.floor(r.x / (2 * s)) * 2 * s; x < r.x + r.w; x += 2 * s) v += rrect(x, r.y, s, r.h);
    for (let y = r.y; y < r.y + r.h; y += 2 * s) h += rrect(r.x, y, r.w, s);
    return [{ d: v, fill: alpha(c, k) }, { d: h, fill: alpha(c, k) }];
  },
  stars({ r, base, accent, t, rnd, avoid }) {
    const o = 0.3 + t * 0.7, tone = mix(base, accent, 0.7);
    let dots = '', white = '', five = '', four = '';
    for (const p of scatter(r, 17 - t * 4, rnd, avoid, 7)) {
      const k = rnd();
      if (k < 0.42) dots += circle(p.x, p.y, 0.7 + p.q);
      else if (k < 0.62) white += spark(p.x, p.y, 3 + p.q * 4.5);
      else if (k < 0.84) four += spark(p.x, p.y, 2.6 + p.q * 5.4);
      else five += star(p.x, p.y, 2.6 + p.q * 2.6, 1.2 + p.q * 1.1, 5, p.a * 360);
    }
    return [{ d: dots || 'M0 0', fill: tone, o: 0.75 * o }, { d: four || 'M0 0', fill: tone, o: 0.85 * o }, { d: five || 'M0 0', fill: tone, o: 0.8 * o }, { d: white || 'M0 0', fill: '#FFFFFF', o }];
  },
  hearts({ r, base, accent, t, rnd, avoid }) {
    const o = 0.22 + t * 0.6; let a = '', b = '';
    for (const p of scatter(r, 19, rnd, avoid, 7, 0.22)) { const d = heart(p.x, p.y, 3.6 + p.q * 2.6, (p.a - 0.5) * 0.9); if (rnd() < 0.7) a += d; else b += d; }
    return [{ d: a || 'M0 0', fill: mix(base, accent, 0.62), o }, { d: b || 'M0 0', fill: mix(base, '#FFFFFF', 0.75), o: Math.min(1, o * 1.4) }];
  },
  zebra({ r, base, accent, t, rnd, dark }) {
    const c = dark ? mix(accent, '#FFFFFF', 0.15) : mix(accent, '#120817', 0.35), k = 0.1 + t * 0.62;
    let d = '';
    // Listras afinadas nas pontas, com ondulação própria e forquilhas ocasionais
    for (let x = r.x - 60; x < r.x + r.w + 30; x += 17) {
      let y = r.y - 20 - rnd() * 60;
      while (y < r.y + r.h) {
        const len = 90 + rnd() * 130, n = 6, w = 4.2 + rnd() * 3.6, ph = rnd() * 6, L = [], R = [];
        for (let i = 0; i <= n; i++) {
          const u = i / n, yy = y + u * len, cx = x + (yy - r.y) * 0.16 + Math.sin(yy / 34 + x / 70) * 9 + Math.sin(ph + u * 5) * 2.4, hw = w * Math.sin(Math.PI * Math.min(1, Math.max(0.02, u))) ** 0.6 * (0.8 + 0.2 * Math.sin(ph * 3 + u * 9));
          L.push([cx - hw, yy]); R.unshift([cx + hw, yy]);
        }
        const pts = [...L, ...R], m = (p, q) => `${f((p[0] + q[0]) / 2)} ${f((p[1] + q[1]) / 2)}`;
        d += `M${m(pts[pts.length - 1], pts[0])}`;
        pts.forEach((p, i) => { d += `Q${f(p[0])} ${f(p[1])} ${m(p, pts[(i + 1) % pts.length])}`; });
        d += 'Z';
        y += len + 2 + rnd() * 12;
      }
    }
    return [{ d, fill: alpha(c, k) }];
  },
};

/** Força do véu de papel atrás dos textos: protege a leitura sem abrir um buraco no acabamento. */
const VEIL = { holo: 0.5, chrome: 0.62, pearl: 0.5, gel: 0.45, jeans: 0.42, gingham: 0.72, zebra: 0.82 };
function veil(b, color, strength) {
  const n = 8, a = 1 - (1 - strength) ** (1 / n), out = [];
  for (let i = 0; i < n; i++) { const e = 19 - i * 3.4; out.push({ d: rrect(b.x - e, b.y - e, b.w + 2 * e, b.h + 2 * e, Math.max(3, e + 8)), fill: alpha(color, a) }); }
  return out;
}

/**
 * Nós do acabamento para uma região. `avoid` = caixas de texto e códigos (unidades do ingresso):
 * partículas não caem sobre elas, e os acabamentos contínuos recebem um véu suave da cor do papel.
 */
export function textureNodes(kind, { region, base, accent, intensity = DEFAULT_INTENSITY, seed = 1, avoid = [], veils = [], veilMin = 0 }) {
  const gen = GEN[kind];
  const t = Math.max(0, Math.min(1, intensity / 100));
  if (!gen || !t) return [];
  const rnd = seededRandom(hashString(`${seed}:${kind}:${region.x}`));
  const nodes = gen({ r: region, base, accent, t, rnd, avoid, dark: isDark(base) });
  const v = Math.max(veilMin, (VEIL[kind] || 0) * (0.55 + t * 0.62));
  if (v) for (const b of veils) nodes.push(...veil(b, base, Math.min(0.96, v)));
  return nodes;
}
