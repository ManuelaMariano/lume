// lume. — backup e restauração em ZIP (fflate, MIT).
// O ZIP contém arquivos reais (fotos originais + JSON). A restauração valida tudo antes de gravar
// e usa uma única transação: se algo falhar, a coleção atual permanece intacta.
import { unzipSync, strToU8, strFromU8 } from '../vendor/fflate.js';
import { createZip } from './zip.js';
import { el, toast, openModal, confirmDialog, downloadBlob, todayISO, isValidISODate, safeHttpUrl, formatBytes } from './utils.js';
import { icon } from './icons.js';
import { state, saveSettings } from './store.js';
import { tx, DB_VERSION, notify, kvGet, freeSpace } from './database.js';
import { decodeImage, ACCEPTED_TYPES } from './photos.js';
import { THEMES, FONTS, STICKERS, BORDERS, COLOR_PARTS, textureOf } from './tickets.js';
import { sanitizeDecor } from './decor.js';
import { isHex } from './color.js';
import { FILTERS } from './photos.js';

// 1: até a v0.2. 2: acrescenta cores próprias, textura, enfeites e semente (v0.3). A leitura do formato 1 continua valendo.
export const BACKUP_FORMAT = 2;
const MAX_ZIP = 2 * 1024 ** 3, MAX_FILE = 60 * 1024 ** 2, MAX_TOTAL = 3 * 1024 ** 3, MAX_ITEMS = 20000, MAX_NUMBER = 1000000;
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const TYPE_BY_EXT = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

/** Gera o ZIP do backup. Retorna { blob, filename, counts } ou null se não houver nada. */
export async function buildBackup() {
  const mems = state.memories.filter((m) => !m.demo);
  const photos = [...state.photos.values()].filter((p) => !p.demo);
  if (!mems.length && !photos.length) return null;
  const zip = createZip(), missing = [];
  const photoMeta = [];
  for (const p of photos) {
    let path = `photos/${p.id}.${EXT[p.type] || 'jpg'}`;
    // Original ilegível (podia ocorrer antes da v0.4): guarda a versão de tela em vez de perder a foto ou falhar tudo.
    try { await zip.add(path, new Uint8Array(await p.blob.arrayBuffer())); } catch {
      missing.push(p.name);
      if (!p.display) continue;
      path = `photos/${p.id}.jpg`;
      try { await zip.add(path, new Uint8Array(await p.display.arrayBuffer())); } catch { continue; }
    }
    const { blob, display, thumb, ...meta } = p;
    photoMeta.push({ ...meta, file: path });
  }
  const profile = { ...state.profile };
  if (profile.photo instanceof Blob) { await zip.add('profile/avatar.jpg', profile.photo); profile.photo = 'profile/avatar.jpg'; } else profile.photo = null;
  const json = (o) => strToU8(JSON.stringify(o, null, 2));
  await zip.add('data/memories.json', json(mems));
  await zip.add('data/photos.json', json(photoMeta));
  await zip.add('data/albums.json', json(state.albums.map((a) => ({ ...a, photoIds: a.photoIds.filter((id) => state.photos.get(id) && !state.photos.get(id).demo) }))));
  await zip.add('data/categories.json', json(state.categories));
  await zip.add('data/profile.json', json(profile));
  await zip.add('data/settings.json', json({ ...state.settings, memorySeq: await kvGet('memorySeq', 0) }));
  await zip.add('manifest.json', json({ app: 'lume', kind: 'backup', format: BACKUP_FORMAT, dbVersion: DB_VERSION, exportedAt: new Date().toISOString(), counts: { memories: mems.length, photos: photoMeta.length, albums: state.albums.length } }));
  await zip.add('LEIA-ME.txt', strToU8('Backup do lume.\nEste arquivo contém suas fotos originais e os dados dos seus ingressos.\nAs fotos podem conter o local e a data gravados pela câmera: não envie este arquivo a outras pessoas.\nPara restaurar: abra o lume., vá em Perfil → Restaurar backup e escolha este ZIP.\nGuarde-o em local seguro.\n'));
  return { blob: zip.finish(), filename: `lume-backup-${todayISO()}.zip`, counts: { memories: mems.length, photos: photoMeta.length }, missing };
}

