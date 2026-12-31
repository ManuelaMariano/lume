// lume. — Acervo: grade de fotos, filtros, álbuns e visualização ampliada com EXIF (sem GPS).
import { el, toast, openModal, confirmDialog, MONTHS, formatDateDots, uuid, announce } from './utils.js';
import { icon } from './icons.js';
import { state } from './store.js';
import { put, savePhoto, deletePhoto, remove } from './database.js';
import { importPhoto, thumbURL, displayURL, PhotoError } from './photos.js';
import { navigate } from './app.js';

const g = { q: '', year: '', month: '', fav: false, album: '', limit: 60 };

const photoDate = (p) => p.takenAt || memoriesOf(p.id)[0]?.date || (p.createdAt || '').slice(0, 10);
const memoriesOf = (pid) => state.memories.filter((m) => (m.photoIds || []).includes(pid));

function filtered() {
  const q = g.q.trim().toLowerCase();
  const album = state.albums.find((a) => a.id === g.album);
  return [...state.photos.values()].filter((p) => {
    const d = photoDate(p);
    if (g.fav && !p.favorite) return false;
    if (g.year && !d.startsWith(g.year)) return false;
    if (g.month && d.slice(5, 7) !== g.month) return false;
    if (album && !album.photoIds.includes(p.id)) return false;
    if (q) { const hay = `${p.name} ${memoriesOf(p.id).map((m) => `${m.title} ${m.city}`).join(' ')}`.toLowerCase(); if (!hay.includes(q)) return false; }
    return true;
  }).sort((a, b) => photoDate(b).localeCompare(photoDate(a)) || (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export function renderGallery(sec) {
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  const all = [...state.photos.values()];
  const years = [...new Set(all.map(photoDate).map((d) => d.slice(0, 4)).filter(Boolean))].sort().reverse();
  const fileInput = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', multiple: true, hidden: true });
  fileInput.addEventListener('change', async () => {
    const files = [...fileInput.files]; fileInput.value = '';
    let n = 0;
    for (const f of files) {
      try { await savePhoto(await importPhoto(f)); n++; } catch (e) { toast(e instanceof PhotoError ? e.message : e.message || `Falha em “${f.name}”.`, { type: 'error' }); }
    }
    if (n) toast(`${n} foto${n > 1 ? 's' : ''} adicionada${n > 1 ? 's' : ''} ao acervo.`);
  });
  const head = el('div', { class: 'section__head', style: { marginTop: '18px' } },
    el('h1', { class: 'page-title', id: 'h-acervo' }, 'Meu acervo'),
    el('button', { class: 'btn-plus', type: 'button', 'aria-label': 'Adicionar fotos ao acervo', html: icon('plus'), onclick: () => fileInput.click() }), fileInput);
  const grid = el('div', { class: 'thumb-grid', role: 'list' });
  const sel = (label, value, opts, onChange) => { const s = el('select', { class: 'chip', 'aria-label': label }, opts.map(([v, t]) => el('option', { value: v, selected: v === value }, t))); s.addEventListener('change', () => onChange(s.value)); return s; };
  const search = el('input', { type: 'search', placeholder: 'Buscar fotos ou ingressos', 'aria-label': 'Buscar no acervo', value: g.q });
  search.addEventListener('input', () => { g.q = search.value; g.limit = 60; fill(); });
  const favBtn = el('button', { class: 'chip', type: 'button', 'aria-pressed': String(g.fav), html: `${icon('star')}<span>Favoritas</span>` });
  favBtn.addEventListener('click', () => { g.fav = !g.fav; favBtn.setAttribute('aria-pressed', String(g.fav)); fill(); });
  const albumSel = sel('Álbum', g.album, [['', 'Todos os álbuns'], ...state.albums.map((a) => [a.id, `${a.name} (${a.photoIds.length})`])], (v) => { g.album = v; renderGallery(sec); });
  const toolbar = all.length ? el('div', { class: 'toolbar', role: 'search' },
    el('label', { class: 'search' }, el('span', { html: icon('search') }), search), favBtn,
    years.length ? sel('Ano', g.year, [['', 'Ano'], ...years.map((y) => [y, y])], (v) => { g.year = v; fill(); }) : null,
    sel('Mês', g.month, [['', 'Mês'], ...MONTHS.map((m, i) => [String(i + 1).padStart(2, '0'), m])], (v) => { g.month = v; fill(); }),
    albumSel,
    el('button', { class: 'chip', type: 'button', html: `${icon('album')}<span>Novo álbum</span>`, onclick: () => albumDialog() }),
    g.album ? el('button', { class: 'chip', type: 'button', onclick: () => albumDialog(state.albums.find((a) => a.id === g.album)) }, 'Editar álbum') : null) : null;
  const sentinel = el('div', { style: { height: '1px' } });
  const count = el('p', { class: 'sr-only', 'aria-live': 'polite' });
  let current = [];
  function fill() {
    current = filtered();
    count.textContent = `${current.length} foto${current.length === 1 ? '' : 's'}`;
    const nodes = []; let lastMonth = '';
    current.slice(0, g.limit).forEach((p, i) => {
      const ym = photoDate(p).slice(0, 7);
      if (ym !== lastMonth) { lastMonth = ym; const [y, mo] = ym.split('-'); const mn = mo ? MONTHS[Number(mo) - 1] : ''; nodes.push(el('h2', { class: 'month-label' }, mn ? `${mn[0].toUpperCase()}${mn.slice(1)} de ${y}` : 'Sem data')); }
      const linked = memoriesOf(p.id).length;
      nodes.push(el('button', { class: 'thumb', type: 'button', role: 'listitem', 'aria-label': `Abrir foto ${p.name}${linked ? `, em ${linked} ingresso${linked > 1 ? 's' : ''}` : ''}`, onclick: () => openViewer(current, i) },
        el('img', { src: thumbURL(p), alt: '', loading: 'lazy', decoding: 'async' }),
        p.favorite ? el('span', { class: 'thumb__badge', html: icon('starFill') }) : linked ? el('span', { class: 'thumb__badge', html: icon('ticket') }) : null));
    });
    if (!current.length) nodes.push(el('div', { class: 'empty', style: { gridColumn: '1 / -1' } },
      el('h2', {}, all.length ? 'Nenhuma foto com esses filtros.' : 'Seu acervo ainda está vazio.'),
      el('p', { class: 'muted' }, all.length ? 'Tente outro mês, ano ou álbum.' : 'As fotos dos seus ingressos aparecem aqui. Você também pode adicionar fotos soltas.'),
      !all.length ? el('button', { class: 'btn btn--primary', type: 'button', onclick: () => fileInput.click(), html: `${icon('plus')}<span>Adicionar fotos</span>` }) : null));
    grid.replaceChildren(...nodes);
    sentinel.hidden = current.length <= g.limit;
  }
  sec.replaceChildren(head, toolbar || '', count, grid, sentinel);
  fill();
  new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting) && !sentinel.hidden) { g.limit += 60; fill(); } }, { rootMargin: '800px' }).observe(sentinel);
  const deep = params.get('foto');
  if (deep && state.photos.has(deep)) {
    history.replaceState(null, '', '#/acervo');
    const list = filtered(); const i = list.findIndex((p) => p.id === deep);
    openViewer(i >= 0 ? list : [state.photos.get(deep)], Math.max(0, i));
  }
}

