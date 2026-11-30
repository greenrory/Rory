import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BANK_IDS } from '../content/index.ts';
import { EMPTY_HISTORY, RECENT_WINDOW, drawPrompts, seededRng } from '../game/selection.ts';
import type { PromptHistory } from '../game/types.ts';

const RUN = 7;

function playRuns(bank: readonly string[], runs: number, seed = 1) {
  const rng = seededRng(seed);
  let history: PromptHistory = EMPTY_HISTORY;
  const draws: string[][] = [];
  for (let i = 0; i < runs; i += 1) {
    const result = drawPrompts(bank, history, RUN, rng);
    draws.push(result.ids);
    history = result.history;
  }
  return { draws, history };
}

describe('drawPrompts', () => {
  it('never repeats a prompt within a run', () => {
    const { draws } = playRuns(BANK_IDS, 60);
    for (const ids of draws) {
      assert.equal(ids.length, RUN);
      assert.equal(new Set(ids).size, RUN);
    }
  });

  it('deals every prompt once before any prompt repeats', () => {
    const runsPerCycle = Math.floor(BANK_IDS.length / RUN);
    const { draws } = playRuns(BANK_IDS, runsPerCycle);
    const seen = draws.flat();
    assert.equal(new Set(seen).size, seen.length);
  });

  it('keeps going after the bank is exhausted, with every prompt reappearing', () => {
    const bank = BANK_IDS.slice(0, 10);
    const { draws } = playRuns(bank, 30, 7);
    const counts = new Map<string, number>();
    for (const id of draws.flat()) counts.set(id, (counts.get(id) ?? 0) + 1);
    assert.equal(counts.size, bank.length);
    // 30 runs x 7 prompts over 10 prompts: each should be served about 21 times.
    for (const count of counts.values()) assert.ok(count >= 15 && count <= 27, `uneven count ${count}`);
  });

  it('puts prompts from the last two runs at the back of a fresh cycle', () => {
    const bank = BANK_IDS.slice(0, 21);
    const { history } = playRuns(bank, 3, 3); // exactly one full cycle
    assert.equal(history.deck.length, 0);
    const recent = new Set(history.recent.slice(-RECENT_WINDOW));
    const next = drawPrompts(bank, history, RUN, seededRng(9));
    for (const id of next.ids) assert.ok(!recent.has(id), `${id} was seen in the last two runs`);
  });

  it('works with a bank barely larger than one run', () => {
    const bank = BANK_IDS.slice(0, 8);
    const { draws } = playRuns(bank, 25, 11);
    for (const ids of draws) assert.equal(new Set(ids).size, RUN);
  });

  it('deals newly added prompts first', () => {
    const bank = BANK_IDS.slice(0, 20);
    const { history } = playRuns(bank, 1, 5);
    const grown = [...bank, 'brand-new-a', 'brand-new-b'];
    const next = drawPrompts(grown, history, RUN, seededRng(5));
    assert.ok(next.ids.includes('brand-new-a'));
    assert.ok(next.ids.includes('brand-new-b'));
  });

  it('forgets prompts that were removed from the bank', () => {
    const bank = BANK_IDS.slice(0, 14);
    const { history } = playRuns(bank, 1, 2);
    const smaller = bank.slice(2);
    const next = drawPrompts(smaller, history, RUN, seededRng(2));
    for (const id of next.ids) assert.ok(smaller.includes(id));
    for (const id of Object.keys(next.history.lastSeen)) assert.ok(smaller.includes(id));
  });

  it('refuses a bank smaller than a run', () => {
    assert.throws(() => drawPrompts(BANK_IDS.slice(0, 6), EMPTY_HISTORY, RUN));
  });
});
