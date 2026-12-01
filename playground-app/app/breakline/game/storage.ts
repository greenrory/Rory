// Personal best and settings, saved under a key unique to BREAKLINE.

export const STORAGE_KEY = 'breakline:v1';

export type Quality = 'auto' | 'high' | 'low';

export interface SaveData {
  version: 1;
  best: number;
  bestCombo: number;
  bestTrick: { name: string; points: number } | null;
  sessions: number;
  muted: boolean;
  quality: Quality;
  controlsSeen: boolean;
}

export const DEFAULT_SAVE: SaveData = {
  version: 1,
  best: 0,
  bestCombo: 0,
  bestTrick: null,
  sessions: 0,
  muted: false,
  quality: 'auto',
  controlsSeen: false,
};

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const count = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

export function loadSave(store: KeyValueStore | null): SaveData {
  if (!store) return { ...DEFAULT_SAVE };
  let data: unknown;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    data = JSON.parse(raw);
  } catch {
    return { ...DEFAULT_SAVE };
  }
  if (!isRecord(data) || data.version !== 1) return { ...DEFAULT_SAVE };
  const trick = data.bestTrick;
  return {
    version: 1,
    best: count(data.best),
    bestCombo: count(data.bestCombo),
    bestTrick:
      isRecord(trick) && typeof trick.name === 'string' && trick.name.length < 60
        ? { name: trick.name, points: count(trick.points) }
        : null,
    sessions: count(data.sessions),
    muted: data.muted === true,
    quality: data.quality === 'high' || data.quality === 'low' ? data.quality : 'auto',
    controlsSeen: data.controlsSeen === true,
  };
}

export function writeSave(store: KeyValueStore | null, save: SaveData) {
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

/** Folds a finished session into the save. Returns the new save and whether it set a best. */
export function recordSession(
  save: SaveData,
  result: { score: number; biggestCombo: number; bestTrick: { name: string; points: number } | null },
) {
  const newBest = result.score > save.best;
  const trick =
    result.bestTrick && (!save.bestTrick || result.bestTrick.points > save.bestTrick.points) ? result.bestTrick : save.bestTrick;
  return {
    save: {
      ...save,
      best: Math.max(save.best, result.score),
      bestCombo: Math.max(save.bestCombo, result.biggestCombo),
      bestTrick: trick,
      sessions: save.sessions + 1,
    },
    newBest,
  };
}

export function browserStore(): KeyValueStore | null {
  try {
    if (typeof window === 'undefined') return null;
    const store = window.localStorage;
    const probe = '__breakline-probe__';
    store.setItem(probe, '1');
    store.removeItem(probe);
    return store;
  } catch {
    return null;
  }
}
