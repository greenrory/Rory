import type { Category, PromptDef, PromptHistory } from './types.ts';

export type Rng = () => number;
type PlayablePrompt = Pick<PromptDef, 'id' | 'category' | 'answers'>;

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
 * Deal from the remaining deck, mixing topics and giving each dive an open-ended opener
 * when possible. A reshuffle keeps every card, even cards we must skip for this dive.
 */
export function drawPrompts(
  bank: readonly PlayablePrompt[],
  history: PromptHistory,
  count: number,
  rng: Rng = Math.random,
): { ids: string[]; history: PromptHistory } {
  const byId = new Map(bank.map((prompt) => [prompt.id, prompt]));
  const bankIds = [...byId.keys()];
  if (bankIds.length < count) {
    throw new Error(`Need ${count} prompts but the bank only has ${bankIds.length}.`);
  }
  const inDeck = new Set(history.deck.filter((id) => byId.has(id)));
  const added = new Set(bankIds.filter((id) => !inDeck.has(id) && history.lastSeen[id] === undefined));
  let deck = [...shuffle([...added], rng), ...inDeck];
  const recentHistory = history.recent.filter((id) => byId.has(id));
  const recent = new Set(recentHistory.slice(-RECENT_WINDOW));
  const freshnessRank = (id: string) => {
    if (recent.has(id)) return 3;
    if (added.has(id)) return 0;
    return history.lastSeen[id] === undefined ? 1 : 2;
  };

  const picked = new Set<string>();
  const topicsInDive = new Map<Category, number>();
  let lastTopic: Category | undefined;
  let cluesInDive = 0;
  while (picked.size < count) {
    if (deck.length === 0) deck = shuffle(bankIds, rng);
    const eligible = deck.filter((id) => !picked.has(id));
    const bestRank = Math.min(...eligible.map(freshnessRank));
    const candidates = eligible.filter((id) => freshnessRank(id) === bestRank).map((id) => byId.get(id)!);
    const topicsLeft = new Map<Category, number>();
    let cluesLeft = 0;
    for (const { category, answers } of candidates) {
      topicsLeft.set(category, (topicsLeft.get(category) ?? 0) + 1);
      if (answers.length === 1) cluesLeft += 1;
    }
    const clueShare = (cluesInDive + cluesLeft) / (picked.size + candidates.length);
    const preferClue = cluesInDive < Math.round((picked.size + 1) * clueShare);
    const stylePenalty = (prompt: PlayablePrompt) => picked.size === 0
      ? Number(prompt.answers.length < 5)
      : Number((prompt.answers.length === 1) !== preferClue);
    const divesLeft = Math.ceil(candidates.length / count);
    const topicPenalty = (category: Category) => {
      const used = topicsInDive.get(category) ?? 0;
      // Give larger topics another slot when needed so they don't pile up at the end of a cycle.
      const needsRoom = picked.size === count - 1 && used === 1 && (topicsLeft.get(category) ?? 0) > divesLeft;
      return used - Number(needsRoom);
    };

    // Stable sorting leaves the shuffled order as the final tie-breaker.
    const [next] = candidates.sort((a, b) =>
      topicPenalty(a.category) - topicPenalty(b.category) ||
      Number(a.category === lastTopic) - Number(b.category === lastTopic) ||
      stylePenalty(a) - stylePenalty(b) ||
      (picked.size === 0 ? 0 : (topicsLeft.get(b.category) ?? 0) - (topicsLeft.get(a.category) ?? 0)),
    );
    picked.add(next.id);
    deck.splice(deck.indexOf(next.id), 1);
    topicsInDive.set(next.category, (topicsInDive.get(next.category) ?? 0) + 1);
    lastTopic = next.category;
    if (next.answers.length === 1) cluesInDive += 1;
  }

  let serial = history.serial;
  const lastSeen: Record<string, number> = {};
  for (const [id, value] of Object.entries(history.lastSeen)) {
    if (byId.has(id)) lastSeen[id] = value;
  }
  for (const id of picked) {
    serial += 1;
    lastSeen[id] = serial;
  }

  return {
    ids: [...picked],
    history: {
      deck,
      lastSeen,
      serial,
      recent: [...recentHistory, ...picked].slice(-RECENT_LIMIT),
    },
  };
}
