// Recognizes maneuvers from what the rider actually does: sustained turns at different heights on
// the face, direction reversals, and measured flight. Produces awards for the combo scorer.

import { SCORE, TRICKS } from './config.ts';
import type { AirSummary } from './events.ts';
import { saturate } from './mathx.ts';
import type { Rider } from './rider.ts';
import type { TrickAward } from './scoring.ts';

export interface TurnSegment {
  sign: number;
  angle: number;
  startClimb: number;
  minSigma: number;
  maxSigma: number;
  peakSlip: number;
  time: number;
  speedSum: number;
  quiet: number;
}

export interface Detector {
  segment: TurnSegment | null;
  bottomArmed: boolean;
  topArmed: boolean;
  bottomCooldown: number;
  topCooldown: number;
  cutbackCooldown: number;
  hopCooldown: number;
  /** Cutback tracking: -1 waiting for forward travel, 0 forward, 1 reversed toward the pocket. */
  cutbackPhase: number;
  cutbackTimer: number;
  cutbackSpeedMin: number;
  /** Turn direction used to swing back, and whether the rider has since turned the other way. */
  cutbackSign: number;
  cutbackCounter: boolean;
}

export const createDetector = (): Detector => ({
  segment: null,
  bottomArmed: true,
  topArmed: true,
  bottomCooldown: 0,
  topCooldown: 0,
  cutbackCooldown: 0,
  hopCooldown: 0,
  cutbackPhase: -1,
  cutbackTimer: 0,
  cutbackSpeedMin: 0,
  cutbackSign: 0,
  cutbackCounter: false,
});

export function resetDetector(detector: Detector) {
  Object.assign(detector, createDetector());
}

function finishSegment(detector: Detector, rider: Rider, out: TrickAward[]) {
  const segment = detector.segment;
  detector.segment = null;
  if (!segment || segment.time <= 0) return;
  const endClimb = Math.sin(rider.travel);
  const speed = segment.speedSum / segment.time;
  const avgRate = segment.angle / segment.time;

  const bottomTurn =
    segment.startClimb < -0.25 && endClimb > 0.1 && segment.minSigma <= TRICKS.bottomTurnMaxFace &&
    segment.angle >= TRICKS.bottomTurnAngle && speed >= TRICKS.bottomTurnSpeed;
  if (bottomTurn && detector.bottomArmed && detector.bottomCooldown <= 0) {
    detector.bottomArmed = false;
    detector.bottomCooldown = TRICKS.bottomTurnCooldown;
    const base = SCORE.bottomTurn + SCORE.bottomTurnPerRad * Math.min(segment.angle - TRICKS.bottomTurnAngle, 2);
    out.push({ key: 'bottom', kind: 'turn-bottom', name: 'Bottom turn', base, speed, quality: 1 });
    return;
  }

  const topTurn =
    segment.startClimb > 0.25 && endClimb < -0.1 && segment.maxSigma >= TRICKS.topTurnMinFace &&
    segment.angle >= TRICKS.topTurnAngle && speed >= TRICKS.topTurnSpeed;
  if (topTurn && detector.topArmed && detector.topCooldown <= 0) {
    detector.topArmed = false;
    detector.topCooldown = TRICKS.topTurnCooldown;
    const snap = segment.peakSlip >= TRICKS.snapSlip || avgRate >= TRICKS.snapRate;
    out.push(
      snap
        ? { key: 'snap', kind: 'turn-top', name: 'Snap', base: SCORE.snap, speed, quality: 1 }
        : { key: 'top', kind: 'turn-top', name: 'Top turn', base: SCORE.topTurn, speed, quality: 1 },
    );
  }
}

