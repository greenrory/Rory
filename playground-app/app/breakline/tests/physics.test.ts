import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SIM } from '../game/config.ts';
import { createInput } from '../game/input.ts';
import { advance, createLoop } from '../game/loop.ts';
import { createWorld, startSession, stepWorld } from '../game/world.ts';
import { driver, goForAir } from './helpers.ts';

function simulateAtFrameRate(fps: number) {
  const world = createWorld();
  startSession(world);
  const input = createInput();
  const loop = createLoop();
  let time = 0;
  let maxY = 0;
  while (time < 6) {
    // The same timed inputs regardless of frame rate.
    input.right = time > 2 && time < 2.4;
    input.left = time > 2.8 && time < 3.4;
    input.pop = time > 3.4 && time < 3.9;
    advance(loop, 1 / fps, (dt) => {
      stepWorld(world, input, dt);
      world.events.length = 0;
      maxY = Math.max(maxY, world.rider.position.y);
    });
    time += 1 / fps;
  }
  return { x: world.rider.x, maxY, steps: loop.steps };
}

describe('fixed timestep', () => {
  it('gives the same ride and jump height at 30, 60 and 144 fps', () => {
    const a = simulateAtFrameRate(30);
    const b = simulateAtFrameRate(60);
    const c = simulateAtFrameRate(144);
    assert.ok(Math.abs(a.maxY - b.maxY) < 0.15 && Math.abs(b.maxY - c.maxY) < 0.15, `${a.maxY} ${b.maxY} ${c.maxY}`);
    assert.ok(Math.abs(a.x - c.x) < 1.5, `${a.x} vs ${c.x}`);
  });

  it('caps catch-up after a long stall', () => {
    const loop = createLoop();
    let steps = 0;
    advance(loop, 5, () => {
      steps += 1;
    });
    assert.ok(steps * SIM.dt <= 0.1 + 1e-9);
  });
});

describe('riding', () => {
  it('lets a player steer within the countdown and keeps the board on the face', () => {
    const d = driver();
    const startHeading = d.world.rider.heading;
    d.input.left = true;
    d.run(0.4);
    assert.equal(d.world.phase, 'countdown');
    assert.ok(d.world.rider.heading > startHeading + 0.3, 'steering responds during the countdown');
    d.input.left = false;
    d.run(6);
    const rider = d.world.rider;
    assert.equal(rider.mode, 'riding');
    assert.ok(Math.abs(rider.position.y - rider.sample.position.y) < 0.2, 'board sits on the sampled surface');
  });

  it('stays on the wave with no input at all', () => {
    const d = driver();
    d.run(20);
    assert.equal(d.events.filter((event) => event.type === 'wipeout').length, 0);
  });

  it('builds speed dropping down the face and loses it in sharp turns', () => {
    const d = driver();
    d.run(2);
    const rider = d.world.rider;
    rider.sigma = 0.9;
    rider.heading = rider.travel = -0.6;
    const before = rider.speed;
    let peak = before;
    d.until(() => {
      peak = Math.max(peak, rider.speed);
      return rider.sigma < 0.1;
    }, 3);
    assert.ok(peak > before + 2, `drop: ${before.toFixed(1)} -> ${peak.toFixed(1)}`);
    // A sharp stalled pivot scrubs more speed than a compressed carve over the same time.
    const carve = driver();
    const pivot = driver();
    carve.run(2);
    pivot.run(2);
    carve.input.left = carve.input.up = true;
    pivot.input.left = pivot.input.down = true;
    carve.run(0.8);
    pivot.run(0.8);
    assert.ok(carve.world.rider.speed > pivot.world.rider.speed + 1);
  });
});

describe('aerials', () => {
  it('lets a beginner land a straight air', () => {
    const d = driver();
    goForAir(d);
    const land = d.events.find((event) => event.type === 'land');
    assert.ok(land && land.type === 'land' && land.air.kind === 'lip', 'launched from the lip and landed');
    assert.equal(land.air.quality, 'clean');
    assert.ok(d.events.some((event) => event.type === 'trick' && event.name === 'Air'));
  });

  for (const [label, key] of [['left', 'left'], ['right', 'right']] as const) {
    it(`lands a committed 360 spinning ${label}`, () => {
      const d = driver();
      goForAir(d, () => {
        d.input[key] = true;
        d.run(0.85);
        d.input[key] = false;
      });
      assert.ok(d.events.some((event) => event.type === 'trick' && event.name.includes('360')), JSON.stringify(d.events.filter((e) => e.type === 'trick' || e.type === 'wipeout')));
    });
  }

  it('lands a back flip and counts it', () => {
    const d = driver();
    goForAir(d, () => {
      d.input.down = true;
      d.run(0.8);
      d.input.down = false;
    });
    assert.ok(d.events.some((event) => event.type === 'trick' && event.name.startsWith('Back flip')));
  });

  it('does not count alternating inputs as a spin', () => {
    const d = driver();
    goForAir(d, () => {
      for (let i = 0; i < 4; i += 1) {
        d.input.left = true;
        d.run(0.12);
        d.input.left = false;
        d.input.right = true;
        d.run(0.12);
        d.input.right = false;
      }
    });
    assert.ok(!d.events.some((event) => event.type === 'trick' && /180|360|540/.test(event.name)));
  });

  it('wipes out on a badly under-rotated spin', () => {
    const d = driver();
    goForAir(d, () => {
      d.input.left = true;
      d.run(0.42);
      d.input.left = false;
    });
    assert.ok(d.events.some((event) => event.type === 'wipeout'));
  });
});
