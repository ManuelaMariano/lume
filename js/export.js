// lume. — imagens do ingresso: “Salvar na galeria”, compartilhar e “Mais formatos”.
// As imagens são redesenhadas no Canvas: não carregam EXIF, GPS nem outros metadados da foto original.
import { el, toast, openModal, canvasToBlob, downloadBlob, slugify, formatBytes, isValidISODate } from './utils.js';
import { icon } from './icons.js';
import { state, categoryName } from './store.js';
import { renderTicketCanvas } from './tickets.js';
import { buildPDF, computeLayout, withPrintConfig } from './print.js';
import { playSound } from './fx.js';

export const FORMATS = {
  jpeg: { label: 'JPEG', hint: '2700 × 900 px, recomendado', mime: 'image/jpeg', ext: 'jpg' },
  png: { label: 'PNG', hint: '2700 × 900 px, fundo transparente', mime: 'image/png', ext: 'png' },
  story: { label: 'Stories', hint: '1080 × 1920 px', mime: 'image/png', ext: 'png', W: 1080, H: 1920, suffix: '-stories' },
  post: { label: 'Quadrado', hint: '1080 × 1080 px', mime: 'image/png', ext: 'png', W: 1080, H: 1080, suffix: '-quadrado' },
  pdf: { label: 'PDF', hint: 'tamanho Médio, 15 × 5 cm', mime: 'application/pdf', ext: 'pdf' },
};
const JPEG_QUALITY = 0.95;

/** Ex.: lume-noite-de-show-2026-12-30.jpg */
export function fileName(m, format = 'jpeg', withBack = false) {
  const f = FORMATS[format];
  return ['lume', slugify(m.title), isValidISODate(m.date) ? m.date : ''].filter(Boolean).join('-') + (f.suffix || '') + (withBack ? '-frente-e-verso' : '') + `.${f.ext}`;
}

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

