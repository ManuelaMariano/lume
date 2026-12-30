// lume. — componentes de interface reutilizados entre telas.
import { el } from './utils.js';
import { icon } from './icons.js';
import { renderTicketSVG } from './tickets.js';
import { state, categoryName } from './store.js';

/** Card do ingresso horizontal — o mesmo componente no Início e em Ingressos. */
export function ticketCard(m, { onOpen, onFav, selecting = false, selected = false, onSelect, headingLevel } = {}) {
  const svg = renderTicketSVG(m, 'front', state.photos, { favorite: m.favorite, categoryName: categoryName(m.category) });
  svg.setAttribute('aria-hidden', 'true');
  const card = el('article', { class: `ticket-card${selected ? ' is-selected' : ''}`, dataset: { id: m.id } });
  const wrap = el('div', { class: 'ticket' }, svg);
  const label = `${m.title || 'Sem título'}${m.city ? ', ' + m.city : ''}${m.date ? ', ' + m.date.split('-').reverse().join('.') : ''}`;
  if (selecting) {
    wrap.append(el('button', { class: 'ticket__open', type: 'button', 'aria-label': `Selecionar ${label}`, onclick: () => onSelect?.(m) }));
    wrap.append(el('button', { class: 'ticket__select', type: 'button', role: 'checkbox', 'aria-checked': String(selected), 'aria-label': `Selecionar ${label}`, html: selected ? icon('check') : '', onclick: () => onSelect?.(m) }));
  } else {
    wrap.append(el('button', { class: 'ticket__open', type: 'button', 'aria-label': `Abrir ingresso: ${label}`, onclick: () => onOpen?.(m) }));
    wrap.append(el('button', {
      // Sem a estrela decorativa, o favorito aparece no próprio botão (só na tela, nunca no arquivo ou no papel).
      class: `ticket__fav${m.favorite && !(m.stickers || []).includes('star') ? ' ticket__fav--mark' : ''}`, type: 'button', html: icon('starFill'), 'aria-pressed': String(!!m.favorite),
      'aria-label': m.favorite ? `Remover “${m.title}” dos favoritos` : `Favoritar “${m.title}”`,
      onclick: (e) => { e.stopPropagation(); onFav?.(m); },
    }));
  }
  card.append(wrap);
  if (headingLevel) card.prepend(el(`h${headingLevel}`, { class: 'sr-only' }, m.title));
  return card;
}

/** Ingresso com frente e verso e virada 3D. */
export function flipTicket(m, { favorite, photos = state.photos } = {}) {
  const cat = categoryName(m.category);
  const front = renderTicketSVG(m, 'front', photos, { favorite: favorite ?? m.favorite, categoryName: cat });
  const back = renderTicketSVG(m, 'back', photos, { categoryName: cat });
  const faceF = el('div', { class: 'flip__face flip__face--front ticket' }, front);
  const faceB = el('div', { class: 'flip__face flip__face--back ticket', 'aria-hidden': 'true' }, back);
  const root = el('div', { class: 'flip' }, el('div', { class: 'flip__inner' }, faceF, faceB));
  const setFlipped = (v) => {
    root.classList.toggle('is-flipped', v);
    faceF.setAttribute('aria-hidden', String(v));
    faceB.setAttribute('aria-hidden', String(!v));
  };
  return { root, flip: () => { const v = !root.classList.contains('is-flipped'); setFlipped(v); return v; }, setFlipped, isFlipped: () => root.classList.contains('is-flipped') };
}

export function iconSpan(name) { return el('span', { html: icon(name), class: 'i' }); }
