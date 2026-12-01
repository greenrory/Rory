// Sky, the open ocean, and the beach. The coast bends into a bay ahead of the rider, so the sand,
// palms, houses and headland sit in the background of the ride while the open sea runs to the
// horizon on the other side. Everything follows the camera along the beach, and its shapes are a
// function of world x, so nothing visibly slides.

import * as THREE from 'three';
import { PALETTE } from './palette.ts';
import { OCEAN_FRAGMENT, OCEAN_VERTEX, SKY_FRAGMENT, SKY_VERTEX } from './shaders.ts';
import { OCEAN_LEVEL } from './waveMesh.ts';

const STRIP = 2400;
const STRIP_STEPS = 200;
const PALM_SPACING = 17;
const PALM_COUNT = 110;
const HOUSE_SPACING = 31;
const HOUSE_COUNT = 70;
const LIGHTHOUSE_AHEAD = 760;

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

/** The waterline. Ahead of the camera the coast curves in toward the wave, forming a bay. Matches the ocean shader. */
export function shoreline(x: number, cameraX: number) {
  const ahead = x - cameraX;
  const t = Math.min(1, Math.max(0, (ahead - 120) / 600));
  const bend = t * t * (3 - 2 * t);
  return 128 - 112 * bend + Math.sin(x / 90) * 6;
}

interface Row {
  /** Distance inland from the waterline (metres). */
  inland: number;
  height: (x: number) => number;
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

  update(cameraX: number) {
    const geometry = this.mesh.geometry;
    const positions = geometry.getAttribute('position').array as Float32Array;
    const step = STRIP / STRIP_STEPS;
    const start = Math.floor((cameraX - STRIP * 0.35) / step) * step;
    for (let i = 0; i <= STRIP_STEPS; i += 1) {
      const x = start + i * step;
      const shore = shoreline(x, cameraX);
      for (let j = 0; j < this.rows.length; j += 1) {
        const o = (i * this.rows.length + j) * 3;
        positions[o] = x;
        positions[o + 1] = this.rows[j].height(x);
        positions[o + 2] = shore + this.rows[j].inland;
      }
    }
    geometry.getAttribute('position').needsUpdate = true;
    geometry.computeVertexNormals();
  }

  dispose() {
    this.mesh.geometry.dispose();
  }
}