function openViewer(list, index) {
  let i = index;
  const body = el('div', { class: 'viewer' });
  const modal = openModal({ title: 'Foto', content: body, size: 'lg' });
  const draw = () => {
    const p = state.photos.get(list[i].id) || list[i];
    modal.dialog.querySelector('.modal__title').textContent = `Foto ${i + 1} de ${list.length}`;
    const mems = memoriesOf(p.id);
    const x = p.exif || {};
    const chips = [p.takenAt && `${formatDateDots(p.takenAt)}${p.takenTime ? ' · ' + p.takenTime : ''}`, [x.make, x.model].filter(Boolean).join(' ').trim(), x.iso && `ISO ${x.iso}`, x.fNumber && `f/${x.fNumber}`,
      x.exposureTime && (x.exposureTime < 1 ? `1/${Math.round(1 / x.exposureTime)} s` : `${x.exposureTime} s`), x.focalLength && `${Math.round(x.focalLength)} mm`, `${p.width} × ${p.height} px`].filter(Boolean);
    const albumSel = el('select', { class: 'chip', 'aria-label': 'Adicionar a um álbum' }, el('option', { value: '' }, 'Adicionar ao álbum…'), state.albums.map((a) => el('option', { value: a.id, disabled: a.photoIds.includes(p.id) }, a.name)));
    albumSel.addEventListener('change', async () => {
      const a = state.albums.find((x) => x.id === albumSel.value); if (!a) return;
      await put('albums', { ...a, photoIds: [...a.photoIds, p.id] }); toast(`Adicionada ao álbum “${a.name}”.`);
    });
    const inAlbums = state.albums.filter((a) => a.photoIds.includes(p.id));
    body.replaceChildren(
      el('div', { class: 'viewer__img' }, el('img', { src: displayURL(p), alt: p.name }),
        list.length > 1 ? el('button', { class: 'icon-btn viewer__nav viewer__nav--prev', type: 'button', 'aria-label': 'Foto anterior', html: icon('back'), onclick: () => go(-1) }) : null,
        list.length > 1 ? el('button', { class: 'icon-btn viewer__nav viewer__nav--next', type: 'button', 'aria-label': 'Próxima foto', html: icon('next'), onclick: () => go(1) }) : null),
      el('div', { class: 'exif', 'aria-label': 'Informações da foto' }, chips.map((c) => el('span', {}, c))),
      inAlbums.length ? el('p', { class: 'field__hint' }, `Álbuns: ${inAlbums.map((a) => a.name).join(', ')}`) : null,
      el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
        el('button', { class: 'btn btn--primary btn--sm', type: 'button', html: `${icon('plus')}<span>Criar ingresso com esta foto</span>`, onclick: () => navigate(`#/editor?foto=${p.id}`) }),
        ...mems.map((m) => el('button', { class: 'btn btn--outline btn--sm', type: 'button', html: `${icon('ticket')}<span></span>`, onclick: () => navigate(`#/ingresso/${m.id}`) })),
        el('button', { class: 'chip', type: 'button', 'aria-pressed': String(!!p.favorite), html: `${icon(p.favorite ? 'starFill' : 'star')}<span>${p.favorite ? 'Favorita' : 'Favoritar'}</span>`, onclick: async () => { await put('photos', { ...p, favorite: !p.favorite }); setTimeout(draw, 80); } }),
        state.albums.length ? albumSel : null,
        inAlbums.length && g.album ? el('button', { class: 'chip', type: 'button', onclick: async () => { const a = state.albums.find((x) => x.id === g.album); if (a) { await put('albums', { ...a, photoIds: a.photoIds.filter((id) => id !== p.id) }); toast('Removida do álbum.'); modal.close(); } } }, 'Tirar do álbum') : null,
        !mems.length ? el('button', { class: 'chip', type: 'button', html: `${icon('trash')}<span>Excluir</span>`, onclick: async () => {
          if (!(await confirmDialog({ title: 'Excluir foto?', message: 'A foto será apagada deste dispositivo.', confirmLabel: 'Excluir', danger: true }))) return;
          try { await deletePhoto(p.id); toast('Foto excluída.'); modal.close(); } catch (e) { toast(e.message, { type: 'error' }); }
        } }) : null));
    // rótulos dos ingressos vinculados (texto do usuário via textContent)
    const btns = body.querySelectorAll('.btn--outline span');
    mems.forEach((m, k) => { if (btns[k]) btns[k].textContent = `Abrir “${m.title}”`; });
  };
  const go = (d) => { i = (i + d + list.length) % list.length; draw(); announce(`Foto ${i + 1} de ${list.length}`); };
  modal.root.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); });
  let sx = null;
  body.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
  body.addEventListener('touchend', (e) => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1); sx = null; });
  draw();
}

