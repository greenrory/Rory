// Combo scoring: linked maneuvers build a pending combo that banks after controlled riding.

import { SCORE } from './config.ts';
import { clamp, saturate } from './mathx.ts';

export interface TrickAward {
  /** Identity for repeat detection, e.g. "snap" or "air:2:0:1". */
  key: string;
  /** Kind for variety, e.g. "turn-top" or "air". */
  kind: string;
  name: string;
  base: number;
  speed: number;
  /** 1 for clean, SCORE.sketchy for sketchy landings. */
  quality: number;
}

export interface ScoredTrick {
  name: string;
  points: number;
  repeat: boolean;
}

export interface ComboState {
  banked: number;
  tricks: ScoredTrick[];
  kinds: Set<string>;
  sum: number;
  bankTimer: number;
  biggestCombo: number;
  bestTrick: ScoredTrick | null;
  repeats: Map<string, number>;
}

export const createCombo = (): ComboState => ({
  banked: 0,
  tricks: [],
  kinds: new Set(),
  sum: 0,
  bankTimer: 0,
  biggestCombo: 0,
  bestTrick: null,
  repeats: new Map(),
});

export function resetCombo(state: ComboState) {
  Object.assign(state, createCombo());
}

export function multiplier(state: ComboState) {
  if (state.tricks.length === 0) return 1;
  const value = 1 + SCORE.linkStep * (state.tricks.length - 1) + SCORE.varietyStep * (state.kinds.size - 1);
  return clamp(value, 1, SCORE.maxMultiplier);
}

export const pendingValue = (state: ComboState) => Math.round(state.sum * multiplier(state));

export function repeatFactor(state: ComboState, key: string) {
  const count = Math.floor(state.repeats.get(key) ?? 0);
  return SCORE.repeatFactors[Math.min(count, SCORE.repeatFactors.length - 1)];
}

export const speedBonus = (speed: number) =>
  1 + SCORE.maxSpeedBonus * saturate((speed - SCORE.speedBonusFrom) / SCORE.speedBonusRange);

/** Adds a maneuver to the pending combo and returns its points. */
export function award(state: ComboState, trick: TrickAward): ScoredTrick {
  const factor = repeatFactor(state, trick.key);
  const points = Math.max(1, Math.round(trick.base * factor * speedBonus(trick.speed) * trick.quality));
  state.repeats.set(trick.key, (state.repeats.get(trick.key) ?? 0) + 1);
  const scored = { name: trick.name, points, repeat: factor < 1 };
  state.tricks.push(scored);
  state.kinds.add(trick.kind);
  state.sum += points;
  state.bankTimer = 0;
  if (!state.bestTrick || points > state.bestTrick.points) state.bestTrick = scored;
  return scored;
}

/** Banks the pending combo. Returns the banked amount (0 if nothing was pending). */
export function bank(state: ComboState) {
  if (state.tricks.length === 0) return 0;
  const value = pendingValue(state);
  state.banked += value;
  state.biggestCombo = Math.max(state.biggestCombo, value);
  state.tricks = [];
  state.kinds = new Set();
  state.sum = 0;
  state.bankTimer = 0;
  return value;
}

/** Drops the pending combo (a wipeout). Returns the amount lost, 0 if nothing was pending. */
export function lose(state: ComboState) {
  if (state.tricks.length === 0) return 0;
  const value = pendingValue(state);
  state.tricks = [];
  state.kinds = new Set();
  state.sum = 0;
  state.bankTimer = 0;
  return value;
}

/**
 * Advances repeat decay and the bank timer. `controlled` is true while riding the face cleanly
 * (not airborne, not in whitewater). Returns the amount banked this step, if any.
 */
export function tickCombo(state: ComboState, dt: number, controlled: boolean) {
  for (const [key, count] of state.repeats) {
    const next = count - dt / SCORE.repeatDecay;
    if (next <= 0) state.repeats.delete(key);
    else state.repeats.set(key, next);
  }
  if (state.tricks.length === 0 || !controlled) return 0;
  state.bankTimer += dt;
  return state.bankTimer >= SCORE.bankDelay ? bank(state) : 0;
}

export const bankProgress = (state: ComboState) =>
  state.tricks.length === 0 ? 0 : saturate(state.bankTimer / SCORE.bankDelay);
