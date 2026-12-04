// Sky, the open ocean and the coast for the current spot. The coast bends into a bay ahead of the
// rider, so the land sits in the background of the ride while open sea runs to the horizon on the
// other side. Terrain, trees, houses and lifeguard towers are functions of world x, so nothing slides
// as the camera follows the rider. Big landmarks (lighthouse, pier) sit far ahead of the camera.

import * as THREE from 'three';
import { OCEAN_FRAGMENT, OCEAN_VERTEX, SKY_FRAGMENT, SKY_VERTEX } from './shaders.ts';
import { POOL_BACK_WALL, type Land, type SpotTheme, type TreeKind } from './spotThemes.ts';
import { OCEAN_LEVEL } from './waveMesh.ts';

const STRIP = 2400;
const STRIP_STEPS = 200;
const TREE_SPACING = 17;
const TREE_COUNT = 110;
const HOUSE_SPACING = 31;
const HOUSE_COUNT = 70;
const TOWER_SPACING = 260;
const TOWER_COUNT = 6;
const POOL_LIGHT_SPACING = 70;
const POOL_LIGHT_COUNT = 24;

const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

function ridge(x: number, scale: number, seed: number) {
  return (
    Math.sin(x / (scale * 1.0) + seed) * 0.5 +
    Math.sin(x / (scale * 0.47) + seed * 2.3) * 0.3 +
    Math.sin(x / (scale * 0.21) + seed * 4.1) * 0.2
  );
}

export type Shore = SpotTheme['shore'];

/** The waterline. Ahead of the camera the coast curves in toward the wave, forming a bay. Matches the ocean shader. */
export function shoreline(x: number, cameraX: number, shore: Shore) {
  const ahead = x - cameraX;
  const t = Math.min(1, Math.max(0, (ahead - 120) / 600));
  const bend = t * t * (3 - 2 * t);
  return shore.base - shore.bend * bend + Math.sin(x / 90) * shore.wobble;
}

interface Row {
  /** Distance inland from the waterline (metres). Negative is seaward. */
  inland: number;
  height: (x: number) => number;
}

interface StripSpec {
  color: string;
  rows: Row[];
  /** Unlit and see-through (the foam line). */
  foam?: boolean;
}

interface LandSpec {
  strips: StripSpec[];
  /** Inland bands where trees and houses stand. */
  treeBand: [number, number];
  houseBand: [number, number];
}

const flat = (value: number) => () => value;

