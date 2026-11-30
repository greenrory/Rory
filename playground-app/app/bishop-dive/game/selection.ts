import type { PromptHistory } from './types.ts';

export type Rng = () => number;

/** Prompts drawn in roughly the last two runs go to the back of a fresh cycle. */
export const RECENT_WINDOW = 14;
const RECENT_LIMIT = 70;

export const EMPTY_HISTORY: PromptHistory = { deck: [], lastSeen: {}, serial: 0, recent: [] };

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Small seeded generator for tests and reproducible shuffles. */
export function seededRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Draws `count` distinct prompts. The bank is dealt from a shuffled deck so every prompt
 * appears once per cycle; prompts added to the bank later are dealt first, and when the
 * deck runs out it is reshuffled with recently seen prompts moved to the back.
 */
export function drawPrompts(
  bankIds: readonly string[],
  history: PromptHistory,
  count: number,
  rng: Rng = Math.random,
): { ids: string[]; history: PromptHistory } {
  const uniqueBank = [...new Set(bankIds)];
  if (uniqueBank.length < count) {
    throw new Error(`Need ${count} prompts but the bank only has ${uniqueBank.length}.`);
  }
  const bankSet = new Set(uniqueBank);
  const inDeck = new Set(history.deck.filter((id) => bankSet.has(id)));
  const neverSeen = uniqueBank.filter((id) => !inDeck.has(id) && history.lastSeen[id] === undefined);
  let deck = [...shuffle(neverSeen, rng), ...history.deck.filter((id) => bankSet.has(id))];

  const picked: string[] = [];
  while (picked.length < count) {
    if (deck.length === 0) {
      const recent = new Set([...history.recent.slice(-RECENT_WINDOW), ...picked]);
      const fresh = uniqueBank.filter((id) => !recent.has(id));
      const back = uniqueBank.filter((id) => recent.has(id) && !picked.includes(id));
      deck = [...shuffle(fresh, rng), ...shuffle(back, rng)];
    }
    const id = deck.shift();
    if (id !== undefined && !picked.includes(id)) picked.push(id);
  }

  let serial = history.serial;
  const lastSeen: Record<string, number> = {};
  for (const [id, value] of Object.entries(history.lastSeen)) {
    if (bankSet.has(id)) lastSeen[id] = value;
  }
  for (const id of picked) {
    serial += 1;
    lastSeen[id] = serial;
  }

  return {
    ids: picked,
    history: {
      deck,
      lastSeen,
      serial,
      recent: [...history.recent, ...picked].slice(-RECENT_LIMIT),
    },
  };
}
