// Owns the WebGL renderer and scene. Reads interpolated simulation state each frame and draws it.

import * as THREE from 'three';
import { RENDER } from '../game/config.ts';
import type { Quat, Vec3 } from '../game/mathx.ts';
import { columnAt, createColumn, heightInColumn } from '../game/wave.ts';
import { ChaseCamera, type CameraTarget } from './camera.ts';
import { Spray, Wake, type Emit } from './effects.ts';
import { PALETTE, SUN_DIRECTION } from './palette.ts';
import { Scenery } from './scenery.ts';
import { WATER_FRAGMENT, WATER_VERTEX } from './shaders.ts';
import { Surfer, type SurferPose } from './surfer.ts';
import { WaveMesh } from './waveMesh.ts';

export type RenderQuality = 'high' | 'low';

export interface FrameState {
  time: number;
  curlX: number;
  position: Vec3;
  orientation: Quat;
  velocity: Vec3;
  speed: number;
  mode: 'riding' | 'air' | 'wipeout';
  pose: SurferPose;
  /** 0..1 spray thrown from the rail. */
  spray: number;
  /** Turn direction for spray: positive when turning left. */
  turn: number;
  /** Surface normal under the board while riding. */
  normal: Vec3;
  whitewater: boolean;
}

const FOG_DENSITY = 0.0011;
export const OCEAN_HAZE = 0.00072;
/** Where the main wave mesh lives, relative to the curl; the open ocean stays calm there. */
const WAVE_BOX = { uMin: RENDER.waveUMin - 6, uMax: RENDER.waveUMax + 6, zMin: -112, zMax: 86 };

