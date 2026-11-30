import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BANK_IDS, getPrompt } from '../content/index.ts';
import {
  ANSWER_MS,
  MAX_SCORE,
  PREVIEW_MS,
  ROUNDS_PER_RUN,
  advance,
  createRun,
  depthForScore,
  submit,
  sync,
  timeLeft,
  totalScore,
} from '../game/engine.ts';
import { recordCompletedRun, DEFAULT_SAVE, loadSave, writeSave, type KeyValueStore } from '../game/storage.ts';
import type { Run } from '../game/types.ts';

const T0 = 1_800_000_000_000;
const IDS = ['clubs-any', 'faith-relics', 'academics-ap', 'titles-any', 'history-streets', 'staff-directory', 'mission-values'];

function answering(run: Run): Run {
  return sync(run, run.answerStartsAt);
}

describe('run flow', () => {
  it('shows a preview before the clock starts', () => {
    const run = createRun(IDS, T0, 'r1');
    assert.equal(run.phase, 'preview');
    assert.equal(run.answerStartsAt, T0 + PREVIEW_MS);
    assert.equal(run.deadline, T0 + PREVIEW_MS + ANSWER_MS);
    assert.equal(timeLeft(run, T0 + 1000), ANSWER_MS);
    assert.equal(sync(run, T0 + PREVIEW_MS - 1).phase, 'preview');
    assert.equal(sync(run, T0 + PREVIEW_MS).phase, 'answering');
  });

  it('ignores answers typed during the preview', () => {
    const run = createRun(IDS, T0, 'r1');
    const outcome = submit(run, 'Key Club', T0 + 500, getPrompt);
    assert.equal(outcome.accepted, false);
    assert.equal(outcome.run.results.length, 0);
  });

  it('accepts exactly one submission per round', () => {
    const run = answering(createRun(IDS, T0, 'r1'));
    const first = submit(run, 'Key Club', run.answerStartsAt + 2000, getPrompt);
    assert.equal(first.accepted, true);
    assert.equal(first.run.phase, 'reveal');
    assert.equal(first.run.results[0].points, 10);
    const second = submit(first.run, 'Moses Club', run.answerStartsAt + 2500, getPrompt);
    assert.equal(second.accepted, false);
    assert.equal(second.run.results.length, 1);
    assert.equal(totalScore(second.run), 10);
  });

  it('resolves a timeout once and moves to the same reveal', () => {
    const run = answering(createRun(IDS, T0, 'r1'));
    const expired = sync(run, run.deadline);
    assert.equal(expired.phase, 'reveal');
    assert.equal(expired.results.length, 1);
    assert.equal(expired.results[0].outcome, 'timeout');
    assert.equal(expired.results[0].points, 0);
    assert.equal(expired.results[0].resolvedAt, run.deadline);
    // Syncing again, or submitting late, changes nothing.
    assert.equal(sync(expired, run.deadline + 60_000), expired);
    const late = submit(expired, 'Key Club', run.deadline + 1, getPrompt);
    assert.equal(late.accepted, false);
    assert.equal(late.run.results.length, 1);
  });

  it('treats a submission that arrives after the deadline as expired', () => {
    const run = answering(createRun(IDS, T0, 'r1'));
    const late = submit(run, 'Key Club', run.deadline + 10, getPrompt);
    assert.equal(late.accepted, false);
    assert.equal(late.run.results[0].outcome, 'timeout');
  });

  it('keeps time correctly when a background tab wakes up late', () => {
    // A throttled tab may not tick for minutes; the deadline is absolute, so the first sync settles it.
    const run = answering(createRun(IDS, T0, 'r1'));
    const woke = sync(run, run.deadline + 5 * 60_000);
    assert.equal(woke.phase, 'reveal');
    assert.equal(woke.results[0].outcome, 'timeout');
    assert.equal(timeLeft(run, run.answerStartsAt + 10_000), ANSWER_MS - 10_000);
  });

  it('plays seven rounds, totals the score and finishes', () => {
    const answers = ['Moses Club', 'Gertrude', '2-D Art & Design', 'Softball', 'St. Phillip Street', 'Moses', 'Individual Responsibility'];
    let run = createRun(IDS, T0, 'r1');
    let now = T0;
    for (let round = 0; round < ROUNDS_PER_RUN; round += 1) {
      assert.equal(run.index, round);
      now = run.answerStartsAt + 1000;
      run = submit(sync(run, now), answers[round], now, getPrompt).run;
      assert.equal(run.phase, 'reveal');
      now += 4000;
      run = advance(run, now);
    }
    assert.equal(run.phase, 'complete');
    assert.equal(run.results.length, ROUNDS_PER_RUN);
    assert.equal(totalScore(run), MAX_SCORE);
    assert.equal(depthForScore(totalScore(run)), 7000);
    assert.equal(advance(run, now + 1), run);
  });

  it('turns away invalid, vague and blank answers so the player can try again', () => {
    const run = answering(createRun(IDS, T0, 'r1'));
    const at = run.answerStartsAt + 1000;
    for (const [input, reason] of [
      ['not a club', 'invalid'],
      ['   ', 'empty'],
      ['Class Board', 'ambiguous'],
    ] as const) {
      const outcome = submit(run, input, at, getPrompt);
      assert.equal(outcome.accepted, false, input);
      assert.equal(outcome.feedback.kind, 'rejected', input);
      if (outcome.feedback.kind === 'rejected') assert.equal(outcome.feedback.reason, reason, input);
      assert.equal(outcome.run.phase, 'answering', 'the clock keeps running');
      assert.equal(outcome.run.results.length, 0);
    }
    // A valid answer after a rejection still scores the round.
    const scored = submit(run, 'Moses Club', at + 2000, getPrompt);
    assert.equal(scored.accepted, true);
    assert.equal(totalScore(scored.run), 100);
  });

  it('asks for a second Enter before accepting a close spelling', () => {
    const run = answering(createRun(IDS, T0, 'r1'));
    const at = run.answerStartsAt + 1000;
    const first = submit(run, 'Mu Alpa Theta', at, getPrompt);
    assert.equal(first.accepted, false);
    assert.deepEqual(first.feedback, { kind: 'confirm', canonical: 'Mu Alpha Theta' });
    assert.equal(first.run.results.length, 0);
    const second = submit(first.run, 'Mu Alpa Theta', at + 500, getPrompt, { confirmTypo: true });
    assert.equal(second.accepted, true);
    assert.equal(second.run.results[0].canonical, 'Mu Alpha Theta');
    assert.equal(second.run.results[0].via, 'typo');
    // Exact and alias matches never need confirming.
    assert.equal(submit(run, 'mathematics honor society', at, getPrompt).feedback.kind, 'rejected');
    assert.equal(submit(run, 'MATh', at, getPrompt).accepted, true);
  });

  it('scores zero when time runs out without a valid answer', () => {
    let run = answering(createRun(IDS, T0, 'r1'));
    run = submit(run, 'not a club', run.answerStartsAt + 1, getPrompt).run;
    run = sync(run, run.deadline);
    assert.equal(run.results[0].outcome, 'timeout');
    assert.equal(totalScore(run), 0);
  });

  it('rejects runs without seven distinct prompts', () => {
    assert.throws(() => createRun(IDS.slice(0, 6), T0, 'x'));
    assert.throws(() => createRun([...IDS.slice(0, 6), IDS[0]], T0, 'x'));
  });
});

