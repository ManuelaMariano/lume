// lume. — ponto de entrada: inicialização, rotas e telas Início e Meu álbum.
import { $, $$, el, toast, openModal, closeTopModal, hasOpenModal, confirmDialog, formatDateDots, safeHttpUrl, formatDateLong, announce, prefersReducedMotion, focusKey, restoreFocus, MONTHS } from './utils.js';
import { icon } from './icons.js';
import { logoSVG, cameraSVG, chromeStarIcon } from './art.js';
import { state, loadAll, useWithoutStorage, saveSettings, memoryById, categoryName, hasDemo } from './store.js';
import { put, deleteMemory, duplicateMemory, removeDemo, requestPersistence } from './database.js';
import { ensureFonts, layoutTicket } from './tickets.js';
import { thumbURL, releaseMissing } from './photos.js';
import { ticketCard, flipTicket } from './ui.js';
import { cameraFlash, playSound } from './fx.js';
import { renderEditor, startEditor, editorHasDraft, draftList, dropDraft, flushDraft } from './editor.js';
import { renderGallery } from './gallery.js';
import { renderProfile, showTutorial } from './profile.js';
import { openPrintDialog } from './print.js';
import { openExportDialog, galleryButton, shareButton, prepareImage } from './export.js';
import { openAlbumImagesDialog } from './album-export.js';
import { loadDemo } from './demo.js';
import { openBackupDialog, backupStatus, snoozeBackup } from './backup.js';

const BASE_VIEWS = ['inicio', 'acervo', 'ingressos', 'perfil', 'privacidade'];
const scrollPos = {};
let currentView = null;
let lastBaseView = 'inicio';
export const ctx = { deferredInstall: null };

// ======================= Inicialização =======================
async function init() {
  $('#brand').innerHTML = logoSVG();
  $$('[data-icon]').forEach((n) => { n.innerHTML = icon(n.dataset.icon); });
  // Sem o banco, o app abre mesmo assim: dá para criar e baixar um ingresso, e nada do que existe é alterado.
  const [stored] = await Promise.allSettled([loadAll(), ensureFonts()]);
  if (stored.status === 'rejected') { storageFailed(stored.reason); useWithoutStorage(); }
  $('#boot').remove();
  updateAvatar();
  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && storageProblem) retryStorage(true); });
  window.addEventListener('lume:data', onData);
  route();
  registerSW();
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ctx.deferredInstall = e; });
  if (state.memories.some((m) => !m.demo)) requestPersistence();
}

let reloadTimer;
function onData() {
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(async () => {
    try { await loadAll(); } catch (e) { storageFailed(e); return; } // mantém na tela o que já estava carregado
    storageRecovered(); releaseMissing(state.photos); updateAvatar(); rerender();
  }, 30);
}

let storageProblem = null;
function storageFailed(e) {
  storageProblem = e;
  $('#storage-alert')?.remove();
  $('#main').prepend(el('div', { class: 'notice notice--error', id: 'storage-alert', role: 'alert' }, el('span', { html: icon('warn') }), el('div', { class: 'stack', style: { gap: '8px' } },
    el('b', {}, 'O navegador não deixou abrir suas memórias agora'),
    el('span', {}, 'O lume. não apagou nada. Feche outras abas do lume. e tente de novo. Enquanto isso, você pode criar um ingresso e salvar a imagem dele.'),
    el('span', { class: 'field__hint' }, e?.message || ''),
    el('div', {}, el('button', { class: 'btn btn--sm btn--outline', type: 'button', onclick: () => retryStorage() }, 'Tentar novamente')))));
}
function storageRecovered() { storageProblem = null; $('#storage-alert')?.remove(); }
async function retryStorage(quiet = false) {
  try { await loadAll(); storageRecovered(); updateAvatar(); rerender(); if (!quiet) toast('Suas memórias estão de volta.', { type: 'ok' }); } catch (e) { if (!quiet) storageFailed(e); }
}
let lastFocusKey = null;
document.addEventListener('focusin', (e) => { lastFocusKey = focusKey(e.target) || lastFocusKey; });
export function rerender() {
  if (!currentView || currentView === 'editor') return;
  const a = document.activeElement;
  // Se o foco estava num card que acabou de ser redesenhado, o navegador o joga para <body>; usamos o último conhecido.
  const key = focusKey(a) || (!a || a === document.body ? (hasOpenModal() ? null : lastFocusKey) : null);
  showView(currentView, { keepScroll: true });
  if (key) restoreFocus(key);
}

