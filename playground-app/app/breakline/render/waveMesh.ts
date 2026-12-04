// The visible wave: a grid that follows the curl, rebuilt each frame from the same sampling
// functions the board rides on. The throwing lip is a second, visual-only sheet.

import * as THREE from 'three';
import { RENDER, WAVE } from '../game/config.ts';
import { clamp, smoothstep, vec3 } from '../game/mathx.ts';
import { backPoint, columnAt, createColumn, createSample, curlPoint, flatsPoint, sampleFace, type WaveColumn } from '../game/wave.ts';

const BACK_ROWS = 14;
const FLAT_ROWS = 16;
const BACK_EXTENT = 20; // normalized by height
const FLAT_EXTENT = 72; // metres
const CURL_COLUMNS = 44;
const CURL_ROWS = 12;
const CURL_U_MIN = -3.2;
const CURL_U_MAX = 13;
export const OCEAN_LEVEL = 0.16;

function makeGrid(columns: number, rows: number) {
  const geometry = new THREE.BufferGeometry();
  const count = columns * rows;
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('foam', new THREE.BufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('face', new THREE.BufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage));
  const indices: number[] = [];
  for (let i = 0; i < columns - 1; i += 1) {
    for (let j = 0; j < rows - 1; j += 1) {
      const a = i * rows + j;
      const b = (i + 1) * rows + j;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  geometry.setIndex(indices);
  return geometry;
}

/** Normals by central differences across the grid (columns along +x, rows toward the shore). */
function computeGridNormals(positions: Float32Array, normals: Float32Array, columns: number, rows: number, flip: boolean) {
  for (let i = 0; i < columns; i += 1) {
    const i0 = Math.max(0, i - 1);
    const i1 = Math.min(columns - 1, i + 1);
    for (let j = 0; j < rows; j += 1) {
      const j0 = Math.max(0, j - 1);
      const j1 = Math.min(rows - 1, j + 1);
      const ax = (i1 * rows + j) * 3;
      const bx = (i0 * rows + j) * 3;
      const ar = (i * rows + j1) * 3;
      const br = (i * rows + j0) * 3;
      const cx = positions[ax] - positions[bx];
      const cy = positions[ax + 1] - positions[bx + 1];
      const cz = positions[ax + 2] - positions[bx + 2];
      const rx = positions[ar] - positions[br];
      const ry = positions[ar + 1] - positions[br + 1];
      const rz = positions[ar + 2] - positions[br + 2];
      // n = row x col
      let nx = ry * cz - rz * cy;
      let ny = rz * cx - rx * cz;
      let nz = rx * cy - ry * cx;
      const length = Math.hypot(nx, ny, nz) || 1;
      const sign = flip ? -1 : 1;
      nx = (nx / length) * sign;
      ny = (ny / length) * sign;
      nz = (nz / length) * sign;
      const o = (i * rows + j) * 3;
      normals[o] = nx;
      normals[o + 1] = ny;
      normals[o + 2] = nz;
    }
  }
}

/** Travelling swell and chop so the water around the wave is never still (visual only). */
function chop(x: number, z: number, time: number) {
  return (
    Math.sin(z * 0.21 - time * 1.5 + x * 0.03) * 0.5 +
    Math.sin(z * 0.37 + x * 0.11 - time * 2.2) * 0.3 +
    Math.sin(x * 0.83 + z * 0.55 - time * 3.1) * 0.2
  );
}

/**
 * Motion of the lip line itself. The top of the face, the back of the crest and the throwing curl
 * all share it, so the curl stays joined to the wave instead of moving on its own.
 */
function lipMotion(x: number, time: number, out: { y: number; z: number }) {
  // Bumps roll along the crest in the peel direction, so the lip visibly moves.
  const roll = Math.sin(x * 0.16 - time * 2.6) * 0.6 + Math.sin(x * 0.43 - time * 4.1 + 1.3) * 0.4;
  out.y = chop(x * 1.6, 9, time * 1.4) * 0.12 + roll * 0.26;
  out.z = Math.sin(x * 0.31 + time * 2.4) * 0.12 + roll * 0.15;
  return out;
}

/** Foam along the crest where the lip is throwing (0 behind the curl). */
const crestFoam = (column: WaveColumn) => (column.u < 0 ? 0 : clamp(column.throwAmount * 1.2, 0, 1) * 0.7);

/** Animated turbulence for broken whitewater (visual only). */
function churn(x: number, z: number, time: number) {
  return (
    Math.sin(x * 0.9 + time * 3.1 + Math.sin(z * 1.3 + time)) * 0.5 +
    Math.sin(x * 2.3 - time * 4.7 + z * 0.7) * 0.3 +
    Math.sin(z * 2.9 + time * 5.3 + x * 0.4) * 0.2
  );
}

export class WaveMesh {
  readonly body: THREE.Mesh;
  readonly curl: THREE.Mesh;
  private readonly columns: number;
  private readonly faceRows: number;
  private readonly rows: number;
  private readonly column: WaveColumn = createColumn();
  private readonly sample = createSample();
  private readonly point = vec3();
  private readonly lip = { y: 0, z: 0 };

  constructor(material: THREE.Material, quality: 'high' | 'low') {
    const settings = RENDER[quality];
    this.columns = settings.waveColumns;
    this.faceRows = settings.faceRows;
    this.rows = BACK_ROWS + this.faceRows + FLAT_ROWS;
    this.body = new THREE.Mesh(makeGrid(this.columns, this.rows), material);
    this.body.frustumCulled = false;
    this.curl = new THREE.Mesh(makeGrid(CURL_COLUMNS, CURL_ROWS), material);
    this.curl.frustumCulled = false;
  }

  update(curlX: number, time: number) {
    this.updateBody(curlX, time);
    this.updateCurl(curlX, time);
  }

  private updateBody(curlX: number, time: number) {
    const geometry = this.body.geometry;
    const positions = geometry.getAttribute('position').array as Float32Array;
    const foams = geometry.getAttribute('foam').array as Float32Array;
    const faces = geometry.getAttribute('face').array as Float32Array;
    const { columns, rows, faceRows } = this;
    const column = this.column;
    const sample = this.sample;
    sample.column = column;
    const point = this.point;
    const span = RENDER.waveUMax - RENDER.waveUMin;

    for (let i = 0; i < columns; i += 1) {
      const u = RENDER.waveUMin + (span * i) / (columns - 1);
      const x = curlX + u;
      columnAt(x, curlX, column);
      const h = column.height;
      const broken = column.broken;
      const crest = crestFoam(column);
      const lipMove = lipMotion(x, time, this.lip);
      const edgeX = Math.min(smoothstep(0, 4, i), smoothstep(columns - 1, columns - 5, i));
      for (let j = 0; j < rows; j += 1) {
        let foam = 0;
        let face = 0;
        if (j < BACK_ROWS) {
          const r = j / BACK_ROWS;
          const zn = -BACK_EXTENT * (1 - r) * (1 - r);
          backPoint(column, zn, point);
          face = 0.55 * Math.exp(zn * 1.4);
          foam = broken * 0.55 * Math.exp(zn * 0.8);
        } else if (j < BACK_ROWS + faceRows) {
          const sigma = 1 - (j - BACK_ROWS) / (faceRows - 1);
          sampleFace(x, sigma, curlX, sample);
          point.x = sample.position.x;
          point.y = sample.position.y;
          point.z = sample.position.z;
          face = sigma;
          foam = Math.max(broken, crest * smoothstep(0.9, 1, sigma));
        } else {
          const r = (j - BACK_ROWS - faceRows + 1) / FLAT_ROWS;
          const metres = FLAT_EXTENT * r * r;
          flatsPoint(column, metres, point);
          // Foam spreads out across the flats behind the curl.
          foam = broken * Math.exp(-metres / 26);
        }
        // Living surface. The ridden face moves only a few centimetres so the board never clips;
        // the back of the wave, the lip and the flats move more.
        if (j < BACK_ROWS) {
          // The back of the crest blends into the lip's motion as it reaches the top.
          const r = j / BACK_ROWS;
          const zn = point.z / h;
          const nearLip = smoothstep(-1.2, -0.1, zn);
          point.y += chop(point.x, point.z, time) * (0.08 + 0.3 * (1 - r)) * (1 - nearLip) + lipMove.y * nearLip;
          point.z += lipMove.z * nearLip;
        } else if (j < BACK_ROWS + faceRows) {
          const sigma = face;
          const lip = smoothstep(0.93, 1, sigma);
          point.y += chop(point.x * 1.6, sigma * 9, time * 1.4) * 0.035 * (1 - lip) + lipMove.y * lip;
          point.z += lipMove.z * lip;
        } else {
          const r = (j - BACK_ROWS - faceRows + 1) / FLAT_ROWS;
          point.y += chop(point.x, point.z, time) * (0.03 + 0.22 * r);
        }
        if (broken > 0.02) {
          const lift = broken * h * 0.08 * (j < BACK_ROWS + faceRows ? 1 : Math.exp(-(point.z - column.width) / 10));
          point.y += churn(point.x, point.z, time) * lift + lift * 0.6;
        }
        const edge = Math.min(edgeX, smoothstep(0, 3, j), smoothstep(rows - 1, rows - 4, j));
        point.y = OCEAN_LEVEL + (point.y - OCEAN_LEVEL) * edge;
        const o = (i * rows + j) * 3;
        positions[o] = point.x;
        positions[o + 1] = point.y;
        positions[o + 2] = point.z;
        foams[i * rows + j] = foam;
        faces[i * rows + j] = face;
      }
    }
    computeGridNormals(positions, geometry.getAttribute('normal').array as Float32Array, columns, rows, false);
    geometry.getAttribute('position').needsUpdate = true;
    geometry.getAttribute('normal').needsUpdate = true;
    geometry.getAttribute('foam').needsUpdate = true;
    geometry.getAttribute('face').needsUpdate = true;
  }

  private updateCurl(curlX: number, time: number) {
    const geometry = this.curl.geometry;
    const positions = geometry.getAttribute('position').array as Float32Array;
    const foams = geometry.getAttribute('foam').array as Float32Array;
    const faces = geometry.getAttribute('face').array as Float32Array;
    const column = this.column;
    const point = this.point;
    for (let i = 0; i < CURL_COLUMNS; i += 1) {
      const u = CURL_U_MIN + ((CURL_U_MAX - CURL_U_MIN) * i) / (CURL_COLUMNS - 1);
      const x = curlX + u;
      columnAt(x, curlX, column);
      for (let j = 0; j < CURL_ROWS; j += 1) {
        const a = j / (CURL_ROWS - 1);
        curlPoint(column, a, point);
        // The whole curl rides on the lip, so it moves exactly as the top of the face does.
        lipMotion(x, time, this.lip);
        point.y += this.lip.y;
        point.z += this.lip.z;
        if (u < 0.5) point.y += churn(point.x, point.z, time) * 0.12 * (1 - smoothstep(-3, 0.5, u)) * column.height;
        const o = (i * CURL_ROWS + j) * 3;
        positions[o] = point.x;
        positions[o + 1] = point.y;
        positions[o + 2] = point.z;
        // Starts with the same crest foam as the top of the face, so there is no colour seam.
        const base = crestFoam(column) * (1 - smoothstep(0, 0.4, a));
        foams[i * CURL_ROWS + j] = clamp(Math.max(base, smoothstep(0.55, 1, a) * 0.9) + (u < 0.5 ? 0.6 : 0) + column.broken, 0, 1);
        faces[i * CURL_ROWS + j] = 1;
      }
    }
    computeGridNormals(positions, geometry.getAttribute('normal').array as Float32Array, CURL_COLUMNS, CURL_ROWS, true);
    geometry.getAttribute('position').needsUpdate = true;
    geometry.getAttribute('normal').needsUpdate = true;
    geometry.getAttribute('foam').needsUpdate = true;
    geometry.getAttribute('face').needsUpdate = true;
  }

  dispose() {
    this.body.geometry.dispose();
    this.curl.geometry.dispose();
  }
}

/** Where the lip throws hardest, for curl mist particles. */
export const CURL_ZONE = { uMin: -2, uMax: WAVE.curlFullUntil };
