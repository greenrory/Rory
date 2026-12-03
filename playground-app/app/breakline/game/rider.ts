// The surfer and board: riding the face, flying, landing and wiping out.
//
// While riding, the board lives in the wave's local coordinates (x along the beach, sigma up the
// face) with a 2D velocity in the face's tangent plane: `speed` along `travel`, where travel 0
// points along +x and positive angles climb toward the lip. `heading` is where the board points.
// The fins pull travel toward heading; the difference (slip) scrubs speed and throws spray.
//
// In the air the board and rider fly together as one ballistic body with a full orientation.

import { boardById, DEFAULT_BOARD, type Handling } from './boards.ts';
import { AIR, RIDE, WIPEOUT } from './config.ts';
import type { AirSummary, SimEvent } from './events.ts';
import { pitchAxis, steerAxis, type InputState } from './input.ts';
import {
  angleBetween, approach, clamp, damp, dot3, lerp, len3, mulQuat, normalize3, normalizeQuat, quat,
  quatFromAxisAngle, quatFromBasis, rotate3, saturate, slerpQuat, smoothstep, TAU, vec3, wrapAngle, type Quat, type Vec3,
} from './mathx.ts';
import { columnAt, createColumn, createSample, heightInColumn, sampleFace, sigmaInColumn, waveSpot, type WaveSample } from './wave.ts';

export type RiderMode = 'riding' | 'air' | 'wipeout';

const LOCAL_X: Vec3 = { x: 1, y: 0, z: 0 };
const LOCAL_Y: Vec3 = { x: 0, y: 1, z: 0 };
const LOCAL_Z: Vec3 = { x: 0, y: 0, z: 1 };

export interface Rider {
  mode: RiderMode;
  // Riding (wave-local)
  x: number;
  sigma: number;
  speed: number;
  travel: number;
  heading: number;
  turnRate: number;
  slip: number;
  charge: number;
  popWasHeld: boolean;
  /** After a landing, Space must be released before it can load another pop. */
  popLocked: boolean;
  compressed: boolean;
  stalling: boolean;
  // Visual state
  rail: number;
  compress: number;
  crouch: number;
  grabbing: boolean;
  spray: number;
  // Air
  vel: Vec3;
  spinRate: number;
  flipRate: number;
  spin: number;
  flip: number;
  airTime: number;
  grabTime: number;
  maxY: number;
  lipY: number;
  launchKind: 'lip' | 'hop';
  launchSigma: number;
  /** Where a straight air would point the board: carried from takeoff to a lined-up landing. */
  flight: Quat;
  // Wipeout
  wipeTime: number;
  wipeReason: string;
  tumbleAxis: Vec3;
  tumbleRate: number;
  // Hazards
  whitewater: number;
  flatsTime: number;
  invulnerable: number;
  /** The board under the rider scales the riding and air tuning. */
  handling: Handling;
  // Shared world-space result for rendering, camera and particles
  position: Vec3;
  orientation: Quat;
  sample: WaveSample;
}

export function createRider(): Rider {
  return {
    mode: 'riding',
    x: 0,
    sigma: 0.5,
    speed: 10,
    travel: 0,
    heading: 0,
    turnRate: 0,
    slip: 0,
    charge: 0,
    popWasHeld: false,
    popLocked: false,
    compressed: false,
    stalling: false,
    rail: 0,
    compress: 0,
    crouch: 0,
    grabbing: false,
    spray: 0,
    vel: vec3(),
    spinRate: 0,
    flipRate: 0,
    spin: 0,
    flip: 0,
    airTime: 0,
    grabTime: 0,
    maxY: 0,
    lipY: 0,
    launchKind: 'lip',
    launchSigma: 1,
    flight: quat(),
    wipeTime: 0,
    wipeReason: '',
    tumbleAxis: vec3(1, 0, 0),
    tumbleRate: 0,
    whitewater: 0,
    flatsTime: 0,
    invulnerable: 0,
    handling: { ...boardById(DEFAULT_BOARD).handling },
    position: vec3(),
    orientation: quat(),
    sample: createSample(),
  };
}