/** Gera o arquivo do formato pedido. `photos` permite exportar um rascunho que ainda não foi salvo. */
export async function exportBlob(m, format, { withBack = false, photos = state.photos } = {}) {
  const f = FORMATS[format];
  const opts = { quality: 'original', categoryName: categoryName(m.category) };
  if (format === 'pdf') {
    const layout = computeLayout({ orientation: 'portrait', margin: 10, gap: 4, w: 150, count: 1 });
    return withPrintConfig({ orientation: 'portrait', copies: 1, sides: withBack ? 'both' : 'front', flip: 'side', cutLines: true, margin: 10, gap: 4 }, () => buildPDF([m], layout));
  }
  if (format === 'png' || format === 'jpeg') {
    const W = 2700, gap = 60;
    const bg = format === 'jpeg' ? '#FFFFFF' : undefined;
    const front = await renderTicketCanvas(m, 'front', photos, W, { ...opts, background: bg });
    if (!withBack) return canvasToBlob(front, f.mime, JPEG_QUALITY);
    const back = await renderTicketCanvas(m, 'back', photos, W, { ...opts, background: bg });
    const c = document.createElement('canvas'); c.width = W; c.height = front.height * 2 + gap;
    const ctx = c.getContext('2d'); if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.drawImage(front, 0, 0); ctx.drawImage(back, 0, front.height + gap);
    return canvasToBlob(c, f.mime, JPEG_QUALITY);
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
  const front = await renderTicketCanvas(m, 'front', photos, tw * scale, opts);
  ctx.drawImage(front, 60, y0, tw, th);
  if (withBack) { const back = await renderTicketCanvas(m, 'back', photos, tw * scale, opts); ctx.drawImage(back, 60, y0 + th + gap, tw, th); }
  ctx.restore();
  return canvasToBlob(c, f.mime);
}

// ---------------- Entrega: galeria, download e compartilhamento ----------------
/** iPadOS se apresenta como Mac; o toque denuncia o aparelho. */
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const isAndroid = () => /Android/i.test(navigator.userAgent);
export function canShareFile(file) {
  try { return !!(navigator.share && navigator.canShare && navigator.canShare({ files: [file] })); } catch { return false; }
}

// A última imagem fica pronta de antemão: o iPhone só abre o menu de compartilhar logo depois do toque.
const ready = new Map();
export function prepareImage(m, { format = 'jpeg', withBack = false, photos } = {}) {
  const make = async () => { const b = await exportBlob(m, format, { withBack, photos }); return new File([b], fileName(m, format, withBack), { type: b.type }); };
  if (photos) return make();
  const key = [m.id, m.updatedAt, m.title, format, withBack].join('|');
  if (!ready.has(key)) {
    const p = make(); ready.set(key, p);
    p.catch(() => ready.delete(key));
    while (ready.size > 2) ready.delete(ready.keys().next().value);
  }
  return ready.get(key);
}

let sharing = false;
/** Abre o menu do sistema. Retorna 'shared', 'cancelled', 'gesture' (precisa de outro toque) ou 'failed'. */
export async function shareFile(file) {
  if (sharing) return 'cancelled';
  sharing = true;
  try { await navigator.share({ files: [file] }); return 'shared'; } catch (e) {
    return e.name === 'AbortError' ? 'cancelled' : e.name === 'NotAllowedError' ? 'gesture' : 'failed';
  } finally { sharing = false; }
}

function download(file) {
  downloadBlob(file, file.name); playSound('pop');
  // O navegador não informa ao site se o arquivo foi mesmo gravado, por isso falamos só em “download iniciado”.
  if (isAndroid()) toast(`Download iniciado. A imagem costuma aparecer na galeria, no álbum Download, ou no app Arquivos, em Downloads: ${file.name}`, { timeout: 10000 });
  else toast(`Download iniciado: ${file.name}`, { timeout: 6000 });
}

/** Janela com a imagem pronta: para um segundo toque no iPhone ou para salvar tocando e segurando. */
function openImageSheet(file, { forShare = false } = {}) {
  const url = URL.createObjectURL(file), shareable = canShareFile(file);
  const label = forShare ? 'Compartilhar' : 'Salvar na galeria';
  const go = el('button', { class: 'btn btn--primary btn--block', type: 'button', html: `${icon(forShare ? 'share' : 'download')}<span>${label}</span>` });
  go.addEventListener('click', async () => {
    const res = shareable ? await shareFile(file) : 'failed';
    if (res === 'failed' || res === 'gesture') download(file); else report(res, forShare);
    if (res !== 'cancelled') modal.close();
  });
  const modal = openModal({ title: 'Sua imagem está pronta', size: 'sm', onClose: () => setTimeout(() => URL.revokeObjectURL(url), 1000), content: el('div', { class: 'stack' },
    el('img', { src: url, alt: 'Imagem do ingresso', class: 'ready-image' }),
    el('p', { class: 'muted' }, isIOS() ? (shareable ? 'Toque no botão e escolha “Salvar Imagem”.' : 'Toque e segure na imagem e escolha “Salvar em Fotos”.') : 'Escolha como guardar a imagem.'),
    go) });
}
function report(res, forShare) {
  if (res === 'cancelled') toast(forShare ? 'Compartilhamento cancelado. Sua memória continua aqui.' : 'Você fechou o menu antes de salvar. É só tocar de novo quando quiser.');
  else if (!forShare) toast('Se você escolheu “Salvar Imagem”, ela está no app Fotos.', { timeout: 6000 });
}

/** Salva a imagem do jeito que cada aparelho permite. */
async function deliver(file) {
  if (!isIOS()) return download(file);
  if (!canShareFile(file)) return openImageSheet(file);
  const res = await shareFile(file);
  if (res === 'gesture' || res === 'failed') openImageSheet(file); else report(res, false);
}
async function deliverShare(file) {
  const res = await shareFile(file);
  if (res === 'gesture') openImageSheet(file, { forShare: true });
  else if (res === 'failed') { toast('Não foi possível abrir o compartilhamento. Vamos baixar a imagem.', { type: 'error' }); download(file); } else report(res, true);
}

/** Botão que gera a imagem e a entrega; mostra que está preparando e aceita um toque por vez. */
function imageButton(m, { label, ic, cls, action, photos }) {
  const b = el('button', { class: cls, type: 'button', html: `${icon(ic)}<span></span>` });
  const text = b.querySelector('span'); text.textContent = label;
  b.addEventListener('click', async () => {
    if (b.getAttribute('aria-busy') === 'true') return;
    b.setAttribute('aria-busy', 'true');
    const slow = setTimeout(() => { text.textContent = 'Preparando…'; }, 150);
    try { await action(await prepareImage(typeof m === 'function' ? m() : m, { photos })); }
    catch (e) { toast(`Não foi possível gerar a imagem. ${e.message || ''}`.trim(), { type: 'error', timeout: 8000 }); }
    finally { clearTimeout(slow); text.textContent = label; b.removeAttribute('aria-busy'); }
  });
  return b;
}
export const galleryButton = (m, { cls = 'btn btn--primary', label = 'Salvar na galeria', photos } = {}) => imageButton(m, { label, ic: 'download', cls, action: deliver, photos });
export const shareButton = (m, { cls = 'btn btn--outline' } = {}) => imageButton(m, {
  label: 'Compartilhar', ic: 'share', cls,
  action: async (file) => { if (canShareFile(file)) await deliverShare(file); else openExportDialog(typeof m === 'function' ? m() : m, { share: true }); },
});

/** “Mais formatos”: opções avançadas, fora do caminho principal. */
export function openExportDialog(m, { share = false } = {}) {
  let format = 'jpeg', withBack = false, file = null, token = 0, url = '';
  const preview = el('div', { class: 'share-preview', 'aria-live': 'polite' });
  const status = el('p', { class: 'field__hint', 'aria-live': 'polite' });
  const cards = (name, options, value, onChange) => el('div', { class: 'radio-cards' }, options.map(([k, label, hint]) => {
    const i = el('input', { type: 'radio', name, value: k, checked: k === value });
    i.addEventListener('change', () => { onChange(k); regen(); });
    return el('label', { class: 'radio-card' }, i, el('span', {}, el('b', {}, label), hint ? el('small', {}, hint) : null));
  }));
  const group = (legend, content) => el('fieldset', { class: 'field', style: { border: 0, padding: 0, margin: 0 } }, el('legend', { class: 'field__label' }, legend), content);
  const save = el('button', { class: 'btn btn--primary', type: 'button', disabled: true, html: `${icon('download')}<span></span>` });
  const send = el('button', { class: 'btn btn--outline', type: 'button', hidden: true, html: `${icon('share')}<span>Compartilhar</span>` });
  async function regen() {
    const t = ++token; file = null; save.disabled = true; send.hidden = true;
    save.querySelector('span').textContent = format === 'pdf' ? 'Baixar PDF' : isIOS() ? 'Salvar na galeria' : 'Baixar';
    preview.replaceChildren(el('p', { class: 'muted' }, 'Gerando prévia…')); status.textContent = '';
    try {
      const f = await prepareImage(m, { format, withBack });
      if (t !== token) return;
      file = f;
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(f);
      preview.replaceChildren(format === 'pdf' ? el('p', {}, el('span', { html: icon('pdf'), style: { display: 'inline-block', width: '22px', verticalAlign: 'middle' } }), ' PDF com o ingresso em 15 × 5 cm, pronto para imprimir em escala 100%.')
        : el('img', { src: url, alt: `Prévia: ${m.title}` }));
      status.textContent = `${f.name} · ${formatBytes(f.size)}`;
      save.disabled = false; send.hidden = !canShareFile(f);
    } catch (e) { if (t === token) preview.replaceChildren(el('p', { class: 'field__error' }, e.message || 'Falha ao gerar a imagem.')); }
  }
  save.addEventListener('click', () => { if (file) { if (format === 'pdf') download(file); else deliver(file); } });
  send.addEventListener('click', () => { if (file) deliverShare(file); });
  openModal({ title: 'Mais formatos', size: 'md', onClose: () => { token++; if (url) setTimeout(() => URL.revokeObjectURL(url), 1000); }, content: el('div', { class: 'stack' },
    share ? el('div', { class: 'notice notice--info' }, el('span', { html: icon('info') }), el('span', {}, 'Este navegador não compartilha arquivos diretamente. Baixe a imagem e envie pelo app que preferir.')) : null,
    group('Formato', cards('fmt', Object.entries(FORMATS).map(([k, f]) => [k, f.label, f.hint]), format, (k) => { format = k; })),
    group('Lados', cards('sides', [['front', 'Somente frente'], ['both', 'Frente e verso']], 'front', (k) => { withBack = k === 'both'; })),
    preview, status,
    el('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } }, save, send),
    el('p', { class: 'field__hint' }, 'Nada é enviado automaticamente. As imagens não levam localização nem dados da câmera.')) });
  regen();
}