async function markBackupDone() {
  await saveSettings({ lastBackupAt: new Date().toISOString(), backupSnoozeUntil: '' });
}

/** Precisa de backup? Regra: 3+ memórias reais e (nunca fez, ou mais de 30 dias, ou 5+ memórias novas/editadas desde o último). */
export function backupStatus() {
  const mems = state.memories.filter((m) => !m.demo);
  const last = state.settings.lastBackupAt || '';
  const changed = last ? mems.filter((m) => (m.updatedAt || m.createdAt || '') > last).length : mems.length;
  const days = last ? Math.floor((Date.now() - Date.parse(last)) / 86400000) : null;
  const snoozed = state.settings.backupSnoozeUntil && Date.parse(state.settings.backupSnoozeUntil) > Date.now();
  const due = mems.length >= 3 && changed > 0 && (!last || days >= 30 || changed >= 5);
  return { last, days, changed, total: mems.length, due, remind: due && !snoozed };
}
export async function snoozeBackup(days = 7) {
  await saveSettings({ backupSnoozeUntil: new Date(Date.now() + days * 86400000).toISOString() });
}

/**
 * Abre o diálogo de backup: gera o ZIP e oferece compartilhar (Drive, iCloud, WhatsApp, e-mail…)
 * pelo menu do sistema quando o navegador permite, ou baixar o arquivo.
 */
export async function openBackupDialog() {
  const status = el('p', { class: 'muted', 'aria-live': 'polite' }, 'Preparando o arquivo com suas fotos e ingressos…');
  const actions = el('div', { class: 'stack' });
  const modal = openModal({ title: 'Fazer backup do Lume', size: 'sm', content: el('div', { class: 'stack' },
    el('p', {}, 'Este arquivo guarda suas memórias por completo, para restaurar e continuar editando depois. Deixe-o fora deste aparelho, por exemplo no Google Drive ou no iCloud.'),
    el('div', { class: 'notice', role: 'note' }, el('span', { html: icon('info') }), el('span', {}, 'As fotos vão como foram tiradas e podem conter o local e a data gravados pela câmera. Envie o arquivo só para você. Para mostrar um ingresso a alguém, use “Compartilhar” no próprio ingresso.')),
    status, actions) });
  let pack;
  try { pack = await buildBackup(); } catch (e) { status.textContent = e.message || 'Não foi possível gerar o backup.'; status.className = 'field__error'; return; }
  if (!pack) { status.textContent = 'Ainda não há memórias para salvar no backup.'; return; }
  const file = new File([pack.blob], pack.filename, { type: 'application/zip' });
  let canShare = false;
  try { canShare = !!(navigator.canShare && navigator.share && navigator.canShare({ files: [file] })); } catch { canShare = false; }
  status.textContent = `${pack.counts.memories} ingresso(s) e ${pack.counts.photos} foto(s) · ${formatBytes(pack.blob.size)}`;
  if (pack.missing.length) actions.append(el('div', { class: 'notice', role: 'note' }, el('span', { html: icon('warn') }), el('span', {}, `Não foi possível ler o arquivo original de ${pack.missing.length} foto(s). Quando havia uma versão reduzida, ela entrou no backup.`)));
  const done = async (msg) => { await markBackupDone(); toast(msg, { timeout: 6000 }); modal.close(); };
  const shareBtn = canShare ? el('button', { class: 'btn btn--primary btn--block', type: 'button', html: `${icon('share')}<span>Salvar no Drive, iCloud ou outro app</span>` }) : null;
  const dlBtn = el('button', { class: `btn ${canShare ? 'btn--outline' : 'btn--primary'} btn--block`, type: 'button', html: `${icon('download')}<span>Baixar o arquivo</span>` });
  shareBtn?.addEventListener('click', async () => {
    try { await navigator.share({ files: [file] }); await done('Confira se o arquivo chegou ao destino que você escolheu.'); }
    catch (e) { if (e.name !== 'AbortError') toast('Não foi possível compartilhar. Use “Baixar o arquivo”.', { type: 'error' }); }
  });
  dlBtn.addEventListener('click', async () => { downloadBlob(pack.blob, pack.filename); await done('Download do backup iniciado. Depois, copie o arquivo para um lugar seguro, fora deste aparelho.'); });
  actions.append(...[shareBtn, dlBtn,
    !canShare ? el('p', { class: 'field__hint' }, 'Depois de baixar, envie o arquivo para o seu Google Drive, iCloud, e-mail ou um pendrive.') : null,
    el('p', { class: 'field__hint' }, 'Para recuperar: Perfil → Restaurar backup. Quer só as imagens dos ingressos? Use “Baixar fotos do álbum”.')].filter(Boolean));
}

