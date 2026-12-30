// lume. — ponto de entrada: inicialização, rotas e telas Início e Ingressos.
import { $, $$, el, toast, openModal, closeTopModal, hasOpenModal, confirmDialog, formatDateDots, safeHttpUrl, formatDateLong, announce, prefersReducedMotion, focusKey, restoreFocus } from './utils.js';
import { icon } from './icons.js';
import { logoSVG, cameraSVG, chromeStarIcon } from './art.js';
import { state, loadAll, saveSettings, memoryById, categoryName, hasDemo } from './store.js';
import { put, deleteMemory, duplicateMemory, removeDemo, requestPersistence } from './database.js';
import { ensureFonts, layoutTicket } from './tickets.js';
import { thumbURL } from './photos.js';
import { ticketCard, flipTicket } from './ui.js';
import { cameraFlash, playSound } from './fx.js';
import { renderEditor, startEditor, editorHasDraft } from './editor.js';
import { renderGallery } from './gallery.js';
import { renderProfile, showTutorial } from './profile.js';
import { openPrintDialog } from './print.js';
import { openExportDialog } from './export.js';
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
  try {
    await Promise.all([loadAll(), ensureFonts()]);
  } catch (e) {
    $('#boot').textContent = e.message || 'Não foi possível abrir o armazenamento do navegador.';
    $('#boot').setAttribute('role', 'alert');
    return;
  }
  $('#boot').remove();
  updateAvatar();
  window.addEventListener('hashchange', route);
  window.addEventListener('lume:data', onData);
  route();
  registerSW();
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ctx.deferredInstall = e; });
  if (state.memories.some((m) => !m.demo)) requestPersistence();
}