/** Call once per simulation step while the rider is on the face. */
export function detectRiding(detector: Detector, rider: Rider, u: number, dt: number, out: TrickAward[]) {
  detector.bottomCooldown -= dt;
  detector.topCooldown -= dt;
  detector.cutbackCooldown -= dt;
  detector.hopCooldown -= dt;
  if (rider.sigma > TRICKS.bottomTurnRearm) detector.bottomArmed = true;
  if (rider.sigma < TRICKS.topTurnRearm) detector.topArmed = true;

  // Turn segments: a run of steering in one direction.
  const rate = rider.turnRate;
  const sign = Math.sign(rate);
  const turning = Math.abs(rate) >= TRICKS.turnMinRate;
  let segment = detector.segment;
  if (turning && segment && segment.sign !== sign) {
    finishSegment(detector, rider, out);
    segment = null;
  }
  if (turning && !segment) {
    segment = {
      sign,
      angle: 0,
      startClimb: Math.sin(rider.travel),
      minSigma: rider.sigma,
      maxSigma: rider.sigma,
      peakSlip: 0,
      time: 0,
      speedSum: 0,
      quiet: 0,
    };
    detector.segment = segment;
  }
  if (segment) {
    if (Math.abs(rate) < TRICKS.turnEndRate) {
      segment.quiet += dt;
      if (segment.quiet >= TRICKS.turnEndHold) finishSegment(detector, rider, out);
    } else {
      segment.quiet = 0;
      segment.angle += Math.abs(rate) * dt;
      segment.time += dt;
      segment.speedSum += rider.speed * dt;
      segment.minSigma = Math.min(segment.minSigma, rider.sigma);
      segment.maxSigma = Math.max(segment.maxSigma, rider.sigma);
      segment.peakSlip = Math.max(segment.peakSlip, Math.abs(rider.slip));
    }
  }

  // Cutback: travel swings back toward the curl, then recovers to run down the line again.
  const forwardness = Math.cos(rider.travel);
  if (detector.cutbackPhase === -1 && forwardness > 0.5) detector.cutbackPhase = 0;
  if (detector.cutbackPhase === 0 && Math.abs(rider.travel) > TRICKS.cutbackReverse && u >= TRICKS.cutbackMinU && rider.speed >= TRICKS.cutbackSpeed) {
    detector.cutbackPhase = 1;
    detector.cutbackTimer = 0;
    detector.cutbackSpeedMin = rider.speed;
    detector.cutbackSign = Math.sign(rider.turnRate) || 1;
    detector.cutbackCounter = false;
  }
  if (detector.cutbackPhase === 1) {
    detector.cutbackTimer += dt;
    detector.cutbackSpeedMin = Math.min(detector.cutbackSpeedMin, rider.speed);
    // A real cutback rebounds with a turn the other way; holding one turn is just a loop.
    if (rider.turnRate * detector.cutbackSign < -TRICKS.turnMinRate) detector.cutbackCounter = true;
    if (detector.cutbackTimer > TRICKS.cutbackWindow) detector.cutbackPhase = -1;
    else if (Math.abs(rider.travel) < TRICKS.cutbackRecover) {
      detector.cutbackPhase = 0;
      if (detector.cutbackCounter && detector.cutbackCooldown <= 0 && detector.cutbackSpeedMin >= TRICKS.cutbackSpeed * 0.6) {
        detector.cutbackCooldown = TRICKS.cutbackCooldown;
        out.push({ key: 'cutback', kind: 'cutback', name: 'Cutback', base: SCORE.cutback, speed: rider.speed, quality: 1 });
      }
    }
  }
}

/** Interrupts any turn in progress (takeoff, wipeout). */
export function interruptTurns(detector: Detector) {
  detector.segment = null;
  detector.cutbackPhase = -1;
}

/** Completed half spins from a net rotation. Alternating inputs cancel out. */
export const completedHalfSpins = (spin: number) =>
  Math.min(SCORE.spins.length - 1, Math.floor((Math.abs(spin) + TRICKS.spinTolerance) / Math.PI));

export const completedFlips = (flip: number) =>
  Math.min(SCORE.flips.length - 1, Math.floor((Math.abs(flip) + TRICKS.flipTolerance) / (Math.PI * 2)));

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Builds the award for a landed jump, or null if it was too small to count. */
export function airAward(detector: Detector, air: AirSummary): TrickAward | null {
  const quality = air.quality === 'clean' ? 1 : SCORE.sketchy;
  const halfSpins = completedHalfSpins(air.spin);
  const flips = completedFlips(air.flip);
  const grabbed = air.grabTime >= TRICKS.grabMin;
  const aerial = air.kind === 'lip' && air.airTime >= TRICKS.aerialMinAir && air.height >= TRICKS.aerialMinHeight;
  if (!aerial) {
    if (air.airTime < TRICKS.hopMinAir || detector.hopCooldown > 0) return null;
    detector.hopCooldown = TRICKS.hopCooldown;
    return { key: 'hop', kind: 'hop', name: 'Hop', base: SCORE.hop, speed: air.speed, quality };
  }
  let name = flips > 0 ? `${flips === 2 ? 'double ' : ''}${air.flip < 0 ? 'front flip' : 'back flip'}` : 'air';
  if (halfSpins > 0) name += ` ${halfSpins * 180}`;
  if (grabbed) name = `grabbed ${name}`;
  if (air.quality === 'sketchy') name += ' (sketchy)';
  const grabPoints = grabbed
    ? SCORE.grab + SCORE.grabFull * saturate((air.grabTime - TRICKS.grabMin) / (TRICKS.grabFull - TRICKS.grabMin))
    : 0;
  const base =
    SCORE.aerial + SCORE.aerialPerSecond * air.airTime + SCORE.aerialPerMetre * Math.max(0, air.height) +
    SCORE.spins[halfSpins] + SCORE.flips[flips] + grabPoints;
  return {
    key: `air:${halfSpins}:${flips}:${grabbed ? 1 : 0}`,
    kind: flips > 0 ? 'air-flip' : halfSpins > 0 ? 'air-spin' : 'air',
    name: capitalize(name),
    base,
    speed: air.speed,
    quality,
  };
}