/** Places the rider standing on the face, ready to steer. */
export function placeRider(rider: Rider, x: number, sigma: number, speed: number, heading: number, curlX: number) {
  rider.mode = 'riding';
  rider.x = x;
  rider.sigma = sigma;
  rider.speed = speed;
  rider.travel = heading;
  rider.heading = heading;
  rider.turnRate = 0;
  rider.slip = 0;
  rider.charge = 0;
  rider.popWasHeld = false;
  rider.popLocked = true;
  rider.rail = 0;
  rider.compress = 0;
  rider.crouch = 0;
  rider.grabbing = false;
  rider.spray = 0;
  rider.whitewater = 0;
  rider.flatsTime = 0;
  rider.spinRate = 0;
  rider.flipRate = 0;
  rider.wipeTime = 0;
  updateRidingPose(rider, curlX);
}

/** Power the wave gives at a position up the face (flats are weak, the mid-upper face is best). */
function facePower(sigma: number) {
  if (sigma < -0.12) return 0.15;
  return lerp(0.3, 1, smoothstep(-0.12, 0.3, sigma)) * (1 - 0.15 * smoothstep(0.9, 1, sigma));
}

const scratchColumn = createColumn();
const scratchSample = createSample();

/** The board's forward direction in world space for the current riding heading. */
function ridingForward(sample: WaveSample, heading: number): Vec3 {
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  return normalize3({ x: c, y: sample.up.y * s, z: sample.up.z * s });
}

function updateRidingPose(rider: Rider, curlX: number) {
  const sample = sampleFace(rider.x, rider.sigma, curlX, rider.sample);
  const n = sample.normal;
  rider.position.x = sample.position.x + n.x * RIDE.boardOffset;
  rider.position.y = sample.position.y + n.y * RIDE.boardOffset;
  rider.position.z = sample.position.z + n.z * RIDE.boardOffset;
  const base = quatFromBasis(ridingForward(sample, rider.heading), n);
  rider.orientation = mulQuat(base, quatFromAxisAngle(LOCAL_X, rider.rail));
}

function startWipeout(rider: Rider, reason: string, events: SimEvent[]) {
  if (rider.mode !== 'air') {
    const sample = rider.sample;
    const c = Math.cos(rider.travel) * rider.speed;
    const s = Math.sin(rider.travel) * rider.speed;
    rider.vel = { x: c, y: sample.up.y * s, z: sample.up.z * s };
  }
  rider.mode = 'wipeout';
  rider.wipeTime = 0;
  rider.wipeReason = reason;
  rider.tumbleAxis = normalize3({ x: 0.3, y: 0.4, z: 1 });
  rider.tumbleRate = 7;
  rider.grabbing = false;
  rider.charge = 0;
  rider.whitewater = 0;
  rider.flatsTime = 0;
  events.push({ type: 'wipeout', reason });
}

function launch(rider: Rider, kind: 'lip' | 'hop', popAmount: number, events: SimEvent[]) {
  const sample = rider.sample;
  const pop = popAmount * rider.handling.pop;
  const n = sample.normal;
  const along = Math.cos(rider.travel) * rider.speed;
  const climb = Math.sin(rider.travel) * rider.speed;
  const vel = {
    x: along,
    y: sample.up.y * climb,
    z: sample.up.z * climb,
  };
  if (kind === 'lip') {
    vel.y += AIR.popUp * pop;
    vel.x += n.x * AIR.popNormal * pop;
    vel.y += n.y * AIR.popNormal * pop;
    vel.z += n.z * AIR.popNormal * pop;
  } else {
    vel.y += AIR.hopUp * pop;
    vel.y += n.y * AIR.hopNormal * pop;
    vel.z += n.z * AIR.hopNormal * pop;
  }
  rider.mode = 'air';
  rider.vel = vel;
  rider.spinRate = rider.turnRate * 0.35;
  rider.flipRate = 0;
  rider.spin = 0;
  rider.flip = 0;
  rider.airTime = 0;
  rider.grabTime = 0;
  rider.maxY = rider.position.y;
  rider.lipY = sample.column.height;
  rider.launchKind = kind;
  rider.launchSigma = rider.sigma;
  rider.flight = { ...rider.orientation };
  rider.charge = 0;
  rider.turnRate = 0;
  events.push({ type: 'launch', kind, speed: rider.speed });
}

