// The procedural wave. One model drives both the visible mesh and the board contact.
//
// Coordinates (wave frame, metres): +x along the beach in the peel direction, +y up, +z toward shore.
// The lip line sits at z = 0. The rideable face falls from the lip toward +z, through the trough,
// and onto the flats. The curl peels along +x at `curlX`.
//
// Each column of the wave (a fixed x) has a cross-section that is a heightfield in z, so the
// rideable surface is always continuous and never overhangs. The throwing lip is separate,
// visual-only geometry returned by `curlPoint`.
//
// Riders use stable local coordinates:
//   x      - position along the beach (u = x - curlX is the distance ahead of the curl)
//   sigma  - position up the face: 0 at the base of the face, 1 at the lip, negative in the
//            trough and out on the flats. Distance in metres = sigma * faceArc(column).

import { WAVE } from './config.ts';
import { clamp, lerp, saturate, smoothstep, type Vec3 } from './mathx.ts';
import { DEFAULT_SPOT, spotById, type SpotWave } from './spots.ts';

/**
 * The active spot's wave tuning. One wave is ridden at a time, so the simulation and the renderer
 * share this; the world sets it when the spot changes.
 */
const active: SpotWave = { ...spotById(DEFAULT_SPOT).wave };

export function setWaveSpot(wave: SpotWave) {
  Object.assign(active, wave);
}

export const waveSpot = (): Readonly<SpotWave> => active;

const STEEP_LEVELS = 9;
const TABLE_SIZE = 97;

interface ProfileTable {
  width: number;
  /** Normalized arc length of the face (height = 1). */
  arc: number;
  zn: Float64Array;
  hn: Float64Array;
  slope: Float64Array;
}

const F = WAVE.flatLevel;

function faceHeight(zn: number, width: number) {
  const t = clamp(1 - zn / width, 0, 1);
  return F + (1 - F) * Math.pow(t, WAVE.profilePower);
}

function faceSlope(zn: number, width: number) {
  const t = clamp(1 - zn / width, 0, 1);
  // -dh/dz, positive: the face rises toward the lip.
  return ((1 - F) * WAVE.profilePower * Math.pow(t, WAVE.profilePower - 1)) / width;
}

function buildTable(steep: number): ProfileTable {
  const width = lerp(WAVE.widthMellow, WAVE.widthSteep, steep);
  const steps = 2400;
  const cumulative = new Float64Array(steps + 1);
  // Integrate arc length from the base of the face (zn = width) up to the lip (zn = 0).
  for (let i = 1; i <= steps; i += 1) {
    const zA = width * (1 - (i - 1) / steps);
    const zB = width * (1 - i / steps);
    const dh = faceHeight(zB, width) - faceHeight(zA, width);
    cumulative[i] = cumulative[i - 1] + Math.hypot(zA - zB, dh);
  }
  const arc = cumulative[steps];
  const zn = new Float64Array(TABLE_SIZE);
  const hn = new Float64Array(TABLE_SIZE);
  const slope = new Float64Array(TABLE_SIZE);
  let cursor = 0;
  for (let j = 0; j < TABLE_SIZE; j += 1) {
    const target = (j / (TABLE_SIZE - 1)) * arc;
    while (cursor < steps && cumulative[cursor + 1] < target) cursor += 1;
    const span = cumulative[cursor + 1] - cumulative[cursor] || 1;
    const f = clamp((target - cumulative[cursor]) / span, 0, 1);
    const z = width * (1 - (cursor + f) / steps);
    zn[j] = z;
    hn[j] = faceHeight(z, width);
    slope[j] = Math.atan(faceSlope(z, width));
  }
  return { width, arc, zn, hn, slope };
}

const TABLES: ProfileTable[] = Array.from({ length: STEEP_LEVELS }, (_, i) => buildTable(i / (STEEP_LEVELS - 1)));