/** Terrain for each kind of coast, from the waterline inland. */
function landFor(land: Land, ground: SpotTheme['ground']): LandSpec {
  const sandLevel = (x: number) => 0.9 + ridge(x, 40, 1) * 0.15;
  const shoreBreak: StripSpec = {
    color: '#f4fbf8',
    foam: true,
    rows: [
      { inland: -9, height: flat(OCEAN_LEVEL + 0.06) },
      { inland: -2, height: flat(OCEAN_LEVEL + 0.12) },
    ],
  };
  const wet: StripSpec = {
    color: ground.wetSand,
    rows: [
      { inland: -4, height: flat(OCEAN_LEVEL - 0.05) },
      { inland: 8, height: (x) => sandLevel(x) - 0.4 },
    ],
  };
  switch (land) {
    case 'bluffs': {
      const top = (x: number) => 27 + ridge(x, 60, 3) * 7;
      return {
        strips: [
          shoreBreak,
          wet,
          { color: ground.sand, rows: [{ inland: 8, height: (x) => sandLevel(x) - 0.4 }, { inland: 18, height: sandLevel }, { inland: 24, height: flat(1.8) }] },
          // Sandstone bluffs straight up from a narrow beach.
          { color: ground.dune, rows: [{ inland: 24, height: flat(1.8) }, { inland: 27, height: (x) => 12 + ridge(x, 40, 2) * 4 }, { inland: 36, height: top }] },
          { color: ground.scrub, rows: [{ inland: 36, height: top }, { inland: 150, height: (x) => 34 + ridge(x, 80, 5) * 8 }] },
          { color: ground.hillNear, rows: [{ inland: 150, height: (x) => 34 + ridge(x, 80, 5) * 8 }, { inland: 330, height: (x) => 110 + ridge(x, 120, 6) * 50 }, { inland: 430, height: (x) => 80 + ridge(x, 150, 7) * 20 }] },
          { color: ground.hillFar, rows: [{ inland: 430, height: (x) => 80 + ridge(x, 150, 7) * 20 }, { inland: 720, height: (x) => 280 + ridge(x, 260, 8) * 120 }, { inland: 900, height: (x) => 200 + ridge(x, 300, 9) * 40 }] },
        ],
        treeBand: [44, 140],
        houseBand: [0, 0],
      };
    }
    case 'headland': {
      // A wide beach under a tall headland: steep cliffs up to a high, flat top.
      const top = (x: number) => 62 + ridge(x, 70, 3) * 12;
      return {
        strips: [
          shoreBreak,
          wet,
          { color: ground.sand, rows: [{ inland: 8, height: (x) => sandLevel(x) - 0.4 }, { inland: 40, height: sandLevel }, { inland: 50, height: flat(2.2) }] },
          { color: ground.dune, rows: [{ inland: 50, height: flat(2.2) }, { inland: 54, height: (x) => 24 + ridge(x, 40, 2) * 8 }, { inland: 66, height: top }] },
          { color: ground.scrub, rows: [{ inland: 66, height: top }, { inland: 180, height: (x) => 70 + ridge(x, 90, 5) * 10 }] },
          { color: ground.hillNear, rows: [{ inland: 180, height: (x) => 70 + ridge(x, 90, 5) * 10 }, { inland: 380, height: (x) => 120 + ridge(x, 140, 6) * 40 }, { inland: 480, height: (x) => 100 + ridge(x, 160, 7) * 20 }] },
          { color: ground.hillFar, rows: [{ inland: 480, height: (x) => 100 + ridge(x, 160, 7) * 20 }, { inland: 760, height: (x) => 240 + ridge(x, 260, 8) * 90 }, { inland: 950, height: (x) => 180 + ridge(x, 300, 9) * 30 }] },
        ],
        treeBand: [110, 180],
        houseBand: [72, 110],
      };
    }
    case 'tropical':
      return {
        strips: [
          shoreBreak,
          wet,
          { color: ground.sand, rows: [{ inland: 8, height: (x) => sandLevel(x) - 0.4 }, { inland: 32, height: sandLevel }, { inland: 46, height: (x) => 1.7 + ridge(x, 24, 5) * 0.3 }] },
          { color: ground.scrub, rows: [{ inland: 46, height: (x) => 1.7 + ridge(x, 24, 5) * 0.3 }, { inland: 80, height: flat(2.6) }, { inland: 170, height: (x) => 5 + ridge(x, 50, 4) * 1.5 }] },
          // The green wall of mountains behind the North Shore.
          { color: ground.hillNear, rows: [{ inland: 170, height: (x) => 5 + ridge(x, 50, 4) * 1.5 }, { inland: 300, height: (x) => 45 + ridge(x, 90, 5) * 25 }, { inland: 430, height: (x) => 200 + ridge(x, 140, 6) * 90 }] },
          { color: ground.hillFar, rows: [{ inland: 430, height: (x) => 200 + ridge(x, 140, 6) * 90 }, { inland: 660, height: (x) => 430 + ridge(x, 230, 7) * 170 }, { inland: 900, height: (x) => 320 + ridge(x, 300, 8) * 60 }] },
        ],
        treeBand: [40, 150],
        houseBand: [56, 120],
      };
    case 'peninsula':
      return {
        strips: [
          shoreBreak,
          wet,
          // A wide, flat Southern California beach.
          { color: ground.sand, rows: [{ inland: 8, height: (x) => sandLevel(x) - 0.4 }, { inland: 44, height: sandLevel }, { inland: 72, height: flat(1.3) }] },
          { color: ground.scrub, rows: [{ inland: 72, height: flat(1.3) }, { inland: 150, height: flat(1.6) }] },
          { color: ground.hillNear, rows: [{ inland: 150, height: flat(1.6) }, { inland: 420, height: flat(4) }, { inland: 700, height: (x) => 50 + ridge(x, 120, 5) * 22 }] },
          { color: ground.hillFar, rows: [{ inland: 700, height: (x) => 50 + ridge(x, 120, 5) * 22 }, { inland: 1000, height: (x) => 120 + ridge(x, 220, 6) * 60 }, { inland: 1200, height: (x) => 90 + ridge(x, 260, 7) * 20 }] },
        ],
        treeBand: [70, 150],
        houseBand: [76, 140],
      };
    case 'barrier':
      return {
        strips: [
          shoreBreak,
          wet,
          { color: ground.sand, rows: [{ inland: 8, height: (x) => sandLevel(x) - 0.4 }, { inland: 26, height: sandLevel }, { inland: 34, height: flat(1.4) }] },
          // Low dunes with sea oats, then a flat barrier island under maritime forest.
          { color: ground.dune, rows: [{ inland: 34, height: flat(1.4) }, { inland: 42, height: (x) => 3.2 + ridge(x, 22, 3) * 0.9 }, { inland: 52, height: flat(2.2) }] },
          { color: ground.scrub, rows: [{ inland: 52, height: flat(2.2) }, { inland: 66, height: flat(2) }] },
          { color: ground.hillNear, rows: [{ inland: 66, height: flat(2) }, { inland: 200, height: (x) => 7 + ridge(x, 40, 2) * 2.5 }, { inland: 420, height: (x) => 9 + ridge(x, 60, 4) * 2 }] },
          { color: ground.hillFar, rows: [{ inland: 420, height: (x) => 9 + ridge(x, 60, 4) * 2 }, { inland: 900, height: (x) => 16 + ridge(x, 120, 5) * 5 }] },
        ],
        treeBand: [54, 130],
        houseBand: [60, 112],
      };
    case 'pool':
      return {
        strips: [
          shoreBreak,
          // A concrete beach ramp and deck, then lawns.
          { color: ground.wetSand, rows: [{ inland: -4, height: flat(OCEAN_LEVEL - 0.05) }, { inland: 8, height: flat(1.05) }] },
          { color: ground.sand, rows: [{ inland: 8, height: flat(1.05) }, { inland: 22, height: flat(1.1) }] },
          { color: ground.scrub, rows: [{ inland: 22, height: flat(1.1) }, { inland: 140, height: flat(1.3) }] },
          { color: ground.hillNear, rows: [{ inland: 140, height: flat(1.3) }, { inland: 600, height: (x) => 4 + ridge(x, 60, 3) * 2 }, { inland: 900, height: (x) => 40 + ridge(x, 140, 5) * 20 }] },
          { color: ground.hillFar, rows: [{ inland: 900, height: (x) => 40 + ridge(x, 140, 5) * 20 }, { inland: 1400, height: (x) => 170 + ridge(x, 260, 6) * 80 }] },
          // The far side: back wall, deck, lawn and distant hills (inland is negative: seaward of the beach).
          {
            color: ground.hillFar,
            rows: [
              { inland: -2600, height: (x) => 160 + ridge(x, 260, 9) * 70 },
              { inland: -1500, height: (x) => 40 + ridge(x, 160, 8) * 15 },
              { inland: -560, height: flat(2.2) },
            ],
          },
          { color: ground.scrub, rows: [{ inland: -560, height: flat(2.2) }, { inland: POOL_BACK_WALL - 96 - 9, height: flat(1.75) }] },
          {
            color: ground.sand,
            rows: [
              { inland: POOL_BACK_WALL - 96 - 9, height: flat(1.75) },
              { inland: POOL_BACK_WALL - 96 - 0.4, height: flat(1.75) },
              { inland: POOL_BACK_WALL - 96, height: flat(-1.2) },
            ],
          },
        ],
        treeBand: [26, 120],
        houseBand: [60, 130],
      };
    case 'bay':
    default: {
      const duneTop = (x: number) => 3.2 + ridge(x, 30, 2) * 1;
      return {
        strips: [
          shoreBreak,
          wet,
          { color: ground.sand, rows: [{ inland: 8, height: (x) => sandLevel(x) - 0.4 }, { inland: 30, height: sandLevel }, { inland: 48, height: (x) => 1.6 + ridge(x, 24, 5) * 0.4 }] },
          { color: ground.dune, rows: [{ inland: 48, height: (x) => 1.6 + ridge(x, 24, 5) * 0.4 }, { inland: 62, height: duneTop }, { inland: 80, height: (x) => 3 + ridge(x, 50, 4) * 1.2 }] },
          { color: ground.scrub, rows: [{ inland: 80, height: (x) => 3 + ridge(x, 50, 4) * 1.2 }, { inland: 120, height: (x) => 6 + ridge(x, 70, 6) * 3 }] },
          { color: ground.hillNear, rows: [{ inland: 120, height: (x) => 6 + ridge(x, 70, 6) * 3 }, { inland: 210, height: (x) => 34 + ridge(x, 120, 5) * 20 }, { inland: 300, height: (x) => 22 + ridge(x, 150, 6) * 12 }] },
          { color: ground.hillFar, rows: [{ inland: 300, height: flat(14) }, { inland: 560, height: (x) => 120 + ridge(x, 280, 7) * 70 }, { inland: 760, height: (x) => 80 + ridge(x, 320, 8) * 30 }] },
        ],
        treeBand: [34, 60],
        houseBand: [66, 96],
      };
    }
  }
}