function stepRiding(rider: Rider, input: InputState, curlX: number, dt: number, events: SimEvent[]) {
  const sample = sampleFace(rider.x, rider.sigma, curlX, rider.sample);
  const column = sample.column;
  const board = rider.handling;
  const steer = steerAxis(input);
  const compressed = input.up && !input.down;
  const stalling = input.down && !input.up;
  rider.compressed = compressed;
  rider.stalling = stalling;

  // Steering: the board's turn rate eases toward the input, faster at low speed.
  const speed01 = saturate(rider.speed / RIDE.turnSpeedRef);
  let turnMax = lerp(RIDE.turnRateSlow, RIDE.turnRateFast, speed01) * board.turn;
  if (compressed) turnMax *= RIDE.compressTurn;
  if (stalling) turnMax *= RIDE.stallTurn;
  rider.turnRate += (steer * turnMax - rider.turnRate) * damp(RIDE.turnResponse, dt);
  rider.heading += rider.turnRate * dt;

  // Beginner assist: with no steering the board settles onto a gentle trim line.
  if (steer === 0) {
    const forwardish = Math.abs(wrapAngle(rider.heading)) < RIDE.trimRange;
    const trim = RIDE.trimHeading + (RIDE.trimFace - rider.sigma) * RIDE.trimFaceGain;
    if (forwardish) rider.heading = approach(rider.heading, clamp(trim, -0.4, 0.4), RIDE.trimRate * dt);
  }
  rider.heading = wrapAngle(rider.heading);

  // Gravity along the face and the wave's push.
  let along = Math.cos(rider.travel) * rider.speed;
  let climb = Math.sin(rider.travel) * rider.speed;
  climb -= RIDE.gravity * RIDE.faceGravity * (compressed ? RIDE.compressGravity : 1) * Math.sin(sample.slope) * dt;
  const inWhitewater = sample.state === 'whitewater';
  if (inWhitewater) {
    climb -= RIDE.whitewaterPush * dt;
    along += 2.5 * dt;
  }
  if (rider.sigma < -0.12) climb += RIDE.flatsReturn * dt;
  rider.speed = Math.hypot(along, climb);
  rider.travel = Math.atan2(climb, along);

  const power = column.power * facePower(rider.sigma) * waveSpot().power * board.thrust;
  const thrust = (power * RIDE.thrust * (compressed ? RIDE.compressThrust : 1)) / Math.max(rider.speed, RIDE.thrustFloor);
  let drag = (RIDE.dragLinear * rider.speed + RIDE.dragQuadratic * rider.speed * rider.speed) * (compressed ? RIDE.compressDrag : 1) * board.drag;
  if (stalling) drag += RIDE.stallDrag * (rider.speed / 12);
  if (inWhitewater) drag += RIDE.whitewaterDrag * (rider.speed / 6);
  if (rider.sigma < -0.12) drag += 0.25 * rider.speed;
  rider.speed += (thrust - drag) * dt;

  // Fins and rail pull the travel direction toward the board heading; slip scrubs speed.
  let slip = wrapAngle(rider.heading - rider.travel);
  const reversed = Math.abs(slip) > Math.PI / 2;
  let grip = RIDE.grip * board.grip * (compressed ? RIDE.compressGrip : 1) * (1 - RIDE.lipGripLoss * smoothstep(0.82, 1, rider.sigma));
  if (inWhitewater) grip *= 0.6;
  if (reversed) {
    // Sliding backwards: swing the board around rather than reversing the rider.
    rider.heading = wrapAngle(rider.heading + Math.sign(slip) * -Math.min(Math.abs(slip) - Math.PI / 2 + 0.2, 6 * dt));
    slip = wrapAngle(rider.heading - rider.travel);
    grip *= 1.4;
  }
  if (rider.speed < 1.5) rider.travel = rider.heading;
  else rider.travel = wrapAngle(rider.travel + slip * damp(grip, dt));
  const scrub = RIDE.scrub * board.scrub * (compressed ? RIDE.compressScrub : 1) * Math.min(Math.abs(slip), 1.2);
  rider.speed -= scrub * rider.speed * dt;
  rider.slip = slip;
  rider.speed = clamp(rider.speed, RIDE.minSpeed, RIDE.maxSpeed * board.maxSpeed);

  // Integrate position in wave-local coordinates.
  along = Math.cos(rider.travel) * rider.speed;
  climb = Math.sin(rider.travel) * rider.speed;
  rider.x += along * dt;
  rider.sigma += (climb * dt) / column.faceArc;

  // Visuals: rail angle follows the lateral load, compression follows W and turn load.
  const lateral = (rider.speed * rider.turnRate) / RIDE.gravity;
  const wobble = inWhitewater ? Math.sin(rider.x * 2.3) * 0.25 : 0;
  const railTarget = clamp(-Math.atan(lateral * 0.9), -RIDE.railMax, RIDE.railMax) + wobble;
  rider.rail += (railTarget - rider.rail) * damp(RIDE.railResponse, dt);
  const load = saturate(Math.abs(lateral) * 0.35);
  const compressTarget = Math.max(compressed ? 1 : 0, load, input.pop ? 0.5 + 0.5 * rider.charge : 0) * (stalling ? 0.4 : 1);
  rider.compress += (compressTarget - rider.compress) * damp(RIDE.compressResponse, dt);
  rider.crouch += ((input.pop ? 1 : 0) * (0.4 + 0.6 * rider.charge) - rider.crouch) * damp(12, dt);
  rider.spray = saturate(Math.abs(slip) * rider.speed * 0.12 + (stalling ? 0.35 : 0)) * (rider.sigma > -0.2 ? 1 : 0.4);

  // Pop: hold to load, release to launch. A quick tap still pops with a small charge.
  if (rider.popLocked && !input.pop) rider.popLocked = false;
  const held = input.pop && !rider.popLocked;
  if (held) rider.charge = Math.min(1, rider.charge + dt / AIR.chargeTime);
  const released = (rider.popWasHeld && !held && !rider.popLocked) || (input.popTapped && !input.pop && !rider.popLocked);
  rider.popWasHeld = held;
  if (released) {
    const charge = Math.max(rider.charge, 0.15);
    rider.charge = 0;
    updateRidingPose(rider, curlX);
    if (rider.sigma >= AIR.lipZone && climb > 0) launch(rider, 'lip', 0.35 + 0.65 * charge, events);
    else launch(rider, 'hop', 0.5 + 0.5 * charge, events);
    return;
  }

  // The lip: launch if driving up through it, otherwise deflect back down.
  if (rider.sigma >= 1) {
    rider.sigma = 1;
    updateRidingPose(rider, curlX);
    if (climb > RIDE.lipLaunchSpeed) {
      const pop = held ? 0.35 + 0.65 * rider.charge : AIR.lipPop;
      rider.popWasHeld = false;
      launch(rider, 'lip', pop, events);
      return;
    }
    rider.travel = -Math.abs(rider.travel) * 0.5;
    rider.speed *= 0.97;
  }
  if (rider.sigma < RIDE.flatsLimit) {
    rider.sigma = RIDE.flatsLimit;
    if (rider.travel < 0) rider.travel *= 0.5;
  }

  // Hazards: whitewater and drifting out onto the flats are recoverable for a moment.
  if (rider.invulnerable > 0) rider.invulnerable -= dt;
  if (inWhitewater && rider.invulnerable <= 0) rider.whitewater += dt;
  else rider.whitewater = Math.max(0, rider.whitewater - dt * 2);
  if (rider.sigma < -0.6) rider.flatsTime += dt;
  else rider.flatsTime = Math.max(0, rider.flatsTime - dt * 2);
  updateRidingPose(rider, curlX);
  if (rider.whitewater > RIDE.whitewaterWipeoutTime) startWipeout(rider, 'Caught by the whitewater', events);
  else if (rider.flatsTime > RIDE.flatsWipeoutTime) startWipeout(rider, 'Lost the wave', events);
}

