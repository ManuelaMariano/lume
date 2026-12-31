// lume. — persistência local com IndexedDB (sem dependências).
// Coleções: memories, photos, albums, categories, kv (perfil, configurações, contadores).
import { uuid } from './utils.js';

export const DB_NAME = 'lume';
export const DB_VERSION = 1;

/** Migrações versionadas. Nunca edite uma migração já publicada; crie a próxima. */
const MIGRATIONS = {
  1(db) {
    const m = db.createObjectStore('memories', { keyPath: 'id' });
    m.createIndex('date', 'date');
    m.createIndex('createdAt', 'createdAt');
    const p = db.createObjectStore('photos', { keyPath: 'id' });
    p.createIndex('createdAt', 'createdAt');
    db.createObjectStore('albums', { keyPath: 'id' });
    db.createObjectStore('categories', { keyPath: 'id' });
    db.createObjectStore('kv', { keyPath: 'key' });
  },
};

export const DEFAULT_CATEGORIES = ['Shows', 'Festivais', 'Viagens', 'Amizades', 'Romance', 'Aniversários', 'Família', 'Festas', 'Cotidiano', 'Outros'];

let dbPromise = null;

/** `code`: 'quota' (sem espaço), 'blocked' (armazenamento indisponível), 'verify' (gravação não confirmada) ou 'other'. */
export class StorageError extends Error {
  constructor(message, cause, code = 'other') { super(message); this.name = 'StorageError'; this.cause = cause; this.code = code; }
}

function friendly(err) {
  if (!err) return new StorageError('Não foi possível acessar o armazenamento do navegador.');
  if (err instanceof StorageError) return err;
  if (err.name === 'QuotaExceededError') return new StorageError('O navegador está sem espaço para guardar esta memória. Libere espaço ou exclua fotos antigas e tente de novo.', err, 'quota');
  if (err.name === 'InvalidStateError' || err.name === 'SecurityError') return new StorageError('O armazenamento do navegador não está disponível (talvez em navegação privada).', err, 'blocked');
  if (err.name === 'DataCloneError') return new StorageError('Um arquivo não pôde ser gravado. Ele pode estar corrompido.', err);
  return new StorageError(`Falha ao gravar no navegador: ${err.message || err.name}`, err);
}

const OPEN_TIMEOUT = 8000;
export function openDB() {
  if (dbPromise) return dbPromise;
  const attempt = new Promise((resolve, reject) => {
    let factory;
    try { factory = window.indexedDB; } catch (e) { return reject(friendly(e)); }
    if (!factory) return reject(new StorageError('Este navegador não oferece IndexedDB.', null, 'blocked'));
    // Alguns navegadores podem nunca responder ao pedido de abertura; sem limite, a tela ficaria presa.
    let late = false;
    const timer = setTimeout(() => { late = true; reject(new StorageError('O armazenamento do navegador demorou demais para responder.', null, 'blocked')); }, OPEN_TIMEOUT);
    let req;
    try { req = factory.open(DB_NAME, DB_VERSION); } catch (e) { clearTimeout(timer); return reject(friendly(e)); }
    req.onupgradeneeded = (e) => {
      const db = req.result;
      for (let v = e.oldVersion + 1; v <= DB_VERSION; v++) MIGRATIONS[v]?.(db, req.transaction);
    };
    req.onsuccess = () => {
      clearTimeout(timer);
      const db = req.result;
      if (late) { db.close(); return; }
      const forget = () => { if (dbPromise === attempt) dbPromise = null; };
      db.onversionchange = () => { db.close(); forget(); };
      db.onclose = forget; // o sistema encerrou a conexão (comum ao voltar do segundo plano)
      resolve(db);
    };
    req.onerror = () => { clearTimeout(timer); reject(friendly(req.error)); };
    req.onblocked = () => { clearTimeout(timer); reject(new StorageError('Feche outras abas do lume. para concluir a atualização.', null, 'blocked')); };
  });
  dbPromise = attempt;
  attempt.catch(() => { if (dbPromise === attempt) dbPromise = null; });
  return attempt;
}

function reqP(req) { return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); }); }
function txDone(tx) {
  return new Promise((res, rej) => {
    tx.oncomplete = () => res();
    tx.onabort = () => rej(tx.error || new DOMException('Transação interrompida', 'UnknownError'));
    tx.onerror = () => {};
  });
}

