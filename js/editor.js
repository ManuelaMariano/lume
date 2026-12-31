// lume. — editor de memórias em quatro etapas (Fotografia, Informações, Personalização, Revisão).
// Cada mudança é guardada como rascunho no IndexedDB. Uma falha ao salvar nunca limpa o formulário nem apaga o rascunho.
import { $, el, toast, openModal, confirmDialog, isValidISODate, formatDateDots, safeHttpUrl, debounce, clamp, uuid, announce } from './utils.js';
import { icon } from './icons.js';
import { state, categoryName } from './store.js';
import { newMemory, saveMemory, put, saveDraft, saveDraftPhoto, deleteDraftPhoto, deleteDraft, loadDraft, freeSpace, StorageError } from './database.js';
import { importPhoto, getBitmap, renderCroppedPhoto, DEFAULT_CROP, FILTERS, thumbURL, effectivePPI, PhotoError } from './photos.js';
import { renderTicketSVG, layoutTicket, THEMES, FONTS, STICKERS, BORDERS, PHOTO_ASPECT, COLOR_PARTS, resolveColors, lowContrast, textureOf, seedOf } from './tickets.js';
import { TEXTURES, TEXTURE_AREAS, DEFAULT_INTENSITY, textureNodes } from './textures.js';
import { DECOR, DECOR_GROUPS, DECOR_LIMIT, decorNodes, firstSpot, settle } from './decor.js';
import { sceneToSVG } from './scene.js';
import { toHex, readable } from './color.js';
import { createStage } from './stage.js';
import { flipTicket } from './ui.js';
import { galleryButton } from './export.js';
import { navigate } from './app.js';
import { playSound } from './fx.js';

const STEPS = ['Foto', 'Informações', 'Estilo', 'Revisão'];
const AUTOSAVE_MS = 500, SAVE_TIMEOUT = 45000;
let draft = null;
let saving = false;
/** Rascunhos deixados de lado nesta sessão. Se o armazenamento falhar, eles continuam disponíveis aqui. */
const parked = new Map();

export function editorHasDraft() { return !!draft?.dirty; }

// ---------------- Rascunho ----------------
// O ID do rascunho é o do ingresso: há no máximo um por memória, e salvar de novo nunca cria outro ingresso.
const makeDraft = (memory, extra = {}) => ({ id: memory.id, memory, newPhotos: new Map(), stored: new Set(), step: 1, editingId: null, dirty: false, rev: 0, savedRev: 0, error: null, ...extra });
const toRecord = (d) => ({ id: d.id, memory: structuredClone(d.memory), step: d.step, editingId: d.editingId, suggestedDate: d.suggestedDate || '', suggestedTime: d.suggestedTime || '', updatedAt: new Date().toISOString() });

let queue = Promise.resolve();
let timer;
/** Grava o rascunho, uma gravação por vez. Nunca lança: o resultado aparece no indicador e em `draft.error`. */
function persist(d = draft) {
  clearTimeout(timer);
  if (!d?.dirty) return queue;
  queue = queue.then(async () => {
    if (d.closed || d.savedRev === d.rev) return;
    const rev = d.rev, rec = toRecord(d);
    try {
      for (const p of [...d.newPhotos.values()]) if (!d.stored.has(p.id)) { await saveDraftPhoto(d.id, p); d.stored.add(p.id); }
      if (d.closed) return;
      await saveDraft(rec);
      for (const id of [...d.stored]) if (!d.newPhotos.has(id)) { await deleteDraftPhoto(d.id, id); d.stored.delete(id); }
      d.savedRev = rev; d.error = null;
    } catch (e) { d.error = e; }
    if (d === draft) showDraftStatus();
  });
  return queue;
}
const upsertDraft = (rec) => { state.drafts = [rec, ...state.drafts.filter((x) => x.id !== rec.id)]; };

/** Rascunhos com algo a continuar, do mais recente ao mais antigo. */
export function draftList() {
  const map = new Map(state.drafts.map((d) => [d.id, d]));
  for (const d of [...parked.values(), draft]) if (d?.dirty && !d.closed && !map.has(d.id)) map.set(d.id, toRecord(d));
  return [...map.values()].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}
/** Apaga um rascunho. Só é chamado a pedido da pessoa ou quando o ingresso foi excluído. */
export async function dropDraft(id) {
  for (const d of [parked.get(id), draft?.id === id ? draft : null]) if (d) d.closed = true;
  parked.delete(id);
  if (draft?.id === id) draft = null;
  state.drafts = state.drafts.filter((x) => x.id !== id);
  await queue;
  await deleteDraft(id);
}

async function restoreDraft(id) {
  const kept = parked.get(id);
  if (kept) { parked.delete(id); return kept; }
  const rec = await loadDraft(id);
  if (!rec?.memory) return null;
  const photos = new Map(rec.photos.map((p) => [p.id, p]));
  const m = { ...newMemory(), ...rec.memory };
  m.photoIds = (m.photoIds || []).filter((x) => photos.has(x) || state.photos.has(x));
  if (!m.photoIds.includes(m.coverPhotoId)) m.coverPhotoId = m.photoIds[0] || '';
  return makeDraft(m, { newPhotos: photos, stored: new Set(photos.keys()), step: clamp(rec.step || 1, 1, STEPS.length), editingId: rec.editingId, dirty: true, suggestedDate: rec.suggestedDate, suggestedTime: rec.suggestedTime });
}

/**
 * Prepara o editor. Mantém o rascunho aberto se o alvo for o mesmo; senão guarda o atual e abre o pedido.
 * Sem alvo, continua a última memória nova que ficou pela metade. `fresh` começa outra sem apagar as anteriores.
 */
export async function startEditor({ id = null, photoId = null, draftId = null, fresh = false } = {}) {
  const cur = draft;
  if (cur) {
    if (draftId ? cur.id === draftId : id ? cur.editingId === id : !cur.editingId && !photoId && !fresh) return;
    if (cur.dirty) { parked.set(cur.id, cur); persist(cur); }
    draft = null;
  }
  const target = draftId || id || (!photoId && !fresh ? draftList().find((d) => !d.editingId)?.id : null);
  if (target) {
    await queue;
    let found = null;
    try { found = await restoreDraft(target); } catch (e) { toast(e.message, { type: 'error', timeout: 8000 }); }
    if (found) { draft = found; draft.resumed = true; return; }
    if (draftId) toast('Esse rascunho não está mais guardado aqui.');
  }
  if (id) {
    const m = state.memories.find((x) => x.id === id);
    if (!m) { toast('Ingresso não encontrado.'); return; }
    draft = makeDraft(structuredClone(m), { step: 2, editingId: id });
    return;
  }
  const m = newMemory();
  draft = makeDraft(m);
  if (photoId && state.photos.has(photoId)) { m.photoIds = [photoId]; m.coverPhotoId = photoId; suggestFromPhoto(state.photos.get(photoId)); }
}

