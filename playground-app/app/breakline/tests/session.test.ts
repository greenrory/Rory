import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SESSION } from '../game/config.ts';
import { award } from '../game/scoring.ts';
import { startSession } from '../game/world.ts';
import { DEFAULT_SAVE, loadSave, recordSession, STORAGE_KEY, writeSave, type KeyValueStore } from '../game/storage.ts';
import { driver } from './helpers.ts';

describe('session flow', () => {
  it('counts down, rides for 90 seconds, then shows results', () => {
    const d = driver();
    assert.equal(d.world.phase, 'countdown');
    d.run(SESSION.countdownBeat * 3 + 0.05);
    assert.equal(d.world.phase, 'riding');
    assert.equal(d.events.filter((event) => event.type === 'countdown').length, 3);
    d.run(SESSION.length / 2);
    assert.ok(Math.abs(d.world.timeLeft - SESSION.length / 2) < 0.1);
    d.until(() => d.world.phase === 'results', SESSION.length / 2 + SESSION.finishGrace + 1);
    assert.equal(d.world.phase, 'results');
    assert.ok(d.world.result);
    assert.equal(d.events.filter((event) => event.type === 'finish').length, 1);
  });

  it('restarts cleanly', () => {
    const d = driver();
    d.run(10);
    award(d.world.combo, { key: 'snap', kind: 'turn-top', name: 'Snap', base: 400, speed: 10, quality: 1 });
    startSession(d.world);
    assert.equal(d.world.phase, 'countdown');
    assert.equal(d.world.timeLeft, SESSION.length);
    assert.equal(d.world.combo.banked, 0);
    assert.equal(d.world.combo.tricks.length, 0);
    assert.equal(d.world.rider.mode, 'riding');
  });

  it('drops the pending combo once on a wipeout and recovers onto the face', () => {
    const d = driver();
    d.run(3);
    award(d.world.combo, { key: 'snap', kind: 'turn-top', name: 'Snap', base: 400, speed: 10, quality: 1 });
    d.world.combo.banked = 1000;
    // Stall in the whitewater right behind the curl.
    d.world.rider.x = d.world.curlX + 0.3;
    d.input.down = true;
    d.until(() => d.world.rider.mode === 'wipeout', 6);
    d.input.down = false;
    d.until(() => d.world.rider.mode === 'riding', 4);
    d.run(1);
    const lost = d.events.filter((event) => event.type === 'comboLost');
    assert.equal(lost.length, 1);
    assert.equal(d.events.filter((event) => event.type === 'wipeout').length, 1);
    assert.equal(d.world.combo.banked, 1000);
    assert.equal(d.world.combo.tricks.length, 0);
    assert.equal(d.world.rider.mode, 'riding');
    assert.ok(d.events.some((event) => event.type === 'recover'));
    const u = d.world.rider.x - d.world.curlX;
    assert.ok(u > 5 && d.world.rider.sample.state !== 'whitewater');
  });

  it('cannot farm points by holding a turn or twitching', () => {
    const held = driver();
    held.input.left = true;
    held.run(30);
    const twitch = driver();
    for (let i = 0; i < 150; i += 1) {
      twitch.input.left = i % 2 === 0;
      twitch.input.right = i % 2 === 1;
      twitch.run(0.1);
    }
    for (const d of [held, twitch]) {
      if (process.env.BREAKLINE_DEBUG) console.log(d.events.filter((event) => event.type === 'trick').map((event) => event.type === 'trick' && `${event.name} ${event.points}`).join(', '));
      const points = d.events.reduce((sum, event) => sum + (event.type === 'trick' ? event.points : 0), 0);
      assert.ok(points < 6000, `farmed ${points}`);
    }
    assert.ok(!twitch.events.some((event) => event.type === 'trick' && event.name === 'Snap'));
  });

  it('gets swallowed by the whitewater if you stall in the curl', () => {
    const d = driver();
    d.run(2);
    d.world.rider.x = d.world.curlX + 1.5;
    d.input.down = true;
    d.until(() => d.events.some((event) => event.type === 'wipeout'), 6);
    assert.ok(d.events.some((event) => event.type === 'wipeout' && event.reason.includes('whitewater')));
  });
});

describe('storage', () => {
  const memory = (): KeyValueStore & { data: Map<string, string> } => {
    const data = new Map<string, string>();
    return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
  };

  it('saves and reloads the personal best and settings under its own key', () => {
    const store = memory();
    const { save, newBest } = recordSession(DEFAULT_SAVE, { score: 4200, biggestCombo: 2100, bestTrick: { name: 'Air 360', points: 2000 } });
    assert.ok(newBest);
    writeSave(store, { ...save, muted: true, quality: 'low' });
    assert.ok(store.data.has(STORAGE_KEY));
    assert.equal(STORAGE_KEY, 'breakline:v1');
    const loaded = loadSave(store);
    assert.equal(loaded.best, 4200);
    assert.equal(loaded.muted, true);
    assert.equal(loaded.quality, 'low');
    assert.equal(recordSession(loaded, { score: 100, biggestCombo: 0, bestTrick: null }).save.best, 4200);
  });

  it('ignores corrupt data', () => {
    const store = memory();
    store.setItem(STORAGE_KEY, '{nope');
    assert.deepEqual(loadSave(store), DEFAULT_SAVE);
    store.setItem(STORAGE_KEY, JSON.stringify({ version: 1, best: -5, quality: 'ultra' }));
    assert.equal(loadSave(store).best, 0);
    assert.equal(loadSave(store).quality, 'auto');
  });
});
