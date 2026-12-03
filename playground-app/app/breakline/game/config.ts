// Every tuning value for BREAKLINE lives here. Units are metres, seconds and radians.
//
// Coordinate system (see README.md):
//   +x runs along the beach in the direction the wave peels (the open face is ahead).
//   +y is up.
//   +z points toward the shore. The lip sits at z = 0 and the face falls away toward +z.
// The simulation runs in the wave's frame, so the breaking wave never travels in z.

export const SIM = {
  /** Fixed simulation step. Rendering interpolates between steps. */
  dt: 1 / 120,
  /** Frame time beyond this is dropped instead of simulated (bounded catch-up). */
  maxFrameTime: 0.1,
  maxStepsPerFrame: 12,
} as const;

export const SESSION = {
  length: 90,
  /** Seconds per countdown beat (3, 2, 1). The rider can steer throughout. */
  countdownBeat: 0.55,
  /** If the clock runs out mid-air, wait this long for the landing. */
  finishGrace: 3,
} as const;

// Size, steepness, peel speed, lip thickness and power differ per spot: see spots.ts.
export const WAVE = {
  /** Gradual sections along the beach: [amplitude (fraction), wavelength (m), phase]. Scaled per spot. */
  heightSections: [
    [0.17, 160, 0.4],
    [0.08, 63, 2.1],
  ],
  steepSections: [
    [0.24, 118, 1.3],
    [0.1, 49, 4.0],
  ],
  /** Profile exponent: higher keeps the bottom flatter and the top steeper. */
  profilePower: 3.0,
  /** Horizontal width of the face as a fraction of wave height. */
  widthMellow: 2.3,
  widthSteep: 1.02,
  /** Level of the flat water and back of the wave, as a fraction of height. */
  flatLevel: 0.07,
  troughWidth: 1.7,
  backDecay: 1.6,
  /** Next set of swell behind the wave (visual only). */
  backSwellOffset: 9,

  /** The curl speeds up when the rider runs too far ahead, keeping the action close. */
  catchUpStart: 48,
  catchUpRate: 0.28,
  catchUpMax: 7,

  /** Pocket: the steep, powerful section just ahead of the curl. */
  pocketLength: 16,
  /** Shoulder: the face weakens and softens far ahead of the curl. */
  shoulderStart: 42,
  shoulderLength: 60,
  shoulderMinHeight: 0.5,
  shoulderFadeStart: 112,
  shoulderFadeEnd: 132,
  /** Broken whitewater behind the curl. */
  brokenFloor: 0.22,
  brokenDecay: 9,
  brokenFadeStart: -34,
  brokenFadeEnd: -52,

  /** Lip curl (visual geometry only; never ridden). */
  curlSweep: 3.1,
  curlFullUntil: 1.5,
  curlFadeEnd: 10,
  feather: 0.05,
} as const;

export const RIDE = {
  gravity: 9.8,
  /** Arcade boost to gravity along the face, so drops and climbs feel bigger. */
  faceGravity: 1.45,
  /** Extra pull along the face while compressed (W). */
  compressGravity: 1.15,
  /** Height of the board above the sampled surface (visual offset). */
  boardOffset: 0.07,

  /** Wave power pushes the rider forward. a = power * thrust / max(speed, thrustFloor). */
  thrust: 56,
  thrustFloor: 5,
  compressThrust: 1.32,
  dragLinear: 0.11,
  dragQuadratic: 0.017,
  compressDrag: 0.8,
  stallDrag: 7,
  stallTurn: 1.35,
  maxSpeed: 25,
  minSpeed: 2.5,

  /** Turn rate (rad/s) at low and high speed, and how fast the board reaches it. */
  turnRateSlow: 2.9,
  turnRateFast: 1.85,
  turnSpeedRef: 18,
  turnResponse: 7.5,
  compressTurn: 0.88,
  /** How quickly the travel direction follows the board (fins and rail). */
  grip: 9,
  compressGrip: 1.3,
  lipGripLoss: 0.4,
  /** Speed lost per second per radian of slip: sharp turns scrub speed. */
  scrub: 0.55,
  compressScrub: 0.5,

  /** Beginner assist: with no steering, the board drifts toward a trim line. */
  trimHeading: 0.06,
  /** How strongly the trim line steers back toward trimFace. */
  trimFace: 0.55,
  trimFaceGain: 0.7,
  trimRate: 0.55,
  trimRange: 1.1,

  /** Lip and flats. */
  lipLaunchSpeed: 2.2,
  flatsLimit: -1.8,
  flatsReturn: 5,
  flatsWipeoutTime: 3.5,

  /** Whitewater just behind the curl. */
  whitewaterU: 0.8,
  whitewaterWarnU: 6,
  whitewaterDrag: 2.4,
  whitewaterPush: 7,
  whitewaterWipeoutTime: 1.25,

  /** Rail and lean visuals. */
  railMax: 0.95,
  railResponse: 9,
  compressResponse: 10,
} as const;

