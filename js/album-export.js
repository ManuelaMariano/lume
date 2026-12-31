// lume. — “Baixar fotos do álbum”: todos os ingressos como imagens, num único ZIP.
// É diferente do backup: serve para ver e compartilhar, não para restaurar e editar.
import { el, toast, openModal, downloadBlob, formatBytes, todayISO, sleep } from './utils.js';
import { icon } from './icons.js';
import { state } from './store.js';
import { exportBlob, fileName, canShareFile, shareFile } from './export.js';
import { createZip } from './zip.js';

/** Gera o ZIP. Uma imagem que falhar não interrompe as outras; ela volta em `failed`. */
export async function buildAlbumImages(memories, { withBack = false, onProgress, cancelled = () => false } = {}) {
  const zip = createZip(), used = new Set(), failed = [];
  let done = 0;
  for (const m of memories) {
    if (cancelled()) return null;
    onProgress?.(done + failed.length + 1, memories.length);
    try {
      const blob = await exportBlob(m, 'jpeg', { withBack });
      const base = fileName(m, 'jpeg', withBack);
      let name = base;
      for (let n = 2; used.has(name); n++) name = base.replace(/\.jpg$/, `-${n}.jpg`);
      used.add(name);
      await zip.add(name, blob); done++;
    } catch { failed.push(m.title || 'Sem título'); }
    await sleep(0); // deixa a tela responder entre uma imagem e outra
  }
  return { blob: done ? zip.finish() : null, count: done, failed, filename: `lume-fotos-do-album-${todayISO()}.zip` };
}

export function openAlbumImagesDialog(memories = state.memories.filter((m) => !m.demo)) {
  if (!memories.length) { toast('Seu álbum ainda não tem memórias para baixar.'); return; }
  let stop = false, withBack = false;
  const n = memories.length;
  const status = el('p', { class: 'muted', 'aria-live': 'polite' });
  const bar = el('progress', { max: n, value: 0, hidden: true, 'aria-label': 'Progresso das imagens' });
  const actions = el('div', { class: 'stack' });
  const side = (value, label) => { const i = el('input', { type: 'radio', name: 'album-sides', value, checked: value === 'front' }); i.addEventListener('change', () => { withBack = value === 'both'; }); return el('label', { class: 'radio-card' }, i, el('span', {}, el('b', {}, label))); };
  const sides = el('fieldset', { class: 'field', style: { border: 0, padding: 0, margin: 0 } }, el('legend', { class: 'field__label' }, 'Lados'), el('div', { class: 'radio-cards' }, side('front', 'Somente frente'), side('both', 'Frente e verso')));
  const start = el('button', { class: 'btn btn--primary btn--block', type: 'button', html: `${icon('image')}<span>Preparar imagens</span>` });
  actions.append(start);
  openModal({ title: 'Baixar fotos do álbum', size: 'sm', onClose: () => { stop = true; }, content: el('div', { class: 'stack' },
    el('p', {}, `${n === 1 ? 'Seu ingresso vira uma imagem' : `Seus ${n} ingressos viram imagens`} em JPEG, dentro de um arquivo ZIP. É ótimo para ver e compartilhar.`),
    el('p', { class: 'field__hint' }, 'As imagens não servem para editar de novo. Para isso, use “Fazer backup do Lume”.'),
    sides, bar, status, actions) });
  start.addEventListener('click', async () => {
    start.disabled = true; sides.disabled = true; bar.hidden = false;
    let pack;
    try { pack = await buildAlbumImages(memories, { withBack, cancelled: () => stop, onProgress: (i) => { bar.value = i - 1; status.textContent = `Preparando ${i} de ${n}…`; } }); } catch (e) { pack = { blob: null, failed: [], error: e }; }
    if (!pack) return; // janela fechada
    bar.value = n;
    if (!pack.blob) { status.textContent = `Não foi possível gerar as imagens. ${pack.error?.message || ''}`.trim(); bar.hidden = true; start.disabled = false; sides.disabled = false; return; }
    status.textContent = `${pack.count} ${pack.count === 1 ? 'imagem pronta' : 'imagens prontas'} · ${formatBytes(pack.blob.size)}${pack.failed.length ? `. Ficaram de fora: ${pack.failed.join(', ')}.` : ''}`;
    const file = new File([pack.blob], pack.filename, { type: 'application/zip' }), shareable = canShareFile(file);
    const dl = el('button', { class: 'btn btn--primary btn--block', type: 'button', html: `${icon('download')}<span>Baixar o ZIP</span>`, onclick: () => { downloadBlob(file, file.name); toast('Download iniciado. Procure em Downloads.', { timeout: 6000 }); } });
    const sh = shareable ? el('button', { class: 'btn btn--outline btn--block', type: 'button', html: `${icon('share')}<span>Compartilhar</span>`, onclick: async () => { const r = await shareFile(file); if (r === 'failed') toast('Não foi possível compartilhar. Use “Baixar o ZIP”.', { type: 'error' }); } }) : null;
    actions.replaceChildren(...[dl, sh].filter(Boolean));
    dl.focus();
  });
}