// ---------------- Validação ----------------
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const isId = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v);

/** Cores, textura, enfeites e semente: só entra o que o app conhece; ausente continua ausente (ingresso com a aparência original). */
function sanitizeLook(m, st) {
  const out = { style: {}, extra: {} };
  const colors = Object.fromEntries(Object.keys(COLOR_PARTS).filter((k) => isHex(st.colors?.[k])).map((k) => [k, st.colors[k].toUpperCase()]));
  if (Object.keys(colors).length) out.style.colors = colors;
  const texture = textureOf({ style: st });
  if (texture) out.style.texture = texture;
  const decor = sanitizeDecor(m.decor);
  if (decor.length) out.extra.decor = decor;
  if (Number.isInteger(m.seed) && m.seed > 0 && m.seed <= 0xFFFFFFFF) out.extra.seed = m.seed;
  return out;
}

function sanitizeMemory(m) {
  if (!m || typeof m !== 'object' || !isId(m.id)) return null;
  if (!isValidISODate(m.date)) return null;
  const st = m.style && typeof m.style === 'object' ? m.style : {};
  const crops = {};
  if (m.crops && typeof m.crops === 'object') for (const [k, c] of Object.entries(m.crops)) {
    if (isId(k) && c && typeof c === 'object') crops[k] = { zoom: Math.min(5, Math.max(1, Number(c.zoom) || 1)), cx: Math.min(1, Math.max(0, Number(c.cx) || 0.5)), cy: Math.min(1, Math.max(0, Number(c.cy) || 0.5)), rot: [0, 90, 180, 270].includes(c.rot) ? c.rot : 0 };
  }
  const look = sanitizeLook(m, st);
  return {
    id: m.id, number: Number.isInteger(m.number) && m.number >= 0 && m.number <= MAX_NUMBER ? m.number : 0,
    title: str(m.title, 80) || 'Sem título', date: m.date, time: /^\d{2}:\d{2}$/.test(m.time) ? m.time : '',
    city: str(m.city, 60), location: str(m.location, 80), category: isId(m.category) ? m.category : '', description: str(m.description, 4000), quote: str(m.quote, 160),
    people: Array.isArray(m.people) ? m.people.filter((p) => typeof p === 'string').map((p) => p.slice(0, 60)).slice(0, 20) : [],
    coverPhotoId: isId(m.coverPhotoId) ? m.coverPhotoId : '', photoIds: Array.isArray(m.photoIds) ? m.photoIds.filter(isId).slice(0, 50) : [],
    musicUrl: safeHttpUrl(m.musicUrl), theme: Object.hasOwn(THEMES, m.theme) ? m.theme : 'purple-dream',
    style: { font: FONTS[st.font] ? st.font : 'poppins', filter: FILTERS[st.filter] ? st.filter : 'none', border: BORDERS[st.border] ? st.border : 'regular', barcode: st.barcode !== false, qr: st.qr !== false, chrome: st.chrome !== false, ...look.style },
    stickers: Array.isArray(m.stickers) ? m.stickers.filter((s) => STICKERS[s]) : ['star'], crops, ...look.extra,
    favorite: m.favorite === true, demo: false, createdAt: str(m.createdAt, 40), updatedAt: str(m.updatedAt, 40),
  };
}
function sanitizePhotoMeta(p) {
  if (!p || typeof p !== 'object' || !isId(p.id) || typeof p.file !== 'string') return null;
  const x = p.exif && typeof p.exif === 'object' ? p.exif : {};
  return {
    id: p.id, file: p.file, name: str(p.name, 120) || 'foto', takenAt: isValidISODate(p.takenAt) ? p.takenAt : '', takenTime: /^\d{2}:\d{2}$/.test(p.takenTime) ? p.takenTime : '',
    exif: { make: str(x.make, 40), model: str(x.model, 60), iso: Number(x.iso) || null, fNumber: Number(x.fNumber) || null, exposureTime: Number(x.exposureTime) || null, focalLength: Number(x.focalLength) || null },
    favorite: p.favorite === true, demo: false, createdAt: str(p.createdAt, 40),
  };
}
function parseJSON(files, name, fallback) {
  if (!files[name]) return fallback;
  try { return JSON.parse(strFromU8(files[name])); } catch { throw new Error(`O arquivo ${name} do backup está corrompido.`); }
}