export function updateAvatar() {
  const a = $('#avatar-btn');
  a.replaceChildren();
  if (state.profile.photo instanceof Blob) a.append(el('img', { src: URL.createObjectURL(state.profile.photo), alt: '' }));
  else a.innerHTML = icon('userCircle');
}

// ======================= Rotas =======================
function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = h.split('?');
  const parts = path.split('/').filter(Boolean);
  return { parts, params: new URLSearchParams(query) };
}
export function navigate(hash, { replace = false } = {}) {
  if (replace) { history.replaceState(null, '', hash); route(); } else location.hash = hash;
}

let routeCount = 0;
let prevRoute = null;
function route() {
  routeCount++;
  const { parts, params } = parseHash();
  const name = parts[0] === 'album' ? 'ingressos' : parts[0] || 'inicio';
  if (name === 'ingresso' && parts[1]) {
    prevRoute = 'ingresso';
    const open = (m) => {
      if (!currentView || currentView === 'editor') showView(lastBaseView);
      if (m && params.has('novo')) openSaved(m);
      else if (m) openDetail(m);
      else { toast('Esse ingresso não existe mais.'); navigate('#/ingressos', { replace: true }); }
    };
    const m = memoryById(parts[1]);
    // Recém-salvo: recarrega antes, para mostrar (e exportar) a versão que ficou guardada.
    if (m && !params.has('novo')) open(m); else loadAll().catch(() => {}).then(() => open(memoryById(parts[1])));
    return;
  }
  // Voltando do detalhe (modal roteado) para a mesma tela: não redesenha, preservando lista, rolagem e foco.
  const closingDetail = prevRoute === 'ingresso' && BASE_VIEWS.includes(name) && name === currentView;
  prevRoute = name;
  while (hasOpenModal()) closeTopModal();
  if (closingDetail) return; // só fechou o detalhe: mantém a lista, a rolagem e o foco
  if (name === 'editor') {
    const turn = routeCount;
    startEditor({ id: parts[1] || null, photoId: params.get('foto'), draftId: params.get('rascunho'), fresh: params.has('nova') }).then(() => { if (turn === routeCount) showView('editor'); });
    return;
  }
  showView(BASE_VIEWS.includes(name) ? name : 'inicio');
}

