// The whole simulation: wave, rider, maneuver detection, combo and the 90-second session.
// Pure TypeScript with no browser or Three.js dependencies, stepped at a fixed rate.

import { boardById, DEFAULT_BOARD, type BoardId } from './boards.ts';
import { RIDE, SESSION, SIM, WAVE } from './config.ts';
import type { SimEvent } from './events.ts';
import { createInput, type InputState } from './input.ts';
import { clamp, rng, wrapAngle } from './mathx.ts';
import { clearAround, createObstacleField, resetObstacles, stepObstacles, type ObstacleField } from './obstacles.ts';
import { createRider, forceWipeout, placeRider, stepRider, type Rider } from './rider.ts';
import { DEFAULT_SPOT, OBSTACLE_KINDS, spotById, type SpotId } from './spots.ts';
import { setWaveSpot, waveSpot } from './wave.ts';
import { award, bankProgress, createCombo, lose, multiplier, pendingValue, resetCombo, bank, tickCombo, type ComboState } from './scoring.ts';
import { airAward, createDetector, detectRiding, interruptTurns, resetDetector, type Detector } from './tricks.ts';
import type { TrickAward } from './scoring.ts';

export type Phase = 'menu' | 'countdown' | 'riding' | 'finishing' | 'results';

export interface SessionResult {
  score: number;
  biggestCombo: number;
  bestTrick: { name: string; points: number } | null;
  wipeouts: number;
  tricks: number;
}

export interface World {
  spot: SpotId;
  board: BoardId;
  obstacles: ObstacleField;
  phase: Phase;
  time: number;
  curlX: number;
  curlSpeed: number;
  countdown: number;
  timeLeft: number;
  finishTimer: number;
  rider: Rider;
  detector: Detector;
  combo: ComboState;
  events: SimEvent[];
  wipeouts: number;
  trickCount: number;
  result: SessionResult | null;
  autopilot: InputState;
  /** Seconds since the session started (riding only), for tests and stats. */
  rideTime: number;
}

export const START_U = 16;
export const START_SIGMA = 0.5;
export const START_SPEED = 11;

export interface WorldOptions {
  spot?: SpotId;
  board?: BoardId;
  obstacles?: boolean;
  /** Seed for obstacle placement. */
  seed?: number;
}

/** The spot whose wave is loaded into the shared wave model. */
let loadedSpot: SpotId | null = null;

function loadSpot(spot: SpotId) {
  if (loadedSpot === spot) return;
  setWaveSpot(spotById(spot).wave);
  loadedSpot = spot;
}

export function createWorld(options: WorldOptions = {}): World {
  const spot = options.spot ?? DEFAULT_SPOT;
  loadSpot(spot);
  const world: World = {
    spot,
    board: options.board ?? DEFAULT_BOARD,
    obstacles: createObstacleField(rng(options.seed ?? 20260512)),
    phase: 'menu',
    time: 0,
    curlX: 0,
    curlSpeed: waveSpot().peelSpeed,
    countdown: 0,
    timeLeft: SESSION.length,
    finishTimer: 0,
    rider: createRider(),
    detector: createDetector(),
    combo: createCombo(),
    events: [],
    wipeouts: 0,
    trickCount: 0,
    result: null,
    autopilot: createInput(),
    rideTime: 0,
  };
  world.rider.handling = { ...boardById(world.board).handling };
  world.obstacles.kinds = spotById(spot).obstacles;
  world.obstacles.enabled = options.obstacles ?? false;
  placeStart(world);
  return world;
}

function placeStart(world: World) {
  loadSpot(world.spot);
  world.curlX = 0;
  world.curlSpeed = waveSpot().peelSpeed;
  resetObstacles(world.obstacles);
  placeRider(world.rider, START_U, START_SIGMA, START_SPEED, -0.05, world.curlX);
  world.rider.invulnerable = 1;
}

