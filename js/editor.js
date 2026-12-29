// lume. — editor de memórias em quatro etapas (Fotografia, Informações, Personalização, Revisão).
// O rascunho fica em memória durante a navegação e só é gravado no IndexedDB ao salvar.
import { $, el, toast, openModal, confirmDialog, isValidISODate, formatDateDots, safeHttpUrl, debounce, clamp, uuid, announce } from './utils.js';
import { icon } from './icons.js';
import { state, categoryName } from './store.js';
import { newMemory, saveMemory, put } from './database.js';
import { importPhoto, getBitmap, renderCroppedPhoto, DEFAULT_CROP, FILTERS, thumbURL, effectivePPI, PhotoError } from './photos.js';
import { renderTicketSVG, layoutTicket, THEMES, FONTS, STICKERS, BORDERS, PHOTO_ASPECT } from './tickets.js';
import { flipTicket } from './ui.js';
import { navigate } from './app.js';
import { playSound } from './fx.js';

const STEPS = ['Foto', 'Informações', 'Estilo', 'Revisão'];
let draft = null;
let saving = false;

export function editorHasDraft() { return !!draft?.dirty; }

/** Prepara o rascunho. Mantém o rascunho atual se for o mesmo alvo. */
export function startEditor({ id = null, photoId = null } = {}) {
  if (draft && draft.editingId === id && !photoId) return;
  if (id) {
    const m = state.memories.find((x) => x.id === id);
    if (!m) { toast('Ingresso não encontrado.'); draft = null; return; }
    draft = { memory: structuredClone(m), newPhotos: new Map(), step: 2, editingId: id, dirty: false };
  } else {
    if (draft && !draft.editingId && !photoId) return; // preserva rascunho de nova memória
    const m = newMemory();
    draft = { memory: m, newPhotos: new Map(), step: 1, editingId: null, dirty: false };
    if (photoId && state.photos.has(photoId)) { m.photoIds = [photoId]; m.coverPhotoId = photoId; suggestFromPhoto(state.photos.get(photoId)); }
  }
}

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

let sectionRef;
export function renderEditor(sec) {
  sectionRef = sec;
  if (!draft) startEditor({});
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
  sec.replaceChildren(top, steps, body, nav);
  [step1, step2, step3, step4][draft.step - 1](body, nav);
  sec.querySelector('h1').focus({ preventScroll: true });
}
function rerender() { renderEditor(sectionRef); window.scrollTo(0, 0); }
function goto(step) { draft.step = step; rerender(); announce(`Etapa ${step}: ${STEPS[step - 1]}`); }
function leave() { if (history.length > 1) history.back(); else navigate('#/inicio'); }
async function discard() {
  if (draft?.dirty) {
    const ok = await confirmDialog({ title: 'Descartar alterações?', message: 'As alterações que ainda não foram salvas serão perdidas.', confirmLabel: 'Descartar', danger: true });
    if (!ok) return;
  }
  draft = null; navigate('#/inicio', { replace: true });
}
const touch = () => { if (draft) draft.dirty = true; };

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
function step3(body, nav) {
  const m = draft.memory;
  m.style = { font: 'poppins', filter: 'none', border: 'regular', barcode: true, qr: true, chrome: true, ...(m.style || {}) };
  const pv = previewBox();
  const group = (legend, name, options, value, onChange, render) => el('fieldset', { class: 'field', style: { border: 0, padding: 0, margin: 0 } },
    el('legend', { class: 'field__label', style: { marginBottom: '8px' } }, legend),
    el('div', { class: 'radio-cards' }, Object.entries(options).map(([k, o]) => {
      const r = el('input', { type: 'radio', name, value: k, checked: k === value });
      r.addEventListener('change', () => { onChange(k); touch(); pv.update(); });
      return el('label', { class: 'radio-card' }, r, el('span', {}, render ? render(k, o) : o.label || o.name));
    })));
  const toggle = (label, key, hint) => {
    const i = el('input', { type: 'checkbox', checked: !!m.style[key] });
    i.addEventListener('change', () => { m.style[key] = i.checked; touch(); pv.update(); });
    return el('label', { class: 'switch' }, el('span', {}, label, hint ? el('small', { class: 'muted', style: { display: 'block', fontWeight: 500 } }, hint) : null), i);
  };
  const stickers = el('fieldset', { class: 'field', style: { border: 0, padding: 0, margin: 0 } }, el('legend', { class: 'field__label' }, 'Adesivos'),
    Object.entries(STICKERS).map(([k, s]) => {
      const i = el('input', { type: 'checkbox', checked: (m.stickers || []).includes(k) });
      i.addEventListener('change', () => { m.stickers = i.checked ? [...new Set([...(m.stickers || []), k])] : (m.stickers || []).filter((x) => x !== k); touch(); pv.update(); });
      return el('label', { class: 'check' }, i, el('span', {}, s.label));
    }));
  const hasLink = !!safeHttpUrl(m.musicUrl);
  body.append(pv.box,
    group('Tema', 'theme', THEMES, m.theme, (k) => { m.theme = k; }, (k, t) => [el('i', { class: 'swatch', style: { background: t.paper, borderColor: t.border } }), t.name]),
    group('Fonte do título', 'font', FONTS, m.style.font, (k) => { m.style.font = k; }, (k, f) => [el('b', { style: { fontFamily: f.family, fontStyle: f.style, fontWeight: f.weight, fontSize: '1.2rem' } }, 'Aa'), f.label]),
    group('Filtro da foto', 'filter', FILTERS, m.style.filter, (k) => { m.style.filter = k; }),
    group('Borda', 'border', BORDERS, m.style.border, (k) => { m.style.border = k; }),
    stickers,
    el('div', {}, toggle('Elementos cromados', 'chrome', 'Estrelas com brilho prateado'), toggle('Código de barras decorativo', 'barcode'),
      toggle('QR Code no verso', 'qr', hasLink ? 'Aponta somente para o seu link de música' : 'Adicione um link de música na etapa anterior para usar')));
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
    lay.warnings.length ? el('div', { class: 'notice', role: 'note' }, el('span', { html: icon('info') }), el('span', {}, lay.warnings.join(' '))) : null,
    el('p', { class: 'muted', style: { textAlign: 'center' } }, 'Confira frente e verso. Você pode voltar e ajustar sem perder nada.'));
  const saveBtn = el('button', { class: 'btn btn--primary', type: 'button', html: `${icon('check')}<span>${draft.editingId ? 'Salvar alterações' : 'Salvar ingresso'}</span>` });
  saveBtn.addEventListener('click', async () => {
    if (saving) return;
    saving = true; saveBtn.disabled = true; saveBtn.querySelector('span').textContent = 'Salvando…';
    try {
      const used = new Set(m.photoIds);
      const newOnes = [...draft.newPhotos.values()].filter((p) => used.has(p.id));
      const saved = await saveMemory(m, newOnes);
      draft = null;
      navigate(`#/ingresso/${saved.id}?novo=1`, { replace: true });
    } catch (e) {
      toast(e.message || 'Não foi possível salvar. Seu rascunho continua aqui.', { type: 'error', timeout: 8000 });
      saveBtn.disabled = false; saveBtn.querySelector('span').textContent = 'Tentar salvar de novo';
    } finally { saving = false; }
  });
  nav.replaceChildren(el('button', { class: 'btn btn--ghost', type: 'button', onclick: () => goto(3) }, 'Voltar'), saveBtn);
  playSound('pop');
}
