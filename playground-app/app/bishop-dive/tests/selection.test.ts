import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BANK, getPrompt } from '../content/index.ts';
import { EMPTY_HISTORY, RECENT_WINDOW, drawPrompts, seededRng } from '../game/selection.ts';
import type { PromptDef, PromptHistory } from '../game/types.ts';

const RUN = 7;

function playRuns(bank: readonly PromptDef[], runs: number, seed = 1) {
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
    const { draws } = playRuns(BANK, 60);
    for (const ids of draws) {
      assert.equal(ids.length, RUN);
      assert.equal(new Set(ids).size, RUN);
    }
  });

  it('deals every prompt once before any prompt repeats', () => {
    const { draws } = playRuns(BANK, Math.ceil(BANK.length / RUN));
    assert.deepEqual(new Set(draws.flat().slice(0, BANK.length)), new Set(BANK.map(({ id }) => id)));
  });

  it('deals every prompt exactly once per cycle, even when a dive crosses a reshuffle', () => {
    const bank = BANK.slice(0, 10);
    const { draws } = playRuns(bank, 30, 7);
    const played = draws.flat();
    const expected = new Set(bank.map(({ id }) => id));
    for (let offset = 0; offset + bank.length <= played.length; offset += bank.length) {
      assert.deepEqual(new Set(played.slice(offset, offset + bank.length)), expected);
    }
  });

  it('mixes topics through two full rotations of the playable bank', () => {
    const { draws } = playRuns(BANK, Math.ceil(2 * BANK.length / RUN));
    for (const ids of draws) {
      const prompts = ids.map((id) => getPrompt(id)!);
      const topics = new Set(prompts.map(({ category }) => category));
      assert.ok(topics.size >= 5, `Too few topics in ${ids.join(', ')}`);
    }
  });

  it('prefers a broad answer pool for the opening round', () => {
    const broad = getPrompt('clubs-any')!;
    const narrow = getPrompt('campus-downtown-spaces')!;
    const bank = [broad, ...Array.from({ length: RUN }, (_, i) => ({ ...narrow, id: `narrow-${i}` }))];
    const { ids } = drawPrompts(bank, EMPTY_HISTORY, RUN, seededRng(7));
    assert.equal(ids[0], broad.id);
  });

  it('puts prompts from the last two runs at the back of a fresh cycle', () => {
    const bank = BANK.slice(0, 21);
    const { history } = playRuns(bank, 3, 3); // exactly one full cycle
    assert.equal(history.deck.length, 0);
    const recent = new Set(history.recent.slice(-RECENT_WINDOW));
    const next = drawPrompts(bank, history, RUN, seededRng(9));
    for (const id of next.ids) assert.ok(!recent.has(id), `${id} was seen in the last two runs`);
  });

  it('works with a bank barely larger than one run', () => {
    const bank = BANK.slice(0, 8);
    const { draws } = playRuns(bank, 25, 11);
    for (const ids of draws) assert.equal(new Set(ids).size, RUN);
  });

  it('deals newly added prompts first', () => {
    const bank = BANK.slice(0, 20);
    const { history } = playRuns(bank, 1, 5);
    const grown = [...bank, { ...bank[0], id: 'brand-new-a' }, { ...bank[1], id: 'brand-new-b' }];
    const next = drawPrompts(grown, history, RUN, seededRng(5));
    assert.ok(next.ids.includes('brand-new-a'));
    assert.ok(next.ids.includes('brand-new-b'));
  });

  it('forgets prompts that were removed from the bank', () => {
    const bank = BANK.slice(0, 14);
    const { history } = playRuns(bank, 1, 2);
    const smaller = bank.slice(2);
    const next = drawPrompts(smaller, history, RUN, seededRng(2));
    const remaining = new Set(smaller.map(({ id }) => id));
    for (const id of next.ids) assert.ok(remaining.has(id));
    for (const id of Object.keys(next.history.lastSeen)) assert.ok(remaining.has(id));
  });

  it('refuses a bank smaller than a run', () => {
    assert.throws(() => drawPrompts(BANK.slice(0, 6), EMPTY_HISTORY, RUN));
  });
});