/** Lê e valida o ZIP. Não grava nada. */
export async function readBackup(file) {
  if (!file) throw new Error('Nenhum arquivo escolhido.');
  if (!/\.zip$/i.test(file.name) && file.type && !/zip/.test(file.type)) throw new Error('Escolha um arquivo .zip gerado pelo lume.');
  if (file.size > MAX_ZIP) throw new Error('Arquivo grande demais (limite de 2 GB).');
  const buf = new Uint8Array(await file.arrayBuffer());
  let total = 0, count = 0, bad = '';
  let files;
  try {
    files = unzipSync(buf, {
      filter: (f) => {
        count++;
        const n = f.name;
        if (n.endsWith('/')) return false;
        if (n.includes('..') || n.startsWith('/') || n.includes('\\') || !/^(manifest\.json|LEIA-ME\.txt|data\/[a-z]+\.json|photos\/[A-Za-z0-9_-]{1,64}\.(jpg|jpeg|png|webp)|profile\/avatar\.jpg)$/.test(n)) return false;
        if (f.originalSize > MAX_FILE) { bad = `O arquivo ${n} é grande demais.`; return false; }
        total += f.originalSize;
        if (total > MAX_TOTAL || count > MAX_ITEMS) { bad = 'O backup excede os limites de tamanho.'; return false; }
        return true;
      },
    });
  } catch { throw new Error('Não foi possível ler o ZIP. Ele pode estar corrompido ou não ser um backup do lume.'); }
  if (bad) throw new Error(bad);
  const manifest = parseJSON(files, 'manifest.json', null);
  if (!manifest || manifest.app !== 'lume' || manifest.kind !== 'backup') throw new Error('Este ZIP não é um backup do lume.');
  if (!Number.isInteger(manifest.format) || manifest.format > BACKUP_FORMAT) throw new Error(`Backup no formato ${manifest.format}, mais novo que esta versão do app. Atualize o lume.`);

  const warnings = [];
  const photoMetas = (parseJSON(files, 'data/photos.json', []) || []).map(sanitizePhotoMeta).filter(Boolean);
  const photos = [];
  const seen = new Set();
  for (const meta of photoMetas) {
    if (seen.has(meta.id)) continue;
    const data = files[meta.file];
    const ext = (meta.file.split('.').pop() || '').toLowerCase();
    const type = TYPE_BY_EXT[ext];
    if (!data || !ACCEPTED_TYPES.includes(type)) { warnings.push(`Foto “${meta.name}” ausente ou inválida; ignorada.`); continue; }
    seen.add(meta.id);
    photos.push({ meta, blob: new Blob([data], { type }) });
  }
  const memories = (parseJSON(files, 'data/memories.json', []) || []).map(sanitizeMemory).filter(Boolean);
  const albums = (parseJSON(files, 'data/albums.json', []) || []).filter((a) => a && isId(a.id)).map((a) => ({ id: a.id, name: str(a.name, 40) || 'Álbum', photoIds: Array.isArray(a.photoIds) ? a.photoIds.filter(isId) : [], createdAt: str(a.createdAt, 40) }));
  const categories = (parseJSON(files, 'data/categories.json', []) || []).filter((c) => c && isId(c.id) && typeof c.name === 'string').map((c) => ({ id: c.id, name: c.name.slice(0, 30), builtIn: !!c.builtIn, order: Number(c.order) || 0 }));
  const profileRaw = parseJSON(files, 'data/profile.json', {}) || {};
  const profile = { nickname: str(profileRaw.nickname, 40), bio: str(profileRaw.bio, 240), color: /^#[0-9A-Fa-f]{6}$/.test(profileRaw.color) ? profileRaw.color : '#7209B7', photo: files['profile/avatar.jpg'] ? new Blob([files['profile/avatar.jpg']], { type: 'image/jpeg' }) : null };
  const settingsRaw = parseJSON(files, 'data/settings.json', {}) || {};
  const highest = memories.reduce((n, m) => Math.max(n, m.number), 0);
  // Contador só vale se fizer sentido; um valor absurdo quebraria a numeração dos próximos ingressos.
  const memorySeq = Number.isInteger(settingsRaw.memorySeq) && settingsRaw.memorySeq >= highest && settingsRaw.memorySeq <= MAX_NUMBER ? settingsRaw.memorySeq : highest;
  const when = Date.parse(manifest.exportedAt);
  manifest.exportedAt = when > 0 && when <= Date.now() + 86400000 ? new Date(when).toISOString() : '';
  const settings = { sound: !!settingsRaw.sound, animations: settingsRaw.animations !== false, flash: settingsRaw.flash !== false, onboarded: true, tutorialSeen: true };
  const dupMem = new Set(memories.map((m) => m.id)).size !== memories.length;
  if (dupMem) warnings.push('Havia ingressos repetidos no backup; mantivemos uma cópia de cada.');
  const uniqMem = [...new Map(memories.map((m) => [m.id, m])).values()];
  return { manifest, photos, memories: uniqMem, albums, categories, profile, settings, memorySeq, warnings };
}

async function buildPhotoRecord({ meta, blob }) {
  const img = await decodeImage(blob);
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const scaled = async (max, q) => { const k = Math.min(1, max / Math.max(w, h)); const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return new Promise((r) => c.toBlob(r, 'image/jpeg', q)); };
  const thumb = await (async () => { const s = Math.min(w, h); const c = document.createElement('canvas'); c.width = c.height = 480; c.getContext('2d').drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, 480, 480); return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82)); })();
  const display = await scaled(1600, 0.86);
  img.close?.();
  const { file, ...rest } = meta;
  return { ...rest, blob, display, thumb, type: blob.type, size: blob.size, width: w, height: h };
}

