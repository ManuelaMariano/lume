// lume. — impressão: tamanhos físicos, distribuição na folha A4, frente e verso, prévia real e PDF em mm.
import { $, el, toast, openModal, canvasToBlob, slugify, downloadBlob } from './utils.js';
import { icon } from './icons.js';
import { state, categoryName } from './store.js';
import { renderTicketCanvas, layoutTicket, PHOTO_ASPECT, fullTextOf } from './tickets.js';
import { effectivePPI, DEFAULT_CROP } from './photos.js';
import { playSound } from './fx.js';

export const SIZES = {
  p: { label: 'Pequeno', w: 90 },
  m: { label: 'Médio', w: 150 },
  g: { label: 'Grande', w: 180 },
  custom: { label: 'Personalizado', w: null },
};
const PAPER = { portrait: { w: 210, h: 297 }, landscape: { w: 297, h: 210 } };
const PPI = 300;
const MIN_W = 60;

const cfg = { size: 'm', customW: 120, copies: 1, orientation: 'portrait', margin: 10, gap: 4, cutLines: true, sides: 'front', flip: 'side' };

/** Calcula colunas, linhas e posições (mm) para N itens. Nunca divide um ingresso entre páginas. */
export function computeLayout({ orientation, margin, gap, w, count }) {
  const page = PAPER[orientation];
  const h = w / 3;
  const availW = page.w - 2 * margin, availH = page.h - 2 * margin;
  const cols = Math.floor((availW + gap) / (w + gap));
  const rows = Math.floor((availH + gap) / (h + gap));
  if (cols < 1 || rows < 1) return { error: `Um ingresso de ${fmt(w)} × ${fmt(h)} mm não cabe na área útil (${fmt(availW)} × ${fmt(availH)} mm). Reduza o tamanho ou as margens.` };
  const perPage = cols * rows;
  const pages = Math.max(1, Math.ceil(count / perPage));
  const blockW = cols * w + (cols - 1) * gap;
  const offX = (page.w - blockW) / 2;
  const slots = [];
  for (let i = 0; i < count; i++) {
    const p = Math.floor(i / perPage), k = i % perPage;
    const c = k % cols, r = Math.floor(k / cols);
    slots.push({ page: p, x: offX + c * (w + gap), y: margin + r * (h + gap), w, h });
  }
  return { page, w, h, cols, rows, perPage, pages, slots };
}
/** Posição do verso para a borda de virada escolhida. */
export function backSlot(s, page, flip) {
  return flip === 'top' ? { ...s, y: page.h - s.y - s.h } : { ...s, x: page.w - s.x - s.w };
}
const fmt = (n) => String(Math.round(n * 10) / 10).replace('.', ',');

/** Executa fn com uma configuração temporária (usado pelo export de PDF avulso). */
export async function withPrintConfig(patch, fn) {
  const saved = { ...cfg };
  Object.assign(cfg, patch);
  try { return await fn(); } finally { Object.assign(cfg, saved); }
}

function currentWidth() { return cfg.size === 'custom' ? Number(cfg.customW) : SIZES[cfg.size].w; }

