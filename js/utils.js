// lume. — utilitários compartilhados (DOM seguro, datas, arquivos, mensagens)

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/**
 * Cria elementos sem innerHTML para conteúdo do usuário.
 * el('button', { class: 'btn', onclick: fn, 'aria-label': 'x' }, 'Texto', outroEl)
 * Use a propriedade `html` apenas com marcação estática do próprio app (ícones).
 */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v; // somente SVG/markup interno confiável
    else if (k === 'text') node.textContent = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (v === true) node.setAttribute(k, '');
    else node.setAttribute(k, String(v));
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

export function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function seededRandom(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// ---------- Datas (sempre como texto AAAA-MM-DD, sem fuso) ----------
export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function isValidISODate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  if (y < 1800 || y > 2200 || m < 1 || m > 12) return false;
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return d >= 1 && d <= dim;
}
export function formatDateDots(iso) {
  if (!isValidISODate(iso)) return '';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}
export function formatDateLong(iso) {
  if (!isValidISODate(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} de ${MONTHS[m - 1]} de ${y}`;
}
export function todayISO() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}
/** Converte Date vinda do EXIF (horário local da câmera) em AAAA-MM-DD sem deslocar o fuso. */
export function dateToLocalISO(d) {
  if (!(d instanceof Date) || isNaN(d)) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ---------- URLs ----------
export function safeHttpUrl(value) {
  if (!value) return '';
  try {
    const u = new URL(String(value).trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    if (['localhost', '127.0.0.1', '0.0.0.0', '[::1]'].includes(u.hostname)) return '';
    return u.href;
  } catch { return ''; }
}
export function urlHost(value) {
  try { return new URL(value).hostname.replace(/^www\./, ''); } catch { return ''; }
}

// ---------- Arquivos ----------
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
export function slugify(s) {
  return (s || 'ingresso').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'ingresso';
}
export function canvasToBlob(canvas, type = 'image/png', quality) {
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Falha ao gerar imagem.'))), type, quality));
}
export function formatBytes(n) {
  if (!n && n !== 0) return '—';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0; while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(i ? 1 : 0).replace('.', ',')} ${u[i]}`;
}

export const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
}

// ---------- Mensagens ----------
export function toast(message, { type = 'info', action, timeout = 4200 } = {}) {
  const region = $('#toasts');
  const t = el('div', { class: `toast toast--${type}`, role: type === 'error' ? 'alert' : 'status' }, el('span', {}, message));
  if (action) t.append(el('button', { class: 'toast__action', type: 'button', onclick: () => { action.onClick(); t.remove(); } }, action.label));
  region.append(t);
  setTimeout(() => t.classList.add('is-leaving'), timeout);
  setTimeout(() => t.remove(), timeout + 400);
}

// ---------- Modais acessíveis ----------
const modalStack = [];
/**
 * Abre um diálogo com foco preso e restauração de foco ao fechar.
 * Retorna { root, body, close }.
 */
