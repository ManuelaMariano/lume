// lume. — Perfil local, estatísticas, preferências, instalação, backup e exclusão de dados.
import { el, toast, openModal, confirmDialog, formatBytes, formatDateDots } from './utils.js';
import { icon } from './icons.js';
import { chromeStarIcon } from './art.js';
import { state, saveSettings, saveProfile, realMemories, hasDemo } from './store.js';
import { clearAll, storageEstimate, removeDemo, requestPersistence, isPersisted } from './database.js';
import { importPhoto, PhotoError } from './photos.js';
import { openBackupDialog, openRestoreDialog, backupStatus } from './backup.js';
import { openAlbumImagesDialog } from './album-export.js';
import { loadDemo } from './demo.js';
import { ctx, updateAvatar, navigate } from './app.js';

const COLORS = { '#7209B7': 'Roxo', '#931DDB': 'Violeta', '#E0479E': 'Rosa', '#1E56D8': 'Azul', '#8A8AA0': 'Prata', '#330047': 'Noite' };

export function renderProfile(sec) {
  const p = state.profile;
  const mems = realMemories();
  const photos = [...state.photos.values()].filter((x) => !x.demo);
  const cities = new Set(mems.map((m) => (m.city || '').trim().toLowerCase()).filter(Boolean));
  const cats = new Set(mems.map((m) => m.category).filter(Boolean));
  const first = [...mems].sort((a, b) => (a.date || '').localeCompare(b.date || ''))[0];
  const avatar = el('div', { class: 'profile-card__avatar', style: { borderColor: p.color } });
  if (p.photo instanceof Blob) avatar.append(el('img', { src: URL.createObjectURL(p.photo), alt: '' })); else avatar.innerHTML = icon('user');
  const storage = el('span', { class: 'muted' }, 'calculando…');
  storageEstimate().then((e) => { storage.textContent = e ? `${formatBytes(e.usage)} usados${e.quota ? ` de ${formatBytes(e.quota)} disponíveis` : ''}` : 'não informado por este navegador'; });
  const safe = el('span');
  isPersisted().then((ok) => { safe.textContent = ok ? ' · O navegador aceitou não apagar suas memórias sozinho.' : ' · O navegador ainda pode apagar os dados se faltar espaço no aparelho.'; });
  const sw = (label, key, hint) => {
    const i = el('input', { type: 'checkbox', checked: !!state.settings[key] });
    i.addEventListener('change', () => saveSettings({ [key]: i.checked }));
    return el('label', { class: 'switch' }, el('span', {}, label, hint ? el('small', { class: 'muted', style: { display: 'block', fontWeight: 500 } }, hint) : null), i);
  };
  const item = (ic, label, fn, cls = '') => el('button', { class: cls, type: 'button', onclick: fn, html: `${icon(ic)}<span></span>` }, );
  const menu = (rows) => el('div', { class: 'menu-list' }, rows.map(([ic, label, fn, cls, hint]) => { const b = item(ic, label, fn, cls); b.querySelector('span').append(label, hint ? el('small', {}, hint) : ''); return b; }));

  sec.replaceChildren(
    el('h1', { class: 'page-title', id: 'h-perfil', style: { marginTop: '18px' } }, 'Perfil'),
    el('section', { class: 'section', style: { marginTop: '18px' } },
      el('div', { class: 'profile-card' }, avatar, el('div', { class: 'stack', style: { gap: '4px' } },
        el('h2', { style: { fontSize: '1.4rem' } }, p.nickname || 'Seu perfil'),
        el('p', { class: 'muted story-text' }, p.bio || 'Perfil opcional, guardado só neste aparelho.'),
        el('div', {}, el('button', { class: 'btn btn--sm btn--outline', type: 'button', onclick: editProfile, html: `${icon('edit')}<span>Editar perfil</span>` }))))),
    el('section', { class: 'section', 'aria-labelledby': 'h-stats' }, el('h2', { class: 'section__title', id: 'h-stats', style: { marginBottom: '12px' } }, 'Sua coleção'),
      el('div', { class: 'stats' }, [[mems.length, mems.length === 1 ? 'ingresso' : 'ingressos'], [photos.length, photos.length === 1 ? 'foto' : 'fotos'], [cities.size, cities.size === 1 ? 'cidade' : 'cidades'], [cats.size, cats.size === 1 ? 'categoria' : 'categorias'], [mems.filter((m) => m.favorite).length, 'favoritos']].map(([n, l]) => el('div', { class: 'stat' }, el('b', {}, String(n)), el('span', {}, l)))),
      first ? el('p', { class: 'muted', style: { marginTop: '10px' } }, 'Primeira memória: ', el('a', { href: `#/ingresso/${first.id}` }, first.title), ` · ${formatDateDots(first.date)}`) : null,
      hasDemo() ? el('p', { class: 'field__hint', style: { marginTop: '6px' } }, 'Os números não incluem a demonstração.') : null),
    el('section', { class: 'section', 'aria-labelledby': 'h-prefs' }, el('h2', { class: 'section__title', id: 'h-prefs', style: { marginBottom: '6px' } }, 'Preferências'),
      sw('Animações e efeitos', 'animations', 'Também respeitamos o “reduzir movimento” do sistema'), sw('Flash ao criar ingresso', 'flash'), sw('Sons de câmera e impressora', 'sound', 'Sons curtos gerados pelo próprio app'),
      el('p', { class: 'field__hint', style: { marginTop: '8px' } }, 'Espaço usado: ', storage, safe)),
    el('section', { class: 'section', 'aria-labelledby': 'h-data' }, el('h2', { class: 'section__title', id: 'h-data', style: { marginBottom: '12px' } }, 'Seus dados'),
      el('div', { class: 'notice notice--info', style: { marginBottom: '12px' } }, el('span', { html: icon('lock') }), el('span', {}, 'Suas memórias ficam guardadas neste dispositivo. Faça um backup de vez em quando para levá-las sempre com você. ♡ Elas podem sumir se você limpar os dados do site ou usar navegação privada.')),
      el('p', { class: 'field__hint', style: { margin: '0 0 10px' } }, lastBackupText()),
      menu([
        ['download', 'Fazer backup do Lume', openBackupDialog, '', 'Para restaurar e editar depois'],
        ['upload', 'Restaurar backup', openRestoreDialog, '', 'Traz de volta memórias de um arquivo de backup'],
        ['image', 'Baixar fotos do álbum', () => openAlbumImagesDialog(), '', 'Os ingressos como imagens, para ver e compartilhar'],
        ['lock', 'Privacidade', () => navigate('#/privacidade')],
        ['trash', 'Apagar todos os dados', wipe, 'danger'],
      ])),
    el('section', { class: 'section', 'aria-labelledby': 'h-app' }, el('h2', { class: 'section__title', id: 'h-app', style: { marginBottom: '12px' } }, 'Aplicativo'),
      menu([
        ['install', 'Instalar o lume.', install],
        ['help', 'Ver tutorial', () => showTutorial()],
        hasDemo() ? ['sparkles', 'Remover demonstração', async () => { await removeDemo(); toast('Demonstração removida.'); }] : ['sparkles', 'Ver demonstração', async () => { try { await loadDemo(); toast('Demonstração carregada.'); navigate('#/inicio'); } catch (e) { toast(e.message, { type: 'error' }); } }],
        ['info', 'Créditos e licenças', credits],
      ])),
    el('p', { class: 'field__hint', style: { textAlign: 'center', margin: '28px 0 8px' } }, 'lume. — Para guardar o que o tempo leva. · versão 0.4.0'));
}

