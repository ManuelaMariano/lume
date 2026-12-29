// lume. — estado em memória, sincronizado com o IndexedDB.
import { getAll, kvGet, kvSet, ensureCategories } from './database.js';

export const DEFAULT_SETTINGS = { sound: false, animations: true, flash: true, onboarded: false, tutorialSeen: false };
export const DEFAULT_PROFILE = { nickname: '', bio: '', color: '#7209B7', photo: null };

export const state = {
  memories: [], photos: new Map(), albums: [], categories: [], settings: { ...DEFAULT_SETTINGS }, profile: { ...DEFAULT_PROFILE },
  loaded: false,
};

export async function loadAll() {
  const [memories, photos, albums, categories, settings, profile] = await Promise.all([
    getAll('memories'), getAll('photos'), getAll('albums'), ensureCategories(), kvGet('settings', {}), kvGet('profile', {}),
  ]);
  state.memories = sortMemories(memories);
  state.photos = new Map(photos.map((p) => [p.id, p]));
  state.albums = albums.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  state.categories = categories.sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name));
  state.settings = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  state.profile = { ...DEFAULT_PROFILE, ...(profile || {}) };
  state.loaded = true;
  applySettings();
  return state;
}

/** Mais recente primeiro: data do momento, depois criação. */
export function sortMemories(list) {
  return [...list].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function saveSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  await kvSet('settings', state.settings);
  applySettings();
}
export async function saveProfile(patch) {
  state.profile = { ...state.profile, ...patch };
  await kvSet('profile', state.profile);
}

export function applySettings() {
  document.documentElement.dataset.motion = state.settings.animations ? 'on' : 'off';
}

export const categoryName = (idOrName) => state.categories.find((c) => c.id === idOrName)?.name || idOrName || '';
export const memoryById = (id) => state.memories.find((m) => m.id === id);
export const hasDemo = () => state.memories.some((m) => m.demo);
export const realMemories = () => state.memories.filter((m) => !m.demo);