function showView(name, { keepScroll = false } = {}) {
  if (currentView && currentView !== name) scrollPos[currentView] = window.scrollY;
  const prev = currentView;
  currentView = name;
  if (BASE_VIEWS.includes(name)) lastBaseView = name;
  document.body.classList.toggle('is-editor', name === 'editor');
  $$('main > section.view').forEach((s) => { s.hidden = s.dataset.view !== name; });
  $$('#tabbar a').forEach((a) => { if (a.dataset.tab === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const sec = $(`#view-${name}`);
  const render = { inicio: renderHome, ingressos: renderTickets, acervo: renderGallery, perfil: renderProfile, editor: renderEditor, privacidade: renderPrivacy }[name];
  render(sec);
  const y = keepScroll ? window.scrollY : (scrollPos[name] || 0);
  requestAnimationFrame(() => window.scrollTo(0, y));
  if (prev && prev !== name && !keepScroll) { $('#main').focus({ preventScroll: true }); }
  const titles = { inicio: 'Início', acervo: 'Acervo', ingressos: 'Meu álbum', perfil: 'Perfil', editor: 'Nova memória', privacidade: 'Privacidade' };
  document.title = `${titles[name]} · lume.`;
}

// ======================= Ações comuns =======================
export function openCreate() {
  cameraFlash();
  navigate('#/editor');
}
export async function toggleFavorite(m) {
  const updated = { ...m, favorite: !m.favorite };
  try { await put('memories', updated); } catch (e) { toast(e.message, { type: 'error' }); return m; }
  playSound('pop');
  announce(updated.favorite ? 'Adicionado aos favoritos.' : 'Removido dos favoritos.');
  return updated;
}
export function openMemory(m) { navigate(`#/ingresso/${m.id}`); }

// ======================= Início =======================
function renderHome(sec) {
  const mems = state.memories;
  const latest = mems[0];
  const photos = [...state.photos.values()].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 3);
  const hero = el('section', { class: 'hero', 'aria-labelledby': 'h-inicio' },
    el('div', { class: 'hero__holo' }),
    el('h1', { class: 'hero__title', id: 'h-inicio' }, 'Nova memória'),
    el('button', { class: 'btn btn--primary', type: 'button', onclick: openCreate, html: `${icon('plus')}<span>Criar ingresso</span>` }),
    el('div', { class: 'hero__camera', html: cameraSVG() }),
    el('div', { class: 'hero__star hero__star--a', html: chromeStarIcon(70) }),
    el('div', { class: 'hero__star hero__star--b', html: chromeStarIcon(60) }));
  const parts = [hero];
  const drafts = draftList();
  if (drafts.length) parts.push(draftsSection(drafts));
  if (hasDemo()) parts.push(demoBanner());
  const bk = backupStatus();
  if (bk.remind) parts.push(el('section', { class: 'backup-reminder', 'aria-labelledby': 'h-backup' },
    el('div', { class: 'backup-reminder__icon', html: icon('lock') }),
    el('div', { class: 'stack', style: { gap: '6px' } },
      el('h2', { id: 'h-backup' }, bk.last ? 'Que tal um novo backup?' : 'Leve suas memórias com você'),
      el('p', {}, STORAGE_NOTE),
      el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
        el('button', { class: 'btn btn--primary btn--sm', type: 'button', onclick: openBackupDialog, html: `${icon('download')}<span>Fazer backup do Lume</span>` }),
        el('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: async () => { await snoozeBackup(7); toast('Vamos lembrar de novo em 7 dias.'); } }, 'Depois')))));
  if (!latest) {
    parts.push(el('section', { class: 'section' }, el('div', { class: 'empty' },
      el('div', { html: chromeStarIcon(54) }),
      el('h2', {}, 'Toda coleção começa com uma lembrança.'),
      el('p', { class: 'muted' }, 'Escolha uma foto, conte o que aconteceu e transforme o momento num ingresso para guardar, baixar e imprimir.'),
      el('div', { class: 'empty__actions' },
        el('button', { class: 'btn btn--primary', type: 'button', onclick: openCreate, html: `${icon('plus')}<span>Criar meu primeiro ingresso</span>` }),
        el('button', { class: 'btn btn--ghost', type: 'button', onclick: startDemo }, 'Ver demonstração'),
        el('button', { class: 'btn btn--ghost', type: 'button', onclick: () => showTutorial() }, 'Como funciona')))));
  } else {
    parts.push(el('section', { class: 'section', 'aria-labelledby': 'h-home-tickets' },
      el('div', { class: 'section__head' }, el('h2', { class: 'section__title', id: 'h-home-tickets' }, 'Meu álbum'), el('a', { class: 'link-more', href: '#/ingressos' }, 'Abrir álbum')),
      ticketCard(latest, { onOpen: openMemory, onFav: toggleFavorite })));
  }
  if (photos.length) {
    parts.push(el('section', { class: 'section', 'aria-labelledby': 'h-home-acervo' },
      el('div', { class: 'section__head' }, el('h2', { class: 'section__title', id: 'h-home-acervo' }, 'Meu acervo'), el('a', { class: 'link-more', href: '#/acervo' }, 'Ver acervo')),
      el('div', { class: 'thumb-grid thumb-grid--home' }, photos.map((p) => el('a', { class: 'thumb', href: `#/acervo?foto=${p.id}`, 'aria-label': `Abrir foto ${p.name}` }, el('img', { src: thumbURL(p), alt: '', loading: 'lazy' }))))));
  }
  sec.replaceChildren(...parts);
  if (!state.settings.onboarded) {
    saveSettings({ onboarded: true });
    if (!state.settings.tutorialSeen) setTimeout(() => showTutorial(), 600);
  }
}

const STORAGE_NOTE = 'Suas memórias ficam guardadas neste dispositivo. Faça um backup de vez em quando para levá-las sempre com você. ♡';

/** Memórias que ficaram pela metade: nada some sozinho, só quando a pessoa descarta. */
function draftsSection(drafts) {
  return el('section', { class: 'drafts', 'aria-labelledby': 'h-drafts' }, el('h2', { id: 'h-drafts' }, 'Continue de onde parou'),
    drafts.slice(0, 5).map((d) => {
      const name = d.memory?.title?.trim() || 'Memória sem título';
      return el('div', { class: 'draft-row' },
        el('div', {}, el('b', {}, name), el('span', { class: 'field__hint' }, d.editingId ? 'Edição não guardada' : 'Ainda não foi para o álbum')),
        el('button', { class: 'btn btn--sm btn--primary', type: 'button', 'aria-label': `Continuar “${name}”`, onclick: () => navigate(d.editingId ? `#/editor/${d.editingId}` : `#/editor?rascunho=${d.id}`) }, 'Continuar'),
        el('button', { class: 'icon-btn', type: 'button', 'aria-label': `Descartar o rascunho de “${name}”`, html: icon('trash'), onclick: async () => {
          if (!(await confirmDialog({ title: 'Descartar rascunho?', message: `O que você começou em “${name}” será apagado.${d.editingId ? ' O ingresso já guardado continua no álbum.' : ''}`, confirmLabel: 'Descartar', danger: true }))) return;
          try { await dropDraft(d.id); } catch (e) { toast(e.message, { type: 'error' }); }
          rerender();
        } }));
    }));
}

function demoBanner(compact = false) {
  return el('div', { class: 'demo-banner', role: 'note' }, el('span', { html: icon('info'), style: { width: '20px', flex: 'none' } }),
    el('span', {}, compact ? 'Demonstração com dados fictícios.' : 'Você está vendo uma demonstração com dados fictícios. Ela não entra no backup nem nas estatísticas.'),
    el('button', { class: 'btn btn--sm btn--outline', type: 'button', onclick: async () => { await removeDemo(); toast('Demonstração removida.'); } }, 'Remover'));
}
async function startDemo() {
  try { await loadDemo(); toast('Demonstração carregada. Explore à vontade!'); } catch (e) { toast(e.message, { type: 'error' }); }
}

// ======================= Meu álbum =======================
const tState = { q: '', year: '', cat: '', fav: false, selecting: false, selected: new Set(), limit: 12 };
const plain = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function filteredMemories() {
  const q = plain(tState.q.trim());
  const list = state.memories.filter((m) => {
    if (tState.fav && !m.favorite) return false;
    if (tState.year && !(m.date || '').startsWith(tState.year)) return false;
    if (tState.cat && m.category !== tState.cat) return false;
    return !q || plain(`${m.title} ${m.city} ${m.location}`).includes(q);
  });
  return state.settings.albumOrder === 'old' ? list.reverse() : list; // state.memories já vem do mais recente ao mais antigo
}
const monthOf = (m) => (m.date || '').slice(0, 7);
function monthTitle(ym) {
  const [y, mo] = ym.split('-');
  if (!mo) return 'Sem data';
  const name = MONTHS[Number(mo) - 1];
  return `${name[0].toUpperCase()}${name.slice(1)} de ${y}`;
}
const countText = (n) => `${n} ${n === 1 ? 'memória' : 'memórias'}`;

function renderTickets(sec) {
  const grid = state.settings.albumView === 'grid';
  const total = state.memories.length;
  const years = [...new Set(state.memories.map((m) => (m.date || '').slice(0, 4)).filter(Boolean))].sort().reverse();
  const usedCats = state.categories.filter((c) => state.memories.some((m) => m.category === c.id));
  const head = el('div', { class: 'section__head album-head' },
    el('div', {}, el('h1', { class: 'page-title', id: 'h-ingressos' }, 'Meu álbum'),
      el('p', { class: 'album-count', 'aria-live': 'polite' })),
    el('button', { class: 'btn-plus', type: 'button', 'aria-label': 'Criar ingresso', onclick: openCreate, html: icon('plus') }));
  const count = head.querySelector('.album-count');
  const list = el('div', { class: `ticket-list${grid ? ' ticket-list--grid' : ''}` });
  const changed = () => { tState.limit = 12; fill(); };
  const searchInput = el('input', { type: 'search', placeholder: 'Título ou lugar', 'aria-label': 'Buscar no álbum', value: tState.q });
  searchInput.addEventListener('input', () => { tState.q = searchInput.value; changed(); });
  const select = (label, value, options, onChange) => { const n = el('select', { class: 'chip', 'aria-label': label }, options.map(([v, t]) => el('option', { value: v, selected: v === value }, t))); n.addEventListener('change', () => onChange(n.value)); return n; };
  const yearSel = select('Filtrar por ano', tState.year, [['', 'Ano'], ...years.map((y) => [y, y])], (v) => { tState.year = v; changed(); });
  const catSel = select('Filtrar por categoria', tState.cat, [['', 'Categoria'], ...usedCats.map((c) => [c.id, c.name])], (v) => { tState.cat = v; changed(); });
  const orderSel = select('Ordem das datas', state.settings.albumOrder || 'new', [['new', 'Mais recentes'], ['old', 'Mais antigas']], (v) => { saveSettings({ albumOrder: v }); changed(); });
  const favBtn = el('button', { class: 'chip', type: 'button', 'aria-pressed': String(tState.fav), html: `${icon('star')}<span>Favoritos</span>` });
  favBtn.addEventListener('click', () => { tState.fav = !tState.fav; favBtn.setAttribute('aria-pressed', String(tState.fav)); changed(); });
  const selBtn = el('button', { class: 'chip', type: 'button', 'aria-pressed': String(tState.selecting), html: `${icon('select')}<span>Selecionar</span>` });
  selBtn.addEventListener('click', () => { tState.selecting = !tState.selecting; tState.selected.clear(); renderTickets(sec); });
  const viewBtn = (v, ic, label) => el('button', { type: 'button', 'aria-pressed': String((v === 'grid') === grid), 'aria-label': label, html: icon(ic), onclick: () => { saveSettings({ albumView: v }); renderTickets(sec); } });
  const views = el('div', { class: 'view-switch', role: 'group', 'aria-label': 'Visualização' }, viewBtn('list', 'rows', 'Ver em lista'), viewBtn('grid', 'grid', 'Ver em grade'));
  const toolbar = total ? el('div', { class: 'toolbar', role: 'search' }, el('label', { class: 'search' }, el('span', { html: icon('search') }), searchInput), views,
    favBtn, usedCats.length > 1 ? catSel : null, years.length > 1 ? yearSel : null, total > 1 ? orderSel : null, selBtn) : null;
  const sentinel = el('div', { 'aria-hidden': 'true', style: { height: '1px' } });

  const card = (m) => {
    const node = ticketCard(m, {
      onOpen: openMemory, onFav: toggleFavorite, selecting: tState.selecting, selected: tState.selected.has(m.id),
      onSelect: (mm) => { tState.selected.has(mm.id) ? tState.selected.delete(mm.id) : tState.selected.add(mm.id); fill(); updateSelBar(); },
    });
    const caption = el('div', { class: 'ticket-caption' }, el('div', { class: 'ticket-caption__text' }, el('b', {}, m.title || 'Sem título'), el('span', {}, formatDateDots(m.date), m.city ? el('i', {}, ` · ${m.city}`) : null)));
    if (!tState.selecting) {
      const save = galleryButton(m, { cls: 'icon-btn ticket-caption__save' });
      save.setAttribute('aria-label', `Salvar “${m.title}” na galeria`); save.title = 'Salvar na galeria';
      caption.append(save);
    }
    node.append(caption);
    return el('div', { role: 'listitem' }, node);
  };
  function fill() {
    const items = filteredMemories(), filtering = items.length !== total;
    count.textContent = !total ? 'Suas lembranças vão morar aqui.' : filtering ? `${countText(items.length)} de ${total}` : `${countText(total)} ${total === 1 ? 'guardada' : 'guardadas'} ♡`;
    // Uma página do álbum por mês.
    const pages = [];
    for (const m of items.slice(0, tState.limit)) {
      const ym = monthOf(m);
      if (pages.at(-1)?.ym !== ym) pages.push({ ym, items: [] });
      pages.at(-1).items.push(m);
    }
    list.replaceChildren(...pages.map((p) => el('section', { class: 'album-page', 'aria-label': monthTitle(p.ym) },
      el('h2', { class: 'album-page__title' }, monthTitle(p.ym), el('small', {}, countText(items.filter((m) => monthOf(m) === p.ym).length))),
      el('div', { class: 'album-page__items', role: 'list' }, p.items.map(card)))));
    if (!items.length) list.append(total
      ? el('div', { class: 'empty' }, el('p', {}, 'Nenhuma memória com essa busca.'), el('button', { class: 'btn btn--ghost', type: 'button', onclick: () => { Object.assign(tState, { q: '', year: '', cat: '', fav: false }); renderTickets(sec); } }, 'Mostrar todas'))
      : el('div', { class: 'empty' }, el('div', { html: chromeStarIcon(54) }), el('h2', {}, 'Toda coleção começa com uma lembrança.'), el('button', { class: 'btn btn--primary', type: 'button', onclick: openCreate, html: `${icon('plus')}<span>Criar ingresso</span>` })));
    sentinel.hidden = items.length <= tState.limit;
  }
  const selBar = el('div', { class: 'selection-bar', hidden: !tState.selecting, role: 'region', 'aria-label': 'Ações da seleção' });
  const chosen = () => [...tState.selected].map(memoryById).filter(Boolean);
  function updateSelBar() {
    const n = tState.selected.size;
    selBar.replaceChildren(
      el('span', {}, n ? `${n} selecionado${n > 1 ? 's' : ''}` : 'Toque nos ingressos'),
      el('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => { filteredMemories().forEach((m) => tState.selected.add(m.id)); fill(); updateSelBar(); } }, 'Todos'),
      el('button', { class: 'btn btn--sm btn--ghost', type: 'button', disabled: !n, 'aria-label': 'Baixar imagens dos selecionados', onclick: () => openAlbumImagesDialog(chosen()), html: icon('download') }),
      el('button', { class: 'btn btn--sm btn--primary', type: 'button', disabled: !n, onclick: () => openPrintDialog(chosen()), html: `${icon('print')}<span>Imprimir</span>` }));
  }
  updateSelBar();
  const footer = total ? el('div', { class: 'album-foot' }, el('button', { class: 'btn btn--ghost', type: 'button', onclick: () => openAlbumImagesDialog(), html: `${icon('image')}<span>Baixar fotos do álbum</span>` }), el('p', { class: 'field__hint' }, STORAGE_NOTE)) : '';
  sec.replaceChildren(head, hasDemo() ? demoBanner(true) : '', toolbar || '', list, sentinel, footer, selBar);
  fill();
  albumObserver?.disconnect();
  albumObserver = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting) && !sentinel.hidden) { tState.limit += 12; fill(); } }, { rootMargin: '600px' });
  albumObserver.observe(sentinel);
}
let albumObserver;

// ======================= Detalhe =======================
let suppressBack = false;
function closeAll() { suppressBack = true; while (hasOpenModal()) closeTopModal(); suppressBack = false; }
const closeRouted = () => {
  if (suppressBack || parseHash().parts[0] !== 'ingresso') return;
  if (routeCount > 1) history.back(); else navigate(`#/${lastBaseView}`, { replace: true });
};

/** Depois de guardar: confirma e oferece os próximos passos. */
function openSaved(m) {
  closeAll();
  const ft = flipTicket(m);
  ft.root.addEventListener('click', () => ft.flip());
  ft.root.classList.add('holo-sheen');
  const go = (hash) => navigate(hash, { replace: true });
  const first = !m.demo && !state.settings.storageTipShown;
  openModal({ title: 'Sua memória foi guardada!\u00a0✦', size: 'sm', onClose: closeRouted, content: el('div', { class: 'detail saved reveal' },
    ft.root,
    el('div', { class: 'saved__actions' },
      galleryButton(m, { cls: 'btn btn--primary btn--block btn--big' }),
      shareButton(m, { cls: 'btn btn--outline btn--block' }),
      el('button', { class: 'btn btn--outline btn--block', type: 'button', onclick: () => go('#/ingressos'), html: `${icon('album')}<span>Ver meu álbum</span>` }),
      el('button', { class: 'btn btn--ghost btn--block', type: 'button', onclick: () => go('#/editor?nova=1'), html: `${icon('plus')}<span>Criar outra memória</span>` })),
    el('button', { class: 'text-link', type: 'button', onclick: () => go(`#/ingresso/${m.id}`) }, 'Abrir ingresso'),
    first ? el('p', { class: 'field__hint first-save-tip', role: 'note' }, STORAGE_NOTE) : null) });
  if (first) saveSettings({ storageTipShown: true });
  playSound('print');
  requestPersistence();
  setTimeout(() => prepareImage(m).catch(() => {}), prefersReducedMotion() ? 100 : 1200);
}

/** Ingresso em tela cheia; no celular em pé, deitado para aproveitar a altura. */
function openZoom(m, back) {
  const ft = flipTicket(m); ft.setFlipped(back);
  ft.root.addEventListener('click', () => ft.flip());
  openModal({ title: m.title || 'Ingresso', className: 'zoom', size: 'lg', content: el('div', { class: 'zoom__stage' }, ft.root,
    el('button', { class: 'btn btn--ghost', type: 'button', onclick: () => announce(ft.flip() ? 'Mostrando o verso.' : 'Mostrando a frente.'), html: `${icon('flip')}<span>Virar</span>` })) });
}

export function openDetail(m) {
  closeAll();
  let mem = m;
  const lay = layoutTicket(mem, { categoryName: categoryName(mem.category) });
  const ft = flipTicket(mem);
  const flipBtn = el('button', { class: 'btn btn--outline', type: 'button', 'aria-pressed': 'false', html: `${icon('flip')}<span>Virar</span>` });
  const doFlip = () => { const v = ft.flip(); flipBtn.setAttribute('aria-pressed', String(v)); announce(v ? 'Mostrando o verso.' : 'Mostrando a frente.'); };
  flipBtn.addEventListener('click', doFlip);
  ft.root.addEventListener('click', doFlip);
  const favAction = el('button', { class: 'action', type: 'button', 'aria-pressed': String(!!mem.favorite) });
  const setFavLabel = () => { favAction.innerHTML = `${icon(mem.favorite ? 'starFill' : 'star')}<span>${mem.favorite ? 'Favorito' : 'Favoritar'}</span>`; favAction.setAttribute('aria-pressed', String(!!mem.favorite)); };
  setFavLabel();
  favAction.addEventListener('click', async () => { mem = await toggleFavorite(mem); setFavLabel(); });
  const act = (ic, label, fn, cls = '') => el('button', { class: `action ${cls}`, type: 'button', onclick: fn, html: `${icon(ic)}<span>${label}</span>` });
  const url = safeHttpUrl(mem.musicUrl);
  const story = el('section', { class: 'detail__story', 'aria-labelledby': 'h-story' },
    el('h3', { id: 'h-story' }, 'A memória completa'),
    el('dl', {},
      ...[['Título', mem.title], ['Data', [formatDateLong(mem.date), mem.time].filter(Boolean).join(' · ')], ['Local', mem.location], ['Cidade', mem.city], ['Categoria', categoryName(mem.category)], ['Pessoas', (mem.people || []).join(', ')], ['Memória', mem.demo ? 'Demonstração' : `Nº ${String(mem.number).padStart(4, '0')}`]]
        .filter(([, v]) => v).flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]),
      url ? [el('dt', {}, 'Música'), el('dd', {}, el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, url))] : null),
    mem.description ? el('p', { class: 'story-text' }, mem.description) : null,
    mem.quote ? el('p', { class: 'story-text' }, el('em', {}, `“${mem.quote}”`)) : null);
  const content = el('div', { class: 'detail' },
    ft.root,
    lay.warnings.length ? el('div', { class: 'notice', role: 'note' }, el('span', { html: icon('info') }), el('span', {}, lay.warnings.join(' '))) : null,
    el('div', { class: 'detail__primary' },
      galleryButton(() => mem, { cls: 'btn btn--primary btn--big' }), shareButton(() => mem), flipBtn),
    el('div', { class: 'detail__actions', role: 'group', 'aria-label': 'Ações do ingresso' },
      act('expand', 'Ampliar', () => openZoom(mem, ft.isFlipped())),
      act('edit', 'Editar', () => { navigate(`#/editor/${mem.id}`); }),
      favAction,
      act('print', 'Imprimir', () => openPrintDialog([mem])),
      act('copy', 'Duplicar', async () => { try { const c = await duplicateMemory(mem.id); toast('Ingresso duplicado.'); setTimeout(() => navigate(`#/ingresso/${c.id}`, { replace: true }), 60); } catch (e) { toast(e.message, { type: 'error' }); } }),
      act('image', 'Mais formatos', () => openExportDialog(mem)),
      act('trash', 'Excluir', async () => {
        const r = await confirmDialog({ title: 'Excluir ingresso?', message: `“${mem.title}” será apagado deste dispositivo. Fotos usadas em outros ingressos ou álbuns serão mantidas.`, confirmLabel: 'Excluir', danger: true, checkbox: 'Manter as fotos deste ingresso no acervo' });
        if (!r.ok) return;
        try { await deleteMemory(mem.id, { keepPhotos: r.checked }); dropDraft(mem.id).catch(() => {}); toast('Ingresso excluído.'); navigate(`#/${lastBaseView}`, { replace: true }); } catch (e) { toast(e.message, { type: 'error' }); }
      }, 'action--danger')),
    story);
  openModal({ title: mem.title || 'Ingresso', content, size: 'lg', onClose: closeRouted });
  setTimeout(() => { if (content.isConnected) prepareImage(mem).catch(() => {}); }, 400);
}

