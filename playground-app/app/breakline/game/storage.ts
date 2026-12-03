// Personal bests and settings, saved under a key unique to BREAKLINE.

import { DEFAULT_BOARD, isBoardId, type BoardId } from './boards.ts';
import { DEFAULT_SPOT, isSpotId, SPOTS, type SpotId } from './spots.ts';

export const STORAGE_KEY = 'breakline:v1';

export type Quality = 'auto' | 'high' | 'low';

export interface SaveData {
  version: 1;
  /** Best score at any spot. */
  best: number;
  /** Best score per spot. */
  bests: Partial<Record<SpotId, number>>;
  spot: SpotId;
  board: BoardId;
  obstacles: boolean;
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
  bests: {},
  spot: DEFAULT_SPOT,
  board: DEFAULT_BOARD,
  obstacles: true,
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
  const best = count(data.best);
  const bests: Partial<Record<SpotId, number>> = {};
  if (isRecord(data.bests)) {
    for (const spot of SPOTS) {
      const value = count(data.bests[spot.id]);
      if (value > 0) bests[spot.id] = value;
    }
  } else if (best > 0) {
    // Saves from before there were spots: every score so far was set at AquaEdge Island.
    bests[DEFAULT_SPOT] = best;
  }
  return {
    version: 1,
    best: Math.max(best, ...SPOTS.map((spot) => bests[spot.id] ?? 0)),
    bests,
    spot: isSpotId(data.spot) ? data.spot : DEFAULT_SPOT,
    board: isBoardId(data.board) ? data.board : DEFAULT_BOARD,
    obstacles: data.obstacles !== false,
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

export const spotBest = (save: SaveData, spot: SpotId) => save.bests[spot] ?? 0;

/** Folds a finished session at a spot into the save. Returns the new save and whether it set that spot's best. */
export function recordSession(
  save: SaveData,
  result: { score: number; biggestCombo: number; bestTrick: { name: string; points: number } | null },
  spot: SpotId = DEFAULT_SPOT,
) {
  const previous = spotBest(save, spot);
  const newBest = result.score > previous;
  const trick =
    result.bestTrick && (!save.bestTrick || result.bestTrick.points > save.bestTrick.points) ? result.bestTrick : save.bestTrick;
  return {
    save: {
      ...save,
      best: Math.max(save.best, result.score),
      bests: { ...save.bests, [spot]: Math.max(previous, result.score) },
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