function lastBackupText() {
  const b = backupStatus();
  if (!b.last) return b.total ? 'Você ainda não fez nenhum backup.' : 'Nenhum backup ainda.';
  const when = b.days === 0 ? 'hoje' : b.days === 1 ? 'ontem' : `há ${b.days} dias`;
  return `Último backup: ${when}${b.changed ? ` · ${b.changed} ingresso(s) novo(s) ou editado(s) desde então` : ' · tudo guardado'}.`;
}

function editProfile() {
  const p = state.profile;
  let photo = p.photo;
  const nick = el('input', { class: 'field__input', id: 'pf-nick', maxlength: 40, value: p.nickname || '' });
  const bio = el('textarea', { class: 'field__input', id: 'pf-bio', maxlength: 240, rows: 3 }); bio.value = p.bio || '';
  const file = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true });
  const prev = el('div', { class: 'profile-card__avatar' });
  const drawPrev = () => { prev.replaceChildren(); if (photo instanceof Blob) prev.append(el('img', { src: URL.createObjectURL(photo), alt: '' })); else prev.innerHTML = icon('user'); };
  drawPrev();
  file.addEventListener('change', async () => {
    const f = file.files[0]; file.value = ''; if (!f) return;
    try { const rec = await importPhoto(f); photo = rec.thumb; drawPrev(); } catch (e) { toast(e instanceof PhotoError ? e.message : 'Não foi possível usar essa imagem.', { type: 'error' }); }
  });
  const colors = el('div', { class: 'radio-cards' }, Object.entries(COLORS).map(([c, n]) => el('label', { class: 'radio-card' }, el('input', { type: 'radio', name: 'pf-color', value: c, checked: p.color === c }), el('span', {}, el('i', { class: 'swatch', style: { background: c, borderColor: c } }), n))));
  const save = el('button', { class: 'btn btn--primary', type: 'button' }, 'Salvar');
  const m = openModal({ title: 'Editar perfil', size: 'sm', content: el('div', { class: 'stack' },
    el('div', { style: { display: 'flex', gap: '14px', alignItems: 'center' } }, prev, el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
      el('button', { class: 'btn btn--sm btn--outline', type: 'button', onclick: () => file.click() }, 'Escolher foto'),
      el('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => { photo = null; drawPrev(); } }, 'Remover')), file),
    el('div', { class: 'field' }, el('label', { class: 'field__label', for: 'pf-nick' }, 'Apelido ', el('small', {}, '(opcional)')), nick),
    el('div', { class: 'field' }, el('label', { class: 'field__label', for: 'pf-bio' }, 'Biografia ', el('small', {}, '(opcional)')), bio),
    el('fieldset', { class: 'field', style: { border: 0, padding: 0, margin: 0 } }, el('legend', { class: 'field__label' }, 'Cor favorita'), colors),
    save) });
  save.addEventListener('click', async () => {
    const color = m.dialog.querySelector('input[name="pf-color"]:checked')?.value || '#7209B7';
    try { await saveProfile({ nickname: nick.value.trim(), bio: bio.value.trim(), color, photo: photo || null }); updateAvatar(); m.close(); toast('Perfil salvo.'); window.dispatchEvent(new CustomEvent('lume:data')); }
    catch (e) { toast(e.message, { type: 'error' }); }
  });
}

async function wipe() {
  const ok = await confirmDialog({ title: 'Apagar todos os dados?', message: 'Todas as fotos, ingressos, álbuns, categorias criadas e o perfil serão apagados deste navegador. Considere baixar um backup antes.', confirmLabel: 'Apagar tudo', danger: true, requireText: 'APAGAR' });
  if (!ok) return;
  try { await clearAll(); toast('Todos os dados foram apagados.'); navigate('#/inicio'); } catch (e) { toast(e.message, { type: 'error' }); }
}

async function install() {
  if (ctx.deferredInstall) {
    ctx.deferredInstall.prompt();
    const r = await ctx.deferredInstall.userChoice.catch(() => null);
    ctx.deferredInstall = null;
    if (r?.outcome === 'accepted') { toast('lume. instalado!'); requestPersistence(); }
    return;
  }
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  openModal({ title: 'Instalar o lume.', size: 'md', content: el('div', { class: 'prose' },
    standalone ? el('div', { class: 'notice notice--info' }, el('span', { html: icon('check') }), el('span', {}, 'Você já está usando o app instalado.')) : null,
    el('h3', {}, 'Android (Chrome, Edge, Samsung Internet)'), el('p', {}, 'Abra o menu ⋮ do navegador e toque em “Instalar app” ou “Adicionar à tela inicial”.'),
    el('h3', {}, 'iPhone e iPad (Safari)'), el('p', {}, 'Toque em Compartilhar e depois em “Adicionar à Tela de Início”. Abra o lume. pelo ícone criado.'),
    el('h3', {}, 'Computador (Chrome ou Edge)'), el('p', {}, 'Clique no ícone de instalação na barra de endereço ou, no menu, em “Instalar lume.”. Firefox e Safari no computador podem não oferecer instalação; o site continua funcionando no navegador.'),
    el('p', { class: 'field__hint' }, 'Depois do primeiro carregamento completo, o app funciona sem internet. Páginas externas de música ainda precisam de conexão.')) });
}

function credits() {
  openModal({ title: 'Créditos e licenças', size: 'md', content: el('div', { class: 'prose' },
    el('p', {}, 'Ilustrações, ícones, sons e imagens de demonstração foram criados por código para o próprio projeto, sem material de terceiros.'),
    el('ul', {},
      el('li', {}, 'Poppins — The Poppins Project Authors (Indian Type Foundry), SIL Open Font License 1.1'),
      el('li', {}, 'Doto — The Doto Project Authors, SIL Open Font License 1.1'),
      el('li', {}, 'jsPDF 4.2.1 — MIT'),
      el('li', {}, 'fflate 0.8.4 — MIT'),
      el('li', {}, 'exifr 7.1.3 — MIT'),
      el('li', {}, 'qrcode-generator 2.0.4 (Kazuhiko Arase) — MIT. “QR Code” é marca registrada da DENSO WAVE.')),
    el('p', { class: 'field__hint' }, 'Os textos completos das licenças estão na pasta vendor/licenses do código-fonte.')) });
}

// ---------------- Tutorial ----------------
const TUTORIAL = [
  ['camera', 'Escolha uma foto', 'Selecione fotos da galeria, use a câmera ou arraste arquivos. Ajuste o enquadramento da capa.'],
  ['edit', 'Conte a história', 'Título e data são obrigatórios. Cidade, pessoas, frase e link de música são opcionais.'],
  ['ticket', 'Personalize o ingresso', 'Mude tema, fonte, filtro e adesivos. Confira frente e verso antes de salvar.'],
  ['heart', 'Guarde e salve na galeria', 'Toque em “Guardar memória” para colocá-la no seu álbum e em “Salvar na galeria” para ter a imagem no celular. Também dá para imprimir.'],
  ['lock', 'Fica tudo com você', 'As memórias ficam guardadas neste dispositivo. Faça um backup pelo Perfil de vez em quando.'],
];
export function showTutorial() {
  let i = 0;
  const body = el('div', { class: 'tutorial' });
  const m = openModal({ title: 'Como funciona', content: body, size: 'sm', onClose: () => saveSettings({ tutorialSeen: true }) });
  const draw = () => {
    const [ic, t, d] = TUTORIAL[i];
    body.replaceChildren(
      el('div', { class: 'tutorial__art', html: i === 0 ? chromeStarIcon(60) : icon(ic) }),
      el('h3', { style: { fontSize: '1.3rem' } }, t), el('p', { class: 'muted' }, d),
      el('div', { class: 'tutorial__dots', 'aria-hidden': 'true' }, TUTORIAL.map((_, k) => el('i', { class: k === i ? 'on' : '' }))),
      el('p', { class: 'sr-only', 'aria-live': 'polite' }, `Passo ${i + 1} de ${TUTORIAL.length}`),
      el('div', { class: 'tutorial__actions' },
        el('button', { class: 'btn btn--ghost', type: 'button', onclick: () => m.close() }, 'Pular'),
        el('button', { class: 'btn btn--primary', type: 'button', onclick: () => { if (i < TUTORIAL.length - 1) { i++; draw(); } else m.close(); } }, i < TUTORIAL.length - 1 ? 'Próximo' : 'Começar')));
  };
  draw();
}