// ======================= Privacidade =======================
function renderPrivacy(sec) {
  sec.replaceChildren(el('div', { class: 'prose', style: { marginTop: '18px' } },
    el('h1', { class: 'page-title', id: 'h-privacidade' }, 'Privacidade'),
    el('p', {}, 'O lume. funciona inteiramente no seu navegador. Não há conta, servidor, rastreadores nem envio automático de fotos.'),
    el('h3', {}, 'Onde ficam seus dados'),
    el('ul', {}, el('li', {}, 'Fotos, ingressos, rascunhos, álbuns e perfil ficam no IndexedDB deste navegador, neste aparelho.'),
      el('li', {}, 'Trocar de aparelho, usar navegação privada ou limpar os dados do site pode apagar suas memórias.'),
      el('li', {}, 'As imagens geradas para baixar ou compartilhar são redesenhadas e não levam metadados da câmera nem localização.'),
      el('li', {}, 'Coordenadas de GPS das fotos nunca são lidas nem exibidas.'),
      el('li', {}, 'Links de música abrem páginas externas, que têm as próprias políticas.')),
    el('h3', {}, 'Como exportar'),
    el('p', {}, 'Em Perfil → Fazer backup do Lume, baixe um arquivo ZIP com fotos e ingressos. Guarde-o com cuidado: ele contém suas fotos originais, que podem ter o local gravado pela câmera.'),
    el('h3', {}, 'Como excluir'),
    el('p', {}, 'Em Perfil → Apagar todos os dados. Você também pode limpar os dados do site nas configurações do navegador.'),
    el('a', { class: 'btn btn--ghost', href: '#/perfil' }, 'Voltar ao perfil')));
}

// ======================= Service Worker =======================
let updateRequested = false;
function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('./sw.js', { scope: './' }).then((reg) => {
    const ask = (w) => toast('Nova versão do lume. disponível.', { timeout: 15000, action: { label: 'Atualizar', onClick: async () => { updateRequested = true; await flushDraft(); w.postMessage('skipWaiting'); } } });
    if (reg.waiting && navigator.serviceWorker.controller) ask(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ask(w); });
    });
  }).catch(() => {});
  // Recarrega só quando a própria pessoa pediu a atualização (na 1ª visita o SW assume sem recarregar).
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!updateRequested || refreshing) return; refreshing = true; location.reload(); });
}

export { editorHasDraft, formatDateDots };
init();