/** Conexão perdida: o Safari usa UnknownError; os demais, InvalidStateError ou AbortError ao fechar. */
const connectionLost = (e) => ['InvalidStateError', 'UnknownError', 'TransactionInactiveError'].includes(e?.name) || /connection/i.test(e?.message || '');

/**
 * Executa `fn` numa transação. Se a conexão com o banco caiu, reabre e tenta mais uma vez:
 * a transação anterior foi desfeita por inteiro, então repetir não duplica nada.
 */
export async function tx(stores, mode, fn) {
  for (let attempt = 0; ; attempt++) {
    try { return await runTx(await openDB(), stores, mode, fn); } catch (e) {
      if (attempt === 0 && !(e instanceof StorageError) && connectionLost(e)) { await closeDB(); continue; }
      throw friendly(e);
    }
  }
}
async function closeDB() {
  const p = dbPromise; dbPromise = null;
  try { (await p)?.close(); } catch { /* já estava fechada */ }
}
async function runTx(db, stores, mode, fn) {
  const t = db.transaction(stores, mode);
  const done = txDone(t);
  done.catch(() => {});
  let result;
  try { result = await fn(t); } catch (e) {
    try { t.abort(); } catch { /* já encerrada */ }
    // O motivo real (ex.: falta de espaço) costuma estar na transação, não no pedido cancelado.
    throw await done.then(() => e, (cause) => (cause?.name === 'QuotaExceededError' ? cause : e));
  }
  await done;
  return result;
}

export const getAll = async (store) => {
  const list = await tx([store], 'readonly', (t) => reqP(t.objectStore(store).getAll()));
  return store === 'photos' ? list.map(unpackPhoto) : list;
};
export const get = (store, id) => tx([store], 'readonly', (t) => reqP(t.objectStore(store).get(id)));

// ---------- Fotos ----------
// Regra: guardar Blob. Quando o navegador recusa Blobs (já ocorreu em versões do Safari), guardamos os mesmos bytes
// como ArrayBuffer e devolvemos Blob na leitura. O restante do app só enxerga Blobs.
const PHOTO_PARTS = ['blob', 'display', 'thumb'];
async function packPhoto(p) {
  const out = { ...p };
  for (const k of PHOTO_PARTS) if (p[k] instanceof Blob) out[k] = { bytes: await p[k].arrayBuffer(), type: p[k].type };
  return out;
}
export function unpackPhoto(p) {
  if (!p) return p;
  const out = { ...p };
  for (const k of PHOTO_PARTS) if (p[k]?.bytes instanceof ArrayBuffer) out[k] = new Blob([p[k].bytes], { type: p[k].type });
  return out;
}
const sizeOf = (part) => part?.size ?? part?.bytes?.byteLength ?? 0;

/** Executa `write(fotos)`; se o navegador recusar os Blobs, repete com os bytes. Falta de espaço não é repetida. */
async function withPhotos(photos, write) {
  try { return await write(photos); } catch (e) {
    if (!photos.length || e.code === 'quota' || e.code === 'blocked') throw e;
    return write(await Promise.all(photos.map(packPhoto)));
  }
}
export async function savePhoto(photo) {
  await withPhotos([photo], ([p]) => tx(['photos'], 'readwrite', (t) => reqP(t.objectStore('photos').put(p))));
  notify('photos');
}
export const put = async (store, value) => { await tx([store], 'readwrite', (t) => reqP(t.objectStore(store).put(value))); notify(store); return value; };
export const remove = async (store, id) => { await tx([store], 'readwrite', (t) => reqP(t.objectStore(store).delete(id))); notify(store); };

export async function kvGet(key, fallback = null) {
  const r = await get('kv', key);
  return r ? r.value : fallback;
}
export async function kvSet(key, value) { await put('kv', { key, value }); }

export function notify(what = 'all') { window.dispatchEvent(new CustomEvent('lume:data', { detail: { what } })); }

// ---------- Memórias ----------
const now = () => new Date().toISOString();

export function newMemory() {
  return {
    id: uuid(), number: 0, title: '', date: '', time: '', city: '', location: '', category: '', description: '', quote: '',
    people: [], coverPhotoId: '', photoIds: [], musicUrl: '', theme: 'purple-dream',
    style: { font: 'poppins', filter: 'none', border: 'regular', barcode: true, qr: true, chrome: true },
    stickers: ['star'], decor: [], seed: crypto.getRandomValues(new Uint32Array(1))[0] || 1, crops: {}, favorite: false, demo: false, createdAt: '', updatedAt: '',
  };
}

