// lume. — importação de fotos, metadados, miniaturas, recorte e filtros.
// Orientação EXIF: o navegador aplica a orientação ao decodificar (imageOrientation: 'from-image').
// Nunca giramos de novo com base no EXIF, para evitar rotação em duplicidade.
import { parse as exifParse } from '../vendor/exifr-lite.js';
import { uuid, canvasToBlob, isValidISODate, clamp } from './utils.js';

export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_FILE_BYTES = 40 * 1024 * 1024;
const DISPLAY_MAX = 1600;
const THUMB_SIZE = 480;

export class PhotoError extends Error {}

function guessType(file) {
  if (ACCEPTED_TYPES.includes(file.type)) return file.type;
  const n = (file.name || '').toLowerCase();
  if (/\.jpe?g$/.test(n)) return 'image/jpeg';
  if (/\.png$/.test(n)) return 'image/png';
  if (/\.webp$/.test(n)) return 'image/webp';
  return file.type || '';
}

export async function decodeImage(blob) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { /* cai no fallback */ }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new PhotoError('Não foi possível ler esta imagem. O arquivo pode estar corrompido.');
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

const dims = (src) => ({ w: src.naturalWidth || src.width, h: src.naturalHeight || src.height });

async function scaledJPEG(src, maxSide, quality = 0.86) {
  const { w, h } = dims(src);
  const k = Math.min(1, maxSide / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return canvasToBlob(c, 'image/jpeg', quality);
}
async function squareThumb(src) {
  const { w, h } = dims(src);
  const s = Math.min(w, h);
  const c = document.createElement('canvas');
  c.width = c.height = THUMB_SIZE;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, (w - s) / 2, (h - s) / 2, s, s, 0, 0, THUMB_SIZE, THUMB_SIZE);
  return canvasToBlob(c, 'image/jpeg', 0.82);
}

async function readExif(file) {
  try {
    // Build "lite" do exifr: sem `pick`. GPS desativado — coordenadas nunca são lidas.
    const x = await exifParse(file, { ifd0: true, exif: true, gps: false, interop: false, ifd1: false, xmp: false, icc: false, iptc: false, reviveValues: false });
    if (!x) return {};
    // DateTimeOriginal vem como "AAAA:MM:DD HH:MM:SS" (hora local da câmera). Lemos o texto para não deslocar o fuso.
    const raw = String(x.DateTimeOriginal || x.CreateDate || x.DateTime || '');
    const mt = raw.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})/);
    const takenAt = mt && isValidISODate(`${mt[1]}-${mt[2]}-${mt[3]}`) ? `${mt[1]}-${mt[2]}-${mt[3]}` : '';
    return {
      takenAt, takenTime: takenAt ? `${mt[4]}:${mt[5]}` : '',
      exif: {
        make: x.Make ? String(x.Make).slice(0, 40) : '', model: x.Model ? String(x.Model).slice(0, 60) : '',
        iso: Number(Array.isArray(x.ISO) ? x.ISO[0] : x.ISO) || null, fNumber: Number(x.FNumber) || null, exposureTime: Number(x.ExposureTime) || null, focalLength: Number(x.FocalLength) || null,
      },
    };
  } catch { return {}; }
}

/** Valida, lê metadados e gera versões reduzidas. Retorna o registro pronto para o IndexedDB. */
export async function importPhoto(file, { demo = false } = {}) {
  const type = guessType(file);
  if (!ACCEPTED_TYPES.includes(type)) throw new PhotoError(`“${file.name || 'arquivo'}” não é JPEG, PNG ou WebP.`);
  if (file.size > MAX_FILE_BYTES) throw new PhotoError(`“${file.name}” passa de 40 MB.`);
  if (file.size < 64) throw new PhotoError(`“${file.name}” está vazio ou corrompido.`);
  const blob = file.type === type ? file : new Blob([file], { type });
  const img = await decodeImage(blob);
  const { w, h } = dims(img);
  if (!w || !h) throw new PhotoError('Imagem sem dimensões válidas.');
  const [display, thumb, meta] = await Promise.all([scaledJPEG(img, DISPLAY_MAX), squareThumb(img), type === 'image/jpeg' || type === 'image/webp' ? readExif(blob) : {}]);
  img.close?.();
  return {
    id: uuid(), blob, display, thumb, type, name: (file.name || 'foto').slice(0, 120), size: file.size,
    width: w, height: h, takenAt: meta.takenAt || '', takenTime: meta.takenTime || '', exif: meta.exif || {},
    favorite: false, demo, createdAt: new Date().toISOString(),
  };
}

// ---------- Cache de decodificação ----------
const bitmapCache = new Map();
export async function getBitmap(photo, quality = 'display') {
  const key = `${photo.id}:${quality}`;
  if (bitmapCache.has(key)) { const v = bitmapCache.get(key); bitmapCache.delete(key); bitmapCache.set(key, v); return v; }
  const src = quality === 'original' ? photo.blob : (photo.display || photo.blob);
  const p = decodeImage(src);
  bitmapCache.set(key, p);
  while (bitmapCache.size > 14) bitmapCache.delete(bitmapCache.keys().next().value);
  try { return await p; } catch (e) { bitmapCache.delete(key); throw e; }
}
export function forgetPhoto(id) { for (const k of [...bitmapCache.keys()]) if (k.startsWith(id)) bitmapCache.delete(k); }

// ---------- Recorte ----------
export const DEFAULT_CROP = { zoom: 1, cx: 0.5, cy: 0.5, rot: 0 };