function sections(x: number, list: readonly (readonly number[])[]) {
  let total = 0;
  for (const [amplitude, wavelength, phase] of list) total += amplitude * Math.sin((x / wavelength) * Math.PI * 2 + phase);
  return total;
}

/** Everything about one cross-section of the wave at a given x. */
export interface WaveColumn {
  x: number;
  /** Distance ahead of the curl. Negative is the broken section. */
  u: number;
  height: number;
  steep: number;
  /** Face width in metres (lip to base of face, horizontally). */
  width: number;
  /** Face arc length in metres (base to lip). */
  faceArc: number;
  /** 0 on the open face, 1 fully broken whitewater. */
  broken: number;
  /** 0..1 how hard the lip is throwing here (curl size). */
  throwAmount: number;
  /** 0..1 forward push the wave gives a rider here. */
  power: number;
  /** Interpolation between the two neighbouring steepness tables. */
  tableA: ProfileTable;
  tableB: ProfileTable;
  tableMix: number;
}

export type WaveState = 'flats' | 'face' | 'pocket' | 'shoulder' | 'lip' | 'whitewater';

export interface WaveSample {
  position: Vec3;
  normal: Vec3;
  /** Unit tangent pointing up the face (toward the lip). */
  up: Vec3;
  /** Slope angle of the face from horizontal (radians). */
  slope: number;
  sigma: number;
  /** Cross-shore position relative to the lip line (metres). */
  z: number;
  /** Local water motion in the wave frame (m/s). */
  flow: Vec3;
  state: WaveState;
  column: WaveColumn;
}

export function createSample(): WaveSample {
  return {
    position: { x: 0, y: 0, z: 0 },
    normal: { x: 0, y: 1, z: 0 },
    up: { x: 0, y: 0, z: -1 },
    slope: 0,
    sigma: 0,
    z: 0,
    flow: { x: 0, y: 0, z: 0 },
    state: 'face',
    column: null as unknown as WaveColumn,
  };
}

export function createColumn(): WaveColumn {
  return {
    x: 0, u: 0, height: 1, steep: 0, width: 1, faceArc: 1, broken: 0, throwAmount: 0, power: 0,
    tableA: TABLES[0], tableB: TABLES[0], tableMix: 0,
  };
}

/** Base section height along the beach, before curl and shoulder effects. */
export function sectionHeight(x: number) {
  return active.baseHeight * (1 + active.heightVariation * sections(x, WAVE.heightSections));
}

export function sectionSteepness(x: number) {
  return saturate(active.steepBase + active.steepVariation * sections(x, WAVE.steepSections));
}

/** Fills `out` with the cross-section at x for a curl at curlX. */
export function columnAt(x: number, curlX: number, out: WaveColumn = createColumn()): WaveColumn {
  const u = x - curlX;
  const shoulder = smoothstep(WAVE.shoulderStart, WAVE.shoulderStart + WAVE.shoulderLength, u);
  const shoulderFade = 1 - smoothstep(WAVE.shoulderFadeStart, WAVE.shoulderFadeEnd, u);
  const broken = u >= 0 ? 0 : 1 - Math.exp(u / 2.2);
  const brokenHeight = u >= 0 ? 1 : WAVE.brokenFloor + (1 - WAVE.brokenFloor) * Math.exp(u / WAVE.brokenDecay);
  const brokenFade = 1 - smoothstep(WAVE.brokenFadeStart, WAVE.brokenFadeEnd, u);
  const heightScale = lerp(1, WAVE.shoulderMinHeight, shoulder) * shoulderFade * brokenHeight * brokenFade;
  const height = Math.max(0.05, sectionHeight(x) * heightScale);

  const pocket = u >= -2 ? 1 - smoothstep(2, WAVE.pocketLength, u) : 0;
  let steep = sectionSteepness(x) + active.pocketSteepBoost * pocket - 0.4 * shoulder;
  steep = lerp(steep, 0, broken);
  steep = saturate(steep);

  const level = steep * (STEEP_LEVELS - 1);
  const index = Math.min(STEEP_LEVELS - 2, Math.floor(level));
  const mix = level - index;
  const tableA = TABLES[index];
  const tableB = TABLES[index + 1];

  const curl = u < -3 ? 0 : u < WAVE.curlFullUntil ? smoothstep(-3, -0.5, u) : 1 - smoothstep(WAVE.curlFullUntil, WAVE.curlFadeEnd, u);
  out.x = x;
  out.u = u;
  out.height = height;
  out.steep = steep;
  out.width = lerp(tableA.width, tableB.width, mix) * height;
  out.faceArc = lerp(tableA.arc, tableB.arc, mix) * height;
  out.broken = broken;
  out.throwAmount = u < -3 ? 0 : Math.max(curl, WAVE.feather * shoulderFade);
  out.power = u < 0 ? 0.25 : lerp(1, 0.32, smoothstep(WAVE.shoulderStart - 10, WAVE.shoulderStart + WAVE.shoulderLength, u));
  out.tableA = tableA;
  out.tableB = tableB;
  out.tableMix = mix;
  return out;
}

