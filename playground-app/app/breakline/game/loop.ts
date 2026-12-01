// Fixed-timestep accumulator with bounded catch-up. Rendering interpolates with `alpha`.

import { SIM } from './config.ts';

export interface FixedLoop {
  accumulator: number;
  /** Fraction of a step left over after the last advance, for interpolation. */
  alpha: number;
  steps: number;
}

export const createLoop = (): FixedLoop => ({ accumulator: 0, alpha: 0, steps: 0 });

/**
 * Runs `step` as many fixed steps as fit in `frameTime`. Long frames are capped, so a stalled tab
 * never fast-forwards the game. `beforeStep` lets callers snapshot state for interpolation.
 */
export function advance(loop: FixedLoop, frameTime: number, step: (dt: number) => void, beforeStep?: () => void) {
  const dt = SIM.dt;
  loop.accumulator += Math.min(Math.max(frameTime, 0), SIM.maxFrameTime);
  let count = 0;
  while (loop.accumulator >= dt && count < SIM.maxStepsPerFrame) {
    beforeStep?.();
    step(dt);
    loop.accumulator -= dt;
    count += 1;
  }
  if (count === SIM.maxStepsPerFrame && loop.accumulator >= dt) loop.accumulator = loop.accumulator % dt;
  loop.alpha = loop.accumulator / dt;
  loop.steps += count;
  return count;
}

export function resetLoop(loop: FixedLoop) {
  loop.accumulator = 0;
  loop.alpha = 0;
}
