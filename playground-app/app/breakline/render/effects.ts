// Spray, splashes, mist and the board's wake. Both pools are fixed-size and reused.

import * as THREE from 'three';
import { rng } from '../game/mathx.ts';
import { PALETTE } from './palette.ts';
import { PARTICLE_FRAGMENT, PARTICLE_VERTEX, WAKE_FRAGMENT, WAKE_VERTEX } from './shaders.ts';

export interface Emit {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spread: number;
  size: number;
  life: number;
  count: number;
}

export class Spray {
  readonly points: THREE.Points;
  private readonly capacity: number;
  private readonly position: Float32Array;
  private readonly velocity: Float32Array;
  private readonly size: Float32Array;
  private readonly alpha: Float32Array;
  private readonly age: Float32Array;
  private readonly life: Float32Array;
  private readonly baseSize: Float32Array;
  private cursor = 0;
  private readonly random = rng(7);
  private readonly material: THREE.ShaderMaterial;

  constructor(capacity: number) {
    this.capacity = capacity;
    this.position = new Float32Array(capacity * 3);
    this.velocity = new Float32Array(capacity * 3);
    this.size = new Float32Array(capacity);
    this.alpha = new Float32Array(capacity);
    this.age = new Float32Array(capacity).fill(1);
    this.life = new Float32Array(capacity).fill(1);
    this.baseSize = new Float32Array(capacity);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.position, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.material = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERTEX,
      fragmentShader: PARTICLE_FRAGMENT,
      uniforms: {
        uScale: { value: 300 },
        uColor: { value: new THREE.Color(PALETTE.foam) },
        uShade: { value: new THREE.Color('#b9dfe0') },
      },
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
  }

  setViewportHeight(pixels: number) {
    this.material.uniforms.uScale.value = pixels * 0.55;
  }

  emit(e: Emit) {
    const random = this.random;
    for (let n = 0; n < e.count; n += 1) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.capacity;
      const o = i * 3;
      this.position[o] = e.x + (random() - 0.5) * 0.2;
      this.position[o + 1] = e.y + (random() - 0.5) * 0.1;
      this.position[o + 2] = e.z + (random() - 0.5) * 0.2;
      this.velocity[o] = e.vx + (random() - 0.5) * e.spread;
      this.velocity[o + 1] = e.vy + (random() - 0.3) * e.spread;
      this.velocity[o + 2] = e.vz + (random() - 0.5) * e.spread;
      this.age[i] = 0;
      this.life[i] = e.life * (0.6 + random() * 0.8);
      this.baseSize[i] = e.size * (0.5 + random());
    }
  }

  update(dt: number) {
    const drag = Math.exp(-1.8 * dt);
    for (let i = 0; i < this.capacity; i += 1) {
      if (this.age[i] >= this.life[i]) {
        this.alpha[i] = 0;
        this.size[i] = 0;
        continue;
      }
      this.age[i] += dt;
      const o = i * 3;
      this.velocity[o] *= drag;
      this.velocity[o + 2] *= drag;
      this.velocity[o + 1] = this.velocity[o + 1] * drag - 9.8 * dt;
      this.position[o] += this.velocity[o] * dt;
      this.position[o + 1] += this.velocity[o + 1] * dt;
      this.position[o + 2] += this.velocity[o + 2] * dt;
      const t = this.age[i] / this.life[i];
      this.alpha[i] = Math.min(1, (1 - t) * 1.6) * 0.85;
      this.size[i] = this.baseSize[i] * (0.6 + t * 1.4);
    }
    const geometry = this.points.geometry;
    geometry.getAttribute('position').needsUpdate = true;
    geometry.getAttribute('size').needsUpdate = true;
    geometry.getAttribute('alpha').needsUpdate = true;
  }

  clear() {
    this.age.fill(1);
    this.life.fill(1);
    this.alpha.fill(0);
  }

  dispose() {
    this.points.geometry.dispose();
    this.material.dispose();
  }
}

const WAKE_POINTS = 40;
const WAKE_LIFE = 0.9;

/** A short foam ribbon trailing the board across the face. */
export class Wake {
  readonly mesh: THREE.Mesh;
  private readonly trail: { x: number; y: number; z: number; nx: number; ny: number; nz: number; sx: number; sz: number; age: number; strength: number }[] = [];
  private readonly positions: Float32Array;
  private readonly alpha: Float32Array;
  private readonly material: THREE.ShaderMaterial;
  private sinceSample = 0;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    this.positions = new Float32Array(WAKE_POINTS * 2 * 3);
    this.alpha = new Float32Array(WAKE_POINTS * 2);
    const uvs = new Float32Array(WAKE_POINTS * 2 * 2);
    const indices: number[] = [];
    for (let i = 0; i < WAKE_POINTS; i += 1) {
      uvs[i * 4] = i / WAKE_POINTS;
      uvs[i * 4 + 1] = 0;
      uvs[i * 4 + 2] = i / WAKE_POINTS;
      uvs[i * 4 + 3] = 1;
      if (i < WAKE_POINTS - 1) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      }
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    this.material = new THREE.ShaderMaterial({
      vertexShader: WAKE_VERTEX,
      fragmentShader: WAKE_FRAGMENT,
      uniforms: { uColor: { value: new THREE.Color(PALETTE.foam) }, uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  /** Records the board's contact point. `side` is the board's lateral axis on the surface. */
  record(dt: number, contact: boolean, x: number, y: number, z: number, nx: number, ny: number, nz: number, sx: number, sz: number, strength: number) {
    for (const point of this.trail) point.age += dt;
    this.sinceSample += dt;
    if (contact && this.sinceSample >= 1 / 40) {
      this.sinceSample = 0;
      this.trail.unshift({ x, y, z, nx, ny, nz, sx, sz, age: 0, strength });
      if (this.trail.length > WAKE_POINTS) this.trail.pop();
    }
    while (this.trail.length && this.trail[this.trail.length - 1].age > WAKE_LIFE) this.trail.pop();
    this.material.uniforms.uTime.value += dt;
    for (let i = 0; i < WAKE_POINTS; i += 1) {
      const point = this.trail[Math.min(i, this.trail.length - 1)];
      const o = i * 6;
      if (!point || i >= this.trail.length) {
        this.alpha[i * 2] = 0;
        this.alpha[i * 2 + 1] = 0;
        if (point) {
          for (let k = 0; k < 6; k += 3) {
            this.positions[o + k] = point.x;
            this.positions[o + k + 1] = point.y;
            this.positions[o + k + 2] = point.z;
          }
        }
        continue;
      }
      const width = 0.12 + point.age * 0.55;
      const lift = 0.04;
      this.positions[o] = point.x + point.sx * width + point.nx * lift;
      this.positions[o + 1] = point.y + point.ny * lift;
      this.positions[o + 2] = point.z + point.sz * width + point.nz * lift;
      this.positions[o + 3] = point.x - point.sx * width + point.nx * lift;
      this.positions[o + 4] = point.y + point.ny * lift;
      this.positions[o + 5] = point.z - point.sz * width + point.nz * lift;
      const fade = Math.pow(Math.max(0, 1 - point.age / WAKE_LIFE), 1.5) * Math.min(1, i / 2) * point.strength;
      this.alpha[i * 2] = fade * 0.6;
      this.alpha[i * 2 + 1] = fade * 0.6;
    }
    const geometry = this.mesh.geometry;
    geometry.getAttribute('position').needsUpdate = true;
    geometry.getAttribute('alpha').needsUpdate = true;
  }

  clear() {
    this.trail.length = 0;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