/** Board orientation = flight frame, then the player's spin about the board's up axis, then the flip. */
function composeAirOrientation(rider: Rider) {
  const spun = mulQuat(rider.flight, quatFromAxisAngle(LOCAL_Y, rider.spin));
  rider.orientation = normalizeQuat(mulQuat(spun, quatFromAxisAngle(LOCAL_Z, rider.flip)));
}

function stepAir(rider: Rider, input: InputState, curlX: number, dt: number, events: SimEvent[]) {
  rider.airTime += dt;
  rider.grabbing = input.grab;
  if (input.grab) rider.grabTime += dt;
  rider.compress += ((input.grab ? 1 : 0.35) - rider.compress) * damp(8, dt);
  rider.crouch += (0 - rider.crouch) * damp(8, dt);
  rider.spray = 0;
  const rotationScale = (input.grab ? AIR.grabRotation : 1) * rider.handling.spin;
  const spinMax = AIR.spinMax * rider.handling.spin;
  const flipMax = AIR.flipMax * rider.handling.spin;

  // Player rotation: acceleration while held, damping when released. Angles are tracked
  // continuously, so alternating inputs cancel instead of adding up to a spin.
  const steer = steerAxis(input);
  if (steer !== 0) rider.spinRate = clamp(rider.spinRate + steer * AIR.spinAccel * rotationScale * dt, -spinMax, spinMax);
  else rider.spinRate *= Math.exp(-AIR.spinDamping * dt);
  const pitch = pitchAxis(input);
  // W pitches the nose down (front flip), S pitches it up (back flip). Positive flip is nose up.
  if (pitch !== 0) rider.flipRate = clamp(rider.flipRate - pitch * AIR.flipAccel * rotationScale * dt, -flipMax, flipMax);
  else rider.flipRate *= Math.exp(-AIR.flipDamping * dt);
  rider.spin += rider.spinRate * dt;
  rider.flip += rider.flipRate * dt;

  // Released rotation settles onto the nearest whole turn, at a limited rate.
  if (steer === 0 && Math.abs(rider.spinRate) < AIR.settleSpinBelow) {
    rider.spin = approach(rider.spin, Math.round(rider.spin / TAU) * TAU, AIR.settleSpinRate * dt);
  }
  if (pitch === 0 && Math.abs(rider.flipRate) < AIR.settleSpinBelow) {
    rider.flip = approach(rider.flip, Math.round(rider.flip / TAU) * TAU, AIR.settleRate * dt);
  }

  // Ballistic flight with a gentle pull back over the face.
  rider.vel.y -= AIR.gravity * dt;
  const column = columnAt(rider.position.x, curlX, scratchColumn);
  const targetSigma = rider.launchKind === 'lip' ? AIR.reentryTarget : clamp(rider.launchSigma, 0.05, AIR.reentryTarget);
  const target = sampleFace(rider.position.x, targetSigma, curlX, scratchSample);
  const drop = rider.position.y - target.position.y;
  const fall = (rider.vel.y + Math.sqrt(Math.max(0, rider.vel.y * rider.vel.y + 2 * AIR.gravity * Math.max(drop, 0)))) / AIR.gravity;
  if (fall > 0.05) {
    const desired = (target.position.z - rider.position.z) / Math.max(fall, 0.25);
    rider.vel.z += (desired - rider.vel.z) * damp(AIR.reentryAssist, dt);
  }
  rider.position.x += rider.vel.x * dt;
  rider.position.y += rider.vel.y * dt;
  rider.position.z += rider.vel.z * dt;
  rider.maxY = Math.max(rider.maxY, rider.position.y);

  // Carry the flight frame toward a lined-up landing so it arrives as the board touches down.
  const below = sampleFace(rider.position.x, sigmaInColumn(column, Math.max(rider.position.z, 0.05)), curlX, scratchSample);
  const normal = below.normal;
  const vn = dot3(rider.vel, normal);
  let tangent = { x: rider.vel.x - normal.x * vn, y: rider.vel.y - normal.y * vn, z: rider.vel.z - normal.z * vn };
  if (len3(tangent) < 1) tangent = { x: 1, y: 0, z: 0 };
  const landing = quatFromBasis(normalize3(tangent), normal);
  const ground = heightInColumn(column, rider.position.z);
  const height = Math.max(0, rider.position.y - ground);
  const timeToLand = (rider.vel.y + Math.sqrt(rider.vel.y * rider.vel.y + 2 * AIR.gravity * height)) / AIR.gravity;
  const cos = Math.abs(rider.flight.x * landing.x + rider.flight.y * landing.y + rider.flight.z * landing.z + rider.flight.w * landing.w);
  const angle = 2 * Math.acos(clamp(cos, -1, 1));
  if (angle > 1e-4) {
    const share = Math.min(1, dt / Math.max(timeToLand, dt), (AIR.flightTurnRate * dt) / angle);
    rider.flight = slerpQuat(rider.flight, landing, share);
  }
  composeAirOrientation(rider);

  // Contact against the moving wave surface.
  if (rider.airTime > AIR.minAirTime && rider.vel.y <= 0 && rider.position.y <= ground + RIDE.boardOffset) {
    land(rider, curlX, events);
  }
}

