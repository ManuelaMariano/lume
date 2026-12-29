// lume. — download e compartilhamento (PNG, JPEG, stories, post, PDF).
// As imagens são redesenhadas no Canvas: não carregam EXIF, GPS nem outros metadados da foto original.
import { el, toast, openModal, canvasToBlob, downloadBlob, slugify } from './utils.js';
import { icon } from './icons.js';
import { state, categoryName } from './store.js';
import { renderTicketCanvas } from './tickets.js';
import { buildPDF, computeLayout, withPrintConfig } from './print.js';
import { playSound } from './fx.js';

export const FORMATS = {
  png: { label: 'PNG alta qualidade', hint: '2700 × 900 px', mime: 'image/png', ext: 'png' },
  jpeg: { label: 'JPEG', hint: '2700 × 900 px, arquivo menor', mime: 'image/jpeg', ext: 'jpg' },
  story: { label: 'Stories', hint: '1080 × 1920 px', mime: 'image/png', ext: 'png', W: 1080, H: 1920 },
  post: { label: 'Post', hint: '1080 × 1080 px', mime: 'image/png', ext: 'png', W: 1080, H: 1080 },
  pdf: { label: 'PDF', hint: 'tamanho Médio, 15 × 5 cm', mime: 'application/pdf', ext: 'pdf' },
};

function paintBackdrop(ctx, W, H) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#F2EAFF'); g.addColorStop(0.55, '#E3D0FF'); g.addColorStop(1, '#D3B8FF');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  for (let y = 0; y < H * 0.35; y += 18) for (let x = W * 0.45; x < W; x += 18) {
    const r = 2.6 * (1 - y / (H * 0.35)) * ((x - W * 0.45) / (W * 0.55));
    if (r > 0.3) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(W / 2, H / 2, W * 0.62, H * 0.2, -0.2, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(114,9,183,.75)'; ctx.font = 'italic 800 34px Poppins'; ctx.textAlign = 'center';
  ctx.fillText('lume.', W / 2, H - 44);
}

/** Gera o blob do formato pedido. */
export async function exportBlob(m, format, { withBack = false } = {}) {
  const f = FORMATS[format];
  const opts = { quality: 'original', categoryName: categoryName(m.category) };
  if (format === 'pdf') {
    const layout = computeLayout({ orientation: 'portrait', margin: 10, gap: 4, w: 150, count: 1 });
    return withPrintConfig({ orientation: 'portrait', copies: 1, sides: withBack ? 'both' : 'front', flip: 'side', cutLines: true, margin: 10, gap: 4 }, () => buildPDF([m], layout));
  }
  if (format === 'png' || format === 'jpeg') {
    const W = 2700, gap = 60;
    const bg = format === 'jpeg' ? '#FFFFFF' : undefined;
    const front = await renderTicketCanvas(m, 'front', state.photos, W, { ...opts, background: bg });
    if (!withBack) return canvasToBlob(front, f.mime, 0.92);
    const back = await renderTicketCanvas(m, 'back', state.photos, W, { ...opts, background: bg });
    const c = document.createElement('canvas'); c.width = W; c.height = front.height * 2 + gap;
    const ctx = c.getContext('2d'); if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.drawImage(front, 0, 0); ctx.drawImage(back, 0, front.height + gap);
    return canvasToBlob(c, f.mime, 0.92);
  }
  // stories / post: ingresso inteiro, centralizado, sem deformar
  const c = document.createElement('canvas'); c.width = f.W; c.height = f.H;
  const ctx = c.getContext('2d');
  paintBackdrop(ctx, f.W, f.H);
  const tw = f.W - 120, th = tw / 3, gap = 40;
  const total = withBack ? th * 2 + gap : th;
  const y0 = (f.H - total) / 2 - (format === 'story' ? 30 : 0);
  const scale = 2;
  ctx.save(); ctx.shadowColor = 'rgba(80,0,120,.25)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
  const front = await renderTicketCanvas(m, 'front', state.photos, tw * scale, opts);
  ctx.drawImage(front, 60, y0, tw, th);
  if (withBack) { const back = await renderTicketCanvas(m, 'back', state.photos, tw * scale, opts); ctx.drawImage(back, 60, y0 + th + gap, tw, th); }
  ctx.restore();
  return canvasToBlob(c, f.mime);
}