/** Resets everything and begins a new session with the countdown. */
export function startSession(world: World) {
  world.phase = 'countdown';
  world.countdown = SESSION.countdownBeat * 3;
  world.timeLeft = SESSION.length;
  world.finishTimer = 0;
  world.wipeouts = 0;
  world.trickCount = 0;
  world.result = null;
  world.rideTime = 0;
  world.events.length = 0;
  resetCombo(world.combo);
  resetDetector(world.detector);
  placeStart(world);
  world.events.push({ type: 'countdown', beat: 3 });
}

/** Moves to another spot. The rider goes back to the start line in the menu. */
export function setSpot(world: World, spot: SpotId) {
  world.spot = spot;
  world.obstacles.kinds = spotById(spot).obstacles;
  showMenu(world);
}

export function setBoard(world: World, board: BoardId) {
  world.board = board;
  world.rider.handling = { ...boardById(board).handling };
}

export function setObstaclesEnabled(world: World, enabled: boolean) {
  world.obstacles.enabled = enabled;
  if (!enabled) resetObstacles(world.obstacles);
}

/** Returns to the attract loop behind the start screen. */
export function showMenu(world: World) {
  world.phase = 'menu';
  world.result = null;
  resetCombo(world.combo);
  resetDetector(world.detector);
  placeStart(world);
}

const scoring = (phase: Phase) => phase === 'riding' || phase === 'finishing';
const playerControlled = (phase: Phase) => phase === 'countdown' || phase === 'riding' || phase === 'finishing';

/** A gentle line for the attract loop: weave on the face and stay ahead of the curl. */
function autopilot(world: World): InputState {
  const input = world.autopilot;
  const rider = world.rider;
  const u = rider.x - world.curlX;
  let target = 0.55 * Math.sin(world.time * 1.25) + (0.55 - rider.sigma) * 1.4;
  if (u < 9) target = -0.15;
  // Stay off the lip so the demo never launches by accident on small waves.
  if (rider.sigma > 0.7) target = -0.6;
  const error = wrapAngle(target - rider.heading);
  input.left = rider.mode === 'riding' && error > 0.08;
  input.right = rider.mode === 'riding' && error < -0.08;
  // Too far ahead: stall and let the curl catch up rather than turning around.
  const stall = u > 40;
  input.up = !stall && (u < 12 || rider.speed < 10);
  input.down = stall;
  input.pop = false;
  input.popTapped = false;
  input.grab = false;
  return input;
}

function finish(world: World) {
  if (world.rider.mode !== 'wipeout') {
    const banked = bank(world.combo);
    if (banked > 0) world.events.push({ type: 'bank', amount: banked });
  } else {
    lose(world.combo);
  }
  world.phase = 'results';
  world.result = {
    score: world.combo.banked,
    biggestCombo: world.combo.biggestCombo,
    bestTrick: world.combo.bestTrick ? { name: world.combo.bestTrick.name, points: world.combo.bestTrick.points } : null,
    wipeouts: world.wipeouts,
    tricks: world.trickCount,
  };
  world.events.push({ type: 'finish' });
}

function applyAwards(world: World, awards: TrickAward[]) {
  for (const trick of awards) {
    const scored = award(world.combo, trick);
    world.trickCount += 1;
    world.events.push({
      type: 'trick',
      name: scored.name,
      points: scored.points,
      multiplier: multiplier(world.combo),
      pending: pendingValue(world.combo),
      repeat: scored.repeat,
    });
    if (trick.key === 'snap') world.events.push({ type: 'snap', amount: trick.speed });
  }
  awards.length = 0;
}

const awards: TrickAward[] = [];

