import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SCORE } from '../game/config.ts';
import { award, bank, createCombo, lose, multiplier, pendingValue, tickCombo } from '../game/scoring.ts';
import { airAward, completedFlips, completedHalfSpins, createDetector } from '../game/tricks.ts';

const snap = { key: 'snap', kind: 'turn-top', name: 'Snap', base: 400, speed: 10, quality: 1 };
const bottom = { key: 'bottom', kind: 'turn-bottom', name: 'Bottom turn', base: 150, speed: 10, quality: 1 };

describe('combo scoring', () => {
  it('pays less for repeating the same maneuver', () => {
    const state = createCombo();
    const points = [1, 2, 3, 4].map(() => award(state, snap).points);
    assert.deepEqual(points, SCORE.repeatFactors.slice(0, 4).map((factor) => Math.round(400 * factor)));
  });

  it('rewards linking different maneuvers', () => {
    const state = createCombo();
    award(state, bottom);
    award(state, snap);
    assert.ok(multiplier(state) > 1 + SCORE.linkStep);
  });

  it('banks after controlled riding and not while out of control', () => {
    const state = createCombo();
    award(state, snap);
    assert.equal(tickCombo(state, SCORE.bankDelay + 1, false), 0);
    assert.equal(state.banked, 0);
    const banked = tickCombo(state, SCORE.bankDelay + 0.01, true);
    assert.equal(banked, 400);
    assert.equal(state.banked, 400);
    assert.equal(state.biggestCombo, 400);
  });

  it('loses only the pending combo, once', () => {
    const state = createCombo();
    award(state, snap);
    bank(state);
    award(state, bottom);
    const pending = pendingValue(state);
    assert.equal(lose(state), pending);
    assert.equal(lose(state), 0);
    assert.equal(state.banked, 400);
  });

  it('lets repeat penalties recover over time', () => {
    const state = createCombo();
    award(state, snap);
    award(state, snap);
    tickCombo(state, SCORE.repeatDecay * 3, false);
    assert.equal(award(state, snap).points, 400);
  });
});

describe('rotation counting', () => {
  it('counts completed rotations from net angle', () => {
    assert.equal(completedHalfSpins(Math.PI * 2 - 0.3), 2);
    assert.equal(completedHalfSpins(Math.PI * 2 - 1.2), 1);
    assert.equal(completedHalfSpins(-Math.PI * 2), 2);
    assert.equal(completedHalfSpins(0.4), 0);
    assert.equal(completedFlips(Math.PI * 2 - 0.4), 1);
    assert.equal(completedFlips(Math.PI), 0);
  });

  it('scores an air with height and rotation, and only a hop for a small jump', () => {
    const detector = createDetector();
    const big = airAward(detector, { kind: 'lip', airTime: 1.3, height: 2, spin: Math.PI * 2, flip: 0, grabTime: 0.6, speed: 10, quality: 'clean' });
    assert.ok(big && big.name === 'Grabbed air 360' && big.base > 1500);
    const hop = airAward(detector, { kind: 'hop', airTime: 0.35, height: -2, spin: 0, flip: 0, grabTime: 0, speed: 10, quality: 'clean' });
    assert.ok(hop && hop.name === 'Hop' && hop.base < 100);
    const tiny = airAward(createDetector(), { kind: 'hop', airTime: 0.1, height: -3, spin: 0, flip: 0, grabTime: 0, speed: 10, quality: 'clean' });
    assert.equal(tiny, null);
  });
});