export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly chase: ChaseCamera;
  private readonly water: THREE.ShaderMaterial;
  private wave: WaveMesh;
  private readonly scenery: Scenery;
  private readonly surfer = new Surfer();
  private spray: Spray;
  private readonly wake = new Wake();
  private readonly column = createColumn();
  private quality: RenderQuality;
  private readonly sun: THREE.DirectionalLight;
  private readonly hemisphere: THREE.HemisphereLight;
  private readonly boardQuat = new THREE.Quaternion();
  private readonly scratch = new THREE.Vector3();
  private mistTimer = 0;
  private lipTimer = 0;
  private boilTimer = 0;

  constructor(canvas: HTMLCanvasElement, quality: RenderQuality) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: RENDER[quality].antialias,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setClearColor(PALETTE.fog);

    const sunDirection = new THREE.Vector3(SUN_DIRECTION.x, SUN_DIRECTION.y, SUN_DIRECTION.z).normalize();
    this.scene.fog = new THREE.FogExp2(PALETTE.fog, FOG_DENSITY);
    this.hemisphere = new THREE.HemisphereLight('#cfe6f0', '#2f6f78', 1.5);
    this.sun = new THREE.DirectionalLight(PALETTE.sun, 2.2);
    this.sun.position.copy(sunDirection).multiplyScalar(100);
    const fill = new THREE.DirectionalLight('#9fd8e6', 0.7);
    fill.position.set(-0.3, 0.6, 1).multiplyScalar(100);
    this.scene.add(this.hemisphere, this.sun, fill);

    this.water = new THREE.ShaderMaterial({
      vertexShader: WATER_VERTEX,
      fragmentShader: WATER_FRAGMENT,
      side: THREE.DoubleSide,
      uniforms: {
        uSunDir: { value: sunDirection },
        uSunColor: { value: new THREE.Color(PALETTE.sun) },
        uSkyTop: { value: new THREE.Color(PALETTE.skyTop) },
        uHorizon: { value: new THREE.Color(PALETTE.horizon) },
        uDeep: { value: new THREE.Color(PALETTE.waterDeep) },
        uMid: { value: new THREE.Color(PALETTE.waterMid) },
        uLip: { value: new THREE.Color(PALETTE.waterLip) },
        uFoam: { value: new THREE.Color(PALETTE.foam) },
        uFog: { value: new THREE.Color(PALETTE.fog) },
        uFogDensity: { value: FOG_DENSITY },
        uTime: { value: 0 },
        uDetail: { value: quality === 'high' ? 1 : 0.6 },
        uOceanNear: { value: new THREE.Color(PALETTE.oceanNear) },
        uOceanDeep: { value: new THREE.Color(PALETTE.oceanDeep) },
        uHaze: { value: OCEAN_HAZE },
      },
    });

    this.scenery = new Scenery(sunDirection, quality);
    this.wave = new WaveMesh(this.water, quality);
    this.spray = new Spray(RENDER[quality].particles);
    this.chase = new ChaseCamera(1);
    this.scene.add(this.scenery.group, this.wave.body, this.wave.curl, this.surfer.root, this.spray.points, this.wake.mesh);
  }

  get camera() {
    return this.chase.camera;
  }

  setQuality(quality: RenderQuality) {
    if (quality === this.quality) return;
    this.quality = quality;
    this.scene.remove(this.wave.body, this.wave.curl, this.spray.points);
    this.wave.dispose();
    this.spray.dispose();
    this.wave = new WaveMesh(this.water, quality);
    this.spray = new Spray(RENDER[quality].particles);
    this.scene.add(this.wave.body, this.wave.curl, this.spray.points);
    this.water.uniforms.uDetail.value = quality === 'high' ? 1 : 0.6;
  }

  resize(width: number, height: number) {
    const ratio = Math.min(window.devicePixelRatio || 1, RENDER[this.quality].pixelRatio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.chase.camera.aspect = width / Math.max(1, height);
    // Keep the wave readable on tall phone screens by widening the view.
    this.chase.camera.zoom = this.chase.camera.aspect < 0.8 ? 0.72 : 1;
    this.chase.camera.updateProjectionMatrix();
    this.spray.setViewportHeight(height * ratio);
  }

  resetEffects() {
    this.spray.clear();
    this.wake.clear();
    this.chase.reset();
  }

  emit(effect: Emit) {
    this.spray.emit(effect);
  }

  shake(amount: number) {
    this.chase.shake(amount);
  }

  private surfaceAt = (x: number, z: number) => heightInColumn(columnAt(x, this.currentCurl, this.column), z);
  private currentCurl = 0;

  render(frame: FrameState, dt: number) {
    this.currentCurl = frame.curlX;
    this.water.uniforms.uTime.value = frame.time;
    this.wave.update(frame.curlX, frame.time);

    const root = this.surfer.root;
    root.position.set(frame.position.x, frame.position.y, frame.position.z);
    this.boardQuat.set(frame.orientation.x, frame.orientation.y, frame.orientation.z, frame.orientation.w);
    root.quaternion.copy(this.boardQuat);
    // Stand the rider closer to vertical: feet on the board, body balanced over gravity.
    const localUp = this.scratch.set(0, 1, 0).applyQuaternion(this.boardQuat.clone().invert());
    this.surfer.balance(localUp, frame.mode === 'riding' ? 0.55 : 0.2);
    this.surfer.pose(frame.pose);

    this.updateEffects(frame, dt);

    const target: CameraTarget = {
      x: frame.position.x,
      y: frame.position.y,
      z: frame.position.z,
      vx: frame.velocity.x,
      vz: frame.velocity.z,
      speed: frame.speed,
      airborne: frame.mode === 'air',
      wipeout: frame.mode === 'wipeout',
    };
    this.chase.update(target, dt, this.surfaceAt, frame.time);
    this.scenery.update(this.chase.camera.position.x, this.chase.camera.position.z, frame.curlX, WAVE_BOX, frame.time);
    this.renderer.render(this.scene, this.chase.camera);
  }

  private updateEffects(frame: FrameState, dt: number) {
    const riding = frame.mode === 'riding';
    const side = this.scratch.set(0, 0, 1).applyQuaternion(this.boardQuat);
    const forward = new THREE.Vector3(1, 0, 0).applyQuaternion(this.boardQuat);
    // Wake from the tail.
    const tailX = frame.position.x - forward.x * 0.7;
    const tailY = frame.position.y - forward.y * 0.7;
    const tailZ = frame.position.z - forward.z * 0.7;
    this.wake.record(dt, riding, tailX, tailY, tailZ, frame.normal.x, frame.normal.y, frame.normal.z, side.x, side.z, Math.min(1, 0.4 + frame.speed / 18));

    // Rail spray, thrown off the outside of the turn and scaled by slip and speed.
    if (riding && frame.spray > 0.08) {
      const outward = frame.turn >= 0 ? 1 : -1;
      const count = Math.min(6, Math.round(frame.spray * 6 * dt * 60));
      if (count > 0) {
        const speedScale = 0.25 + frame.spray * 0.5;
        this.spray.emit({
          x: tailX + side.x * 0.25 * outward,
          y: tailY + 0.05,
          z: tailZ + side.z * 0.25 * outward,
          vx: frame.velocity.x * 0.45 + side.x * outward * 4 * speedScale + frame.normal.x * 2,
          vy: 3.5 * speedScale + frame.normal.y * 2.2 + 1,
          vz: frame.velocity.z * 0.45 + side.z * outward * 4 * speedScale + frame.normal.z * 2,
          spread: 1.6,
          size: 0.22 + frame.spray * 0.25,
          life: 0.7,
          count,
        });
      }
    }
    if (frame.whitewater && riding) {
      this.spray.emit({ x: frame.position.x, y: frame.position.y + 0.2, z: frame.position.z, vx: 0, vy: 2, vz: 1, spread: 2.5, size: 0.4, life: 0.8, count: 1 });
    }

    // Spray feathering off the crest, blown back over the wave by the offshore breeze.
    this.lipTimer += dt;
    const lipInterval = this.quality === 'high' ? 1 / 90 : 1 / 35;
    while (this.lipTimer > lipInterval) {
      this.lipTimer -= lipInterval;
      const r = Math.random();
      const u = 0.5 + 70 * r * r;
      const x = frame.curlX + u;
      const column = columnAt(x, frame.curlX, this.column);
      if (column.height < 2) continue;
      const strength = 0.45 + column.throwAmount;
      this.spray.emit({
        x,
        y: column.height + 0.15,
        z: -0.2,
        vx: 1.2,
        vy: 1.6 + Math.random() * 2.2 * strength,
        vz: -2.5 - Math.random() * 3,
        spread: 0.9,
        size: 0.35 + 0.45 * strength,
        life: 0.9,
        count: 1,
      });
    }

    // Boiling foam over the broken section behind the curl.
    this.boilTimer += dt;
    const boilInterval = this.quality === 'high' ? 1 / 40 : 1 / 15;
    while (this.boilTimer > boilInterval) {
      this.boilTimer -= boilInterval;
      const x = frame.curlX - Math.random() * 28;
      const column = columnAt(x, frame.curlX, this.column);
      const z = column.width * (0.2 + Math.random() * 1.4);
      const y = heightInColumn(column, z) + column.height * 0.12;
      this.spray.emit({ x, y, z, vx: 1.5, vy: 1.5 + Math.random() * 2, vz: 2, spread: 1.6, size: 0.8, life: 1.1, count: 1 });
    }

    // Mist where the lip lands on the flats.
    this.mistTimer += dt;
    const mistInterval = this.quality === 'high' ? 1 / 45 : 1 / 18;
    while (this.mistTimer > mistInterval) {
      this.mistTimer -= mistInterval;
      const u = -2 + Math.random() * 3.5;
      const x = frame.curlX + u;
      const column = columnAt(x, frame.curlX, this.column);
      const z = column.width * (0.3 + Math.random() * 0.5);
      const y = heightInColumn(column, z) + 0.3;
      this.spray.emit({ x, y, z, vx: 2.5, vy: 3 + Math.random() * 3, vz: 1.5, spread: 2.5, size: 0.9, life: 1.3, count: 1 });
    }
    this.spray.update(dt);
  }

  dispose() {
    this.wave.dispose();
    this.spray.dispose();
    this.wake.dispose();
    this.surfer.dispose();
    this.scenery.dispose();
    this.water.dispose();
    this.renderer.dispose();
  }
}