/** Advances the world by one fixed step. Events accumulate in world.events until drained. */
export function stepWorld(world: World, playerInput: InputState, dt: number = SIM.dt) {
  loadSpot(world.spot);
  world.time += dt;
  const input = playerControlled(world.phase) ? playerInput : autopilot(world);
  const rider = world.rider;

  // The curl peels along the beach, hurrying if the rider gets far ahead.
  const lead = rider.x - world.curlX;
  const catchUp = clamp((lead - WAVE.catchUpStart) * WAVE.catchUpRate, 0, WAVE.catchUpMax);
  world.curlSpeed = waveSpot().peelSpeed + (rider.mode === 'wipeout' ? 0 : catchUp);
  world.curlX += world.curlSpeed * dt;

  const before = world.events.length;
  stepRider(rider, input, world.curlX, dt, world.events);
  if (playerInput.popTapped && playerControlled(world.phase)) playerInput.popTapped = false;

  // Floating obstacles: a hit while riding is a wipeout, clearing one in the air scores.
  const { hit } = stepObstacles(world.obstacles, rider, world.curlX, dt, scoring(world.phase), awards);
  if (hit) forceWipeout(rider, `Hit the ${OBSTACLE_KINDS[hit.kind].label.toLowerCase()}`, world.events);

  // React to what the rider just did.
  for (let i = before; i < world.events.length; i += 1) {
    const event = world.events[i];
    if (event.type === 'launch') interruptTurns(world.detector);
    if (event.type === 'recover') clearAround(world.obstacles, rider.x);
    if (event.type === 'land' && scoring(world.phase)) {
      const trick = airAward(world.detector, event.air);
      if (trick) awards.push(trick);
    }
    if (event.type === 'wipeout') {
      interruptTurns(world.detector);
      if (scoring(world.phase)) {
        world.wipeouts += 1;
        const lost = lose(world.combo);
        if (lost > 0) world.events.push({ type: 'comboLost', amount: lost });
      }
    }
  }
  if (rider.mode === 'riding' && scoring(world.phase)) {
    detectRiding(world.detector, rider, rider.x - world.curlX, dt, awards);
  }
  if (scoring(world.phase)) applyAwards(world, awards);
  awards.length = 0;

  const controlled = rider.mode === 'riding' && rider.whitewater === 0 && rider.sample.state !== 'whitewater';
  if (scoring(world.phase)) {
    const banked = tickCombo(world.combo, dt, controlled);
    if (banked > 0) world.events.push({ type: 'bank', amount: banked });
  } else {
    tickCombo(world.combo, dt, false);
  }

  switch (world.phase) {
    case 'countdown': {
      const beatBefore = Math.ceil(world.countdown / SESSION.countdownBeat);
      world.countdown -= dt;
      const beatAfter = Math.ceil(world.countdown / SESSION.countdownBeat);
      if (world.countdown <= 0) {
        world.phase = 'riding';
        world.events.push({ type: 'go' });
      } else if (beatAfter !== beatBefore) {
        world.events.push({ type: 'countdown', beat: beatAfter });
      }
      break;
    }
    case 'riding':
      world.timeLeft = Math.max(0, world.timeLeft - dt);
      world.rideTime += dt;
      if (world.timeLeft <= 0) {
        if (rider.mode === 'riding') finish(world);
        else world.phase = 'finishing';
      }
      break;
    case 'finishing':
      world.finishTimer += dt;
      if (rider.mode === 'riding' || world.finishTimer >= SESSION.finishGrace) finish(world);
      break;
    default:
      break;
  }
}

export interface HudSnapshot {
  phase: Phase;
  timeLeft: number;
  countdownBeat: number;
  banked: number;
  pending: number;
  multiplier: number;
  comboCount: number;
  bankProgress: number;
  speed: number;
  whitewater: number;
  curlWarning: boolean;
  charge: number;
  mode: Rider['mode'];
}

export function hudSnapshot(world: World): HudSnapshot {
  const rider = world.rider;
  const u = rider.x - world.curlX;
  return {
    phase: world.phase,
    timeLeft: world.timeLeft,
    countdownBeat: Math.ceil(world.countdown / SESSION.countdownBeat),
    banked: world.combo.banked,
    pending: pendingValue(world.combo),
    multiplier: multiplier(world.combo),
    comboCount: world.combo.tricks.length,
    bankProgress: bankProgress(world.combo),
    speed: rider.mode === 'air' ? Math.hypot(rider.vel.x, rider.vel.z) : rider.speed,
    whitewater: clamp(rider.whitewater / RIDE.whitewaterWipeoutTime, 0, 1),
    curlWarning: rider.mode === 'riding' && u < RIDE.whitewaterWarnU,
    charge: rider.charge,
    mode: rider.mode,
  };
}