/** A long strip of terrain built from rows that follow the curving shoreline. */
class Strip {
  readonly mesh: THREE.Mesh;
  private readonly rows: Row[];

  constructor(material: THREE.Material, rows: Row[]) {
    this.rows = rows;
    const geometry = new THREE.BufferGeometry();
    const count = (STRIP_STEPS + 1) * rows.length;
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const indices: number[] = [];
    for (let i = 0; i < STRIP_STEPS; i += 1) {
      for (let j = 0; j < rows.length - 1; j += 1) {
        const a = i * rows.length + j;
        const b = (i + 1) * rows.length + j;
        // Counter-clockwise seen from above, so the terrain faces the sky.
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    geometry.setIndex(indices);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
  }

  update(cameraX: number, shore: Shore) {
    const geometry = this.mesh.geometry;
    const positions = geometry.getAttribute('position').array as Float32Array;
    const step = STRIP / STRIP_STEPS;
    const start = Math.floor((cameraX - STRIP * 0.35) / step) * step;
    for (let i = 0; i <= STRIP_STEPS; i += 1) {
      const x = start + i * step;
      const line = shoreline(x, cameraX, shore);
      for (let j = 0; j < this.rows.length; j += 1) {
        const o = (i * this.rows.length + j) * 3;
        positions[o] = x;
        positions[o + 1] = this.rows[j].height(x);
        positions[o + 2] = line + this.rows[j].inland;
      }
    }
    geometry.getAttribute('position').needsUpdate = true;
    geometry.computeVertexNormals();
  }

  dispose() {
    this.mesh.geometry.dispose();
  }
}

/** Merges copies of a geometry rotated around y into one non-indexed geometry. */
function mergeRotated(source: THREE.BufferGeometry, copies: number, offset: number) {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < copies; k += 1) {
    const part = source.clone();
    part.rotateY((k / copies) * Math.PI * 2 + offset);
    parts.push(part);
  }
  const merged = mergePositions(parts);
  for (const part of parts) part.dispose();
  return merged;
}

/** Merges geometries (positions only) into one non-indexed geometry with fresh normals. */
function mergePositions(parts: THREE.BufferGeometry[]) {
  const arrays: Float32Array[] = [];
  for (const part of parts) {
    const flatPart = part.index ? part.toNonIndexed() : part;
    arrays.push(flatPart.getAttribute('position').array as Float32Array);
    if (flatPart !== part) flatPart.dispose();
  }
  const merged = new Float32Array(arrays.reduce((sum, array) => sum + array.length, 0));
  arrays.reduce((at, array) => {
    merged.set(array, at);
    return at + array.length;
  }, 0);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(merged, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Trunk and crown geometry for each kind of tree (unit height trunk, crown at the origin). */
function treeGeometry(kind: TreeKind): { trunk: THREE.BufferGeometry; crown: THREE.BufferGeometry } {
  if (kind === 'cypress') {
    // Monterey cypress: a short, thick trunk under a broad, wind-flattened crown.
    const trunk = new THREE.CylinderGeometry(0.25, 0.45, 1, 6, 1);
    trunk.translate(0, 0.5, 0);
    const blobs: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 6; k += 1) {
      const blob = new THREE.IcosahedronGeometry(1, 0);
      const angle = (k / 6) * Math.PI * 2;
      blob.scale(2.4 + hash(k + 3), 1.1, 2 + hash(k + 5));
      blob.translate(Math.cos(angle) * 2.2 + 1.2, 0.3 + hash(k) * 0.8, Math.sin(angle) * 1.8);
      blobs.push(blob);
    }
    const crown = mergePositions(blobs);
    for (const blob of blobs) blob.dispose();
    return { trunk, crown };
  }
  if (kind === 'palmetto') {
    // Sabal palmetto: a straight trunk and a round head of fan fronds.
    const trunk = new THREE.CylinderGeometry(0.2, 0.24, 1, 6, 1);
    trunk.translate(0, 0.5, 0);
    const frond = new THREE.ConeGeometry(0.7, 2.2, 5, 1);
    frond.translate(0, 1.1, 0);
    frond.rotateZ(-1.2);
    frond.scale(1, 0.5, 1);
    const ring = mergeRotated(frond, 11, 0.2);
    const upper = frond.clone();
    upper.rotateZ(0.7);
    const top = mergeRotated(upper, 6, 0.5);
    const crown = mergePositions([ring, top]);
    frond.dispose();
    upper.dispose();
    ring.dispose();
    top.dispose();
    return { trunk, crown };
  }
  // Coconut palm: a curved trunk and drooping fronds.
  const trunk = new THREE.CylinderGeometry(0.16, 0.26, 1, 6, 4);
  trunk.translate(0, 0.5, 0);
  const bend = trunk.getAttribute('position');
  for (let i = 0; i < bend.count; i += 1) bend.setX(i, bend.getX(i) + Math.pow(bend.getY(i), 2) * 0.35);
  trunk.computeVertexNormals();
  const frond = new THREE.ConeGeometry(0.5, 3.2, 4, 1);
  frond.translate(0, 1.6, 0);
  frond.rotateZ(-1.9);
  frond.scale(1, 0.35, 1);
  const crown = mergeRotated(frond, 7, 0.3);
  frond.dispose();
  return { trunk, crown };
}

const TREE_HEIGHT: Record<TreeKind, [number, number]> = { palm: [7, 13], cypress: [3, 5], palmetto: [5, 9] };

export class Scenery {
  readonly group = new THREE.Group();
  private readonly theme: SpotTheme;
  private readonly land: LandSpec;
  private readonly sortedRows: Row[];
  private readonly sky: THREE.Mesh;
  private readonly skyMaterial: THREE.ShaderMaterial;
  private readonly ocean: THREE.Mesh;
  private readonly oceanMaterial: THREE.ShaderMaterial;
  private readonly strips: Strip[] = [];
  private readonly instanced: THREE.InstancedMesh[] = [];
  private readonly disposables: { dispose(): void }[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly quaternion = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly position = new THREE.Vector3();
  private trees: [THREE.InstancedMesh, THREE.InstancedMesh] | null = null;
  private houses: { bodies: THREE.InstancedMesh; roofs: THREE.InstancedMesh; stilts: THREE.InstancedMesh | null } | null = null;
  /** Landmarks placed relative to the camera each frame. */
  private readonly ahead: { object: THREE.Object3D; distance: number; inland: number; height: (x: number) => number }[] = [];
  private towers: THREE.InstancedMesh[] = [];
  private poolLights: THREE.InstancedMesh | null = null;
  private machine: THREE.Group | null = null;

  constructor(theme: SpotTheme, sunDirection: THREE.Vector3, quality: 'high' | 'low') {
    this.theme = theme;
    this.land = landFor(theme.land, theme.ground);
    this.sortedRows = this.land.strips
      .flatMap((strip) => strip.rows)
      .filter((row) => row.inland >= 0)
      .sort((a, b) => a.inland - b.inland);

    const skyGeometry = new THREE.SphereGeometry(2600, 32, 16);
    this.skyMaterial = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: sunDirection },
        uTop: { value: new THREE.Color(theme.sky.top) },
        uMid: { value: new THREE.Color(theme.sky.mid) },
        uHorizon: { value: new THREE.Color(theme.sky.horizon) },
        uGlow: { value: new THREE.Color(theme.sky.glow) },
        uSun: { value: new THREE.Color(theme.sky.sun) },
        uTime: { value: 0 },
      },
    });
    this.sky = new THREE.Mesh(skyGeometry, this.skyMaterial);
    this.sky.renderOrder = -1;
    this.sky.frustumCulled = false;
    this.disposables.push(skyGeometry, this.skyMaterial);

