// Shared helpers for driving the simulation in tests.
import { SIM } from '../game/config.ts';
import { createInput, type InputState } from '../game/input.ts';
import type { SimEvent } from '../game/events.ts';
import { createWorld, startSession, stepWorld, type World } from '../game/world.ts';

export interface Driver {
  world: World;
  input: InputState;
  events: SimEvent[];
  run(seconds: number): void;
  until(condition: () => boolean, maxSeconds: number): boolean;
}

export function driver(): Driver {
  const world = createWorld();
  startSession(world);
  const input = createInput();
  const events: SimEvent[] = [];
  const step = () => {
    stepWorld(world, input, SIM.dt);
    events.push(...world.events);
    world.events.length = 0;
  };
  return {
    world,
    input,
    events,
    run(seconds) {
      const steps = Math.round(seconds / SIM.dt);
      for (let i = 0; i < steps; i += 1) step();
    },
    until(condition, maxSeconds) {
      const steps = Math.round(maxSeconds / SIM.dt);
      for (let i = 0; i < steps; i += 1) {
        if (condition()) return true;
        step();
      }
      return condition();
    },
  };
}

/** Rides down, bottom turns, drives at the lip and pops, like a player going for an air. */
export function goForAir(d: Driver, inAir: () => void = () => {}) {
  const { world, input } = d;
  const rider = world.rider;
  world.timeLeft = 999;
  input.left = input.right = input.up = input.down = input.pop = input.grab = false;
  d.until(() => rider.mode === 'riding', 4);
  d.run(1);
  d.until(() => rider.sigma < 0.6 && rider.x - world.curlX > 18, 6);
  input.right = true;
  d.until(() => rider.travel < -0.6, 2);
  input.right = false;
  input.up = true;
  d.until(() => rider.sigma < 0.42, 3);
  input.left = true;
  d.until(() => rider.travel > 0.75, 2);
  input.left = false;
  input.pop = true;
  d.until(() => rider.sigma > 0.86 || rider.mode !== 'riding', 3);
  input.pop = false;
  input.up = false;
  d.run(SIM.dt);
  inAir();
  d.until(() => rider.mode !== 'air', 4);
}