class MemoryStore implements KeyValueStore {
  data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
}

const exists = (id: string) => BANK_IDS.includes(id);

describe('refresh recovery', () => {
  it('restores a timed round with its original deadline', () => {
    const store = new MemoryStore();
    const run = answering(createRun(IDS, T0, 'r1'));
    writeSave(store, { ...DEFAULT_SAVE, activeRun: run });
    const restored = loadSave(store, exists).activeRun;
    assert.ok(restored);
    assert.equal(restored.deadline, run.deadline);
    const now = run.answerStartsAt + 12_000;
    assert.equal(timeLeft(sync(restored, now), now), ANSWER_MS - 12_000);
  });

  it('resolves a restored round as expired if its deadline passed while closed', () => {
    const store = new MemoryStore();
    const run = answering(createRun(IDS, T0, 'r1'));
    writeSave(store, { ...DEFAULT_SAVE, activeRun: run });
    const restored = loadSave(store, exists).activeRun;
    assert.ok(restored);
    const synced = sync(restored, run.deadline + 3_600_000);
    assert.equal(synced.phase, 'reveal');
    assert.equal(synced.results[0].outcome, 'timeout');
  });

  it('falls back to defaults for corrupt or unknown data', () => {
    const store = new MemoryStore();
    store.setItem('bishop-dive:v1', '{not json');
    assert.deepEqual(loadSave(store, exists), DEFAULT_SAVE);
    store.setItem('bishop-dive:v1', JSON.stringify({ version: 1, activeRun: { version: 1, id: 'x', promptIds: ['nope'] } }));
    assert.equal(loadSave(store, exists).activeRun, null);
    assert.deepEqual(loadSave(null, exists), DEFAULT_SAVE);
  });

  it('drops a saved run whose prompts were removed from the bank', () => {
    const store = new MemoryStore();
    writeSave(store, { ...DEFAULT_SAVE, activeRun: createRun(IDS, T0, 'r1') });
    assert.equal(loadSave(store, (id) => id !== 'faith-relics').activeRun, null);
  });

  it('records a completed run once', () => {
    let run = createRun(IDS, T0, 'r1');
    for (let round = 0; round < ROUNDS_PER_RUN; round += 1) {
      run = sync(run, run.answerStartsAt);
      run = round === 0 ? submit(run, 'Moses Club', run.answerStartsAt, getPrompt).run : sync(run, run.deadline);
      run = advance(run, run.answerStartsAt + 1);
    }
    const first = recordCompletedRun({ ...DEFAULT_SAVE, personalBest: 50, activeRun: run });
    assert.equal(first.personalBest, 100);
    assert.equal(first.completedRuns, 1);
    const again = recordCompletedRun(first);
    assert.equal(again, first);
    const store = new MemoryStore();
    writeSave(store, first);
    assert.equal(recordCompletedRun(loadSave(store, exists)).completedRuns, 1);
  });

  it('keeps settings and stats across a save and load', () => {
    const store = new MemoryStore();
    writeSave(store, { ...DEFAULT_SAVE, personalBest: 435, completedRuns: 12, sound: false, motion: 'reduce' });
    const loaded = loadSave(store, exists);
    assert.equal(loaded.personalBest, 435);
    assert.equal(loaded.completedRuns, 12);
    assert.equal(loaded.sound, false);
    assert.equal(loaded.motion, 'reduce');
  });
});
