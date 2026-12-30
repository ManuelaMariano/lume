// lume. — descrição vetorial compartilhada. Texturas e enfeites são listas de nós simples que
// a tela (SVG) e os arquivos (Canvas) desenham do mesmo jeito.
//   forma:  { d, fill?, stroke?, sw?, o? }        cor em texto ou degradê
//   grupo:  { g: [nós], tf?: [a,b,c,d,e,f], clip?: d, o? }
//   degradê: { k: 'l', p: [x1,y1,x2,y2], s: [[posição, cor], …] } ou { k: 'r', p: [cx,cy,r,fx?,fy?], s }
const NS = 'http://www.w3.org/2000/svg';
const mk = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) n.setAttribute(k, v); return n; };

export const lin = (x1, y1, x2, y2, ...s) => ({ k: 'l', p: [x1, y1, x2, y2], s: s.map((c, i) => (Array.isArray(c) ? c : [i / (s.length - 1), c])) });
export const rad = (cx, cy, r, ...s) => ({ k: 'r', p: [cx, cy, r], s: s.map((c, i) => (Array.isArray(c) ? c : [i / (s.length - 1), c])) });

let seq = 0;
/** Acrescenta os nós a `parent` (elemento SVG); degradês e recortes vão para `defs`. */
export function sceneToSVG(nodes, parent, defs, o = 1) {
  const paint = (c) => {
    if (!c || typeof c === 'string') return c || 'none';
    const id = `sc${++seq}`, [a, b, r, d, e] = c.p;
    const g = c.k === 'l' ? mk('linearGradient', { id, gradientUnits: 'userSpaceOnUse', x1: a, y1: b, x2: r, y2: d })
      : mk('radialGradient', { id, gradientUnits: 'userSpaceOnUse', cx: a, cy: b, r, fx: d, fy: e });
    c.s.forEach(([off, col]) => g.append(mk('stop', { offset: off, 'stop-color': col })));
    defs.append(g);
    return `url(#${id})`;
  };
  for (const n of nodes) {
    const op = o * (n.o ?? 1);
    if (n.g) {
      const g = mk('g', { transform: n.tf ? `matrix(${n.tf.join(' ')})` : null });
      if (n.clip) { const id = `sc${++seq}`; const cp = mk('clipPath', { id }); cp.append(mk('path', { d: n.clip })); defs.append(cp); g.setAttribute('clip-path', `url(#${id})`); }
      sceneToSVG(n.g, g, defs, op); parent.append(g);
    } else {
      parent.append(mk('path', { d: n.d, fill: paint(n.fill), stroke: n.stroke ? paint(n.stroke) : null, 'stroke-width': n.stroke ? n.sw || 1 : null, 'stroke-linejoin': n.stroke ? 'round' : null, 'stroke-linecap': n.stroke ? 'round' : null, opacity: op < 1 ? op : null }));
    }
  }
}

export function sceneToCanvas(ctx, nodes, o = 1) {
  const paint = (c) => {
    if (typeof c === 'string') return c;
    const [a, b, r, d, e] = c.p;
    const g = c.k === 'l' ? ctx.createLinearGradient(a, b, r, d) : ctx.createRadialGradient(d ?? a, e ?? b, 0, a, b, r);
    c.s.forEach(([off, col]) => g.addColorStop(off, col));
    return g;
  };
  for (const n of nodes) {
    const op = o * (n.o ?? 1);
    ctx.save();
    if (n.g) {
      if (n.tf) ctx.transform(...n.tf);
      if (n.clip) ctx.clip(new Path2D(n.clip));
      sceneToCanvas(ctx, n.g, op);
    } else {
      const p = new Path2D(n.d);
      ctx.globalAlpha = op; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      if (n.fill) { ctx.fillStyle = paint(n.fill); ctx.fill(p); }
      if (n.stroke) { ctx.strokeStyle = paint(n.stroke); ctx.lineWidth = n.sw || 1; ctx.stroke(p); }
    }
    ctx.restore();
  }
}

// ---------- Formas básicas ----------
const r2 = (v) => Math.round(v * 100) / 100;
export const circle = (x, y, r, ry = r) => `M${r2(x - r)} ${r2(y)}a${r2(r)} ${r2(ry)} 0 1 0 ${r2(r * 2)} 0a${r2(r)} ${r2(ry)} 0 1 0 ${r2(-r * 2)} 0Z`;
export const rrect = (x, y, w, h, r = 0) => (r ? `M${r2(x + r)} ${r2(y)}h${r2(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${r2(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${r2(-(w - 2 * r))}a${r} ${r} 0 0 1 ${-r} ${-r}v${r2(-(h - 2 * r))}a${r} ${r} 0 0 1 ${r} ${-r}Z` : `M${r2(x)} ${r2(y)}h${r2(w)}v${r2(h)}h${r2(-w)}Z`);
export const star = (cx, cy, R, r, n = 5, rot = -90) => {
  let d = '';
  for (let i = 0; i < n * 2; i++) { const a = ((rot + (i * 180) / n) * Math.PI) / 180, q = i % 2 ? r : R; d += `${i ? 'L' : 'M'}${r2(cx + Math.cos(a) * q)} ${r2(cy + Math.sin(a) * q)}`; }
  return `${d}Z`;
};
/** Brilho de quatro pontas com lados côncavos. */
export const spark = (cx, cy, R, k = 0.14) => {
  const q = R * k;
  return `M${r2(cx)} ${r2(cy - R)}Q${r2(cx + q)} ${r2(cy - q)} ${r2(cx + R)} ${r2(cy)}Q${r2(cx + q)} ${r2(cy + q)} ${r2(cx)} ${r2(cy + R)}Q${r2(cx - q)} ${r2(cy + q)} ${r2(cx - R)} ${r2(cy)}Q${r2(cx - q)} ${r2(cy - q)} ${r2(cx)} ${r2(cy - R)}Z`;
};
/** Coração centrado em (cx, cy) com largura aproximada 2·s. */
export const heart = (cx, cy, s, rot = 0) => {
  const c = Math.cos(rot), q = Math.sin(rot);
  const p = (x, y) => `${r2(cx + (x * c - y * q) * s)} ${r2(cy + (x * q + y * c) * s)}`;
  return `M${p(0, 0.92)}C${p(-0.42, 0.6)} ${p(-1, 0.2)} ${p(-1, -0.32)}C${p(-1, -0.72)} ${p(-0.72, -0.92)} ${p(-0.48, -0.92)}C${p(-0.24, -0.92)} ${p(-0.06, -0.78)} ${p(0, -0.56)}C${p(0.06, -0.78)} ${p(0.24, -0.92)} ${p(0.48, -0.92)}C${p(0.72, -0.92)} ${p(1, -0.72)} ${p(1, -0.32)}C${p(1, 0.2)} ${p(0.42, 0.6)} ${p(0, 0.92)}Z`;
};