    // The open ocean: a big grid around the camera with swell sets rolling toward the beach.
    const segments = quality === 'high' ? 220 : 120;
    const oceanGeometry = new THREE.PlaneGeometry(4400, 4400, segments, segments);
    oceanGeometry.rotateX(-Math.PI / 2);
    this.oceanMaterial = new THREE.ShaderMaterial({
      vertexShader: OCEAN_VERTEX,
      fragmentShader: OCEAN_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uCalm: { value: new THREE.Vector4() },
        uCamX: { value: 0 },
        uShore: { value: new THREE.Vector3(theme.shore.base, theme.shore.bend, theme.shore.wobble) },
        uSwell: { value: theme.ocean.swell },
        uSunDir: { value: sunDirection },
        uSun: { value: new THREE.Color(theme.sky.sun) },
        uDeep: { value: new THREE.Color(theme.ocean.deep) },
        uNear: { value: new THREE.Color(theme.ocean.near) },
        uHorizon: { value: new THREE.Color(theme.sky.horizon) },
        uSkyTop: { value: new THREE.Color(theme.sky.top) },
        uHaze: { value: theme.haze },
      },
    });
    this.ocean = new THREE.Mesh(oceanGeometry, this.oceanMaterial);
    this.ocean.position.y = OCEAN_LEVEL;
    this.ocean.frustumCulled = false;
    this.disposables.push(oceanGeometry, this.oceanMaterial);

    const materials = new Map<string, THREE.Material>();
    for (const spec of this.land.strips) {
      const key = `${spec.color}:${spec.foam ? 1 : 0}`;
      let material = materials.get(key);
      if (!material) {
        material = spec.foam
          ? new THREE.MeshBasicMaterial({ color: spec.color, transparent: true, opacity: 0.85, fog: true })
          : new THREE.MeshLambertMaterial({ color: spec.color });
        materials.set(key, material);
        this.disposables.push(material);
      }
      this.strips.push(new Strip(material, spec.rows));
    }

    this.buildTrees();
    this.buildHouses();
    this.buildLandmarks();

    this.group.add(this.sky, this.ocean, ...this.strips.map((strip) => strip.mesh), ...this.instanced);
  }

  private track<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  /** Ground height at a distance inland from the waterline (inland >= 0). */
  private groundY(x: number, inland: number) {
    const rows = this.sortedRows;
    if (!rows.length) return 1;
    if (inland <= rows[0].inland) return rows[0].height(x);
    for (let i = 1; i < rows.length; i += 1) {
      if (inland <= rows[i].inland) {
        const a = rows[i - 1];
        const b = rows[i];
        const t = (inland - a.inland) / Math.max(0.001, b.inland - a.inland);
        return a.height(x) + (b.height(x) - a.height(x)) * t;
      }
    }
    return rows[rows.length - 1].height(x);
  }

  private buildTrees() {
    const trees = this.theme.trees;
    if (!trees) return;
    const { trunk, crown } = treeGeometry(trees.kind);
    const trunkMaterial = new THREE.MeshLambertMaterial({ color: trees.trunk });
    const leafMaterial = new THREE.MeshLambertMaterial({ color: trees.leaf, side: THREE.DoubleSide, flatShading: trees.kind === 'cypress' });
    const trunks = new THREE.InstancedMesh(trunk, trunkMaterial, TREE_COUNT);
    const crowns = new THREE.InstancedMesh(crown, leafMaterial, TREE_COUNT);
    this.track(trunk);
    this.track(crown);
    this.track(trunkMaterial);
    this.track(leafMaterial);
    this.trees = [trunks, crowns];
    this.addInstanced(trunks, crowns);
  }

  private buildHouses() {
    const houses = this.theme.houses;
    if (!houses) return;
    const bodyGeometry = this.track(new THREE.BoxGeometry(1, 1, 1));
    bodyGeometry.translate(0, 0.5, 0);
    const roofGeometry = this.track(new THREE.ConeGeometry(0.78, 0.55, 4, 1));
    roofGeometry.rotateY(Math.PI / 4);
    roofGeometry.translate(0, 0.275, 0);
    const bodyMaterial = this.track(new THREE.MeshLambertMaterial({ color: '#ffffff' }));
    const roofMaterial = this.track(new THREE.MeshLambertMaterial({ color: houses.roof }));
    const bodies = new THREE.InstancedMesh(bodyGeometry, bodyMaterial, HOUSE_COUNT);
    const roofs = new THREE.InstancedMesh(roofGeometry, roofMaterial, HOUSE_COUNT);
    const wallColors = houses.walls.map((hex) => new THREE.Color(hex));
    for (let k = 0; k < HOUSE_COUNT; k += 1) bodies.setColorAt(k, wallColors[k % wallColors.length]);
    let stilts: THREE.InstancedMesh | null = null;
    if (houses.stilts) {
      // Raised beach houses: a shaded, open space between pilings under each one.
      const pilings: THREE.BufferGeometry[] = [];
      for (const [px, pz] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42], [0, -0.42], [0, 0.42]]) {
        const post = new THREE.BoxGeometry(0.06, 1, 0.06);
        post.translate(px, 0.5, pz);
        pilings.push(post);
      }
      const stiltGeometry = this.track(mergePositions(pilings));
      for (const post of pilings) post.dispose();
      const stiltMaterial = this.track(new THREE.MeshLambertMaterial({ color: '#6f6457' }));
      stilts = new THREE.InstancedMesh(stiltGeometry, stiltMaterial, HOUSE_COUNT);
      this.addInstanced(stilts);
    }
    this.houses = { bodies, roofs, stilts };
    this.addInstanced(bodies, roofs);
  }

  private addInstanced(...meshes: THREE.InstancedMesh[]) {
    for (const mesh of meshes) {
      mesh.frustumCulled = false;
      this.instanced.push(mesh);
    }
  }

  private buildLandmarks() {
    const white = this.track(new THREE.MeshLambertMaterial({ color: '#f5f1ea' }));
    const red = this.track(new THREE.MeshLambertMaterial({ color: '#d9483b' }));
    for (const landmark of this.theme.landmarks) {
      switch (landmark) {
        case 'lighthouse': {
          // A lighthouse on the headland at the end of the bay.
          const lamp = this.track(new THREE.MeshBasicMaterial({ color: '#fff4c8' }));
          const tower = this.track(new THREE.CylinderGeometry(2.2, 3.2, 22, 14));
          tower.translate(0, 11, 0);
          const band = this.track(new THREE.CylinderGeometry(2.55, 2.75, 3.5, 14));
          band.translate(0, 12, 0);
          const top = this.track(new THREE.CylinderGeometry(2.6, 2.6, 3, 14));
          top.translate(0, 23.5, 0);
          const cap = this.track(new THREE.ConeGeometry(2.9, 2.6, 14));
          cap.translate(0, 26.3, 0);
          const group = new THREE.Group();
          group.add(new THREE.Mesh(tower, white), new THREE.Mesh(band, red), new THREE.Mesh(top, lamp), new THREE.Mesh(cap, red));
          this.ahead.push({ object: group, distance: 760, inland: 112, height: (x) => this.groundY(x, 112) });
          this.group.add(group);
          break;
        }
        case 'radome': {
          // The white radar dome on the bluff above Pillar Point, and dark rocks out in the water.
          const dome = this.track(new THREE.SphereGeometry(9, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.62));
          dome.translate(0, 7, 0);
          const base = this.track(new THREE.CylinderGeometry(7.8, 8.4, 7, 20));
          base.translate(0, 3.5, 0);
          const group = new THREE.Group();
          group.add(new THREE.Mesh(dome, white), new THREE.Mesh(base, white));
          this.ahead.push({ object: group, distance: 520, inland: 70, height: (x) => this.groundY(x, 70) - 0.5 });
          this.group.add(group);

          const rockMaterial = this.track(new THREE.MeshLambertMaterial({ color: '#3b3a37', flatShading: true }));
          const rocks = new THREE.Group();
          for (let k = 0; k < 9; k += 1) {
            const rock = this.track(new THREE.DodecahedronGeometry(2 + hash(k + 40) * 4, 0));
            rock.scale(1, 0.7 + hash(k + 41) * 0.9, 1);
            rock.translate((hash(k + 42) - 0.5) * 70, 0.5, (hash(k + 43) - 0.5) * 30);
            rocks.add(new THREE.Mesh(rock, rockMaterial));
          }
          this.ahead.push({ object: rocks, distance: 380, inland: -70, height: () => OCEAN_LEVEL });
          this.group.add(rocks);
          break;
        }
        case 'fort': {
          // The fort on the headland with its square red lighthouse, standing at the cliff edge.
          const ochre = this.track(new THREE.MeshLambertMaterial({ color: '#d8c38f' }));
          const lamp = this.track(new THREE.MeshBasicMaterial({ color: '#fff4c8' }));
          const walls = this.track(new THREE.BoxGeometry(34, 9, 26));
          walls.translate(0, 4.5, 0);
          const keep = this.track(new THREE.BoxGeometry(14, 6, 12));
          keep.translate(-4, 12, 2);
          const tower = this.track(new THREE.BoxGeometry(4.4, 9, 4.4));
          tower.translate(6, 13.5, -4);
          const lantern = this.track(new THREE.BoxGeometry(3.2, 2.4, 3.2));
          lantern.translate(6, 19.2, -4);
          const cap = this.track(new THREE.ConeGeometry(2.6, 2, 4));
          cap.rotateY(Math.PI / 4);
          cap.translate(6, 21.4, -4);
          const group = new THREE.Group();
          group.add(new THREE.Mesh(walls, ochre), new THREE.Mesh(keep, ochre), new THREE.Mesh(tower, red), new THREE.Mesh(lantern, lamp), new THREE.Mesh(cap, red));
          this.ahead.push({ object: group, distance: 560, inland: 76, height: (x) => this.groundY(x, 76) - 1 });
          this.group.add(group);
          break;
        }
        case 'lifeguard':
          this.buildTowers();
          break;
        case 'jetty':
          this.buildJetty();
          break;
        case 'pier': {
          const pier = this.buildPier();
          this.ahead.push({ object: pier, distance: this.theme.land === 'peninsula' ? 820 : 470, inland: 18, height: () => 0 });
          this.group.add(pier);
          break;
        }
        case 'machine':
          this.buildPool();
          break;
      }
    }
  }

  /** Lifeguard towers on the sand, every few hundred metres. */
  private buildTowers() {
    const cabin = this.track(new THREE.BoxGeometry(2.6, 2, 2.4));
    cabin.translate(0, 3.4, 0);
    const roof = this.track(new THREE.BoxGeometry(3.2, 0.2, 3));
    roof.translate(0, 4.5, 0);
    const legs: THREE.BufferGeometry[] = [];
    for (const [lx, lz] of [[-1.1, -1], [1.1, -1], [-1.1, 1], [1.1, 1]]) {
      const leg = new THREE.BoxGeometry(0.16, 2.4, 0.16);
      leg.translate(lx, 1.2, lz);
      legs.push(leg);
    }
    const ramp = new THREE.BoxGeometry(1, 0.12, 3.6);
    ramp.rotateX(-0.55);
    ramp.translate(0, 1.2, 3.1);
    legs.push(ramp);
    const frame = this.track(mergePositions(legs));
    for (const leg of legs) leg.dispose();
    const cabinMaterial = this.track(new THREE.MeshLambertMaterial({ color: this.theme.land === 'tropical' ? '#f4f0e6' : '#9fc7d9' }));
    const roofMaterial = this.track(new THREE.MeshLambertMaterial({ color: '#e44a3c' }));
    const frameMaterial = this.track(new THREE.MeshLambertMaterial({ color: '#d9d4c8' }));
    const parts = [
      new THREE.InstancedMesh(cabin, cabinMaterial, TOWER_COUNT),
      new THREE.InstancedMesh(roof, roofMaterial, TOWER_COUNT),
      new THREE.InstancedMesh(frame, frameMaterial, TOWER_COUNT),
    ];
    this.towers = parts;
    this.addInstanced(...parts);
  }

  /** The Wedge's rock jetty, running out to sea where the wave starts. */
  private buildJetty() {
    const rockMaterial = this.track(new THREE.MeshLambertMaterial({ color: '#77716a', flatShading: true }));
    const rock = this.track(new THREE.DodecahedronGeometry(1, 0));
    const count = 150;
    const rocks = new THREE.InstancedMesh(rock, rockMaterial, count);
    const shore = shoreline(-40, 0, this.theme.shore);
    for (let k = 0; k < count; k += 1) {
      const along = (k / count) * (shore + 150);
      const size = 1.4 + hash(k + 70) * 1.6;
      this.position.set(-40 + (hash(k + 71) - 0.5) * 7, 1.2 + hash(k + 72) * 1.6, shore + 6 - along);
      this.quaternion.setFromEuler(new THREE.Euler(hash(k + 73) * 3, hash(k + 74) * 3, hash(k + 75) * 3));
      this.scale.set(size, size * 0.8, size);
      this.matrix.compose(this.position, this.quaternion, this.scale);
      rocks.setMatrixAt(k, this.matrix);
    }
    this.addInstanced(rocks);
  }

  /** A long wooden pier on pilings with lamp posts. Built along -z from the beach. */
  private buildPier() {
    const length = 260;
    const wood = this.track(new THREE.MeshLambertMaterial({ color: '#8b7358' }));
    const dark = this.track(new THREE.MeshLambertMaterial({ color: '#5e4c3b' }));
    const deck = this.track(new THREE.BoxGeometry(6, 0.5, length));
    deck.translate(0, 6, -length / 2);
    const rails: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      const rail = new THREE.BoxGeometry(0.15, 0.15, length);
      rail.translate(side * 2.95, 7.1, -length / 2);
      rails.push(rail);
    }
    const posts: THREE.BufferGeometry[] = [];
    for (let z = 0; z <= length; z += 6) {
      for (const side of [-1, 1]) {
        const pile = new THREE.CylinderGeometry(0.22, 0.22, 8, 6);
        pile.translate(side * 2.4, 2, -z);
        posts.push(pile);
        if (z % 24 === 0) {
          const lamp = new THREE.CylinderGeometry(0.08, 0.08, 3.2, 5);
          lamp.translate(side * 2.9, 7.8, -z);
          rails.push(lamp);
        }
      }
    }
    const railGeometry = this.track(mergePositions(rails));
    const postGeometry = this.track(mergePositions(posts));
    for (const part of [...rails, ...posts]) part.dispose();
    const group = new THREE.Group();
    group.add(new THREE.Mesh(deck, wood), new THREE.Mesh(railGeometry, wood), new THREE.Mesh(postGeometry, dark));
    return group;
  }

  /** The wave pool's back wall: a rail along the top, light towers and the machine at the curl. */
  private buildPool() {
    const concrete = this.track(new THREE.MeshLambertMaterial({ color: '#cfccc4' }));
    const steel = this.track(new THREE.MeshLambertMaterial({ color: '#5b6670' }));
    const accent = this.track(new THREE.MeshLambertMaterial({ color: '#2fd2c0' }));
    // Light towers along the back deck.
    const pole = new THREE.CylinderGeometry(0.18, 0.25, 16, 6);
    pole.translate(0, 8, 0);
    const head = new THREE.BoxGeometry(2.2, 0.8, 0.6);
    head.translate(0, 16, 0);
    const lightGeometry = this.track(mergePositions([pole, head]));
    pole.dispose();
    head.dispose();
    this.poolLights = new THREE.InstancedMesh(lightGeometry, steel, POOL_LIGHT_COUNT);
    this.addInstanced(this.poolLights);
    // The machine: a carriage riding the rail on the back wall, pulling the wave along.
    const machine = new THREE.Group();
    const body = this.track(new THREE.BoxGeometry(9, 4.2, 5));
    body.translate(0, 3.8, 0);
    const stripe = this.track(new THREE.BoxGeometry(9.1, 0.5, 5.1));
    stripe.translate(0, 4.6, 0);
    const foil = this.track(new THREE.BoxGeometry(6, 3.6, 0.5));
    foil.translate(0, 0, 2.6);
    machine.add(new THREE.Mesh(body, steel), new THREE.Mesh(stripe, accent), new THREE.Mesh(foil, concrete));
    this.machine = machine;
    this.group.add(machine);
    // The rail itself runs the whole length of the wall.
    const rail = this.track(new THREE.BoxGeometry(STRIP, 0.6, 1.2));
    const railMesh = new THREE.Mesh(rail, steel);
    railMesh.position.set(0, 2.05, POOL_BACK_WALL - 1.6);
    railMesh.frustumCulled = false;
    this.ahead.push({ object: railMesh, distance: STRIP * 0.15, inland: Number.NaN, height: () => 2.05 });
    this.group.add(railMesh);
  }

  update(cameraX: number, cameraZ: number, curlX: number, waveBox: { zMin: number; zMax: number; uMin: number; uMax: number }, time: number) {
    const shore = this.theme.shore;
    this.sky.position.set(cameraX, 0, cameraZ);
    this.ocean.position.x = Math.round(cameraX / 40) * 40;
    this.ocean.position.z = Math.round(cameraZ / 40) * 40;
    this.skyMaterial.uniforms.uTime.value = time;
    const ocean = this.oceanMaterial.uniforms;
    ocean.uTime.value = time;
    ocean.uCamX.value = cameraX;
    (ocean.uCalm.value as THREE.Vector4).set(curlX + waveBox.uMin, waveBox.zMin, curlX + waveBox.uMax, waveBox.zMax);
    for (const strip of this.strips) strip.update(cameraX, shore);
    this.updateTrees(cameraX);
    this.updateHouses(cameraX);
    this.updateTowers(cameraX);

    for (const landmark of this.ahead) {
      const x = cameraX + landmark.distance;
      const z = Number.isNaN(landmark.inland) ? landmark.object.position.z : shoreline(x, cameraX, shore) + landmark.inland;
      landmark.object.position.set(x, landmark.height(x), z);
    }
    if (this.poolLights) {
      const first = Math.floor((cameraX - POOL_LIGHT_COUNT * 0.3 * POOL_LIGHT_SPACING) / POOL_LIGHT_SPACING);
      for (let k = 0; k < POOL_LIGHT_COUNT; k += 1) {
        this.position.set((first + k) * POOL_LIGHT_SPACING, 1.75, POOL_BACK_WALL - 6);
        this.quaternion.identity();
        this.scale.set(1, 1, 1);
        this.matrix.compose(this.position, this.quaternion, this.scale);
        this.poolLights.setMatrixAt(k, this.matrix);
      }
      this.poolLights.instanceMatrix.needsUpdate = true;
    }
    if (this.machine) this.machine.position.set(curlX - 4, 0, POOL_BACK_WALL - 2);
  }

  private updateTrees(cameraX: number) {
    if (!this.trees || !this.theme.trees) return;
    const [trunks, crowns] = this.trees;
    const { kind, chance } = this.theme.trees;
    const [low, high] = TREE_HEIGHT[kind];
    const [bandMin, bandMax] = this.land.treeBand;
    const first = Math.floor((cameraX - TREE_COUNT * 0.3 * TREE_SPACING) / TREE_SPACING);
    for (let k = 0; k < TREE_COUNT; k += 1) {
      const cell = first + k;
      const visible = hash(cell) < chance;
      const x = cell * TREE_SPACING + hash(cell + 11) * 12;
      const inland = bandMin + hash(cell + 5) * (bandMax - bandMin);
      const z = shoreline(x, cameraX, this.theme.shore) + inland;
      const height = low + hash(cell + 3) * (high - low);
      const y = this.groundY(x, inland) - 0.3;
      const yaw = hash(cell + 7) * Math.PI * 2;
      this.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
      this.scale.set(1, visible ? height : 0.0001, 1);
      this.position.set(x, y, z);
      this.matrix.compose(this.position, this.quaternion, this.scale);
      trunks.setMatrixAt(k, this.matrix);
      const lean = kind === 'palm' ? 0.35 : 0;
      this.position.set(x + lean * Math.cos(yaw), y + height, z - lean * Math.sin(yaw));
      this.scale.setScalar(visible ? 0.9 + hash(cell + 9) * 0.5 : 0.0001);
      this.matrix.compose(this.position, this.quaternion, this.scale);
      crowns.setMatrixAt(k, this.matrix);
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
  }

  private updateHouses(cameraX: number) {
    if (!this.houses || !this.theme.houses) return;
    const { bodies, roofs, stilts } = this.houses;
    const { chance } = this.theme.houses;
    const [bandMin, bandMax] = this.land.houseBand;
    const lift = stilts ? 2.6 : 0;
    const first = Math.floor((cameraX - HOUSE_COUNT * 0.3 * HOUSE_SPACING) / HOUSE_SPACING);
    for (let k = 0; k < HOUSE_COUNT; k += 1) {
      const cell = first + k;
      const visible = hash(cell + 21) < chance;
      const x = cell * HOUSE_SPACING + hash(cell + 23) * 10;
      const inland = bandMin + hash(cell + 25) * (bandMax - bandMin);
      const z = shoreline(x, cameraX, this.theme.shore) + inland;
      const width = 6 + hash(cell + 27) * 5;
      const depth = 5 + hash(cell + 29) * 3;
      const height = visible ? 3.2 + hash(cell + 31) * 3 : 0.0001;
      const y = this.groundY(x, inland) - 0.6;
      // Houses face the sea, turned along the curve of the bay.
      const slope = (shoreline(x + 1, cameraX, this.theme.shore) - shoreline(x - 1, cameraX, this.theme.shore)) / 2;
      this.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -Math.atan(slope));
      if (stilts) {
        this.scale.set(width, visible ? lift + 0.6 : 0.0001, depth);
        this.position.set(x, y, z);
        this.matrix.compose(this.position, this.quaternion, this.scale);
        stilts.setMatrixAt(k, this.matrix);
      }
      this.scale.set(width, height, depth);
      this.position.set(x, y + lift, z);
      this.matrix.compose(this.position, this.quaternion, this.scale);
      bodies.setMatrixAt(k, this.matrix);
      this.scale.set(width * 0.95, visible ? 2 + width * 0.15 : 0.0001, depth * 0.95);
      this.position.set(x, y + lift + height, z);
      this.matrix.compose(this.position, this.quaternion, this.scale);
      roofs.setMatrixAt(k, this.matrix);
    }
    bodies.instanceMatrix.needsUpdate = true;
    roofs.instanceMatrix.needsUpdate = true;
    if (stilts) stilts.instanceMatrix.needsUpdate = true;
  }

  private updateTowers(cameraX: number) {
    if (!this.towers.length) return;
    const first = Math.floor((cameraX - TOWER_SPACING) / TOWER_SPACING);
    for (let k = 0; k < TOWER_COUNT; k += 1) {
      const cell = first + k;
      const x = cell * TOWER_SPACING + hash(cell + 90) * 40;
      const inland = 20 + hash(cell + 91) * 6;
      const z = shoreline(x, cameraX, this.theme.shore) + inland;
      // Turned to look out to sea, with the ramp toward the water.
      this.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.PI);
      this.scale.set(1, 1, 1);
      this.position.set(x, this.groundY(x, inland) - 0.2, z);
      this.matrix.compose(this.position, this.quaternion, this.scale);
      for (const part of this.towers) part.setMatrixAt(k, this.matrix);
    }
    for (const part of this.towers) part.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const strip of this.strips) strip.dispose();
    for (const item of this.disposables) item.dispose();
    for (const mesh of this.instanced) mesh.dispose();
  }
}