/** Grava o backup. mode: 'merge' | 'replace'. Tudo numa transação. */
export async function applyBackup(data, mode, onProgress) {
  const records = [];
  for (let i = 0; i < data.photos.length; i++) {
    onProgress?.(i + 1, data.photos.length);
    try { records.push(await buildPhotoRecord(data.photos[i])); } catch { data.warnings.push(`Foto “${data.photos[i].meta.name}” corrompida; ignorada.`); }
  }
  const photoIds = new Set(records.map((r) => r.id));
  const need = records.reduce((n, p) => n + p.blob.size + p.display.size + p.thumb.size, 0), free = await freeSpace();
  if (free !== null && free < need) throw new Error(`Este backup precisa de ${formatBytes(need)} e o navegador tem cerca de ${formatBytes(free)} livres.`);
  await tx(['memories', 'photos', 'albums', 'categories', 'kv'], 'readwrite', async (t) => {
    const S = (n) => t.objectStore(n);
    if (mode === 'replace') for (const n of ['memories', 'photos', 'albums', 'categories']) await reqP(S(n).clear());
    const existingPhotos = new Set(mode === 'replace' ? [] : await reqP(S('photos').getAllKeys()));
    const valid = (id) => photoIds.has(id) || existingPhotos.has(id);
    // Ao mesclar, o que já existe aqui é mantido: um backup não troca foto nem categoria com o mesmo ID.
    const existingCats = new Set(mode === 'replace' ? [] : await reqP(S('categories').getAllKeys()));
    for (const r of records) if (!existingPhotos.has(r.id)) await reqP(S('photos').put(r));
    for (const c of data.categories) if (!existingCats.has(c.id)) await reqP(S('categories').put(c));
    for (const m of data.memories) {
      const rec = { ...m, photoIds: m.photoIds.filter(valid) };
      if (!valid(rec.coverPhotoId)) rec.coverPhotoId = rec.photoIds[0] || '';
      if (mode === 'merge') {
        const cur = await reqP(S('memories').get(m.id));
        if (cur && (cur.updatedAt || '') >= (m.updatedAt || '')) continue;
      }
      await reqP(S('memories').put(rec));
    }
    for (const a of data.albums) {
      const cur = mode === 'merge' ? await reqP(S('albums').get(a.id)) : null;
      await reqP(S('albums').put({ ...a, photoIds: [...new Set([...(cur?.photoIds || []), ...a.photoIds])].filter(valid) }));
    }
    const seq = (await reqP(S('kv').get('memorySeq')))?.value || 0;
    await reqP(S('kv').put({ key: 'memorySeq', value: Math.max(seq, data.memorySeq || 0) }));
    if (mode === 'replace') {
      await reqP(S('kv').put({ key: 'profile', value: data.profile }));
      await reqP(S('kv').put({ key: 'settings', value: { ...data.settings, storageTipShown: true, lastBackupAt: data.manifest.exportedAt || '' } }));
    }
  });
  notify('all');
}