let reloadTimer;
function onData() {
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(async () => { await loadAll(); updateAvatar(); rerender(); }, 30);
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
  const name = parts[0] || 'inicio';
  if (name === 'ingresso' && parts[1]) {
    prevRoute = 'ingresso';
    const open = (m) => {
      if (!currentView || currentView === 'editor') showView(lastBaseView);
      if (m) openDetail(m, { reveal: params.has('novo') });
      else { toast('Esse ingresso não existe mais.'); navigate('#/ingressos', { replace: true }); }
    };
    const m = memoryById(parts[1]);
    if (m) open(m); else loadAll().then(() => open(memoryById(parts[1]))); // recém-salvo: recarrega o estado
    return;
  }
  // Voltando do detalhe (modal roteado) para a mesma tela: não redesenha, preservando lista, rolagem e foco.
  const closingDetail = prevRoute === 'ingresso' && BASE_VIEWS.includes(name) && name === currentView;
  prevRoute = name;
  while (hasOpenModal()) closeTopModal();
  if (closingDetail) return; // só fechou o detalhe: mantém a lista, a rolagem e o foco
  if (name === 'editor') {
    startEditor({ id: parts[1] || null, photoId: params.get('foto') });
    showView('editor');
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
  const titles = { inicio: 'Início', acervo: 'Acervo', ingressos: 'Meus ingressos', perfil: 'Perfil', editor: 'Nova memória', privacidade: 'Privacidade' };
  document.title = `${titles[name]} · lume.`;
}

// ======================= Ações comuns =======================
export function openCreate() {
  cameraFlash();
  navigate('#/editor');
}
export async function toggleFavorite(m) {
  const updated = { ...m, favorite: !m.favorite };
  await put('memories', updated);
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
  if (hasDemo()) parts.push(demoBanner());
  const bk = backupStatus();
  if (bk.remind) parts.push(el('section', { class: 'backup-reminder', 'aria-labelledby': 'h-backup' },
    el('div', { class: 'backup-reminder__icon', html: icon('lock') }),
    el('div', { class: 'stack', style: { gap: '6px' } },
      el('h2', { id: 'h-backup' }, 'Guarde uma cópia das suas memórias'),
      el('p', {}, bk.last ? `Seu último backup foi há ${bk.days} dia(s) e ${bk.changed} ingresso(s) mudaram desde então.` : `Você já tem ${bk.total} ingressos e eles estão só neste navegador. Um backup protege suas fotos se você trocar de celular ou limpar os dados.`),
      el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
        el('button', { class: 'btn btn--primary btn--sm', type: 'button', onclick: openBackupDialog, html: `${icon('download')}<span>Fazer backup agora</span>` }),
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
      el('div', { class: 'section__head' }, el('h2', { class: 'section__title', id: 'h-home-tickets' }, 'Meus ingressos'), el('a', { class: 'link-more', href: '#/ingressos' }, 'Ver todos')),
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

function demoBanner(compact = false) {
  return el('div', { class: 'demo-banner', role: 'note' }, el('span', { html: icon('info'), style: { width: '20px', flex: 'none' } }),
    el('span', {}, compact ? 'Demonstração com dados fictícios.' : 'Você está vendo uma demonstração com dados fictícios. Ela não entra no backup nem nas estatísticas.'),
    el('button', { class: 'btn btn--sm btn--outline', type: 'button', onclick: async () => { await removeDemo(); toast('Demonstração removida.'); } }, 'Remover'));
}
async function startDemo() {
  try { await loadDemo(); toast('Demonstração carregada. Explore à vontade!'); } catch (e) { toast(e.message, { type: 'error' }); }
}

// ======================= Ingressos =======================
const tState = { q: '', year: '', cat: '', fav: false, selecting: false, selected: new Set(), limit: 12 };

function filteredMemories() {
  const q = tState.q.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return state.memories.filter((m) => {
    if (tState.fav && !m.favorite) return false;
    if (tState.year && !(m.date || '').startsWith(tState.year)) return false;
    if (tState.cat && m.category !== tState.cat) return false;
    if (q) { const hay = `${m.title} ${m.city} ${m.location}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); if (!hay.includes(q)) return false; }
    return true;
  });
}

function renderTickets(sec) {
  const years = [...new Set(state.memories.map((m) => (m.date || '').slice(0, 4)).filter(Boolean))].sort().reverse();
  const usedCats = state.categories.filter((c) => state.memories.some((m) => m.category === c.id));
  const head = el('div', { class: 'section__head', style: { marginTop: '18px' } },
    el('h1', { class: 'page-title', id: 'h-ingressos' }, 'Meus ingressos'),
    el('button', { class: 'btn-plus', type: 'button', 'aria-label': 'Criar ingresso', onclick: openCreate, html: icon('plus') }));
  const list = el('div', { class: 'ticket-list', role: 'list' });
  const searchInput = el('input', { type: 'search', placeholder: 'Buscar por título ou cidade', 'aria-label': 'Buscar ingressos', value: tState.q });
  searchInput.addEventListener('input', () => { tState.q = searchInput.value; tState.limit = 12; fill(); });
  const yearSel = el('select', { class: 'chip', 'aria-label': 'Filtrar por ano' }, el('option', { value: '' }, 'Ano'), years.map((y) => el('option', { value: y, selected: tState.year === y }, y)));
  yearSel.addEventListener('change', () => { tState.year = yearSel.value; tState.limit = 12; fill(); });
  const catSel = el('select', { class: 'chip', 'aria-label': 'Filtrar por categoria' }, el('option', { value: '' }, 'Categoria'), usedCats.map((c) => el('option', { value: c.id, selected: tState.cat === c.id }, c.name)));
  catSel.addEventListener('change', () => { tState.cat = catSel.value; tState.limit = 12; fill(); });
  const favBtn = el('button', { class: 'chip', type: 'button', 'aria-pressed': String(tState.fav), html: `${icon('star')}<span>Favoritos</span>` });
  favBtn.addEventListener('click', () => { tState.fav = !tState.fav; favBtn.setAttribute('aria-pressed', String(tState.fav)); tState.limit = 12; fill(); });
  const selBtn = el('button', { class: 'chip', type: 'button', 'aria-pressed': String(tState.selecting), html: `${icon('select')}<span>Selecionar</span>` });
  selBtn.addEventListener('click', () => { tState.selecting = !tState.selecting; tState.selected.clear(); renderTickets(sec); });
  const toolbar = state.memories.length ? el('div', { class: 'toolbar', role: 'search' }, el('label', { class: 'search' }, el('span', { html: icon('search') }), searchInput), favBtn, years.length > 1 ? yearSel : null, usedCats.length > 1 ? catSel : null, selBtn) : null;
  const count = el('p', { class: 'sr-only', 'aria-live': 'polite' });
  const sentinel = el('div', { 'aria-hidden': 'true', style: { height: '1px' } });

  function fill() {
    const items = filteredMemories();
    count.textContent = `${items.length} ingresso${items.length === 1 ? '' : 's'}`;
    list.replaceChildren(...items.slice(0, tState.limit).map((m) => el('div', { role: 'listitem' }, ticketCard(m, {
      onOpen: openMemory, onFav: toggleFavorite, selecting: tState.selecting, selected: tState.selected.has(m.id),
      onSelect: (mm) => { tState.selected.has(mm.id) ? tState.selected.delete(mm.id) : tState.selected.add(mm.id); fill(); updateSelBar(); },
    }))));
    if (!items.length) list.append(state.memories.length
      ? el('p', { class: 'empty' }, 'Nenhum ingresso encontrado com esses filtros.')
      : el('div', { class: 'empty' }, el('div', { html: chromeStarIcon(54) }), el('h2', {}, 'Toda coleção começa com uma lembrança.'), el('button', { class: 'btn btn--primary', type: 'button', onclick: openCreate, html: `${icon('plus')}<span>Criar ingresso</span>` })));
    sentinel.hidden = items.length <= tState.limit;
  }
  const selBar = el('div', { class: 'selection-bar', hidden: !tState.selecting, role: 'region', 'aria-label': 'Ações da seleção' });
  function updateSelBar() {
    const n = tState.selected.size;
    selBar.replaceChildren(
      el('span', {}, n ? `${n} selecionado${n > 1 ? 's' : ''}` : 'Toque nos ingressos'),
      el('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => { filteredMemories().forEach((m) => tState.selected.add(m.id)); fill(); updateSelBar(); } }, 'Todos'),
      el('button', { class: 'btn btn--sm btn--primary', type: 'button', disabled: !n, onclick: () => openPrintDialog([...tState.selected].map(memoryById).filter(Boolean)), html: `${icon('print')}<span>Imprimir</span>` }));
  }
  updateSelBar();
  sec.replaceChildren(head, hasDemo() ? demoBanner(true) : '', toolbar || '', count, list, sentinel, selBar);
  fill();
  const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting) && !sentinel.hidden) { tState.limit += 12; fill(); } }, { rootMargin: '600px' });
  io.observe(sentinel);
}

// ======================= Detalhe =======================
let suppressBack = false;
export function openDetail(m, { reveal = false } = {}) {
  suppressBack = true;
  while (hasOpenModal()) closeTopModal();
  suppressBack = false;
  let mem = m;
  const lay = layoutTicket(mem, { categoryName: categoryName(mem.category) });
  const ft = flipTicket(mem);
  const flipBtn = el('button', { class: 'btn btn--outline', type: 'button', 'aria-pressed': 'false', html: `${icon('flip')}<span>Virar</span>` });
  const doFlip = () => { const v = ft.flip(); flipBtn.setAttribute('aria-pressed', String(v)); announce(v ? 'Mostrando o verso.' : 'Mostrando a frente.'); };
  flipBtn.addEventListener('click', doFlip);
  ft.root.addEventListener('click', doFlip);
  ft.root.classList.toggle('holo-sheen', reveal);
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
  const content = el('div', { class: `detail${reveal ? ' reveal' : ''}` },
    ft.root,
    lay.warnings.length ? el('div', { class: 'notice', role: 'note' }, el('span', { html: icon('info') }), el('span', {}, lay.warnings.join(' '))) : null,
    el('div', { class: 'detail__primary' },
      el('button', { class: 'btn btn--primary', type: 'button', onclick: () => openPrintDialog([mem]), html: `${icon('print')}<span>Imprimir</span>` }),
      flipBtn),
    el('div', { class: 'detail__actions', role: 'group', 'aria-label': 'Ações do ingresso' },
      act('flip', 'Virar', doFlip),
      act('edit', 'Editar', () => { navigate(`#/editor/${mem.id}`); }),
      favAction,
      act('share', 'Compartilhar', () => openExportDialog(mem, { mode: 'share' })),
      act('download', 'Baixar', () => openExportDialog(mem, { mode: 'download' })),
      act('copy', 'Duplicar', async () => { try { const c = await duplicateMemory(mem.id); toast('Ingresso duplicado.'); setTimeout(() => navigate(`#/ingresso/${c.id}`, { replace: true }), 60); } catch (e) { toast(e.message, { type: 'error' }); } }),
      act('trash', 'Excluir', async () => {
        const r = await confirmDialog({ title: 'Excluir ingresso?', message: `“${mem.title}” será apagado deste dispositivo. Fotos usadas em outros ingressos ou álbuns serão mantidas.`, confirmLabel: 'Excluir', danger: true, checkbox: 'Manter as fotos deste ingresso no acervo' });
        if (!r.ok) return;
        try { await deleteMemory(mem.id, { keepPhotos: r.checked }); toast('Ingresso excluído.'); navigate(`#/${lastBaseView}`, { replace: true }); } catch (e) { toast(e.message, { type: 'error' }); }
      }, 'action--danger')),
    story);
  const modal = openModal({
    title: mem.title || 'Ingresso', content, size: 'lg',
    onClose: () => {
      if (suppressBack || parseHash().parts[0] !== 'ingresso') return;
      if (routeCount > 1) history.back(); else navigate(`#/${lastBaseView}`, { replace: true });
    },
  });
  if (reveal) {
    playSound('print'); if (!prefersReducedMotion()) toast('Ingresso salvo na sua coleção!', { type: 'ok' });
    if (!mem.demo && !state.settings.storageTipShown) {
      saveSettings({ storageTipShown: true });
      content.insertBefore(el('div', { class: 'notice notice--info first-save-tip', role: 'note' }, el('span', { html: icon('lock') }), el('div', { class: 'stack', style: { gap: '8px' } },
        el('span', {}, 'Seu ingresso foi salvo neste navegador, sem conta e sem nuvem. Se você trocar de celular ou limpar os dados do site, ele some — por isso, de vez em quando, guarde uma cópia.'),
        el('div', {}, el('button', { class: 'btn btn--sm btn--outline', type: 'button', onclick: openBackupDialog }, 'Como guardar uma cópia')))), content.children[1]);
    }
  }
  return modal;
}

// ======================= Privacidade =======================
function renderPrivacy(sec) {
  sec.replaceChildren(el('div', { class: 'prose', style: { marginTop: '18px' } },
    el('h1', { class: 'page-title', id: 'h-privacidade' }, 'Privacidade'),
    el('p', {}, 'O lume. funciona inteiramente no seu navegador. Não há conta, servidor, rastreadores nem envio automático de fotos.'),
    el('h3', {}, 'Onde ficam seus dados'),
    el('ul', {}, el('li', {}, 'Fotos, ingressos, álbuns e perfil ficam no IndexedDB deste navegador, neste aparelho.'),
      el('li', {}, 'Trocar de aparelho, usar navegação privada ou limpar os dados do site pode apagar suas memórias.'),
      el('li', {}, 'As imagens geradas para baixar ou compartilhar são redesenhadas e não levam metadados da câmera nem localização.'),
      el('li', {}, 'Coordenadas de GPS das fotos nunca são lidas nem exibidas.'),
      el('li', {}, 'Links de música abrem páginas externas, que têm as próprias políticas.')),
    el('h3', {}, 'Como exportar'),
    el('p', {}, 'Em Perfil → Backup, baixe um arquivo ZIP com fotos e ingressos. Guarde-o com cuidado: ele contém suas fotos originais, que podem ter o local gravado pela câmera.'),
    el('h3', {}, 'Como excluir'),
    el('p', {}, 'Em Perfil → Apagar todos os dados. Você também pode limpar os dados do site nas configurações do navegador.'),
    el('a', { class: 'btn btn--ghost', href: '#/perfil' }, 'Voltar ao perfil')));
}

// ======================= Service Worker =======================
let updateRequested = false;
function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('./sw.js', { scope: './' }).then((reg) => {
    const ask = (w) => toast('Nova versão do lume. disponível.', { timeout: 15000, action: { label: 'Atualizar', onClick: () => { updateRequested = true; w.postMessage('skipWaiting'); } } });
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