function mergeRotated(source: THREE.BufferGeometry, copies: number, offset: number) {
  const parts: Float32Array[] = [];
  for (let k = 0; k < copies; k += 1) {
    const part = source.clone();
    part.rotateY((k / copies) * Math.PI * 2 + offset);
    const flat = part.toNonIndexed();
    parts.push(flat.getAttribute('position').array as Float32Array);
    flat.dispose();
    part.dispose();
  }
  const merged = new Float32Array(parts.reduce((sum, array) => sum + array.length, 0));
  parts.reduce((at, array) => {
    merged.set(array, at);
    return at + array.length;
  }, 0);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(merged, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const SAND_LEVEL = (x: number) => 0.9 + ridge(x, 40, 1) * 0.15;
const DUNE_TOP = (x: number) => 3.2 + ridge(x, 30, 2) * 1;

export class Scenery {
  readonly group = new THREE.Group();
  private readonly sky: THREE.Mesh;
  private readonly skyMaterial: THREE.ShaderMaterial;
  private readonly ocean: THREE.Mesh;
  private readonly oceanMaterial: THREE.ShaderMaterial;
  private readonly strips: Strip[] = [];
  private readonly instanced: THREE.InstancedMesh[] = [];
  private readonly lighthouse = new THREE.Group();
  private readonly disposables: { dispose(): void }[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly quaternion = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly position = new THREE.Vector3();
  private readonly palms: [THREE.InstancedMesh, THREE.InstancedMesh];
  private readonly houses: [THREE.InstancedMesh, THREE.InstancedMesh];

  constructor(sunDirection: THREE.Vector3, quality: 'high' | 'low') {
    const skyGeometry = new THREE.SphereGeometry(2600, 32, 16);
    this.skyMaterial = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: sunDirection },
        uTop: { value: new THREE.Color(PALETTE.skyTop) },
        uMid: { value: new THREE.Color(PALETTE.skyMid) },
        uHorizon: { value: new THREE.Color(PALETTE.horizon) },
        uGlow: { value: new THREE.Color(PALETTE.sunGlow) },
        uSun: { value: new THREE.Color(PALETTE.sun) },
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
        uSunDir: { value: sunDirection },
        uSun: { value: new THREE.Color(PALETTE.sun) },
        uDeep: { value: new THREE.Color(PALETTE.oceanDeep) },
        uNear: { value: new THREE.Color(PALETTE.oceanNear) },
        uHorizon: { value: new THREE.Color(PALETTE.horizon) },
        uSkyTop: { value: new THREE.Color(PALETTE.skyTop) },
        uHaze: { value: 0.00072 },
      },
    });
    this.ocean = new THREE.Mesh(oceanGeometry, this.oceanMaterial);
    this.ocean.position.y = OCEAN_LEVEL;
    this.ocean.frustumCulled = false;
    this.disposables.push(oceanGeometry, this.oceanMaterial);

    const foam = new THREE.MeshBasicMaterial({ color: PALETTE.foam, transparent: true, opacity: 0.85, fog: true });
    const wet = new THREE.MeshLambertMaterial({ color: PALETTE.wetSand });
    const sand = new THREE.MeshLambertMaterial({ color: PALETTE.sand });
    const dune = new THREE.MeshLambertMaterial({ color: PALETTE.dune });
    const scrub = new THREE.MeshLambertMaterial({ color: PALETTE.scrub });
    const near = new THREE.MeshLambertMaterial({ color: PALETTE.hillNear });
    const far = new THREE.MeshLambertMaterial({ color: PALETTE.hillFar });
    this.disposables.push(foam, wet, sand, dune, scrub, near, far);

    this.strips.push(
      // Shore break: a band of foam where the swell runs up the sand.
      new Strip(foam, [
        { inland: -9, height: () => OCEAN_LEVEL + 0.06 },
        { inland: -2, height: () => OCEAN_LEVEL + 0.12 },
      ]),
      new Strip(wet, [
        { inland: -4, height: () => OCEAN_LEVEL - 0.05 },
        { inland: 8, height: (x) => SAND_LEVEL(x) - 0.4 },
      ]),
      new Strip(sand, [
        { inland: 8, height: (x) => SAND_LEVEL(x) - 0.4 },
        { inland: 30, height: SAND_LEVEL },
        { inland: 48, height: (x) => 1.6 + ridge(x, 24, 5) * 0.4 },
      ]),
      new Strip(dune, [
        { inland: 48, height: (x) => 1.6 + ridge(x, 24, 5) * 0.4 },
        { inland: 62, height: DUNE_TOP },
        { inland: 80, height: (x) => 3 + ridge(x, 50, 4) * 1.2 },
      ]),
      new Strip(scrub, [
        { inland: 80, height: (x) => 3 + ridge(x, 50, 4) * 1.2 },
        { inland: 120, height: (x) => 6 + ridge(x, 70, 6) * 3 },
      ]),
      new Strip(near, [
        { inland: 120, height: (x) => 6 + ridge(x, 70, 6) * 3 },
        { inland: 210, height: (x) => 34 + ridge(x, 120, 5) * 20 },
        { inland: 300, height: (x) => 22 + ridge(x, 150, 6) * 12 },
      ]),
      new Strip(far, [
        { inland: 300, height: () => 14 },
        { inland: 560, height: (x) => 120 + ridge(x, 280, 7) * 70 },
        { inland: 760, height: (x) => 80 + ridge(x, 320, 8) * 30 },
      ]),
    );

    // Palms: a bent trunk and a crown of fronds.
    const trunkGeometry = new THREE.CylinderGeometry(0.16, 0.26, 1, 6, 4);
    trunkGeometry.translate(0, 0.5, 0);
    const bend = trunkGeometry.getAttribute('position');
    for (let i = 0; i < bend.count; i += 1) bend.setX(i, bend.getX(i) + Math.pow(bend.getY(i), 2) * 0.35);
    trunkGeometry.computeVertexNormals();
    const frond = new THREE.ConeGeometry(0.5, 3.2, 4, 1);
    frond.translate(0, 1.6, 0);
    frond.rotateZ(-1.9);
    frond.scale(1, 0.35, 1);
    const crownGeometry = mergeRotated(frond, 7, 0.3);
    frond.dispose();
    const trunkMaterial = new THREE.MeshLambertMaterial({ color: PALETTE.palmTrunk });
    const leafMaterial = new THREE.MeshLambertMaterial({ color: PALETTE.palmLeaf, side: THREE.DoubleSide });
    const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, PALM_COUNT);
    const crowns = new THREE.InstancedMesh(crownGeometry, leafMaterial, PALM_COUNT);
    this.palms = [trunks, crowns];
    this.disposables.push(trunkGeometry, crownGeometry, trunkMaterial, leafMaterial);

    // Beach houses: pastel walls with dark pitched roofs.
    const bodyGeometry = new THREE.BoxGeometry(1, 1, 1);
    bodyGeometry.translate(0, 0.5, 0);
    const roofGeometry = new THREE.ConeGeometry(0.78, 0.55, 4, 1);
    roofGeometry.rotateY(Math.PI / 4);
    roofGeometry.translate(0, 0.275, 0);
    const bodyMaterial = new THREE.MeshLambertMaterial({ color: '#ffffff' });
    const roofMaterial = new THREE.MeshLambertMaterial({ color: PALETTE.roof });
    const bodies = new THREE.InstancedMesh(bodyGeometry, bodyMaterial, HOUSE_COUNT);
    const roofs = new THREE.InstancedMesh(roofGeometry, roofMaterial, HOUSE_COUNT);
    const wallColors = PALETTE.houses.map((hex) => new THREE.Color(hex));
    for (let k = 0; k < HOUSE_COUNT; k += 1) bodies.setColorAt(k, wallColors[k % wallColors.length]);
    this.houses = [bodies, roofs];
    this.disposables.push(bodyGeometry, roofGeometry, bodyMaterial, roofMaterial);

    for (const mesh of [trunks, crowns, bodies, roofs]) {
      mesh.frustumCulled = false;
      this.instanced.push(mesh);
    }

    // A lighthouse on the headland at the end of the bay.
    const white = new THREE.MeshLambertMaterial({ color: '#f5f1ea' });
    const red = new THREE.MeshLambertMaterial({ color: PALETTE.boardStripe });
    const lamp = new THREE.MeshBasicMaterial({ color: '#fff4c8' });
    const tower = new THREE.CylinderGeometry(2.2, 3.2, 22, 14);
    tower.translate(0, 11, 0);
    const band = new THREE.CylinderGeometry(2.55, 2.75, 3.5, 14);
    band.translate(0, 12, 0);
    const top = new THREE.CylinderGeometry(2.6, 2.6, 3, 14);
    top.translate(0, 23.5, 0);
    const cap = new THREE.ConeGeometry(2.9, 2.6, 14);
    cap.translate(0, 26.3, 0);
    this.lighthouse.add(new THREE.Mesh(tower, white), new THREE.Mesh(band, red), new THREE.Mesh(top, lamp), new THREE.Mesh(cap, red));
    this.disposables.push(white, red, lamp, tower, band, top, cap);

    this.group.add(this.sky, this.ocean, ...this.strips.map((strip) => strip.mesh), ...this.instanced, this.lighthouse);
  }

  update(cameraX: number, cameraZ: number, curlX: number, waveBox: { zMin: number; zMax: number; uMin: number; uMax: number }, time: number) {
    this.sky.position.set(cameraX, 0, cameraZ);
    this.ocean.position.x = Math.round(cameraX / 40) * 40;
    this.ocean.position.z = Math.round(cameraZ / 40) * 40;
    this.skyMaterial.uniforms.uTime.value = time;
    const ocean = this.oceanMaterial.uniforms;
    ocean.uTime.value = time;
    ocean.uCamX.value = cameraX;
    (ocean.uCalm.value as THREE.Vector4).set(curlX + waveBox.uMin, waveBox.zMin, curlX + waveBox.uMax, waveBox.zMax);
    for (const strip of this.strips) strip.update(cameraX);

    const [trunks, crowns] = this.palms;
    const firstPalm = Math.floor((cameraX - PALM_COUNT * 0.3 * PALM_SPACING) / PALM_SPACING);
    for (let k = 0; k < PALM_COUNT; k += 1) {
      const cell = firstPalm + k;
      const visible = hash(cell) > 0.25;
      const x = cell * PALM_SPACING + hash(cell + 11) * 12;
      const inland = 34 + hash(cell + 5) * 26;
      const z = shoreline(x, cameraX) + inland;
      const height = 7 + hash(cell + 3) * 6;
      const y = inland < 48 ? SAND_LEVEL(x) : DUNE_TOP(x) - 0.8;
      const yaw = hash(cell + 7) * Math.PI * 2;
      this.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
      this.scale.set(1, visible ? height : 0.0001, 1);
      this.position.set(x, y, z);
      this.matrix.compose(this.position, this.quaternion, this.scale);
      trunks.setMatrixAt(k, this.matrix);
      this.position.set(x + 0.35 * Math.cos(yaw), y + height, z - 0.35 * Math.sin(yaw));
      this.scale.setScalar(visible ? 0.9 + hash(cell + 9) * 0.5 : 0.0001);
      this.matrix.compose(this.position, this.quaternion, this.scale);
      crowns.setMatrixAt(k, this.matrix);
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;

    const [bodies, roofs] = this.houses;
    const firstHouse = Math.floor((cameraX - HOUSE_COUNT * 0.3 * HOUSE_SPACING) / HOUSE_SPACING);
    for (let k = 0; k < HOUSE_COUNT; k += 1) {
      const cell = firstHouse + k;
      const visible = hash(cell + 21) > 0.3;
      const x = cell * HOUSE_SPACING + hash(cell + 23) * 10;
      const z = shoreline(x, cameraX) + 66 + hash(cell + 25) * 30;
      const width = 6 + hash(cell + 27) * 5;
      const depth = 5 + hash(cell + 29) * 3;
      const height = visible ? 3.2 + hash(cell + 31) * 3 : 0.0001;
      const y = DUNE_TOP(x) - 0.6;
      // Houses face the sea, turned along the curve of the bay.
      const slope = (shoreline(x + 1, cameraX) - shoreline(x - 1, cameraX)) / 2;
      this.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -Math.atan(slope));
      this.scale.set(width, height, depth);
      this.position.set(x, y, z);
      this.matrix.compose(this.position, this.quaternion, this.scale);
      bodies.setMatrixAt(k, this.matrix);
      this.scale.set(width * 0.95, visible ? 2 + width * 0.15 : 0.0001, depth * 0.95);
      this.position.set(x, y + height, z);
      this.matrix.compose(this.position, this.quaternion, this.scale);
      roofs.setMatrixAt(k, this.matrix);
    }
    bodies.instanceMatrix.needsUpdate = true;
    roofs.instanceMatrix.needsUpdate = true;

    const lx = cameraX + LIGHTHOUSE_AHEAD;
    this.lighthouse.position.set(lx, 6 + ridge(lx, 70, 6) * 3, shoreline(lx, cameraX) + 112);
  }

  dispose() {
    for (const strip of this.strips) strip.dispose();
    for (const item of this.disposables) item.dispose();
    for (const mesh of this.instanced) mesh.dispose();
  }
}