/** Grava agora o que estiver pendente (troca de app, atualização do lume., saída do editor). */
export const flushDraft = () => persist(draft);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushDraft(); });
window.addEventListener('pagehide', flushDraft);
// Só avisa ao sair quando existe algo que o navegador ainda não conseguiu guardar.
window.addEventListener('beforeunload', (e) => { if (draft?.dirty && !draft.closed && draft.savedRev !== draft.rev) { flushDraft(); e.preventDefault(); } });

function photosMap() {
  const m = new Map(state.photos);
  for (const [k, v] of draft.newPhotos) m.set(k, v);
  return m;
}
const getPhoto = (id) => draft.newPhotos.get(id) || state.photos.get(id);

function suggestFromPhoto(p) {
  if (!p) return;
  if (p.takenAt && !draft.memory.date) draft.suggestedDate = p.takenAt;
  if (p.takenTime && !draft.memory.time) draft.suggestedTime = p.takenTime;
}

let sectionRef, statusEl;
function showDraftStatus() {
  if (!statusEl || !draft) return;
  const failed = !!draft.error;
  statusEl.classList.toggle('is-error', failed);
  statusEl.textContent = !draft.dirty ? '' : failed ? `${draft.error.code === 'quota' ? 'Sem espaço para guardar o rascunho.' : 'Ainda não deu para guardar o rascunho.'} Não feche esta tela.` : draft.savedRev === draft.rev && draft.rev >= 0 ? 'Rascunho guardado' : 'Guardando rascunho…';
}
export function renderEditor(sec) {
  sectionRef = sec;
  if (!draft) { navigate('#/inicio', { replace: true }); return; }
  const m = draft.memory;
  const title = draft.editingId ? 'Editar ingresso' : 'Nova memória';
  const top = el('div', { class: 'editor__top' },
    el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Sair do editor (o rascunho fica guardado)', html: icon('back'), onclick: leave }),
    el('h1', { id: 'h-editor', tabindex: '-1' }, title),
    el('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: discard }, 'Descartar'));
  const steps = el('ol', { class: 'steps', 'aria-label': 'Etapas' }, STEPS.map((s, i) => el('li', { class: i + 1 < draft.step ? 'is-done' : '', 'aria-current': i + 1 === draft.step ? 'step' : null }, `${i + 1}. ${s}`)));
  const body = el('div', { class: 'editor__body stack' });
  const nav = el('div', { class: 'editor__nav' });
  statusEl = el('p', { class: 'draft-status', role: 'status' });
  sec.replaceChildren(top, steps, statusEl, body, nav);
  if (draft.resumed) body.append(el('div', { class: 'notice notice--info resumed', role: 'note' }, el('span', { html: icon('heart') }), el('span', {}, draft.editingId ? 'Suas mudanças neste ingresso estavam guardadas. Continue de onde parou.' : 'Sua memória estava guardada. Continue de onde parou.'),
    draft.editingId ? null : el('button', { class: 'btn btn--sm btn--outline', type: 'button', onclick: () => navigate('#/editor?nova=1') }, 'Começar outra')));
  showDraftStatus();
  [step1, step2, step3, step4][draft.step - 1](body, nav);
  sec.querySelector('h1').focus({ preventScroll: true });
}
function rerender() { renderEditor(sectionRef); window.scrollTo(0, 0); }
function goto(step) { draft.step = step; draft.resumed = false; if (draft.dirty) { draft.rev++; persist(); } rerender(); announce(`Etapa ${step}: ${STEPS[step - 1]}`); }
async function leave() { await Promise.race([persist(), new Promise((res) => setTimeout(res, 1500))]); if (history.length > 1) history.back(); else navigate('#/inicio'); }
async function discard() {
  if (draft?.dirty) {
    const ok = await confirmDialog({ title: 'Descartar alterações?', message: 'O rascunho e as mudanças que você ainda não guardou serão apagados deste aparelho.', confirmLabel: 'Descartar', danger: true });
    if (!ok) return;
  }
  const { id } = draft || {};
  if (id) dropDraft(id).catch(() => {}); // sai na hora; a limpeza termina em segundo plano
  navigate('#/inicio', { replace: true });
}
const touch = () => {
  if (!draft) return;
  draft.dirty = true; draft.rev++;
  upsertDraft(toRecord(draft)); // o Início já mostra a memória em andamento, mesmo antes da gravação
  // Com o rascunho no endereço, recarregar a página volta exatamente para ele.
  if (!draft.editingId && /^#\/editor/.test(location.hash)) history.replaceState(null, '', `#/editor?rascunho=${draft.id}`);
  showDraftStatus(); // não deixa “guardado” na tela enquanto há mudança a gravar
  clearTimeout(timer); timer = setTimeout(persist, AUTOSAVE_MS);
};

function navButtons(nav, { back, next, nextLabel = 'Continuar', nextIcon = 'next' }) {
  nav.replaceChildren(...[
    back ? el('button', { class: 'btn btn--ghost', type: 'button', onclick: back }, 'Voltar') : null,
    el('button', { class: 'btn btn--primary', type: 'button', onclick: next, html: `<span>${nextLabel}</span>${icon(nextIcon)}` })].filter(Boolean));
}

function previewBox() {
  const box = el('div', { class: 'editor__preview', 'aria-label': 'Prévia do ingresso' });
  const update = () => {
    if (!draft) return; // rascunho já salvo ou descartado
    const svg = renderTicketSVG(draft.memory, 'front', photosMap(), { categoryName: categoryName(draft.memory.category) });
    box.replaceChildren(el('div', { class: 'ticket' }, svg));
  };
  update();
  return { box, update: debounce(update, 120) };
}

// ---------------- Etapa 1 — Fotografia ----------------
function step1(body, nav) {
  const m = draft.memory;
  const fileInput = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', multiple: true, hidden: true, id: 'pick-files' });
  const camInput = el('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true });
  const status = el('p', { class: 'field__hint', 'aria-live': 'polite' });
  async function addFiles(files) {
    const list = [...files];
    if (!list.length) return;
    status.textContent = `Preparando ${list.length} foto${list.length > 1 ? 's' : ''}…`;
    let added = 0;
    for (const f of list) {
      try {
        const p = await importPhoto(f);
        draft.newPhotos.set(p.id, p);
        m.photoIds.push(p.id);
        if (!m.coverPhotoId) { m.coverPhotoId = p.id; suggestFromPhoto(p); }
        added++; touch();
      } catch (e) { toast(e instanceof PhotoError ? e.message : `Não foi possível abrir “${f.name}”.`, { type: 'error' }); }
    }
    status.textContent = added ? `${added} foto${added > 1 ? 's' : ''} adicionada${added > 1 ? 's' : ''}.` : '';
    if (added) rerender();
  }
  fileInput.addEventListener('change', () => { addFiles(fileInput.files); fileInput.value = ''; });
  camInput.addEventListener('change', () => { addFiles(camInput.files); camInput.value = ''; });
  const drop = el('div', { class: 'dropzone' },
    el('span', { html: icon('camera'), style: { width: '44px', color: 'var(--purple)' } }),
    el('p', { style: { fontWeight: 700 } }, 'Escolha as fotos desta memória'),
    el('p', { class: 'field__hint' }, 'JPEG, PNG ou WebP, até 40 MB cada. No computador, você também pode arrastar os arquivos para cá.'),
    el('div', { class: 'dropzone__buttons' },
      el('button', { class: 'btn btn--primary', type: 'button', onclick: () => fileInput.click(), html: `${icon('image')}<span>Escolher fotos</span>` }),
      el('button', { class: 'btn btn--outline', type: 'button', onclick: () => camInput.click(), html: `${icon('camera')}<span>Câmera</span>` }),
      state.photos.size ? el('button', { class: 'btn btn--outline', type: 'button', onclick: pickFromGallery, html: `${icon('gallery')}<span>Do acervo</span>` }) : null),
    fileInput, camInput, status);
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('is-over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('is-over'); addFiles(e.dataTransfer.files); });
  body.append(drop);

  if (m.photoIds.length) {
    body.append(el('h2', { class: 'field__label' }, 'Fotos da memória ', el('small', {}, '— toque para escolher a capa')),
      el('div', { class: 'photo-strip', role: 'list' }, m.photoIds.map((id) => {
        const p = getPhoto(id); if (!p) return null;
        const isCover = id === m.coverPhotoId;
        return el('div', { class: `photo-strip__item${isCover ? ' is-cover' : ''}`, role: 'listitem' },
          el('button', { class: 'pick', type: 'button', 'aria-pressed': String(isCover), 'aria-label': isCover ? `${p.name} (capa)` : `Usar ${p.name} como capa`, onclick: () => { m.coverPhotoId = id; suggestFromPhoto(p); touch(); rerender(); } }, el('img', { src: thumbURL(p), alt: '' })),
          isCover ? el('span', { class: 'tag' }, 'Capa') : null,
          el('button', { class: 'remove', type: 'button', 'aria-label': `Remover ${p.name} desta memória`, html: icon('close'), onclick: () => {
            m.photoIds = m.photoIds.filter((x) => x !== id);
            if (draft.newPhotos.has(id)) draft.newPhotos.delete(id);
            if (m.coverPhotoId === id) m.coverPhotoId = m.photoIds[0] || '';
            delete m.crops[id]; touch(); rerender();
          } }));
      })));
    const sug = draft.suggestedDate && draft.suggestedDate !== m.date ? draft.suggestedDate : null;
    if (sug) body.append(el('div', { class: 'suggest' }, el('span', { html: icon('clock'), style: { width: '22px' } }),
      el('span', {}, `Esta foto foi feita em ${formatDateDots(sug)}${draft.suggestedTime ? ' às ' + draft.suggestedTime : ''}.`),
      el('button', { class: 'btn btn--sm btn--outline', type: 'button', onclick: () => { m.date = sug; if (draft.suggestedTime && !m.time) m.time = draft.suggestedTime; touch(); toast('Data aplicada. Você pode corrigi-la na próxima etapa.'); rerender(); } }, 'Usar esta data')));
    const cover = getPhoto(m.coverPhotoId);
    if (cover) body.append(cropper(cover));
  }
  navButtons(nav, { next: () => {
    if (!m.photoIds.length) { toast('Escolha pelo menos uma foto para continuar.', { type: 'error' }); return; }
    goto(2);
  } });
}

function cropper(photo) {
  const m = draft.memory;
  const crop = { ...DEFAULT_CROP, ...(m.crops[photo.id] || {}) };
  const canvas = el('canvas', { role: 'img', 'aria-label': 'Enquadramento da foto de capa. Arraste para reposicionar.' });
  const frame = el('div', { class: 'cropper__frame', tabindex: '0', 'aria-describedby': 'crop-help' }, canvas, el('div', { class: 'cropper__grid' }));
  const zoom = el('input', { type: 'range', min: '1', max: '4', step: '0.01', value: String(crop.zoom), 'aria-label': 'Zoom' });
  const ppiNote = el('p', { class: 'field__hint', 'aria-live': 'polite' });
  let bmp = null;
  const save = () => { if (!draft) return; m.crops[photo.id] = { ...crop }; touch(); };
  const draw = () => {
    if (!bmp) return;
    const w = Math.round(frame.clientWidth * Math.min(2, devicePixelRatio || 1)) || 600;
    const h = Math.round(w / PHOTO_ASPECT);
    const { canvas: c } = renderCroppedPhoto(bmp, crop, 'none', w, h);
    canvas.width = w; canvas.height = h;
    canvas.getContext('2d').drawImage(c, 0, 0);
    const ppi = effectivePPI(photo, crop, PHOTO_ASPECT, 180 * 448 / 900);
    ppiNote.textContent = ppi >= 280 ? 'Resolução ótima para imprimir até o tamanho Grande (300 ppp).'
      : ppi >= 150 ? `Boa para tamanhos Pequeno e Médio. No Grande, a foto terá cerca de ${Math.round(ppi)} ppp.`
        : `Atenção: com este zoom, a foto terá só ${Math.round(ppi)} ppp no tamanho Grande e pode sair borrada.`;
  };
  getBitmap(photo, 'display').then((b) => { bmp = b; requestAnimationFrame(draw); }).catch(() => toast('Não foi possível abrir a foto para recorte.', { type: 'error' }));
  zoom.addEventListener('input', () => { crop.zoom = Number(zoom.value); draw(); save(); });
  let drag = null;
  frame.addEventListener('pointerdown', (e) => { frame.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, cx: crop.cx, cy: crop.cy }; });
  frame.addEventListener('pointermove', (e) => {
    if (!drag || !bmp) return;
    const W = bmp.width || bmp.naturalWidth, H = bmp.height || bmp.naturalHeight;
    const rot = crop.rot % 180 ? [H, W] : [W, H];
    const visW = (rot[0] / rot[1] > PHOTO_ASPECT ? rot[1] * PHOTO_ASPECT : rot[0]) / crop.zoom;
    const scale = visW / frame.clientWidth; // px da imagem por px da tela
    crop.cx = clamp(drag.cx - ((e.clientX - drag.x) * scale) / rot[0], 0, 1);
    crop.cy = clamp(drag.cy - ((e.clientY - drag.y) * scale) / rot[1], 0, 1);
    draw();
  });
  const end = () => { if (drag) { drag = null; normalize(); save(); } };
  frame.addEventListener('pointerup', end); frame.addEventListener('pointercancel', end);
  frame.addEventListener('wheel', (e) => { e.preventDefault(); crop.zoom = clamp(crop.zoom * (e.deltaY < 0 ? 1.06 : 0.94), 1, 4); zoom.value = crop.zoom; draw(); save(); }, { passive: false });
  frame.addEventListener('keydown', (e) => {
    const step = 0.02 / crop.zoom;
    const map = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (map[e.key]) { e.preventDefault(); crop.cx = clamp(crop.cx + map[e.key][0], 0, 1); crop.cy = clamp(crop.cy + map[e.key][1], 0, 1); normalize(); draw(); save(); }
    if (e.key === '+' || e.key === '=') { crop.zoom = clamp(crop.zoom + 0.1, 1, 4); zoom.value = crop.zoom; draw(); save(); }
    if (e.key === '-') { crop.zoom = clamp(crop.zoom - 0.1, 1, 4); zoom.value = crop.zoom; draw(); save(); }
  });
  // Mantém o centro dentro dos limites válidos para o zoom atual.
  function normalize() {
    if (!bmp) return;
    const W = bmp.width || bmp.naturalWidth, H = bmp.height || bmp.naturalHeight;
    const rot = crop.rot % 180 ? [H, W] : [W, H];
    let vw, vh; if (rot[0] / rot[1] > PHOTO_ASPECT) { vh = rot[1]; vw = vh * PHOTO_ASPECT; } else { vw = rot[0]; vh = vw / PHOTO_ASPECT; }
    vw /= crop.zoom; vh /= crop.zoom;
    crop.cx = clamp(crop.cx, vw / 2 / rot[0], 1 - vw / 2 / rot[0]);
    crop.cy = clamp(crop.cy, vh / 2 / rot[1], 1 - vh / 2 / rot[1]);
  }
  new ResizeObserver(() => draw()).observe(frame);
  return el('section', { class: 'cropper', 'aria-labelledby': 'h-crop' },
    el('h2', { class: 'field__label', id: 'h-crop' }, 'Enquadramento da capa'),
    frame,
    el('p', { id: 'crop-help', class: 'field__hint' }, 'Arraste a foto ou use as setas do teclado. Use + e − para o zoom.'),
    el('div', { class: 'cropper__controls' },
      el('span', { html: icon('zoomIn'), style: { width: '24px', color: 'var(--purple)' } }), zoom,
      el('button', { class: 'btn btn--sm btn--outline', type: 'button', html: `${icon('rotate')}<span>Girar</span>`, onclick: () => { crop.rot = (crop.rot + 90) % 360; crop.cx = 0.5; crop.cy = 0.5; draw(); save(); } }),
      el('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => { Object.assign(crop, DEFAULT_CROP); zoom.value = 1; draw(); save(); } }, 'Redefinir')),
    ppiNote,
    el('p', { class: 'field__hint' }, 'A foto original é preservada; o enquadramento é salvo separadamente.'));
}

function pickFromGallery() {
  const m = draft.memory;
  const chosen = new Set(m.photoIds);
  const photos = [...state.photos.values()].filter((p) => !p.demo || m.demo).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const grid = el('div', { class: 'thumb-grid' }, photos.map((p) => {
    const b = el('button', { class: 'thumb', type: 'button', 'aria-pressed': String(chosen.has(p.id)), 'aria-label': p.name }, el('img', { src: thumbURL(p), alt: '' }));
    const mark = () => { b.querySelector('.thumb__badge')?.remove(); if (chosen.has(p.id)) b.append(el('span', { class: 'thumb__badge', html: icon('check') })); b.setAttribute('aria-pressed', String(chosen.has(p.id))); };
    mark();
    b.addEventListener('click', () => { chosen.has(p.id) ? chosen.delete(p.id) : chosen.add(p.id); mark(); });
    return b;
  }));
  const ok = el('button', { class: 'btn btn--primary btn--block', type: 'button' }, 'Usar fotos selecionadas');
  const modal = openModal({ title: 'Escolher do acervo', content: el('div', { class: 'stack' }, grid, ok), size: 'lg' });
  ok.addEventListener('click', () => {
    m.photoIds = [...m.photoIds.filter((id) => chosen.has(id) || draft.newPhotos.has(id)), ...[...chosen].filter((id) => !m.photoIds.includes(id))];
    if (!m.photoIds.includes(m.coverPhotoId)) m.coverPhotoId = m.photoIds[0] || '';
    suggestFromPhoto(getPhoto(m.coverPhotoId));
    touch(); modal.close(); rerender();
  });
}

// ---------------- Etapa 2 — Informações ----------------
function field(id, label, input, { hint, optional } = {}) {
  input.id = id;
  const err = el('p', { class: 'field__error', id: `${id}-err`, hidden: true });
  const hintEl = hint ? el('p', { class: 'field__hint', id: `${id}-hint` }, hint) : null;
  input.setAttribute('aria-describedby', [hint ? `${id}-hint` : '', `${id}-err`].filter(Boolean).join(' '));
  const wrap = el('div', { class: 'field' }, el('label', { class: 'field__label', for: id }, label, optional ? el('small', {}, ' (opcional)') : null), input, hintEl, err);
  wrap.setError = (msg) => { err.textContent = msg || ''; err.hidden = !msg; if (msg) { wrap.dataset.invalid = ''; input.setAttribute('aria-invalid', 'true'); } else { delete wrap.dataset.invalid; input.removeAttribute('aria-invalid'); } };
  return wrap;
}

function step2(body, nav) {
  const m = draft.memory;
  const pv = previewBox();
  const inp = (key, attrs = {}) => {
    const i = el(attrs.tag || 'input', { class: 'field__input', type: attrs.tag ? undefined : (attrs.type || 'text'), maxlength: attrs.max, autocomplete: 'off', ...attrs.extra });
    i.value = key === 'people' ? (m.people || []).join(', ') : (m[key] || '');
    i.addEventListener('input', () => {
      m[key] = key === 'people' ? i.value.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 20) : i.value;
      touch(); pv.update();
    });
    return i;
  };
  const fTitle = field('f-title', 'Título', inp('title', { max: 80, extra: { required: true, placeholder: 'Ex.: Noite de show' } }), { hint: 'Até 80 caracteres. Na frente cabem cerca de três linhas.' });
  const fDate = field('f-date', 'Data', inp('date', { type: 'date', extra: { required: true, min: '1800-01-01', max: '2200-12-31' } }));
  const fTime = field('f-time', 'Horário', inp('time', { type: 'time' }), { optional: true });
  const fCity = field('f-city', 'Cidade', inp('city', { max: 60, extra: { placeholder: 'Ex.: São Paulo' } }), { optional: true });
  const fLoc = field('f-loc', 'Local', inp('location', { max: 80, extra: { placeholder: 'Ex.: Allianz Parque' } }), { optional: true });
  const fPeople = field('f-people', 'Pessoas', inp('people', { max: 300, extra: { placeholder: 'Separe os nomes por vírgula' } }), { optional: true });
  const catSel = el('select', { class: 'field__input' }, el('option', { value: '' }, 'Sem categoria'), state.categories.map((c) => el('option', { value: c.id, selected: m.category === c.id }, c.name)));
  catSel.addEventListener('change', () => { m.category = catSel.value; touch(); pv.update(); });
  const newCat = el('input', { class: 'field__input', type: 'text', maxlength: 30, placeholder: 'Nova categoria', 'aria-label': 'Nome da nova categoria' });
  const addCat = el('button', { class: 'btn btn--sm btn--outline', type: 'button' }, 'Criar');
  addCat.addEventListener('click', async () => {
    const name = newCat.value.trim();
    if (!name) { newCat.focus(); return; }
    if (state.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) { toast('Essa categoria já existe.'); return; }
    const c = { id: uuid(), name, builtIn: false, order: 100 + state.categories.length };
    try { await put('categories', c); state.categories.push(c); m.category = c.id; touch(); rerender(); toast(`Categoria “${name}” criada.`); } catch (e) { toast(e.message, { type: 'error' }); }
  });
  const fCat = el('div', { class: 'field' }, el('label', { class: 'field__label', for: 'f-cat' }, 'Categoria ', el('small', {}, '(opcional)')), Object.assign(catSel, { id: 'f-cat' }),
    el('div', { style: { display: 'flex', gap: '8px' } }, newCat, addCat));
  const fDesc = field('f-desc', 'História', inp('description', { tag: 'textarea', max: 4000, extra: { rows: 5, placeholder: 'O que aconteceu? O que você quer lembrar?' } }), { optional: true, hint: 'Aparece no verso. Textos longos ficam completos na tela e ganham página extra no PDF.' });
  const fQuote = field('f-quote', 'Frase', inp('quote', { max: 160, extra: { placeholder: 'Uma frase que resume o momento' } }), { optional: true });
  const fMusic = field('f-music', 'Link de música', inp('musicUrl', { type: 'url', max: 500, extra: { placeholder: 'https://…', inputmode: 'url' } }), { optional: true, hint: 'Use um endereço https. Ele vira um QR Code no verso.' });
  const warn = el('div', { 'aria-live': 'polite' });
  const checkWarn = () => {
    if (!draft) return;
    const lay = layoutTicket(m, { categoryName: categoryName(m.category) });
    warn.replaceChildren(...lay.warnings.map((w) => el('div', { class: 'notice' }, el('span', { html: icon('info') }), el('span', {}, w))));
  };
  checkWarn();
  body.addEventListener('input', debounce(checkWarn, 300));
  body.append(pv.box, el('form', { class: 'stack', novalidate: true, onsubmit: (e) => e.preventDefault() }, fTitle, el('div', { class: 'field-row' }, fDate, fTime), el('div', { class: 'field-row' }, fCity, fLoc), fCat, fPeople, fDesc, fQuote, fMusic), warn);

  navButtons(nav, { back: () => goto(1), next: () => {
    const errs = validate(m);
    fTitle.setError(errs.title); fDate.setError(errs.date); fMusic.setError(errs.musicUrl);
    const first = Object.keys(errs)[0];
    if (first) { ({ title: fTitle, date: fDate, musicUrl: fMusic })[first].querySelector('input').focus(); toast('Revise os campos destacados.', { type: 'error' }); return; }
    m.title = m.title.trim(); m.city = (m.city || '').trim(); m.location = (m.location || '').trim();
    m.musicUrl = m.musicUrl ? safeHttpUrl(m.musicUrl) : '';
    goto(3);
  } });
}

export function validate(m) {
  const e = {};
  if (!m.title?.trim()) e.title = 'Dê um título para a memória.';
  else if (m.title.trim().length > 80) e.title = 'Use no máximo 80 caracteres.';
  if (!m.date) e.date = 'Informe a data do momento.';
  else if (!isValidISODate(m.date)) e.date = 'Data inválida. Use dia, mês e ano.';
  if (m.musicUrl && !safeHttpUrl(m.musicUrl)) e.musicUrl = 'Link inválido. Use um endereço que comece com https://';
  if (m.time && !/^\d{2}:\d{2}$/.test(m.time)) e.time = 'Horário inválido.';
  return e;
}

// ---------------- Etapa 3 — Personalização ----------------
const LOOK = ['theme', 'style', 'stickers', 'decor'];
const STYLE_TABS = { colors: 'Cores', textures: 'Texturas', decor: 'Enfeites' };
const plain = { border: 0, padding: 0, margin: 0 };

/** Miniatura em SVG a partir da mesma descrição usada no ingresso. */
function sceneThumb(nodes, viewBox, cls) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'), defs = document.createElementNS(NS, 'defs');
  svg.setAttribute('viewBox', viewBox); svg.setAttribute('class', cls); svg.setAttribute('aria-hidden', 'true');
  svg.append(defs); sceneToSVG(nodes, svg, defs);
  return svg;
}

function step3(body, nav) {
  const m = draft.memory;
  m.style = { font: 'poppins', filter: 'none', border: 'regular', barcode: true, qr: true, chrome: true, ...(m.style || {}) };
  m.stickers = m.stickers || []; m.decor = m.decor || [];
  draft.history = draft.history || [];
  draft.styleTab = draft.styleTab || 'colors';

  // ----- Desfazer: guarda só a aparência; textos, datas e fotos nunca voltam atrás aqui. -----
  let lastKey = '', lastAt = 0;
  const mark = (key = '') => {
    const now = Date.now(), same = key && key === lastKey && now - lastAt < 900;
    lastKey = key; lastAt = now;
    if (same) return;
    draft.history.push(structuredClone(Object.fromEntries(LOOK.map((k) => [k, m[k]]))));
    if (draft.history.length > 60) draft.history.shift();
    undoBtn.disabled = false;
  };
  const undoBtn = el('button', { class: 'btn btn--sm btn--ghost', type: 'button', disabled: !draft.history.length, html: `${icon('undo')}<span>Desfazer</span>` });
  undoBtn.addEventListener('click', () => {
    const prev = draft.history.pop(); if (!prev) return;
    Object.assign(m, prev); lastKey = '';
    undoBtn.disabled = !draft.history.length;
    touch(); stage.select(null); stage.render(); drawPanel(); drawMore(); announce('Última mudança desfeita.');
  });

  const copyDecor = (l, guards) => {
    if (m.decor.length >= DECOR_LIMIT) { toast(`Cada ingresso aceita até ${DECOR_LIMIT} enfeites.`); return null; }
    const base = { ...l, id: uuid(), z: m.decor.length };
    const at = [[l.size * 0.7, 0], [-l.size * 0.7, 0], [0, l.size * 0.7], [0, -l.size * 0.7]].map(([dx, dy]) => settle({ ...base, x: l.x + dx, y: l.y + dy }, guards)).find((p) => p && Math.hypot(p.x - l.x, p.y - l.y) > l.size * 0.4) || firstSpot(base, guards, m.decor);
    if (!at) return null;
    mark(); m.decor = [...m.decor, { ...base, x: at.x, y: at.y }];
    touch(); syncDecor(); return base.id;
  };
  const stage = createStage({ memory: () => draft?.memory, photos: photosMap, category: () => categoryName(m.category), mark, changed: () => { touch(); syncDecor(); }, duplicate: copyDecor, tools: [undoBtn] });
  const refresh = () => { touch(); stage.render(); };

  const cards = (name, options, value, onChange, render, cls = '') => el('div', { class: `radio-cards ${cls}` }, Object.entries(options).map(([k, o]) => {
    const r = el('input', { type: 'radio', name, value: k, checked: k === value });
    r.addEventListener('change', () => { mark(); onChange(k); refresh(); });
    return el('label', { class: 'radio-card' }, r, el('span', {}, render ? render(k, o) : o.label || o.name));
  }));
  const group = (legend, ...content) => el('fieldset', { class: 'field', style: plain }, el('legend', { class: 'field__label', style: { marginBottom: '8px' } }, legend), content);

  // ----- Grupos -----
  const tabs = el('div', { class: 'style-tabs', role: 'tablist', 'aria-label': 'Personalização' }, Object.entries(STYLE_TABS).map(([k, label]) => el('button', { class: 'style-tab', type: 'button', role: 'tab', id: `tab-${k}`, 'aria-controls': 'style-panel', onclick: () => openTab(k) }, label)));
  tabs.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return;
    const ks = Object.keys(STYLE_TABS), k = ks[(ks.indexOf(draft.styleTab) + d + ks.length) % ks.length];
    e.preventDefault(); openTab(k); tabs.querySelector(`#tab-${k}`).focus();
  });
  const panel = el('div', { class: 'stack', role: 'tabpanel', id: 'style-panel' });
  const more = el('div', { class: 'stack' });
  let syncDecor = () => {};
  const openTab = (k) => { draft.styleTab = k; drawPanel(); };
  function drawPanel() {
    const k = draft.styleTab;
    tabs.querySelectorAll('[role=tab]').forEach((t) => { const on = t.id === `tab-${k}`; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
    panel.setAttribute('aria-labelledby', `tab-${k}`);
    syncDecor = () => {};
    panel.replaceChildren(...{ colors: colorsPanel, textures: texturesPanel, decor: decorPanel }[k]());
  }

  // ----- 1. Cores -----
  function colorsPanel() {
    const names = Object.keys(THEMES), split = names.indexOf('chiclete');
    const part = (keys) => Object.fromEntries(keys.map((k) => [k, THEMES[k]]));
    const swatch = (k, t) => [el('i', { class: 'ticket-swatch', style: { background: `linear-gradient(90deg, ${t.paper} 70%, ${t.stub} 70%)`, borderColor: t.border } }, el('b', { style: { color: t.ink } }, 'Aa'), el('u', { style: { background: t.detail || t.accent } })), t.name];
    const pick = (k) => { m.theme = k; delete m.style.colors; sync(); };
    const rows = {}, note = el('div', { 'aria-live': 'polite' }), drop = el('div', { hidden: true });
    const reset = el('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => { mark(); delete m.style.colors; sync(); refresh(); toast('Cores do tema de volta. Textura e enfeites continuam no lugar.'); } }, 'Voltar às cores do tema');
    const setColor = (k, hex, key) => { mark(key); m.style.colors = { ...(m.style.colors || {}), [k]: hex.toUpperCase() }; sync(); refresh(); };
    const list = el('div', { class: 'color-rows' }, Object.entries(COLOR_PARTS).map(([k, label]) => {
      const i = el('input', { type: 'color', id: `cor-${k}`, 'aria-label': `Cor: ${label}` });
      i.addEventListener('input', () => setColor(k, i.value, `cor-${k}`));
      rows[k] = i;
      return el('div', { class: 'color-row' }, el('label', { for: `cor-${k}` }, label), i,
        el('button', { class: 'icon-btn', type: 'button', 'aria-label': `Pegar da foto a cor: ${label}`, html: icon('dropper'), onclick: () => dropper(drop, label, (hex) => setColor(k, hex, `foto-${k}`)) }));
    }));
    function sync() {
      const c = resolveColors(m);
      rows.paper.value = c.paper; rows.stub.value = c.stub; rows.border.value = c.border; rows.ink.value = c.ink; rows.accent.value = m.style.colors?.accent || c.detail || c.accent;
      reset.disabled = !Object.keys(m.style.colors || {}).length;
      note.replaceChildren(...(lowContrast(m) ? [el('div', { class: 'notice' }, el('span', { html: icon('info') }), el('span', {}, 'O texto está com pouco contraste sobre o fundo e pode sumir na impressão. '), el('button', { class: 'btn btn--sm btn--outline', type: 'button', onclick: () => { const q = resolveColors(m); setColor('ink', readable(q.ink, q.paper, 7)); } }, 'Corrigir texto'))] : []));
    }
    sync();
    const adjust = el('details', { class: 'fold', open: !!draft.adjustOpen }, el('summary', {}, 'Ajustar cores'), el('div', { class: 'stack' }, list, drop, note, reset));
    adjust.addEventListener('toggle', () => { if (draft) draft.adjustOpen = adjust.open; });
    return [group('Temas do lume.', cards('theme', part(names.slice(0, split)), m.theme, pick, swatch, 'radio-cards--sw')), group('Paletas Y2K', cards('theme', part(names.slice(split)), m.theme, pick, swatch, 'radio-cards--sw')), adjust];
  }

  // Conta-gotas: lê os pixels da própria foto neste aparelho; nada é enviado.
  async function dropper(box, label, onPick) {
    const photo = getPhoto(m.coverPhotoId);
    if (!photo) { toast('Escolha uma foto de capa para usar o conta-gotas.'); return; }
    const canvas = el('canvas', { tabindex: '0', role: 'application', 'aria-label': `Foto. Toque para pegar a cor de ${label}. No teclado, use as setas e Enter.` });
    const loupe = el('i', { class: 'dropper__loupe', hidden: true }), hexOut = el('span', { class: 'field__hint', 'aria-live': 'polite' }, 'Toque ou deslize o dedo sobre a foto.');
    box.hidden = false;
    box.replaceChildren(el('div', { class: 'dropper' }, el('div', { class: 'dropper__head' }, el('b', {}, `Cor da foto para: ${label}`), el('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => { box.hidden = true; box.replaceChildren(); } }, 'Fechar')), el('div', { class: 'dropper__photo' }, canvas, loupe), hexOut));
    let ctx;
    try {
      const { canvas: c } = renderCroppedPhoto(await getBitmap(photo, 'display'), m.crops?.[photo.id] || DEFAULT_CROP, m.style.filter, 640, Math.round(640 / PHOTO_ASPECT));
      canvas.width = c.width; canvas.height = c.height;
      ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.drawImage(c, 0, 0);
    } catch { box.hidden = true; toast('Não foi possível ler as cores desta foto.', { type: 'error' }); return; }
    box.scrollIntoView({ block: 'nearest' });
    let at = { x: 0.5, y: 0.5 }, hex = '';
    const look = () => {
      const x = clamp(Math.round(at.x * canvas.width) - 3, 0, canvas.width - 7), y = clamp(Math.round(at.y * canvas.height) - 3, 0, canvas.height - 7), d = ctx.getImageData(x, y, 7, 7).data, s = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) s[j] += d[i + j] / 49;
      hex = toHex(s); loupe.hidden = false;
      Object.assign(loupe.style, { left: `${at.x * 100}%`, top: `${at.y * 100}%`, background: hex }); hexOut.textContent = `Cor escolhida: ${hex}`;
    };
    let down = false;
    const track = (e) => { const r = canvas.getBoundingClientRect(); at = { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1) }; look(); onPick(hex); };
    canvas.addEventListener('pointerdown', (e) => { down = true; canvas.setPointerCapture(e.pointerId); track(e); });
    canvas.addEventListener('pointermove', (e) => { if (down) track(e); });
    for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { down = false; });
    canvas.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.03], ArrowDown: [0, 0.03] }[e.key];
      if (d) { e.preventDefault(); at = { x: clamp(at.x + d[0], 0, 1), y: clamp(at.y + d[1], 0, 1) }; look(); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); look(); onPick(hex); }
    });
  }

  // ----- 2. Texturas -----
  function texturesPanel() {
    const c = resolveColors(m), tex = textureOf(m), accent = c.detail || c.accent;
    const set = (patch, key) => { if (key) mark(key); m.seed = seedOf(m); m.style.texture = { kind: 'holo', intensity: DEFAULT_INTENSITY, area: 'both', ...(textureOf(m) || {}), ...patch }; };
    const thumb = (k, t) => [sceneThumb([{ d: 'M0 0H96V60H0Z', fill: c.paper }, ...textureNodes(k, { region: { x: 0, y: 0, w: 96, h: 60 }, base: c.paper, accent, intensity: 70, seed: 7 })], '0 0 96 60', 'texture-thumb'), t.label];
    const value = tex?.intensity ?? DEFAULT_INTENSITY;
    const out = el('output', {}, `${value}%`), label = el('span', {}, 'Intensidade');
    const range = el('input', { type: 'range', min: 5, max: 100, step: 1, value, 'aria-label': 'Intensidade da textura' });
    range.addEventListener('input', () => { out.textContent = `${range.value}%`; set({ intensity: Number(range.value) }, 'intensidade'); refresh(); });
    const controls = el('div', { class: 'stack' }, el('label', { class: 'range-row' }, label, range, out), group('Onde aplicar', cards('tex-area', TEXTURE_AREAS, tex?.area || 'both', (k) => set({ area: k }))));
    const show = () => { const t = textureOf(m); controls.hidden = !t; label.textContent = t?.kind === 'zebra' ? 'Contraste' : 'Intensidade'; };
    show();
    return [group('Acabamento do papel', cards('texture', TEXTURES, tex?.kind || 'none', (k) => { if (k === 'none') delete m.style.texture; else set({ kind: k, intensity: Number(range.value) }); show(); }, thumb, 'radio-cards--tex')), controls,
      el('p', { class: 'field__hint' }, 'A textura fica só no papel da frente, atrás dos textos. A foto, o código de barras e o verso continuam limpos.')];
  }

  // ----- 3. Enfeites -----
  function decorPanel() {
    const add = (kind) => {
      if (m.decor.length >= DECOR_LIMIT) { toast(`Cada ingresso aceita até ${DECOR_LIMIT} enfeites.`); return; }
      const l = { id: uuid(), kind, x: 236, y: 150, size: DECOR[kind].size, rot: 0, flip: false, z: m.decor.length };
      const at = firstSpot(l, layoutTicket(m).guards, m.decor); if (!at) return;
      mark(); m.seed = seedOf(m); m.decor = [...m.decor, { ...l, x: at.x, y: at.y }];
      stage.select(null); refresh(); syncDecor(); announce(`${DECOR[kind].label} adicionado. Toque nele na prévia para ajustar.`);
    };
    const status = el('p', { class: 'field__hint' }), clear = el('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => { mark(); m.decor = []; stage.select(null); refresh(); syncDecor(); announce('Enfeites removidos.'); } }, 'Remover enfeites');
    syncDecor = () => { const n = m.decor.length; clear.disabled = !n; status.textContent = n ? `${n} enfeite${n > 1 ? 's' : ''} no ingresso. Arraste na prévia ou toque nele para ajustar.` : 'Toque em um desenho para colar no ingresso. Você pode repetir o mesmo.'; };
    syncDecor();
    return [el('div', { class: 'decor-status' }, status, clear),
      el('div', { class: 'sticker-sheet' }, Object.entries(DECOR_GROUPS).map(([g, name]) => el('section', { 'aria-label': name }, el('h3', {}, name), el('div', { class: 'sticker-grid' },
        Object.entries(DECOR).filter(([, d]) => d.group === g).map(([k, d]) => el('button', { class: 'sticker', type: 'button', 'aria-label': `Adicionar ${d.label}`, onclick: () => add(k) }, sceneThumb(decorNodes(k), '-6 -6 112 112', 'sticker__art'), el('span', {}, d.label))))))),
      el('fieldset', { class: 'field', style: plain }, el('legend', { class: 'field__label' }, 'Adesivos'), Object.entries(STICKERS).map(([k, s]) => {
        const i = el('input', { type: 'checkbox', checked: m.stickers.includes(k) });
        i.addEventListener('change', () => { mark(); m.stickers = i.checked ? [...new Set([...m.stickers, k])] : m.stickers.filter((x) => x !== k); refresh(); });
        return el('label', { class: 'check' }, i, el('span', {}, s.label));
      }))];
  }

  // ----- Demais controles (iguais aos de antes) -----
  function drawMore() {
    const toggle = (label, key, hint) => {
      const i = el('input', { type: 'checkbox', checked: !!m.style[key] });
      i.addEventListener('change', () => { mark(); m.style[key] = i.checked; refresh(); });
      return el('label', { class: 'switch' }, el('span', {}, label, hint ? el('small', { class: 'muted', style: { display: 'block', fontWeight: 500 } }, hint) : null), i);
    };
    const hasLink = !!safeHttpUrl(m.musicUrl);
    more.replaceChildren(
      group('Fonte do título', cards('font', FONTS, m.style.font, (k) => { m.style.font = k; }, (k, f) => [el('b', { style: { fontFamily: f.family, fontStyle: f.style, fontWeight: f.weight, fontSize: '1.2rem' } }, 'Aa'), f.label])),
      group('Filtro da foto', cards('filter', FILTERS, m.style.filter, (k) => { m.style.filter = k; })),
      group('Borda', cards('border', BORDERS, m.style.border, (k) => { m.style.border = k; })),
      el('div', {}, toggle('Elementos cromados', 'chrome', 'Estrelas com brilho prateado'), toggle('Código de barras decorativo', 'barcode'),
        toggle('QR Code no verso', 'qr', hasLink ? 'Aponta somente para o seu link de música' : 'Adicione um link de música na etapa anterior para usar')));
  }
  drawPanel(); drawMore();
  body.append(stage.root, tabs, panel, more);
  stage.draw();
  navButtons(nav, { back: () => goto(2), next: () => goto(4), nextLabel: 'Revisar' });
}

// ---------------- Etapa 4 — Revisão ----------------
function step4(body, nav) {
  const m = draft.memory;
  const errs = validate(m);
  if (Object.keys(errs).length) { goto(2); return; }
  const photos = photosMap();
  const ft = flipTicket(m, { favorite: m.favorite, photos });
  const lay = layoutTicket(m, { categoryName: categoryName(m.category) });
  const flipBtn = el('button', { class: 'btn btn--outline', type: 'button', 'aria-pressed': 'false', html: `${icon('flip')}<span>Ver o verso</span>` });
  flipBtn.addEventListener('click', () => { const v = ft.flip(); flipBtn.setAttribute('aria-pressed', String(v)); flipBtn.querySelector('span').textContent = v ? 'Ver a frente' : 'Ver o verso'; });
  ft.root.addEventListener('click', () => flipBtn.click());
  body.append(ft.root, el('div', { style: { display: 'flex', justifyContent: 'center' } }, flipBtn),
    lay.warnings.length ? el('div', { class: 'notice', role: 'note' }, el('span', { html: icon('info') }), el('span', {}, lay.warnings.join(' '))) : '',
    el('p', { class: 'muted', style: { textAlign: 'center' } }, 'Confira frente e verso. Você pode voltar e ajustar sem perder nada.'));
  const d = draft, problem = el('div');
  const newOnes = [...d.newPhotos.values()].filter((p) => m.photoIds.includes(p.id));
  body.prepend(problem);
  const need = newOnes.reduce((n, p) => n + p.blob.size + p.display.size + p.thumb.size, 0);
  freeSpace().then((free) => { if (free !== null && free < need * 1.5 + 2e6 && !problem.childElementCount) problem.append(el('div', { class: 'notice', role: 'note' }, el('span', { html: icon('warn') }), el('span', {}, 'O navegador está com pouco espaço. Se não der para guardar, você ainda pode salvar a imagem do ingresso.'))); });
  const LABEL = 'Guardar memória ♡';
  const saveBtn = el('button', { class: 'btn btn--primary', type: 'button', html: '<span></span>' });
  const setLabel = (t) => { saveBtn.querySelector('span').textContent = t; };
  setLabel(LABEL);
  async function save() {
    if (saving) return;
    saving = true; saveBtn.disabled = true; setLabel('Guardando…');
    try {
      await queue; // espera o rascunho em andamento para não gravar as mesmas fotos ao mesmo tempo
      let limit;
      const late = new Promise((_, rej) => { limit = setTimeout(() => rej(new StorageError('O navegador demorou demais para responder.')), SAVE_TIMEOUT); });
      const saved = await Promise.race([saveMemory(m, newOnes, { draftId: d.id }), late]).finally(() => clearTimeout(limit));
      d.closed = true; clearTimeout(timer);
      state.drafts = state.drafts.filter((x) => x.id !== d.id); parked.delete(d.id);
      if (draft === d) { draft = null; navigate(`#/ingresso/${saved.id}?novo=1`, { replace: true }); }
    } catch (e) {
      console.warn('Falha ao guardar:', e.message, e.cause || '');
      d.dirty = true; d.rev++; persist(d); // reforça o rascunho; tudo continua na tela
      setLabel('Tentar novamente'); saveBtn.disabled = false;
      problem.replaceChildren(saveProblem(e));
      problem.scrollIntoView({ block: 'center' }); problem.querySelector('h2').focus({ preventScroll: true });
    } finally { saving = false; }
  }
  saveBtn.addEventListener('click', save);
  /** Painel de falha: explica, garante que nada foi perdido e oferece saídas. */
  function saveProblem(e) {
    return el('section', { class: 'save-problem', role: 'alert' },
      el('h2', { tabindex: '-1' }, 'Não deu para guardar agora'),
      el('p', {}, 'Nada foi perdido. Suas fotos, textos e enfeites continuam aqui.'),
      el('p', { class: 'field__hint' }, e.message || 'O navegador recusou a gravação.'),
      el('div', { class: 'save-problem__actions' },
        el('button', { class: 'btn btn--primary', type: 'button', onclick: save, html: `${icon('undo')}<span>Tentar novamente</span>` }),
        galleryButton(m, { cls: 'btn btn--outline', label: 'Salvar imagem no dispositivo', photos }),
        el('button', { class: 'btn btn--ghost', type: 'button', onclick: recover }, 'Recuperar rascunho')));
  }
  async function recover() {
    await persist(d);
    if (!d.error) {
      // Relê o que está guardado: assim a pessoa vê exatamente o que voltaria depois de fechar o app.
      try { const back = await restoreDraft(d.id); if (back) draft = back; } catch { /* mantém o que está na tela */ }
    }
    toast(d.error ? 'Seu rascunho está nesta tela, mas o navegador ainda não conseguiu guardá-lo. Não feche o lume.' : 'Rascunho recuperado, com fotos e textos.', { timeout: 6000 });
    goto(1);
  }
  nav.replaceChildren(el('button', { class: 'btn btn--ghost', type: 'button', onclick: () => goto(3) }, 'Voltar'), saveBtn);
  playSound('pop');
}