function albumDialog(album) {
  const name = el('input', { class: 'field__input', id: 'album-name', maxlength: 40, value: album?.name || '', autofocus: true });
  const save = el('button', { class: 'btn btn--primary', type: 'button' }, album ? 'Salvar' : 'Criar álbum');
  const del = album ? el('button', { class: 'btn btn--ghost', type: 'button' }, 'Excluir álbum') : null;
  const err = el('p', { class: 'field__error', hidden: true, role: 'alert' });
  const m = openModal({ title: album ? 'Editar álbum' : 'Novo álbum', size: 'sm', content: el('div', { class: 'stack' },
    el('div', { class: 'field' }, el('label', { class: 'field__label', for: 'album-name' }, 'Nome do álbum'), name, err),
    album ? null : el('p', { class: 'field__hint' }, 'Depois, abra uma foto e escolha “Adicionar ao álbum”.'),
    el('div', { class: 'confirm__actions' }, del, save)) });
  save.addEventListener('click', async () => {
    const n = name.value.trim();
    if (!n) { err.textContent = 'Dê um nome ao álbum.'; err.hidden = false; name.focus(); return; }
    await put('albums', album ? { ...album, name: n } : { id: uuid(), name: n, photoIds: [], createdAt: new Date().toISOString() });
    if (!album) g.album = '';
    toast(album ? 'Álbum atualizado.' : `Álbum “${n}” criado.`); m.close();
  });
  del?.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: 'Excluir álbum?', message: 'As fotos continuam no acervo.', confirmLabel: 'Excluir', danger: true }))) return;
    await remove('albums', album.id); g.album = ''; m.close(); toast('Álbum excluído.');
  });
}