export function openExportDialog(m, { mode = 'download' } = {}) {
  const canShareFiles = !!(navigator.canShare && navigator.share);
  let format = 'png', withBack = false, blob = null, token = 0;
  const preview = el('div', { class: 'share-preview', 'aria-live': 'polite' }, el('p', { class: 'muted' }, 'Gerando prévia…'));
  const status = el('p', { class: 'field__hint', 'aria-live': 'polite' });
  const radios = el('div', { class: 'radio-cards' }, Object.entries(FORMATS).filter(([k]) => mode === 'download' || k !== 'pdf').map(([k, f]) => {
    const i = el('input', { type: 'radio', name: 'fmt', value: k, checked: k === format });
    i.addEventListener('change', () => { format = k; regen(); });
    return el('label', { class: 'radio-card' }, i, el('span', {}, el('b', {}, f.label), el('small', {}, f.hint)));
  }));
  const back = el('input', { type: 'checkbox' });
  back.addEventListener('change', () => { withBack = back.checked; regen(); });
  const dl = el('button', { class: `btn ${mode === 'download' ? 'btn--primary' : 'btn--outline'}`, type: 'button', html: `${icon('download')}<span>Baixar</span>`, disabled: true });
  const sh = canShareFiles ? el('button', { class: `btn ${mode === 'share' ? 'btn--primary' : 'btn--outline'}`, type: 'button', html: `${icon('share')}<span>Compartilhar</span>`, disabled: true }) : null;
  const filename = () => `lume-${slugify(m.title)}${format === 'story' ? '-stories' : format === 'post' ? '-post' : ''}.${FORMATS[format].ext}`;
  async function regen() {
    const t = ++token; blob = null; dl.disabled = true; if (sh) sh.disabled = true;
    preview.replaceChildren(el('p', { class: 'muted' }, 'Gerando prévia…'));
    try {
      const b = await exportBlob(m, format, { withBack });
      if (t !== token) return;
      blob = b;
      preview.replaceChildren(format === 'pdf' ? el('p', {}, el('span', { html: icon('pdf'), style: { display: 'inline-block', width: '22px', verticalAlign: 'middle' } }), ' PDF com o ingresso em 15 × 5 cm, pronto para imprimir em escala 100%.')
        : el('img', { src: URL.createObjectURL(b), alt: `Prévia: ${m.title}` }));
      status.textContent = `${filename()} · ${(b.size / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
      dl.disabled = false;
      if (sh) sh.disabled = !navigator.canShare({ files: [new File([b], filename(), { type: b.type })] });
    } catch (e) { if (t === token) preview.replaceChildren(el('p', { class: 'field__error' }, e.message || 'Falha ao gerar a imagem.')); }
  }
  dl.addEventListener('click', () => { if (blob) { downloadBlob(blob, filename()); playSound('pop'); toast('Download iniciado.'); } });
  sh?.addEventListener('click', async () => {
    if (!blob) return;
    try { await navigator.share({ files: [new File([blob], filename(), { type: blob.type })], title: m.title }); }
    catch (e) { if (e.name !== 'AbortError') { toast('Não foi possível compartilhar. Baixando o arquivo.', { type: 'error' }); downloadBlob(blob, filename()); } }
  });
  const content = el('div', { class: 'stack' },
    el('fieldset', { class: 'field', style: { border: 0, padding: 0, margin: 0 } }, el('legend', { class: 'field__label' }, 'Formato'), radios),
    el('label', { class: 'check' }, back, el('span', {}, 'Incluir o verso')),
    preview, status,
    !canShareFiles && mode === 'share' ? el('div', { class: 'notice notice--info' }, el('span', { html: icon('info') }), el('span', {}, 'Este navegador não compartilha arquivos diretamente. Baixe a imagem e envie pelo app que preferir.')) : null,
    el('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } }, sh, dl),
    el('p', { class: 'field__hint' }, 'Nada é enviado automaticamente. As imagens geradas não levam localização nem dados da câmera.'));
  openModal({ title: mode === 'share' ? 'Compartilhar ingresso' : 'Baixar ingresso', content, size: 'md' });
  regen();
}
