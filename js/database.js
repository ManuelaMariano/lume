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

export class StorageError extends Error {
  constructor(message, cause) { super(message); this.name = 'StorageError'; this.cause = cause; }
}

function friendly(err) {
  if (!err) return new StorageError('Não foi possível acessar o armazenamento do navegador.');
  if (err instanceof StorageError) return err;
  if (err.name === 'QuotaExceededError') return new StorageError('O navegador está sem espaço para guardar esta memória. Libere espaço ou exclua fotos antigas e tente de novo.', err);
  if (err.name === 'InvalidStateError' || err.name === 'SecurityError') return new StorageError('O armazenamento do navegador não está disponível (talvez em navegação privada).', err);
  if (err.name === 'DataCloneError') return new StorageError('Um arquivo não pôde ser gravado. Ele pode estar corrompido.', err);
  return new StorageError(`Falha ao gravar no navegador: ${err.message || err.name}`, err);
}

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new StorageError('Este navegador não oferece IndexedDB.'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      for (let v = e.oldVersion + 1; v <= DB_VERSION; v++) MIGRATIONS[v]?.(db, req.transaction);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => { dbPromise = null; reject(friendly(req.error)); };
    req.onblocked = () => reject(new StorageError('Feche outras abas do lume. para concluir a atualização.'));
  });
  return dbPromise;
}

function reqP(req) { return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); }); }
function txDone(tx) {
  return new Promise((res, rej) => {
    tx.oncomplete = () => res();
    tx.onabort = () => rej(friendly(tx.error || new Error('Transação cancelada')));
    tx.onerror = () => {};
  });
}

export async function tx(stores, mode, fn) {
  const db = await openDB();
  let t;
  try { t = db.transaction(stores, mode); } catch (e) { throw friendly(e); }
  const done = txDone(t);
  let result;
  try { result = await fn(t); } catch (e) { try { t.abort(); } catch {} await done.catch(() => {}); throw friendly(e); }
  await done;
  return result;
}

export const getAll = (store) => tx([store], 'readonly', (t) => reqP(t.objectStore(store).getAll()));
export const get = (store, id) => tx([store], 'readonly', (t) => reqP(t.objectStore(store).get(id)));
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

/** Grava memória e fotos novas numa única transação. Atribui número sequencial na criação. */
export async function saveMemory(memory, newPhotos = []) {
  const saved = await tx(['memories', 'photos', 'kv'], 'readwrite', async (t) => {
    const ms = t.objectStore('memories');
    const existing = await reqP(ms.get(memory.id));
    const rec = { ...memory, updatedAt: now() };
    if (!existing) {
      rec.createdAt = rec.createdAt || now();
      if (!rec.demo) {
        const kv = t.objectStore('kv');
        const seq = (await reqP(kv.get('memorySeq')))?.value || 0;
        rec.number = seq + 1;
        await reqP(kv.put({ key: 'memorySeq', value: seq + 1 }));
      }
    } else {
      rec.number = existing.number; rec.createdAt = existing.createdAt;
    }
    const ps = t.objectStore('photos');
    for (const p of newPhotos) await reqP(ps.put(p));
    await reqP(ms.put(rec));
    return rec;
  });
  notify('memories');
  return saved;
}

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
export async function requestPersistence() {
  try { return navigator.storage?.persist ? await navigator.storage.persist() : false; } catch { return false; }
}