function tableLookup(table: ProfileTable, sigma: number, field: 'zn' | 'hn' | 'slope') {
  const position = clamp(sigma, 0, 1) * (TABLE_SIZE - 1);
  const i = Math.min(TABLE_SIZE - 2, Math.floor(position));
  const f = position - i;
  const data = table[field];
  return data[i] + (data[i + 1] - data[i]) * f;
}

function columnLookup(column: WaveColumn, sigma: number, field: 'zn' | 'hn' | 'slope') {
  return lerp(tableLookup(column.tableA, sigma, field), tableLookup(column.tableB, sigma, field), column.tableMix);
}

/** Normalized height of the trough and flats in front of the face (zn beyond the face width). */
function troughHeight(zn: number, widthN: number) {
  const t = (zn - widthN) / WAVE.troughWidth;
  if (t <= 0) return F;
  if (t >= 1) return F;
  const s = Math.sin(Math.PI * t);
  return F - F * s * s;
}

function backHeight(zn: number) {
  // The next sets lining up behind the wave (visual only; the back is never ridden).
  const swell =
    active.backSwellHeight * Math.exp(-(((zn + WAVE.backSwellOffset) / 2.8) ** 2)) +
    active.backSwellHeight * 0.65 * Math.exp(-(((zn + WAVE.backSwellOffset * 1.9) / 3.2) ** 2));
  return F + (1 - F) * Math.exp(zn / WAVE.backDecay) + swell;
}

/**
 * Height of the rideable surface (no curl) at cross-shore position z for a column.
 * This is the heightfield used for landings, the camera and the mesh.
 */
export function heightInColumn(column: WaveColumn, z: number) {
  const h = column.height;
  const zn = z / h;
  if (zn < 0) return backHeight(zn) * h;
  const widthN = column.width / h;
  if (zn <= widthN) return columnLookup(column, sigmaInColumn(column, z), 'hn') * h;
  return troughHeight(zn, widthN) * h;
}