export function openRestoreDialog() {
  const input = el('input', { type: 'file', accept: '.zip,application/zip', id: 'restore-file', class: 'field__input' });
  const area = el('div', { class: 'stack', 'aria-live': 'polite' });
  const modal = openModal({ title: 'Restaurar backup', size: 'md', content: el('div', { class: 'stack' },
    el('p', {}, 'Escolha um arquivo ZIP gerado pelo lume. Nada é gravado antes da sua confirmação.'),
    el('div', { class: 'field' }, el('label', { class: 'field__label', for: 'restore-file' }, 'Arquivo de backup'), input), area) });
  input.addEventListener('change', async () => {
    const f = input.files[0]; if (!f) return;
    area.replaceChildren(el('p', { class: 'muted' }, 'Verificando o arquivo…'));
    let data;
    try { data = await readBackup(f); } catch (e) { area.replaceChildren(el('div', { class: 'notice notice--error', role: 'alert' }, el('span', { html: icon('warn') }), el('span', {}, e.message))); return; }
    const existingIds = new Set(state.memories.map((m) => m.id));
    const dups = data.memories.filter((m) => existingIds.has(m.id)).length;
    const mergeBtn = el('button', { class: 'btn btn--primary', type: 'button' }, 'Mesclar com a coleção atual');
    const replBtn = el('button', { class: 'btn btn--outline', type: 'button' }, 'Substituir tudo');
    const progress = el('p', { class: 'field__hint', 'aria-live': 'polite' });
    area.replaceChildren(
      el('div', { class: 'notice notice--info' }, el('span', { html: icon('info') }), el('div', {},
        el('b', {}, 'Resumo do backup'),
        el('ul', { style: { margin: '6px 0 0', paddingLeft: '18px' } },
          el('li', {}, `${data.memories.length} ingresso(s), ${data.photos.length} foto(s), ${data.albums.length} álbum(ns)`),
          el('li', {}, data.manifest.exportedAt ? `Criado em ${new Date(data.manifest.exportedAt).toLocaleString('pt-BR')}` : 'Data de criação não informada'),
          dups ? el('li', {}, `${dups} ingresso(s) já existem aqui. Ao mesclar, fica a versão editada mais recentemente.`) : null))),
      ...data.warnings.map((w) => el('div', { class: 'notice' }, el('span', { html: icon('warn') }), el('span', {}, w))),
      el('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } }, mergeBtn, replBtn), progress);
    const run = async (mode) => {
      if (mode === 'replace' && !(await confirmDialog({ title: 'Substituir a coleção?', message: 'Os ingressos, fotos, álbuns e perfil atuais serão trocados pelos do backup. Se algo falhar, nada será alterado.', confirmLabel: 'Substituir', danger: true }))) return;
      mergeBtn.disabled = replBtn.disabled = true;
      try {
        await applyBackup(data, mode, (i, n) => { progress.textContent = `Preparando fotos ${i} de ${n}…`; });
        modal.close(); toast(mode === 'replace' ? 'Backup restaurado.' : 'Backup mesclado à sua coleção.');
      } catch (e) {
        progress.textContent = '';
        area.append(el('div', { class: 'notice notice--error', role: 'alert' }, el('span', { html: icon('warn') }), el('span', {}, `A restauração falhou e nada foi alterado. ${e.message || ''}`)));
        mergeBtn.disabled = replBtn.disabled = false;
      }
    };
    mergeBtn.addEventListener('click', () => run('merge'));
    replBtn.addEventListener('click', () => run('replace'));
  });
}