function land(rider: Rider, curlX: number, events: SimEvent[]) {
  const air: Omit<AirSummary, 'quality'> = {
    kind: rider.launchKind,
    airTime: rider.airTime,
    height: rider.maxY - rider.lipY,
    spin: rider.spin,
    flip: rider.flip,
    grabTime: rider.grabTime,
    speed: Math.hypot(rider.vel.x, rider.vel.z),
  };
  const column = columnAt(rider.position.x, curlX, createColumn());
  if (rider.position.z < -0.3) {
    startWipeout(rider, 'Over the back', events);
    return;
  }
  const sigma = Math.min(sigmaInColumn(column, rider.position.z), 0.97);
  const sample = sampleFace(rider.position.x, sigma, curlX, rider.sample);
  const n = sample.normal;
  const up = rotate3(rider.orientation, LOCAL_Y);
  const forward = rotate3(rider.orientation, LOCAL_X);
  const tilt = angleBetween(up, n);
  const vn = dot3(rider.vel, n);
  const impact = -vn;
  const va = rider.vel.x;
  const vu = dot3(rider.vel, sample.up);
  const travel = Math.atan2(vu, va);
  const boardAngle = Math.atan2(dot3(forward, sample.up), forward.x);
  const yawError = Math.abs(wrapAngle(boardAngle - travel));
  const switchLanding = yawError > Math.PI - AIR.switchYaw;
  let quality: 'clean' | 'sketchy' | 'wipeout';
  if (tilt < AIR.cleanTilt && yawError < AIR.cleanYaw && impact < AIR.maxImpact) quality = 'clean';
  else if (tilt < AIR.sketchyTilt && (yawError < AIR.sketchyYaw || switchLanding) && impact < AIR.maxImpact * 1.3) quality = 'sketchy';
  else quality = 'wipeout';
  if (sample.state === 'whitewater' && rider.invulnerable <= 0) quality = quality === 'clean' ? 'sketchy' : 'wipeout';

  if (quality === 'wipeout') {
    const downgraded = sample.state === 'whitewater' && tilt < AIR.sketchyTilt && (yawError < AIR.sketchyYaw || switchLanding);
    const reason = downgraded
      ? 'Landed in the whitewater'
      : tilt >= AIR.sketchyTilt ? 'Landed off balance' : impact >= AIR.maxImpact * 1.3 ? 'Too much impact' : 'Landed sideways';
    startWipeout(rider, reason, events);
    const event = events[events.length - 1];
    if (event.type === 'wipeout') Object.assign(event, { tilt, yawError, impact });
    return;
  }
  const tangentSpeed = Math.hypot(va, vu);
  rider.mode = 'riding';
  rider.x = rider.position.x;
  rider.sigma = sigma;
  rider.speed = clamp(tangentSpeed * (quality === 'clean' ? AIR.cleanKeep : AIR.sketchyKeep), RIDE.minSpeed + 3, RIDE.maxSpeed * rider.handling.maxSpeed);
  rider.travel = travel;
  rider.heading = switchLanding ? travel : quality === 'clean' ? boardAngle : lerp(travel, travel + wrapAngle(boardAngle - travel), 0.5);
  rider.turnRate = 0;
  rider.rail = 0;
  rider.compress = 1;
  rider.grabbing = false;
  rider.popWasHeld = false;
  rider.popLocked = true;
  rider.charge = 0;
  updateRidingPose(rider, curlX);
  events.push({ type: 'land', impact, air: { ...air, quality } });
}