// ---------------- Diálogo ----------------
export function openPrintDialog(memories) {
  if (!memories.length) return;
  const items = memories;
  const preview = el('div', { class: 'print-preview', 'aria-label': 'Prévia da folha' });
  const summary = el('p', { class: 'print-summary', 'aria-live': 'polite' });
  const issues = el('div', { class: 'stack' });
  const radio = (name, value, label, checked) => { const i = el('input', { type: 'radio', name, value, checked }); return el('label', { class: 'radio-card' }, i, el('span', {}, label)); };
  const sizeGroup = el('div', { class: 'radio-cards' }, Object.entries(SIZES).map(([k, s]) => radio('size', k, [el('b', {}, s.label), s.w ? el('small', {}, `${s.w / 10} × ${s.w / 30} cm`) : el('small', {}, 'proporção 3:1')], cfg.size === k)));
  const customW = el('input', { class: 'field__input', type: 'number', min: MIN_W, max: 277, step: 1, value: cfg.customW, id: 'pc-w', inputmode: 'numeric' });
  const customBox = el('div', { class: 'field', hidden: cfg.size !== 'custom' }, el('label', { class: 'field__label', for: 'pc-w' }, 'Largura (mm) — a altura acompanha 3:1'), customW, el('p', { class: 'field__hint', id: 'pc-w-h' }));
  const num = (id, label, key, min, max) => { const i = el('input', { class: 'field__input', type: 'number', id, min, max, step: 1, value: cfg[key], inputmode: 'numeric' }); i.addEventListener('input', () => { cfg[key] = Number(i.value); update(); }); return el('div', { class: 'field' }, el('label', { class: 'field__label', for: id }, label), i); };
  const orient = el('div', { class: 'radio-cards' }, radio('orient', 'portrait', 'A4 retrato', cfg.orientation === 'portrait'), radio('orient', 'landscape', 'A4 paisagem', cfg.orientation === 'landscape'));
  const sides = el('div', { class: 'radio-cards' }, radio('sides', 'front', 'Só a frente', cfg.sides === 'front'), radio('sides', 'both', 'Frente e verso', cfg.sides === 'both'));
  const flipBox = el('div', { class: 'field', hidden: cfg.sides !== 'both' },
    el('span', { class: 'field__label' }, 'Como a folha vira na impressora'),
    el('div', { class: 'radio-cards' }, radio('flip', 'side', 'Pela lateral (borda longa no retrato)', cfg.flip === 'side'), radio('flip', 'top', 'Por cima (borda curta no retrato)', cfg.flip === 'top')),
    el('p', { class: 'field__hint' }, 'Na dúvida, imprima a folha de teste e compare as marcas contra a luz.'));
  const cut = el('input', { type: 'checkbox', checked: cfg.cutLines });
  cut.addEventListener('change', () => { cfg.cutLines = cut.checked; update(); });

  const printBtn = el('button', { class: 'btn btn--primary', type: 'button', html: `${icon('print')}<span>Imprimir</span>` });
  const pdfBtn = el('button', { class: 'btn btn--outline', type: 'button', html: `${icon('pdf')}<span>Baixar PDF</span>` });
  const testBtn = el('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, 'Folha de teste (PDF)');
  const content = el('div', { class: 'print-config' },
    el('div', { class: 'stack' },
      el('p', { class: 'muted' }, items.length === 1 ? `“${items[0].title}”` : `${items.length} ingressos selecionados`),
      el('fieldset', { class: 'field', style: { border: 0, padding: 0, margin: 0 } }, el('legend', { class: 'field__label' }, 'Tamanho'), sizeGroup), customBox,
      el('div', { class: 'field-row' }, num('pc-copies', 'Cópias de cada', 'copies', 1, 60), num('pc-margin', 'Margem (mm)', 'margin', 0, 40)),
      el('div', { class: 'field-row' }, num('pc-gap', 'Espaço entre (mm)', 'gap', 0, 30), el('label', { class: 'check', style: { alignSelf: 'end' } }, cut, el('span', {}, 'Linhas de corte'))),
      el('fieldset', { class: 'field', style: { border: 0, padding: 0, margin: 0 } }, el('legend', { class: 'field__label' }, 'Papel'), orient),
      el('fieldset', { class: 'field', style: { border: 0, padding: 0, margin: 0 } }, el('legend', { class: 'field__label' }, 'Lados'), sides), flipBox,
      issues,
      el('details', { class: 'notice notice--info', style: { display: 'block' } }, el('summary', { style: { fontWeight: 700, cursor: 'pointer' } }, 'Dicas para imprimir no tamanho certo'),
        el('ul', { style: { margin: '8px 0 0', paddingLeft: '18px', display: 'grid', gap: '4px' } },
          el('li', {}, 'Na janela de impressão, escolha escala 100% (ou “Tamanho real”) e desative “Ajustar à página”.'),
          el('li', {}, 'Margens: “Nenhuma” ou “Mínimas”. A posição exata depende da impressora; o lume. não controla margens físicas.'),
          el('li', {}, 'Para frente e verso, imprima primeiro a folha de teste e confira a régua de 100 mm.'),
          el('li', {}, 'Papel fotográfico ou couché de 180–250 g/m² dá um acabamento de ingresso.'))),
      el('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } }, printBtn, pdfBtn, testBtn)),
    el('div', { class: 'stack' }, summary, preview));

  const modal = openModal({ title: 'Imprimir', content, size: 'lg' });
  content.addEventListener('change', (e) => {
    const t = e.target;
    if (t.name === 'size') { cfg.size = t.value; customBox.hidden = cfg.size !== 'custom'; }
    if (t.name === 'orient') cfg.orientation = t.value;
    if (t.name === 'sides') { cfg.sides = t.value; flipBox.hidden = cfg.sides !== 'both'; }
    if (t.name === 'flip') cfg.flip = t.value;
    update();
  });
  customW.addEventListener('input', () => { cfg.customW = Number(customW.value); update(); });

  let layout = null;
  function update() {
    const w = currentWidth();
    const hint = $('#pc-w-h', content);
    let err = '';
    if (cfg.size === 'custom') {
      if (!Number.isFinite(w) || w < MIN_W) err = `Use pelo menos ${MIN_W} mm de largura para manter o texto legível.`;
      hint.textContent = Number.isFinite(w) ? `${fmt(w)} × ${fmt(w / 3)} mm` : '';
    }
    if (cfg.margin < 0 || cfg.gap < 0 || cfg.copies < 1 || !Number.isInteger(cfg.copies) || cfg.copies > 60) err = err || 'Revise cópias (1 a 60), margens e espaçamento.';
    layout = err ? { error: err } : computeLayout({ orientation: cfg.orientation, margin: cfg.margin, gap: cfg.gap, w, count: items.length * cfg.copies });
    issues.replaceChildren();
    if (layout.error) {
      issues.append(el('div', { class: 'notice notice--error', role: 'alert' }, el('span', { html: icon('warn') }), el('span', {}, layout.error)));
      summary.textContent = ''; preview.replaceChildren(); printBtn.disabled = pdfBtn.disabled = true; return;
    }
    printBtn.disabled = pdfBtn.disabled = false;
    const totalPages = layout.pages * (cfg.sides === 'both' ? 2 : 1);
    summary.textContent = `${layout.perPage} por folha (${layout.cols} × ${layout.rows}) · ${fmt(w)} × ${fmt(w / 3)} mm · ${totalPages} página${totalPages > 1 ? 's' : ''}${cfg.sides === 'both' ? ' (frente e verso intercaladas)' : ''}`;
    // Alertas de resolução e de texto
    for (const m of items) {
      const cover = state.photos.get(m.coverPhotoId);
      if (cover) {
        const ppi = effectivePPI(cover, m.crops?.[m.coverPhotoId] || DEFAULT_CROP, PHOTO_ASPECT, w * 448 / 900);
        if (ppi < 150) issues.append(el('div', { class: 'notice', role: 'note' }, el('span', { html: icon('warn') }), el('span', {}, `“${m.title}”: a foto terá cerca de ${Math.round(ppi)} ppp neste tamanho (o ideal é 300). Ela pode sair borrada; prefira um tamanho menor ou menos zoom.`)));
        else if (ppi < 280) issues.append(el('div', { class: 'notice notice--info', role: 'note' }, el('span', { html: icon('info') }), el('span', {}, `“${m.title}”: cerca de ${Math.round(ppi)} ppp neste tamanho — boa qualidade, abaixo dos 300 ideais.`)));
      }
      if (cfg.sides === 'both' && layoutTicket(m).overflow) issues.append(el('div', { class: 'notice notice--info' }, el('span', { html: icon('info') }), el('span', {}, `“${m.title}”: parte do texto não cabe no verso impresso. O PDF inclui uma página complementar com o texto integral.`)));
    }
    renderPreview();
  }
  let previewToken = 0;
  async function renderPreview() {
    const token = ++previewToken;
    const pages = await buildPages(items, layout, { quality: 'display', ppi: 90 });
    if (token !== previewToken) return;
    const scale = (cfg.orientation === 'portrait' ? 320 : 420) / layout.page.w;
    preview.replaceChildren(...pages.map((pg, i) => el('div', { class: 'stack', style: { gap: '6px', justifyItems: 'center' } },
      el('span', { class: 'print-preview__label' }, `Página ${i + 1} — ${pg.side === 'back' ? 'verso' : 'frente'}`),
      sheetElement(pg, layout.page, scale, { showMargin: true }))));
  }
  printBtn.addEventListener('click', async () => {
    printBtn.disabled = true; const label = printBtn.querySelector('span'); label.textContent = 'Preparando…';
    try { await printNow(items, layout); } catch (e) { toast(e.message || 'Falha ao preparar a impressão.', { type: 'error' }); }
    finally { printBtn.disabled = false; label.textContent = 'Imprimir'; }
  });
  pdfBtn.addEventListener('click', async () => {
    pdfBtn.disabled = true; const label = pdfBtn.querySelector('span'); label.textContent = 'Gerando PDF…';
    try { const blob = await buildPDF(items, layout); downloadBlob(blob, `lume-${items.length === 1 ? slugify(items[0].title) : 'ingressos'}-${cfg.size === 'custom' ? Math.round(currentWidth()) + 'mm' : SIZES[cfg.size].label.toLowerCase()}.pdf`); playSound('print'); toast('PDF pronto. Imprima em escala 100%.'); }
    catch (e) { toast(e.message || 'Falha ao gerar o PDF.', { type: 'error' }); }
    finally { pdfBtn.disabled = false; label.textContent = 'Baixar PDF'; }
  });
  testBtn.addEventListener('click', async () => { try { downloadBlob(await buildTestPDF(), 'lume-folha-de-teste.pdf'); } catch (e) { toast(e.message, { type: 'error' }); } });
  update();
  return modal;
}

/** Gera as páginas (frente e, se pedido, verso intercalado) com imagens do ingresso. */
async function buildPages(items, layout, { quality = 'original', ppi = PPI } = {}) {
  const px = Math.round((layout.w / 25.4) * ppi);
  const backStub = cfg.flip === 'top' ? 'right' : 'left';
  const cache = new Map();
  const img = async (m, side) => {
    const key = `${m.id}:${side}`;
    if (!cache.has(key)) cache.set(key, renderTicketCanvas(m, side, state.photos, px, { quality, categoryName: categoryName(m.category), background: '#FFFFFF', backStub }));
    return cache.get(key);
  };
  const list = items.flatMap((m) => Array.from({ length: cfg.copies }, () => m));
  const pages = [];
  for (let p = 0; p < layout.pages; p++) {
    const fr = { side: 'front', items: [] }, bk = { side: 'back', items: [] };
    for (let i = 0; i < list.length; i++) {
      const s = layout.slots[i]; if (s.page !== p) continue;
      fr.items.push({ ...s, canvas: await img(list[i], 'front') });
      if (cfg.sides === 'both') bk.items.push({ ...backSlot(s, layout.page, cfg.flip), canvas: await img(list[i], 'back') });
    }
    pages.push(fr); if (cfg.sides === 'both') pages.push(bk);
  }
  return pages;
}

function cutMarks(s) {
  const L = 4, o = 1.2; // mm
  return [
    [s.x - o - L, s.y, L, 0], [s.x + s.w + o, s.y, L, 0], [s.x - o - L, s.y + s.h, L, 0], [s.x + s.w + o, s.y + s.h, L, 0],
    [s.x, s.y - o - L, 0, L], [s.x + s.w, s.y - o - L, 0, L], [s.x, s.y + s.h + o, 0, L], [s.x + s.w, s.y + s.h + o, 0, L],
  ];
}

function sheetElement(pg, page, scale, { showMargin = false, urls } = {}) {
  const u = (v) => (scale ? `${v * scale}px` : `${v}mm`); // scale = px por mm na prévia
  const sheet = el('div', { class: 'sheet', style: { width: u(page.w), height: u(page.h) } });
  if (showMargin) sheet.append(el('div', { class: 'sheet__margin', style: { left: u(cfg.margin), top: u(cfg.margin), right: u(cfg.margin), bottom: u(cfg.margin) } }));
  pg.items.forEach((it, i) => {
    const src = urls ? urls[i] : it.canvas.toDataURL('image/jpeg', 0.8);
    sheet.append(el('div', { class: 'sheet__item', style: { left: u(it.x), top: u(it.y), width: u(it.w), height: u(it.h) } }, el('img', { src, alt: '' })));
    if (cfg.cutLines && pg.side === 'front') cutMarks(it).forEach(([x, y, w, h]) => sheet.append(el('div', { class: 'sheet__mark', style: { left: u(x), top: u(y), width: w ? u(w) : u(0.2), height: h ? u(h) : u(0.2) } })));
  });
  return sheet;
}

async function printNow(items, layout) {
  const pages = await buildPages(items, layout);
  const root = $('#print-root');
  root.replaceChildren();
  let style = $('#lume-page-style');
  if (!style) { style = el('style', { id: 'lume-page-style' }); document.head.append(style); }
  style.textContent = `@page { size: A4 ${cfg.orientation}; margin: 0; }`;
  const allUrls = [];
  for (const pg of pages) {
    const urls = [];
    for (const it of pg.items) { const u = URL.createObjectURL(await canvasToBlob(it.canvas, 'image/jpeg', 0.95)); urls.push(u); allUrls.push(u); }
    root.append(sheetElement(pg, layout.page, 0, { urls }));
  }
  await Promise.all([...root.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
  await document.fonts?.ready;
  playSound('print');
  const cleanup = () => { root.replaceChildren(); allUrls.forEach((u) => URL.revokeObjectURL(u)); window.removeEventListener('afterprint', cleanup); };
  window.addEventListener('afterprint', cleanup);
  window.print();
}

// ---------------- PDF ----------------
let jspdfPromise;
export function loadJsPDF() {
  if (window.jspdf?.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
  jspdfPromise = jspdfPromise || new Promise((res, rej) => {
    const s = el('script', { src: new URL('../vendor/jspdf.umd.min.js', import.meta.url).href });
    s.onload = () => (window.jspdf?.jsPDF ? res(window.jspdf.jsPDF) : rej(new Error('jsPDF não carregou.')));
    s.onerror = () => { jspdfPromise = null; rej(new Error('Não foi possível carregar o gerador de PDF.')); };
    document.head.append(s);
  });
  return jspdfPromise;
}

export async function buildPDF(items, layout) {
  const JsPDF = await loadJsPDF();
  const pages = await buildPages(items, layout);
  const doc = new JsPDF({ unit: 'mm', format: 'a4', orientation: cfg.orientation, compress: true });
  doc.setProperties({ title: 'lume. — ingressos', creator: 'lume.' });
  const dataCache = new Map();
  pages.forEach((pg, pi) => {
    if (pi > 0) doc.addPage('a4', cfg.orientation);
    pg.items.forEach((it) => {
      let alias = dataCache.get(it.canvas);
      if (!alias) { alias = `img${dataCache.size}`; dataCache.set(it.canvas, alias); it.canvas.__data = it.canvas.toDataURL('image/jpeg', 0.93); }
      doc.addImage(it.canvas.__data, 'JPEG', it.x, it.y, it.w, it.h, alias, 'FAST');
      if (cfg.cutLines && pg.side === 'front') { doc.setLineWidth(0.15); doc.setDrawColor(0); cutMarks(it).forEach(([x, y, w, h]) => doc.line(x, y, x + w, y + h)); }
    });
  });
  // Página complementar para textos que não couberam no verso
  if (cfg.sides === 'both') {
    for (const m of items) {
      if (!layoutTicket(m).overflow) continue;
      doc.addPage('a4', 'portrait');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor(51, 0, 71);
      doc.text(doc.splitTextToSize(m.title, 170), 20, 24);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
      const lines = doc.splitTextToSize(fullTextOf(m, categoryName(m.category)).slice(1).join('\n\n'), 170);
      let y = 36;
      for (const ln of lines) { if (y > 280) { doc.addPage('a4', 'portrait'); y = 20; } doc.text(ln, 20, y); y += 5.6; }
      doc.setFontSize(8); doc.setTextColor(120); doc.text('Página complementar — lume.', 20, 290);
    }
  }
  return doc.output('blob');
}

export async function buildTestPDF() {
  const JsPDF = await loadJsPDF();
  const page = PAPER[cfg.orientation];
  const doc = new JsPDF({ unit: 'mm', format: 'a4', orientation: cfg.orientation });
  const cross = (x, y) => { doc.line(x - 6, y, x + 6, y); doc.line(x, y - 6, x, y + 6); doc.circle(x, y, 3); };
  const marker = { x: 40, y: 60, w: 0, h: 0 };
  doc.setLineWidth(0.25);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.text('FRENTE — folha de teste lume.', page.w / 2, 22, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  doc.text(doc.splitTextToSize('1. Imprima em escala 100% (sem "Ajustar à página"). 2. Meça a régua: ela deve ter exatamente 100 mm. 3. Em frente e verso, segure a folha contra a luz: o círculo cheio do verso deve coincidir com o alvo marcado abaixo. Se não coincidir, troque a opção "Como a folha vira".', page.w - 40), 20, 32);
  [[20, 20], [page.w - 20, 20], [20, page.h - 20], [page.w - 20, page.h - 20]].forEach(([x, y]) => cross(x, y));
  cross(marker.x, marker.y); doc.text('alvo', marker.x + 8, marker.y + 1.5);
  const ry = page.h / 2;
  doc.line(20, ry, 120, ry);
  for (let i = 0; i <= 100; i += 1) doc.line(20 + i, ry, 20 + i, ry - (i % 10 === 0 ? 5 : i % 5 === 0 ? 3.5 : 2));
  [0, 50, 100].forEach((v) => doc.text(`${v}`, 20 + v, ry + 5, { align: 'center' }));
  doc.text('100 mm', 125, ry + 1);
  doc.addPage('a4', cfg.orientation);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.text('VERSO', page.w / 2, 22, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  doc.text(cfg.flip === 'top' ? 'Opção testada: virar por cima' : 'Opção testada: virar pela lateral', page.w / 2, 30, { align: 'center' });
  const b = backSlot(marker, page, cfg.flip);
  doc.setFillColor(114, 9, 183); doc.circle(b.x, b.y, 3, 'F');
  [[20, 20], [page.w - 20, 20], [20, page.h - 20], [page.w - 20, page.h - 20]].forEach(([x, y]) => cross(x, y));
  return doc.output('blob');
}