/**
 * Grava memória e fotos novas numa única transação, atribui o número na criação e, depois de conferir, apaga o rascunho.
 * O ID vem do rascunho: repetir a gravação atualiza o mesmo ingresso, nunca cria outro.
 * Só retorna depois de reler o que ficou guardado.
 */
export async function saveMemory(memory, newPhotos = [], { draftId = '' } = {}) {
  const saved = await withPhotos(newPhotos, (photos) => tx(['memories', 'photos', 'kv'], 'readwrite', async (t) => {
    const ms = t.objectStore('memories'), kv = t.objectStore('kv');
    const existing = await reqP(ms.get(memory.id));
    const rec = { ...memory, updatedAt: now() };
    if (!existing) {
      rec.createdAt = rec.createdAt || now();
      if (!rec.demo) {
        const seq = (await reqP(kv.get('memorySeq')))?.value || 0;
        rec.number = seq + 1;
        await reqP(kv.put({ key: 'memorySeq', value: seq + 1 }));
      }
    } else {
      rec.number = existing.number; rec.createdAt = existing.createdAt;
    }
    const ps = t.objectStore('photos');
    for (const p of photos) await reqP(ps.put(p));
    await reqP(ms.put(rec));
    return rec;
  }));
  await verifyMemory(saved, newPhotos);
  if (draftId) await deleteDraft(draftId).catch(() => {}); // o ingresso já está salvo; um rascunho que sobrar pode ser descartado depois
  notify('memories');
  return saved;
}

/** Relê ingresso e fotos do banco e lê um trecho de cada foto. Só depois disso o app diz que guardou. */
async function verifyMemory(saved, photos) {
  const fail = (cause) => new StorageError('O navegador não confirmou a gravação desta memória.', cause, 'verify');
  let mem, recs;
  try {
    [mem, recs] = await tx(['memories', 'photos'], 'readonly', async (t) => {
      const out = [];
      const m = await reqP(t.objectStore('memories').get(saved.id));
      for (const p of photos) out.push(await reqP(t.objectStore('photos').get(p.id)));
      return [m, out];
    });
  } catch (e) { throw fail(e); }
  if (mem?.updatedAt !== saved.updatedAt) throw fail();
  for (let i = 0; i < photos.length; i++) {
    for (const k of PHOTO_PARTS) if (!recs[i] || sizeOf(recs[i][k]) !== photos[i][k].size) throw fail();
    const { blob } = unpackPhoto(recs[i]);
    try { if ((await blob.slice(-16).arrayBuffer()).byteLength !== Math.min(16, blob.size)) throw fail(); } catch (e) { throw fail(e); }
  }
}

// ---------- Rascunhos ----------
// Ficam em `kv` (chaves draft:<id> e draft-photo:<id>:<foto>), sem mudar a versão do banco: assim uma versão anterior
// do app continua abrindo a coleção. As fotos são gravadas uma vez; só o registro pequeno muda a cada edição.
const draftKey = (id) => `draft:${id}`;
const draftPhotoKey = (id, photoId = '') => `draft-photo:${id}:${photoId}`;
const prefix = (p) => IDBKeyRange.bound(p, `${p}\uffff`);

export const saveDraft = (rec) => tx(['kv'], 'readwrite', (t) => reqP(t.objectStore('kv').put({ key: draftKey(rec.id), value: rec })));
export const saveDraftPhoto = (draftId, photo) => withPhotos([photo], ([p]) => tx(['kv'], 'readwrite', (t) => reqP(t.objectStore('kv').put({ key: draftPhotoKey(draftId, photo.id), value: p }))));
export const deleteDraftPhoto = (draftId, photoId) => tx(['kv'], 'readwrite', (t) => reqP(t.objectStore('kv').delete(draftPhotoKey(draftId, photoId))));
export const listDrafts = async () => (await tx(['kv'], 'readonly', (t) => reqP(t.objectStore('kv').getAll(prefix('draft:'))))).map((r) => r.value).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
export async function loadDraft(id) {
  const [rec, photos] = await tx(['kv'], 'readonly', async (t) => {
    const kv = t.objectStore('kv');
    return [await reqP(kv.get(draftKey(id))), await reqP(kv.getAll(prefix(draftPhotoKey(id))))];
  });
  return rec ? { ...rec.value, photos: photos.map((r) => unpackPhoto(r.value)) } : null;
}
export const deleteDraft = (id) => tx(['kv'], 'readwrite', async (t) => {
  await reqP(t.objectStore('kv').delete(draftKey(id)));
  await reqP(t.objectStore('kv').delete(prefix(draftPhotoKey(id))));
});