function stepWipeout(rider: Rider, curlX: number, dt: number, events: SimEvent[]) {
  rider.wipeTime += dt;
  const drag = Math.exp(-2.6 * dt);
  rider.vel.x *= drag;
  rider.vel.z *= drag;
  rider.vel.y -= AIR.gravity * dt;
  rider.position.x += rider.vel.x * dt;
  rider.position.z += rider.vel.z * dt;
  rider.position.y += rider.vel.y * dt;
  const ground = heightInColumn(columnAt(rider.position.x, curlX, scratchColumn), Math.max(rider.position.z, -2)) - 0.25;
  if (rider.position.y < ground) {
    rider.position.y = ground;
    rider.vel.y = Math.max(0, rider.vel.y) * 0.2;
  }
  rider.tumbleRate *= Math.exp(-1.6 * dt);
  rider.orientation = normalizeQuat(mulQuat(quatFromAxisAngle(rider.tumbleAxis, rider.tumbleRate * dt), rider.orientation));
  rider.compress += (0.6 - rider.compress) * damp(6, dt);
  if (rider.wipeTime >= WIPEOUT.tumbleTime + WIPEOUT.recoverTime) {
    placeRider(rider, curlX + WIPEOUT.respawnU, WIPEOUT.respawnFace, WIPEOUT.respawnSpeed, -0.12, curlX);
    rider.invulnerable = WIPEOUT.invulnerable;
    events.push({ type: 'recover' });
  }
}

export function stepRider(rider: Rider, input: InputState, curlX: number, dt: number, events: SimEvent[]) {
  if (rider.mode === 'riding') stepRiding(rider, input, curlX, dt, events);
  else if (rider.mode === 'air') stepAir(rider, input, curlX, dt, events);
  else stepWipeout(rider, curlX, dt, events);
}

/** Forces a wipeout (used by tests and when the session needs to reset the rider). */
export const forceWipeout = (rider: Rider, reason: string, events: SimEvent[]) => startWipeout(rider, reason, events);