/** Inverse of the face mapping: the face coordinate sigma at cross-shore position z. */
export function sigmaInColumn(column: WaveColumn, z: number) {
  const h = column.height;
  const widthN = column.width / h;
  const zn = z / h;
  if (zn <= 0) return 1;
  if (zn >= widthN) {
    const arcN = column.faceArc / h;
    return -(zn - widthN) / arcN;
  }
  // zn decreases monotonically with sigma; bisect.
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 22; i += 1) {
    const mid = (lo + hi) / 2;
    if (columnLookup(column, mid, 'zn') > zn) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

const flatsSlope = (column: WaveColumn, zn: number) => {
  const widthN = column.width / column.height;
  const t = (zn - widthN) / WAVE.troughWidth;
  if (t <= 0 || t >= 1) return 0;
  // -dh/dz of F - F sin^2(pi t)
  return (F * Math.PI * Math.sin(2 * Math.PI * t)) / WAVE.troughWidth;
};

/**
 * The shared sampling function: the rideable surface at (x, sigma).
 * Fills and returns `out`. Also used by the renderer for the face rows of the mesh.
 */
export function sampleFace(x: number, sigma: number, curlX: number, out: WaveSample = createSample()): WaveSample {
  const column = columnAt(x, curlX, out.column ?? createColumn());
  const h = column.height;
  let zn: number;
  let hn: number;
  let slope: number;
  if (sigma >= 0) {
    const s = Math.min(sigma, 1);
    zn = columnLookup(column, s, 'zn');
    hn = columnLookup(column, s, 'hn');
    slope = columnLookup(column, s, 'slope');
  } else {
    const arcN = column.faceArc / h;
    zn = column.width / h - sigma * arcN;
    hn = troughHeight(zn, column.width / h);
    slope = Math.atan(flatsSlope(column, zn));
  }
  const cos = Math.cos(slope);
  const sin = Math.sin(slope);
  out.position.x = x;
  out.position.y = hn * h;
  out.position.z = zn * h;
  // The face rises toward -z, so up the face is (0, sin, -cos) and the outward normal is (0, cos, sin).
  out.up.x = 0;
  out.up.y = sin;
  out.up.z = -cos;
  out.normal.x = 0;
  out.normal.y = cos;
  out.normal.z = sin;
  out.slope = slope;
  out.sigma = sigma;
  out.z = zn * h;
  out.column = column;

  // Water flows up the face in the wave frame, strongest in the pocket.
  const flowSpeed = sigma > 0 ? 2.2 * column.power * saturate(sigma * 3) : -3;
  out.flow.x = column.u < 0 ? 2.5 : 0;
  out.flow.y = out.up.y * flowSpeed;
  out.flow.z = out.up.z * flowSpeed;

  if (column.u < 0.8) out.state = 'whitewater';
  else if (sigma < -0.12) out.state = 'flats';
  else if (sigma > 0.92) out.state = 'lip';
  else if (column.u < WAVE.pocketLength) out.state = 'pocket';
  else if (column.u > WAVE.shoulderStart) out.state = 'shoulder';
  else out.state = 'face';
  return out;
}

/** Height of the rideable surface at world (x, z). */
export function surfaceHeight(x: number, z: number, curlX: number, column: WaveColumn = createColumn()) {
  return heightInColumn(columnAt(x, curlX, column), z);
}

/** A point on the back of the wave (z < 0), for the mesh. */
export function backPoint(column: WaveColumn, zn: number, out: Vec3) {
  out.x = column.x;
  out.y = backHeight(zn) * column.height;
  out.z = zn * column.height;
  return out;
}

/** A point on the flats beyond the trough, given metres beyond the base of the face. */
export function flatsPoint(column: WaveColumn, metres: number, out: Vec3) {
  const z = column.width + metres;
  out.x = column.x;
  out.z = z;
  out.y = troughHeight(z / column.height, column.width / column.height) * column.height;
  return out;
}

/** Slope angle at the top of the face, where the curl begins. */
export function lipSlope(column: WaveColumn) {
  return columnLookup(column, 1, 'slope');
}

/**
 * Visual-only point on the throwing lip. `a` runs 0 (lip) to 1 (curl tip).
 * The rideable surface never includes these points.
 */
export function curlPoint(column: WaveColumn, a: number, out: Vec3) {
  const t = column.throwAmount;
  const h = column.height;
  // The lip leaves nearly vertical and pitches forward over the face rather than rising above it.
  const theta0 = Math.max(lipSlope(column), 1.3);
  const radius = Math.max(0.02, active.curlRadius * h * (0.25 + 0.75 * t));
  const sweep = WAVE.curlSweep * Math.pow(t, 0.8) * a;
  const alpha = theta0 + sweep;
  out.x = column.x;
  out.z = -radius * (Math.sin(alpha) - Math.sin(theta0));
  out.y = h + radius * (Math.cos(theta0) - Math.cos(alpha));
  return out;
}