export const AIR = {
  gravity: 14,
  /** Hold Space up to this long for a full pop. */
  chargeTime: 0.45,
  popUp: 4.8,
  popNormal: 1.0,
  /** A release lower on the face gives a small hop only. */
  lipZone: 0.74,
  hopUp: 3.0,
  hopNormal: 0.8,
  /** Hitting the lip without a pop still sends you up a little. */
  lipPop: 0.25,
  /** Gentle horizontal steering of the flight back over the face. */
  reentryAssist: 2.2,
  reentryTarget: 0.6,

  spinAccel: 22,
  spinMax: 7.2,
  spinDamping: 6,
  flipAccel: 20,
  flipMax: 6.4,
  flipDamping: 6,
  grabRotation: 0.72,
  /** Released inputs let the board settle toward the landing at this rate (rad/s). */
  settleRate: 1.5,
  /** Fastest the flight frame may swing toward the landing (rad/s). */
  flightTurnRate: 5,
  settleSpinRate: 1.35,
  /** Settling only begins once the spin has slowed below this rate. */
  settleSpinBelow: 1.2,

  /** Landing tolerances (radians). */
  cleanTilt: 0.6,
  cleanYaw: 0.5,
  sketchyTilt: 1.0,
  sketchyYaw: 1.05,
  /** Landing backwards (switch) is sketchy within this angle of reverse. */
  switchYaw: 0.6,
  maxImpact: 17,
  cleanKeep: 0.96,
  sketchyKeep: 0.72,
  minAirTime: 0.06,
} as const;

export const WIPEOUT = {
  tumbleTime: 1.15,
  recoverTime: 0.55,
  /** Respawn ahead of the curl on a forgiving part of the face. */
  respawnU: 15,
  respawnFace: 0.48,
  respawnSpeed: 10.5,
  invulnerable: 1.4,
} as const;

export const TRICKS = {
  turnMinRate: 0.65,
  turnEndRate: 0.35,
  turnEndHold: 0.12,

  bottomTurnAngle: 1.05,
  bottomTurnMaxFace: 0.48,
  bottomTurnSpeed: 7,
  bottomTurnCooldown: 0.9,
  bottomTurnRearm: 0.62,

  topTurnAngle: 1.2,
  topTurnMinFace: 0.72,
  topTurnSpeed: 7,
  topTurnCooldown: 0.7,
  topTurnRearm: 0.46,
  snapSlip: 0.34,
  snapRate: 2.05,

  cutbackMinU: 8,
  cutbackReverse: 2.1,
  cutbackRecover: 0.75,
  cutbackWindow: 4.2,
  cutbackSpeed: 6.5,
  cutbackCooldown: 2.4,

  aerialMinAir: 0.55,
  aerialMinHeight: 0.6,
  hopMinAir: 0.22,
  hopCooldown: 1.4,
  /** Rotation counting tolerance: a spin within this of the next half turn counts. */
  spinTolerance: 0.62,
  flipTolerance: 0.8,
  grabMin: 0.3,
  grabFull: 1.0,
} as const;

export const SCORE = {
  bottomTurn: 150,
  bottomTurnPerRad: 90,
  topTurn: 240,
  snap: 400,
  cutback: 520,
  hop: 60,
  aerial: 500,
  aerialPerSecond: 140,
  aerialPerMetre: 70,
  /** Points by completed half spins: 180, 360, 540, 720, 900. */
  spins: [0, 350, 1100, 1800, 3000, 4200],
  flips: [0, 1600, 4400],
  grab: 250,
  grabFull: 450,
  /** Clearing something floating in the water. */
  hurdle: 420,
  sketchy: 0.5,

  /** Speed bonus: up to +maxSpeedBonus at fast speeds. */
  speedBonusFrom: 11,
  speedBonusRange: 12,
  maxSpeedBonus: 0.4,

  /** Combo multiplier: +linkStep per extra trick and +varietyStep per extra kind. */
  linkStep: 0.2,
  varietyStep: 0.15,
  maxMultiplier: 5,
  /** Controlled riding needed after the last trick before the combo banks. */
  bankDelay: 2.2,

  /** Repeats of the same trick pay less. The count decays one step every repeatDecay s. */
  repeatFactors: [1, 0.7, 0.45, 0.3, 0.18],
  repeatDecay: 8,
} as const;

export const CAMERA = {
  distance: 6.4,
  height: 2.3,
  shoreOffset: 3.2,
  lookAhead: 7,
  lookHeight: 0.9,
  followRate: 4.2,
  headingRate: 1.7,
  airHeadingRate: 0.5,
  airHeightRate: 1.6,
  maxYaw: 1.9,
  /** How much up/down-the-face motion steers the camera (0 ignores it, 1 follows it fully). */
  crossWeight: 0.35,
  clearance: 1.3,
  fov: 60,
  fovSpeedGain: 0.55,
  fovMaxGain: 9,
} as const;

export const OBSTACLES = {
  /** Seconds between new obstacles, and the most in the water at once. */
  spawnMin: 3,
  spawnMax: 5.4,
  firstSpawn: 2,
  maxAlive: 4,
  /** Spawn this far ahead of the rider (m), never closer than minU ahead of the curl. */
  aheadMin: 34,
  aheadMax: 62,
  minU: 14,
  minSpacing: 9,
  /** Placement up the face (sigma). */
  sigmaMin: 0.12,
  sigmaMax: 0.72,
  /** Extra reach of the board and rider around an obstacle (m). */
  riderRadius: 0.38,
  /** Clear zone around a respawn (m). */
  respawnClear: 14,
} as const;

export const RENDER = {
  high: { pixelRatio: 2, waveColumns: 170, faceRows: 44, particles: 1500, antialias: true },
  low: { pixelRatio: 1, waveColumns: 96, faceRows: 26, particles: 600, antialias: false },
  waveUMin: -54,
  waveUMax: 134,
} as const;
