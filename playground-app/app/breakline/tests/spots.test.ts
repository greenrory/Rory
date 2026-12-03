import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BOARDS } from '../game/boards.ts';
import { SIM } from '../game/config.ts';
import type { SimEvent } from '../game/events.ts';
import { createInput } from '../game/input.ts';
import { OBSTACLE_KINDS, SPOTS } from '../game/spots.ts';
import { DEFAULT_SAVE, loadSave, recordSession, spotBest, STORAGE_KEY, type KeyValueStore } from '../game/storage.ts';
import { columnAt, sigmaInColumn, waveSpot } from '../game/wave.ts';
import { createWorld, setBoard, setSpot, startSession, stepWorld } from '../game/world.ts';

const memory = (): KeyValueStore => {
  const data = new Map<string, string>();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
};

describe('spots and boards', () => {
  it('loads each spot into the shared wave model', () => {
    const world = createWorld({ spot: 'mavericks' });
    assert.equal(waveSpot().baseHeight, SPOTS.find((spot) => spot.id === 'mavericks')?.wave.baseHeight);
    const big = columnAt(20, 0).height;
    setSpot(world, 'isleofpalms');
    assert.ok(columnAt(20, 0).height < big / 2, 'Isle of Palms is much smaller than Mavericks');
    setSpot(world, 'pool');
    assert.equal(columnAt(10, 0).height, columnAt(30, 0).height, 'the pool wave is the same all the way along');
  });

  it('the menu demo rides every spot on every board without wiping out', () => {
    for (const spot of SPOTS) {
      for (const board of BOARDS) {
        const world = createWorld({ spot: spot.id, board: board.id });
        const input = createInput();
        const wipeouts: string[] = [];
        for (let i = 0; i < 60 / SIM.dt; i += 1) {
          stepWorld(world, input);
          for (const event of world.events) if (event.type === 'wipeout') wipeouts.push(event.reason);
          world.events.length = 0;
        }
        assert.deepEqual(wipeouts, [], `${spot.id} on ${board.id}`);
      }
    }
  });

  it('boards change the handling', () => {
    const world = createWorld({ board: 'razor' });
    const turn = world.rider.handling.turn;
    setBoard(world, 'glider');
    assert.ok(world.rider.handling.turn < turn, 'the longest board turns slower');
    assert.ok(world.rider.handling.drag < 1, 'and glides further');
  });
});

describe('obstacles', () => {
  const run = (enabled: boolean, policy: (world: ReturnType<typeof createWorld>, input: ReturnType<typeof createInput>) => void) => {
    const world = createWorld({ spot: 'aquaedge', obstacles: enabled, seed: 3 });
    startSession(world);
    world.timeLeft = 40;
    const input = createInput();
    const events: SimEvent[] = [];
    const kinds = new Set<string>();
    while (world.phase !== 'results') {
      policy(world, input);
      stepWorld(world, input);
      for (const obstacle of world.obstacles.list) kinds.add(obstacle.kind);
      events.push(...world.events);
      world.events.length = 0;
    }
    return { world, events, kinds };
  };

  it('spawn only from the spot’s list and only when switched on', () => {
    const off = run(false, () => {});
    assert.equal(off.kinds.size, 0);
    const on = run(true, () => {});
    assert.ok(on.kinds.size > 0);
    for (const kind of on.kinds) assert.ok(['smiley', 'shark', 'turtle'].includes(kind), kind);
  });

  it('hitting one while riding is a wipeout', () => {
    const world = createWorld({ spot: 'aquaedge', obstacles: true });
    startSession(world);
    world.phase = 'riding';
    world.rider.invulnerable = 0;
    world.obstacles.list.push({ id: 99, kind: 'turtle', x: world.rider.x + 1.5, sigma: world.rider.sigma, drift: 0, phase: 0, cleared: false });
    const input = createInput();
    const events: SimEvent[] = [];
    for (let i = 0; i < 60; i += 1) {
      stepWorld(world, input);
      events.push(...world.events);
      world.events.length = 0;
    }
    assert.ok(events.some((event) => event.type === 'wipeout' && event.reason === 'Hit the sea turtle'));
  });

  it('jumping over one scores a hurdle trick', () => {
    const world = createWorld({ spot: 'aquaedge', obstacles: true });
    startSession(world);
    world.phase = 'riding';
    const rider = world.rider;
    const input = createInput();
    // Space has to be let go after the start before it can load a pop.
    stepWorld(world, input);
    // Launch a big hop, then put a smiley right under the rider at the top of the jump.
    input.pop = true;
    for (let i = 0; i < 50; i += 1) stepWorld(world, input);
    input.pop = false;
    const events: SimEvent[] = [];
    let placed = false;
    for (let i = 0; i < 240 && !events.some((event) => event.type === 'land' || event.type === 'wipeout'); i += 1) {
      if (!placed && rider.mode === 'air' && rider.vel.y < 0.5) {
        // On the face directly under the rider.
        const sigma = sigmaInColumn(columnAt(rider.position.x, world.curlX), rider.position.z);
        world.obstacles.list.push({ id: 7, kind: 'smiley', x: rider.position.x + 0.2, sigma, drift: 0, phase: 0, cleared: false });
        placed = true;
      }
      stepWorld(world, input);
      events.push(...world.events);
      world.events.length = 0;
    }
    assert.ok(placed, 'the rider got airborne');
    const trick = events.find((event) => event.type === 'trick' && event.name === OBSTACLE_KINDS.smiley.trick);
    assert.ok(trick, `expected a Smiley hop, got ${events.map((event) => event.type).join(',')}`);
  });
});

describe('saves with spots', () => {
  it('keeps a best per spot and migrates old saves to AquaEdge Island', () => {
    const store = memory();
    store.setItem(STORAGE_KEY, JSON.stringify({ version: 1, best: 5000, sessions: 3 }));
    const old = loadSave(store);
    assert.equal(spotBest(old, 'aquaedge'), 5000);
    assert.equal(old.spot, 'aquaedge');
    assert.equal(old.board, 'razor');
    assert.equal(old.obstacles, true);
    const { save, newBest } = recordSession(old, { score: 1200, biggestCombo: 0, bestTrick: null }, 'pipeline');
    assert.equal(newBest, true, 'first score at a new spot is a best there');
    assert.equal(spotBest(save, 'pipeline'), 1200);
    assert.equal(spotBest(save, 'aquaedge'), 5000);
    assert.equal(save.best, 5000);
    store.setItem(STORAGE_KEY, JSON.stringify({ ...DEFAULT_SAVE, spot: 'atlantis', board: 'door' }));
    assert.equal(loadSave(store).spot, 'aquaedge');
    assert.equal(loadSave(store).board, 'razor');
  });
});