export function openModal({ title, className = '', content, onClose, labelledBy, size = 'md', closeLabel = 'Fechar' }) {
  const previous = document.activeElement;
  const prevKey = focusKey(previous);
  const titleId = labelledBy || `mt-${Math.random().toString(36).slice(2, 8)}`;
  const body = el('div', { class: 'modal__body' });
  const closeBtn = el('button', { class: 'icon-btn modal__close', type: 'button', 'aria-label': closeLabel, html: ICON_CLOSE });
  const dialog = el('div', { class: `modal__dialog modal--${size} ${className}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, tabindex: '-1' },
    el('header', { class: 'modal__header' }, el('h2', { id: titleId, class: 'modal__title' }, title || ''), closeBtn), body);
  const root = el('div', { class: 'modal' }, el('div', { class: 'modal__backdrop' }), dialog);
  if (content) body.append(content);
  $('#modal-root').append(root);
  document.body.classList.add('has-modal');
  let closed = false;
  const close = (result) => {
    if (closed) return; closed = true;
    root.classList.add('is-leaving');
    const i = modalStack.indexOf(entry); if (i >= 0) modalStack.splice(i, 1);
    setTimeout(() => { root.remove(); if (!modalStack.length) document.body.classList.remove('has-modal'); }, prefersReducedMotion() ? 0 : 180);
    onClose?.(result);
    // Restaura o foco no gatilho — ou no elemento equivalente, se a tela foi redesenhada.
    requestAnimationFrame(() => {
      if (previous && previous.focus && document.contains(previous)) previous.focus();
      else restoreFocus(prevKey);
    });
  };
  const entry = { root, close };
  modalStack.push(entry);
  closeBtn.addEventListener('click', () => close());
  root.querySelector('.modal__backdrop').addEventListener('click', () => close());
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    if (e.key === 'Tab') trapFocus(e, dialog);
  });
  (dialog.querySelector('[autofocus]') || dialog).focus({ preventScroll: true }); // já: um Esc rápido precisa alcançar a janela
  return { root, dialog, body, close };
}
/** Identifica um elemento focado de forma estável entre redesenhos (data-id do card + classe). */
export function focusKey(node) {
  if (!node || node === document.body) return null;
  const host = node.closest?.('[data-id]');
  const cls = [...(node.classList || [])][0];
  return host && cls ? { id: host.dataset.id, cls } : null;
}
export function restoreFocus(key) {
  if (!key) return false;
  const n = [...document.querySelectorAll(`[data-id="${CSS.escape(key.id)}"] .${CSS.escape(key.cls)}`)].find((x) => x.offsetParent !== null);
  if (n) { n.focus({ preventScroll: true }); return true; }
  return false;
}
export function closeTopModal() { const m = modalStack[modalStack.length - 1]; if (m) { m.close(); return true; } return false; }
export function hasOpenModal() { return modalStack.length > 0; }

function trapFocus(e, container) {
  const f = $$('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])', container).filter((x) => x.offsetParent !== null);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

/** Confirmação acessível. Retorna Promise<boolean> (ou objeto com checkbox). */
export function confirmDialog({ title, message, confirmLabel = 'Confirmar', danger = false, checkbox, requireText }) {
  return new Promise((resolve) => {
    let result = false;
    const cb = checkbox ? el('input', { type: 'checkbox', id: 'confirm-cb' }) : null;
    const input = requireText ? el('input', { type: 'text', class: 'field__input', id: 'confirm-text', autocomplete: 'off', 'aria-describedby': 'confirm-hint' }) : null;
    const ok = el('button', { class: `btn ${danger ? 'btn--danger' : 'btn--primary'}`, type: 'button', disabled: !!requireText }, confirmLabel);
    const cancel = el('button', { class: 'btn btn--ghost', type: 'button', autofocus: true }, 'Cancelar');
    const content = el('div', { class: 'confirm' },
      el('p', {}, message),
      cb ? el('label', { class: 'check' }, cb, el('span', {}, checkbox)) : null,
      input ? el('div', { class: 'field' }, el('label', { for: 'confirm-text', class: 'field__label' }, `Digite ${requireText} para confirmar`), input, el('p', { id: 'confirm-hint', class: 'field__hint' }, 'Esta ação não pode ser desfeita.')) : null,
      el('div', { class: 'confirm__actions' }, cancel, ok));
    if (input) input.addEventListener('input', () => { ok.disabled = input.value.trim().toUpperCase() !== requireText.toUpperCase(); });
    const m = openModal({ title, content, size: 'sm', onClose: () => resolve(checkbox ? { ok: result, checked: cb.checked } : result) });
    cancel.addEventListener('click', () => m.close());
    ok.addEventListener('click', () => { result = true; m.close(); });
  });
}

const ICON_CLOSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';

export function announce(msg) {
  const live = $('#sr-live'); if (!live) return;
  live.textContent = ''; setTimeout(() => { live.textContent = msg; }, 30);
}