/** Retângulo visível no espaço da imagem já girada. Mesma função para tela, PNG e PDF. */
export function cropRect(iw, ih, aspect, crop = DEFAULT_CROP) {
  const rot = ((crop.rot || 0) % 360 + 360) % 360;
  const rw = rot % 180 ? ih : iw, rh = rot % 180 ? iw : ih;
  let vw, vh;
  if (rw / rh > aspect) { vh = rh; vw = rh * aspect; } else { vw = rw; vh = rw / aspect; }
  const z = clamp(crop.zoom || 1, 1, 5);
  vw /= z; vh /= z;
  const cx = clamp((crop.cx ?? 0.5) * rw, vw / 2, rw - vw / 2);
  const cy = clamp((crop.cy ?? 0.5) * rh, vh / 2, rh - vh / 2);
  return { sx: cx - vw / 2, sy: cy - vh / 2, sw: vw, sh: vh, rw, rh, rot };
}

// Matrizes de cor (equivalentes a feColorMatrix) — aplicadas por pixel, funcionam em todos os navegadores.
export const FILTERS = {
  none: { label: 'Original', m: null },
  pb: { label: 'P&B', m: [0.3, 0.59, 0.11, 0, 0, 0.3, 0.59, 0.11, 0, 0, 0.3, 0.59, 0.11, 0, 0] },
  sepia: { label: 'Sépia', m: [0.393, 0.769, 0.189, 0, 0, 0.349, 0.686, 0.168, 0, 0, 0.272, 0.534, 0.131, 0, 0] },
  vivid: { label: 'Vívido', m: [1.35, -0.25, -0.1, 0, -0.02, -0.12, 1.3, -0.18, 0, -0.02, -0.12, -0.25, 1.37, 0, -0.02] },
  faded: { label: 'Desbotado', m: [0.82, 0.1, 0.05, 0, 0.08, 0.06, 0.84, 0.06, 0, 0.07, 0.08, 0.08, 0.84, 0, 0.1] },
  lilac: { label: 'Lilás', m: [0.42, 0.42, 0.16, 0, 0.12, 0.25, 0.5, 0.12, 0, 0.02, 0.4, 0.45, 0.35, 0, 0.16] },
};

function applyMatrix(ctx, w, h, m) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    d[i] = m[0] * r + m[1] * g + m[2] * b + m[4] * 255;
    d[i + 1] = m[5] * r + m[6] * g + m[7] * b + m[9] * 255;
    d[i + 2] = m[10] * r + m[11] * g + m[12] * b + m[14] * 255;
  }
  ctx.putImageData(img, 0, 0);
}

/** Desenha a foto recortada/filtrada num canvas outW×outH. */
export function renderCroppedPhoto(src, crop, filter, outW, outH) {
  const { w, h } = dims(src);
  const r = cropRect(w, h, outW / outH, crop);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(outW)); c.height = Math.max(1, Math.round(outH));
  const ctx = c.getContext('2d', { willReadFrequently: !!FILTERS[filter]?.m });
  ctx.imageSmoothingQuality = 'high';
  const k = c.width / r.sw;
  ctx.save();
  ctx.scale(k, k);
  ctx.translate(-r.sx, -r.sy);
  // Gira o sistema de coordenadas para desenhar a imagem original no espaço "girado".
  if (r.rot === 90) { ctx.translate(r.rw, 0); ctx.rotate(Math.PI / 2); }
  else if (r.rot === 180) { ctx.translate(r.rw, r.rh); ctx.rotate(Math.PI); }
  else if (r.rot === 270) { ctx.translate(0, r.rh); ctx.rotate(-Math.PI / 2); }
  ctx.drawImage(src, 0, 0, w, h);
  ctx.restore();
  const m = FILTERS[filter]?.m;
  if (m) applyMatrix(ctx, c.width, c.height, m);
  return { canvas: c, rect: r };
}

/** ppp efetivo de um recorte impresso com largura física em mm. */
export function effectivePPI(photo, crop, aspect, printWidthMM) {
  const rot = ((crop?.rot || 0) % 360 + 360) % 360;
  const r = cropRect(photo.width, photo.height, aspect, { ...crop, rot });
  return r.sw / (printWidthMM / 25.4);
}

const urlCache = new Map();
/** URL de objeto do recorte para exibição em tela (cacheado). */
export async function croppedPhotoURL(photo, crop, filter, outW, outH) {
  const key = `${photo.id}|${JSON.stringify(crop || {})}|${filter}|${outW}x${outH}`;
  if (urlCache.has(key)) return urlCache.get(key);
  const p = (async () => {
    const bmp = await getBitmap(photo, 'display');
    const { canvas } = renderCroppedPhoto(bmp, crop || DEFAULT_CROP, filter, outW, outH);
    return URL.createObjectURL(await canvasToBlob(canvas, 'image/jpeg', 0.9));
  })();
  urlCache.set(key, p);
  if (urlCache.size > 80) { const [k, v] = urlCache.entries().next().value; urlCache.delete(k); v.then((u) => URL.revokeObjectURL(u)).catch(() => {}); }
  try { return await p; } catch (e) { urlCache.delete(key); throw e; }
}

const thumbUrls = new Map();
export function thumbURL(photo) {
  if (!photo) return '';
  if (!thumbUrls.has(photo.id)) thumbUrls.set(photo.id, URL.createObjectURL(photo.thumb || photo.display || photo.blob));
  return thumbUrls.get(photo.id);
}
export function displayURL(photo) {
  const k = `${photo.id}:d`;
  if (!thumbUrls.has(k)) thumbUrls.set(k, URL.createObjectURL(photo.display || photo.blob));
  return thumbUrls.get(k);
}