/** IDs de fotos usadas por memórias (exceto a informada) ou por álbuns. */
function referencedPhotoIds(memories, albums, exceptMemoryId) {
  const ids = new Set();
  for (const m of memories) if (m.id !== exceptMemoryId) (m.photoIds || []).forEach((id) => ids.add(id));
  for (const a of albums) (a.photoIds || []).forEach((id) => ids.add(id));
  return ids;
}

/**
 * Exclui uma memória. Fotos usadas por outra memória ou álbum nunca são apagadas.
 * Com keepPhotos=true, as fotos permanecem no acervo.
 */
export async function deleteMemory(id, { keepPhotos = false } = {}) {
  const removed = await tx(['memories', 'photos', 'albums'], 'readwrite', async (t) => {
    const ms = t.objectStore('memories');
    const mem = await reqP(ms.get(id));
    if (!mem) return [];
    const all = await reqP(ms.getAll());
    const albums = await reqP(t.objectStore('albums').getAll());
    const keep = referencedPhotoIds(all, albums, id);
    const out = [];
    if (!keepPhotos) {
      for (const pid of mem.photoIds || []) if (!keep.has(pid)) { await reqP(t.objectStore('photos').delete(pid)); out.push(pid); }
    }
    await reqP(ms.delete(id));
    return out;
  });
  notify('memories');
  return removed;
}

export async function duplicateMemory(id) {
  const m = await get('memories', id);
  if (!m) throw new StorageError('Memória não encontrada.');
  const copy = { ...structuredClone(m), id: uuid(), number: 0, title: `${m.title} (cópia)`.slice(0, 80), favorite: false, createdAt: '', updatedAt: '' };
  return saveMemory(copy, []);
}

export async function deletePhoto(id) {
  await tx(['photos', 'memories', 'albums'], 'readwrite', async (t) => {
    const mems = await reqP(t.objectStore('memories').getAll());
    if (mems.some((m) => (m.photoIds || []).includes(id))) throw new StorageError('Esta foto está em um ingresso. Remova-a do ingresso antes de excluí-la.');
    const albums = await reqP(t.objectStore('albums').getAll());
    for (const a of albums) if (a.photoIds?.includes(id)) await reqP(t.objectStore('albums').put({ ...a, photoIds: a.photoIds.filter((x) => x !== id) }));
    await reqP(t.objectStore('photos').delete(id));
  });
  notify('photos');
}

export async function ensureCategories() {
  const cats = await getAll('categories');
  if (cats.length) return cats;
  const recs = DEFAULT_CATEGORIES.map((name, i) => ({ id: `cat-${i}`, name, builtIn: true, order: i }));
  await tx(['categories'], 'readwrite', async (t) => { for (const c of recs) await reqP(t.objectStore('categories').put(c)); });
  return recs;
}

export async function clearAll() {
  await tx(['memories', 'photos', 'albums', 'categories', 'kv'], 'readwrite', async (t) => {
    for (const s of ['memories', 'photos', 'albums', 'categories', 'kv']) await reqP(t.objectStore(s).clear());
  });
  notify('all');
}

export async function removeDemo() {
  await tx(['memories', 'photos'], 'readwrite', async (t) => {
    const ms = await reqP(t.objectStore('memories').getAll());
    for (const m of ms) if (m.demo) await reqP(t.objectStore('memories').delete(m.id));
    const ps = await reqP(t.objectStore('photos').getAll());
    for (const p of ps) if (p.demo) await reqP(t.objectStore('photos').delete(p.id));
  });
  notify('all');
}

export async function storageEstimate() {
  try { return navigator.storage?.estimate ? await navigator.storage.estimate() : null; } catch { return null; }
}
/** Pede ao navegador para não apagar os dados sozinho. Ele pode recusar; nesse caso retorna false. */
export async function requestPersistence() {
  try { return (await navigator.storage?.persisted?.()) || (navigator.storage?.persist ? await navigator.storage.persist() : false); } catch { return false; }
}
export async function isPersisted() { try { return !!(await navigator.storage?.persisted?.()); } catch { return false; } }

/** Espaço livre estimado em bytes, ou null quando o navegador não informa. */
export async function freeSpace() {
  const e = await storageEstimate();
  return e?.quota ? Math.max(0, e.quota - (e.usage || 0)) : null;
}
