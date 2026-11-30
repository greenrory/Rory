import { ROUNDS_PER_RUN, totalScore } from './engine.ts';
import { EMPTY_HISTORY } from './selection.ts';
import type { PromptHistory, RoundResult, Run, RunPhase } from './types.ts';

export const STORAGE_KEY = 'bishop-dive:v1';

export type MotionSetting = 'system' | 'reduce' | 'full';

export interface SaveData {
  version: 1;
  personalBest: number;
  completedRuns: number;
  sound: boolean;
  motion: MotionSetting;
  history: PromptHistory;
  activeRun: Run | null;
}

export const DEFAULT_SAVE: SaveData = {
  version: 1,
  personalBest: 0,
  completedRuns: 0,
  sound: true,
  motion: 'system',
  history: EMPTY_HISTORY,
  activeRun: null,
};

/** The subset of the Web Storage API the game needs, so tests can pass a fake. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

const PHASES: readonly RunPhase[] = ['preview', 'answering', 'reveal', 'complete'];
const OUTCOMES = ['match', 'ambiguous', 'miss', 'invalid', 'empty', 'timeout'];

function readHistory(value: unknown): PromptHistory {
  if (!isRecord(value)) return EMPTY_HISTORY;
  const lastSeen: Record<string, number> = {};
  if (isRecord(value.lastSeen)) {
    for (const [id, seen] of Object.entries(value.lastSeen)) if (isFiniteNumber(seen)) lastSeen[id] = seen;
  }
  return {
    deck: isStringArray(value.deck) ? value.deck : [],
    lastSeen,
    serial: isFiniteNumber(value.serial) ? value.serial : 0,
    recent: isStringArray(value.recent) ? value.recent : [],
  };
}

function readResult(value: unknown): RoundResult | null {
  if (!isRecord(value)) return null;
  if (typeof value.promptId !== 'string' || typeof value.input !== 'string') return null;
  if (typeof value.outcome !== 'string' || !OUTCOMES.includes(value.outcome)) return null;
  if (!isFiniteNumber(value.points) || !isFiniteNumber(value.resolvedAt)) return null;
  return value as unknown as RoundResult;
}

/** Returns a run only if it is internally consistent and every prompt still exists. */
export function readRun(value: unknown, promptExists: (id: string) => boolean): Run | null {
  if (!isRecord(value) || value.version !== 1) return null;
  const { promptIds, index, phase, results } = value;
  if (typeof value.id !== 'string' || !isStringArray(promptIds) || promptIds.length !== ROUNDS_PER_RUN) return null;
  if (new Set(promptIds).size !== ROUNDS_PER_RUN || !promptIds.every(promptExists)) return null;
  if (!isFiniteNumber(index) || index < 0 || index >= ROUNDS_PER_RUN || !Number.isInteger(index)) return null;
  if (typeof phase !== 'string' || !PHASES.includes(phase as RunPhase)) return null;
  if (!isFiniteNumber(value.answerStartsAt) || !isFiniteNumber(value.deadline) || !isFiniteNumber(value.startedAt)) {
    return null;
  }
  if (!Array.isArray(results)) return null;
  const parsed = results.map(readResult);
  if (parsed.some((result) => result === null)) return null;
  const resolvedRounds = phase === 'reveal' || phase === 'complete' ? index + 1 : index;
  if (parsed.length !== resolvedRounds) return null;
  if (!parsed.every((result, round) => result?.promptId === promptIds[round])) return null;
  if (phase === 'complete' && index !== ROUNDS_PER_RUN - 1) return null;
  return {
    version: 1,
    id: value.id,
    promptIds,
    index,
    phase: phase as RunPhase,
    answerStartsAt: value.answerStartsAt,
    deadline: value.deadline,
    results: parsed as RoundResult[],
    startedAt: value.startedAt,
    completedAt: isFiniteNumber(value.completedAt) ? value.completedAt : null,
    recorded: value.recorded === true,
    ...(isFiniteNumber(value.bestBefore) ? { bestBefore: value.bestBefore } : {}),
  };
}

export function loadSave(store: KeyValueStore | null, promptExists: (id: string) => boolean): SaveData {
  if (!store) return DEFAULT_SAVE;
  let raw: string | null = null;
  try {
    raw = store.getItem(STORAGE_KEY);
  } catch {
    return DEFAULT_SAVE;
  }
  if (!raw) return DEFAULT_SAVE;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return DEFAULT_SAVE;
  }
  if (!isRecord(data) || data.version !== 1) return DEFAULT_SAVE;
  const motion = data.motion === 'reduce' || data.motion === 'full' ? data.motion : 'system';
  return {
    version: 1,
    personalBest: isFiniteNumber(data.personalBest) ? Math.max(0, Math.floor(data.personalBest)) : 0,
    completedRuns: isFiniteNumber(data.completedRuns) ? Math.max(0, Math.floor(data.completedRuns)) : 0,
    sound: typeof data.sound === 'boolean' ? data.sound : true,
    motion,
    history: readHistory(data.history),
    activeRun: readRun(data.activeRun, promptExists),
  };
}

export function writeSave(store: KeyValueStore | null, save: SaveData): boolean {
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

/** Adds a completed run to the totals once. Returns the same object if nothing changed. */
export function recordCompletedRun(save: SaveData): SaveData {
  const run = save.activeRun;
  if (!run || run.phase !== 'complete' || run.recorded) return save;
  return {
    ...save,
    personalBest: Math.max(save.personalBest, totalScore(run)),
    completedRuns: save.completedRuns + 1,
    activeRun: { ...run, recorded: true, bestBefore: save.personalBest },
  };
}

/** Safely returns window.localStorage, or null when it is unavailable or blocked. */
export function browserStore(): KeyValueStore | null {
  try {
    if (typeof window === 'undefined') return null;
    const store = window.localStorage;
    const probe = '__bishop-dive-probe__';
    store.setItem(probe, '1');
    store.removeItem(probe);
    return store;
  } catch {
    return null;
  }
}
