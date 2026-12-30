// lume. — prévia interativa da etapa Estilo: mostra o ingresso real e deixa mexer só nos enfeites.
import { el, announce } from './utils.js';
import { icon } from './icons.js';
import { renderTicketSVG, layoutTicket, TW } from './tickets.js';
import { DECOR, DECOR_SPOTS, DECOR_MIN, DECOR_MAX, sanitizeDecor, settle, placeAt, decorMatrix, decorExtent } from './decor.js';

const zoomFor = (w) => (w > 500 ? 1.5 : 2.4); // no computador a prévia já é grande
const SHORT = { 'photo-tl': 'Foto ↖', 'photo-tr': 'Foto ↗', 'photo-bl': 'Foto ↙', 'photo-br': 'Foto ↘', date: 'Data', 'text-tr': 'Texto ↗', 'text-br': 'Texto ↘', top: 'Topo', bottom: 'Base', left: 'Esquerda', between: 'Meio' };

/**
 * opts: memory() → rascunho; photos() → Map; category() → nome; mark(chave) → guarda um ponto para Desfazer; changed() → avisa mudança;
 * duplicate(enfeite, caixas) → copia e devolve o ID novo; tools → botões extras da barra.
 */
export function createStage({ memory, photos, category, mark, changed, duplicate, tools = [] }) {
  const ticket = el('div', { class: 'ticket stage__ticket' });
  const scroll = el('div', { class: 'stage__scroll' }, ticket);
  const zoomBtn = el('button', { class: 'btn btn--sm btn--ghost', type: 'button', 'aria-pressed': 'false' });
  const panel = el('div', { class: 'stage__panel', role: 'group', hidden: true });
  const root = el('div', { class: 'editor__preview stage', 'aria-label': 'Prévia do ingresso' }, scroll, el('div', { class: 'stage__bar' }, ...tools, zoomBtn), panel);
  let selected = null, anchor = null, zoomed = false, drag = null, tapped = false, raf = 0, guards = [];

  const layers = () => memory()?.decor || [];
  const find = (id) => layers().find((l) => l.id === id);
  const setZoom = (v) => {
    zoomed = v; root.classList.toggle('is-zoomed', v);
    ticket.style.width = v ? `${zoomFor(scroll.clientWidth) * 100}%` : '';
    zoomBtn.innerHTML = `${icon(v ? 'zoomOut' : 'zoomIn')}<span>${v ? 'Reduzir' : 'Ampliar'}</span>`;
    zoomBtn.setAttribute('aria-pressed', String(v));
    focusOn(find(selected));
    placeHits();
  };
  const focusOn = (l) => { if (zoomed) scroll.scrollLeft = l ? (l.x / TW) * ticket.clientWidth - scroll.clientWidth / 2 : ticket.clientWidth * 0.42; };
  zoomBtn.addEventListener('click', () => setZoom(!zoomed));

  // ---------- Desenho ----------
  function draw() {
    raf = 0;
    const m = memory(); if (!m) return;
    m.decor = sanitizeDecor(m.decor);
    const old = new Map([...ticket.querySelectorAll('image[data-key]')].map((i) => [i.dataset.key, i]));
    const lay = layoutTicket(m, { categoryName: category() });
    guards = lay.guards;
    // Posições resolvidas (se um texto cresceu, a peça já aparece no lugar corrigido).
    for (const op of lay.front) if (op.layer) { const l = find(op.layer.id); l.x = op.layer.x; l.y = op.layer.y; }
    const svg = renderTicketSVG(m, 'front', photos(), { categoryName: category() });
    svg.querySelectorAll('image[data-key]').forEach((i) => { const o = old.get(i.dataset.key); if (o?.getAttribute('href')) i.replaceWith(o); }); // evita piscar a foto
    ticket.querySelector('svg.ticket-svg')?.remove();
    ticket.prepend(svg);
    placeHits();
  }
  const render = () => { if (!raf) raf = requestAnimationFrame(draw); };

  // ---------- Áreas de toque ----------
  const hitBox = (l) => { const e = decorExtent(l), k = ticket.clientWidth / TW || 0.4, min = 36; const w = Math.max(min, (e.l + e.r) * k), h = Math.max(min, (e.t + e.b) * k); return { cx: (l.x + (e.r - e.l) / 2) * k, cy: (l.y + (e.b - e.t) / 2) * k, w, h }; };
  function placeHits() {
    const have = new Map([...ticket.querySelectorAll('.stage__hit')].map((b) => [b.dataset.id, b]));
    layers().forEach((l, i) => {
      let b = have.get(l.id);
      if (!b) { b = el('button', { class: 'stage__hit', type: 'button', dataset: { id: l.id } }); ticket.append(b); }
      have.delete(l.id);
      const h = hitBox(l);
      Object.assign(b.style, { left: `${h.cx - h.w / 2}px`, top: `${h.cy - h.h / 2}px`, width: `${h.w}px`, height: `${h.h}px`, zIndex: String(2 + i) });
      b.classList.toggle('is-selected', l.id === selected);
      b.setAttribute('aria-pressed', String(l.id === selected));
      b.setAttribute('aria-label', `${DECOR[l.kind].label}, enfeite ${i + 1} de ${layers().length}. Setas movem, Enter abre os controles.`);
    });
    have.forEach((b) => b.remove());
  }
  /** Peça mais próxima do toque, para acertar enfeites pequenos e vizinhos. */
  function nearest(x, y) {
    let best = null, bd = Infinity;
    for (const l of layers()) { const h = hitBox(l), d = Math.max(Math.abs(x - h.cx) / h.w, Math.abs(y - h.cy) / h.h) - (l.id === selected ? 0.12 : 0); if (d < 0.55 && d <= bd) { bd = d; best = l; } }
    return best;
  }
  const moveNode = (l) => { ticket.querySelector(`[data-layer="${l.id}"] > g`)?.setAttribute('transform', `matrix(${decorMatrix(l).join(' ')})`); placeHits(); };

  ticket.addEventListener('pointerdown', (e) => {
    tapped = false;
    if (e.button || !e.target.closest('.stage__hit')) return;
    const r = ticket.getBoundingClientRect(), l = nearest(e.clientX - r.left, e.clientY - r.top) || find(e.target.closest('.stage__hit').dataset.id);
    if (!l) return;
    const k = r.width / TW;
    drag = { id: l.id, sx: e.clientX, sy: e.clientY, ox: l.x - (e.clientX - r.left) / k, oy: l.y - (e.clientY - r.top) / k, moved: false, pid: e.pointerId };
    ticket.setPointerCapture(e.pointerId);
  });
  ticket.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pid) return;
    if (!drag.moved) { if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return; drag.moved = true; mark(); root.classList.add('is-dragging'); }
    if (zoomed) { const s = scroll.getBoundingClientRect(); if (e.clientX > s.right - 28) scroll.scrollLeft += 9; else if (e.clientX < s.left + 28) scroll.scrollLeft -= 9; }
    const r = ticket.getBoundingClientRect(), k = r.width / TW, l = find(drag.id); if (!l) return;
    const at = settle({ ...l, x: (e.clientX - r.left) / k + drag.ox, y: (e.clientY - r.top) / k + drag.oy }, guards);
    if (at) { Object.assign(l, at); moveNode(l); }
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.pid) return;
    const d = drag; drag = null; tapped = true; // o clique que vem em seguida já foi tratado
    root.classList.remove('is-dragging');
    if (d.moved) { const l = find(d.id); if (l && l.id === selected) anchor = { x: l.x, y: l.y }; changed(); render(); } else if (e.type === 'pointerup') select(d.id === selected ? null : d.id);
  };
  ticket.addEventListener('pointerup', end); ticket.addEventListener('pointercancel', end);
  ticket.addEventListener('click', (e) => { if (tapped) { tapped = false; return; } const b = e.target.closest('.stage__hit'); if (b && e.detail === 0) select(b.dataset.id === selected ? null : b.dataset.id); else if (!b && selected) select(null); });
  ticket.addEventListener('keydown', (e) => {
    const l = find(e.target.closest('.stage__hit')?.dataset.id); if (!l) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(l.id); return; }
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!dir) return;
    e.preventDefault();
    // Se houver um texto no caminho, pula para o outro lado dele.
    for (let s = e.shiftKey ? 16 : 4; s < TW; s += 4) {
      const at = settle({ ...l, x: l.x + dir[0] * s, y: l.y + dir[1] * s }, guards);
      if (at && ((at.x - l.x) * dir[0] + (at.y - l.y) * dir[1]) > 0.5 && Math.abs((at.x - l.x) * dir[1]) + Math.abs((at.y - l.y) * dir[0]) < 0.5) { mark(`move-${l.id}`); Object.assign(l, at); anchor = at; moveNode(l); changed(); break; }
    }
  });

  // ---------- Controles do enfeite ----------
  function remove(id) {
    const l = find(id); if (!l) return;
    mark(); memory().decor = layers().filter((x) => x.id !== id);
    if (selected === id) select(null);
    changed(); render(); announce(`${DECOR[l.kind].label} removido.`);
  }
  function edit(patch, key) {
    const l = find(selected); if (!l) return;
    mark(key && `${key}-${l.id}`);
    const next = { ...l, ...patch };
    const at = settle({ ...next, ...anchor }, guards); // parte sempre do lugar escolhido: aumentar e diminuir não desloca a peça
    if (at) Object.assign(l, patch, at);
    changed(); render();
  }
  function select(id) {
    const l = find(id); selected = l ? id : null; anchor = l ? { x: l.x, y: l.y } : null;
    root.classList.toggle('has-selection', !!l);
    panel.hidden = !l; panel.replaceChildren();
    placeHits();
    if (!l) return;
    focusOn(l);
    const def = DECOR[l.kind], cur = () => find(l.id);
    panel.setAttribute('aria-label', `Controles: ${def.label}`);
    const range = (label, key, min, max, unit, aria) => {
      const out = el('output', {}, `${Math.round(l[key])}${unit}`);
      const i = el('input', { type: 'range', min, max, step: 1, value: String(Math.round(l[key])), 'aria-label': aria });
      i.addEventListener('input', () => { out.textContent = `${i.value}${unit}`; edit({ [key]: Number(i.value) }, key); });
      return el('label', { class: 'range-row' }, el('span', {}, label), i, out);
    };
    const act = (name, label, fn, cls = '') => el('button', { class: `btn btn--sm btn--ghost ${cls}`, type: 'button', html: `${icon(name)}<span>${label}</span>`, onclick: fn });
    panel.append(
      el('div', { class: 'stage__head' }, el('b', {}, def.label), el('button', { class: 'btn btn--sm btn--primary', type: 'button', html: `${icon('check')}<span>Concluir</span>`, onclick: () => { select(null); if (zoomed) setZoom(false); } })),
      range('Tamanho', 'size', DECOR_MIN, DECOR_MAX, '', 'Tamanho do enfeite'),
      range('Rotação', 'rot', -180, 180, '°', 'Rotação do enfeite'),
      el('div', { class: 'stage__actions' }, act('mirror', 'Espelhar', () => edit({ flip: !cur().flip })), act('copy', 'Duplicar', () => { const id2 = duplicate(cur(), guards); if (id2) { draw(); select(id2); } }), act('trash', 'Remover', () => remove(l.id), 'is-danger')),
      el('div', { class: 'stage__spots', role: 'group', 'aria-label': 'Posições prontas' }, Object.entries(DECOR_SPOTS).map(([k, name]) => el('button', { class: 'chip', type: 'button', 'aria-label': name, title: name, onclick: () => {
        const at = placeAt(cur(), k, guards, layers().filter((x) => x.id !== l.id)); if (!at) return;
        anchor = { x: at.x, y: at.y }; edit({}); focusOn({ ...l, ...anchor }); announce(`Posição: ${name}`);
      } }, SHORT[k]))));
  }
  new ResizeObserver(() => placeHits()).observe(ticket);
  setZoom(false);
  return { root, render, draw, select, selected: () => selected, guards: () => guards };
}
