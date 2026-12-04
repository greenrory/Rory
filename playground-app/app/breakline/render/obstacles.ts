// Models for the things floating on the face. Each kind is built once from simple shapes and
// cloned per obstacle (clones share geometry and materials). Positions come from the simulation;
// this only adds bobbing, swimming and facing so they feel alive.

import * as THREE from 'three';
import type { Obstacle } from '../game/obstacles.ts';
import { obstacleSurface } from '../game/obstacles.ts';
import type { ObstacleKindId } from '../game/spots.ts';

type Builder = (kit: Kit) => THREE.Group;

class Kit {
  readonly disposables: { dispose(): void }[] = [];
  private readonly materials = new Map<string, THREE.Material>();

  material(color: string, options: { rough?: number; emissive?: number; flat?: boolean } = {}) {
    const key = `${color}:${options.rough ?? 0.6}:${options.emissive ?? 0}:${options.flat ? 1 : 0}`;
    let material = this.materials.get(key);
    if (!material) {
      material = new THREE.MeshStandardMaterial({
        color,
        roughness: options.rough ?? 0.6,
        emissive: options.emissive ? color : '#000000',
        emissiveIntensity: options.emissive ?? 0,
        flatShading: options.flat ?? false,
      });
      this.materials.set(key, material);
      this.disposables.push(material);
    }
    return material;
  }

  mesh(geometry: THREE.BufferGeometry, material: THREE.Material, name = '') {
    this.disposables.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    return mesh;
  }

  sphere(radius: number, material: THREE.Material, sx = 1, sy = 1, sz = 1) {
    const geometry = new THREE.SphereGeometry(radius, 16, 12);
    geometry.scale(sx, sy, sz);
    return this.mesh(geometry, material);
  }

  /** A flat triangular fin in the xy plane. */
  fin(base: number, height: number, sweep: number, material: THREE.Material, name = '') {
    const shape = new THREE.Shape();
    shape.moveTo(-base / 2, 0);
    shape.lineTo(base / 2, 0);
    shape.quadraticCurveTo(base * 0.1, height * 0.4, -base / 2 - sweep, height);
    shape.lineTo(-base / 2, 0);
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false });
    geometry.translate(0, 0, -0.015);
    return this.mesh(geometry, material, name);
  }

  canvasTexture(draw: (ctx: CanvasRenderingContext2D, size: number) => void) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    draw(ctx, 128);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.disposables.push(texture);
    return texture;
  }
}

const BUILDERS: Record<ObstacleKindId, Builder> = {
  smiley(kit) {
    // A yellow float with a big smile, the AquaEdge Island mascot.
    const texture = kit.canvasTexture((ctx) => {
      ctx.fillStyle = '#ffd23a';
      ctx.fillRect(0, 0, 256, 128);
      // The face is painted around u = 0.25 (facing +z before turning toward the camera).
      ctx.fillStyle = '#1d1a14';
      ctx.beginPath();
      ctx.ellipse(54, 32, 5, 10, 0, 0, Math.PI * 2);
      ctx.ellipse(74, 32, 5, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#1d1a14';
      ctx.beginPath();
      ctx.arc(64, 42, 20, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    });
    const material = new THREE.MeshStandardMaterial({ map: texture, color: texture ? '#ffffff' : '#ffd23a', roughness: 0.35 });
    kit.disposables.push(material);
    const ball = kit.mesh(new THREE.SphereGeometry(0.36, 28, 18), material, 'face');
    ball.position.y = 0.02;
    const group = new THREE.Group();
    group.add(ball);
    group.userData.faceCamera = true;
    return group;
  },
  shark(kit) {
    const skin = kit.material('#5f6f7c', { rough: 0.45 });
    const group = new THREE.Group();
    const body = kit.sphere(0.5, skin, 1.9, 0.42, 0.55);
    body.position.y = -0.14;
    const dorsal = kit.fin(0.42, 0.5, 0.16, skin);
    dorsal.position.set(0.05, 0.02, 0);
    const tail = kit.fin(0.26, 0.42, 0.18, skin, 'tail');
    tail.position.set(-0.95, -0.08, 0);
    tail.rotation.z = 0.5;
    group.add(body, dorsal, tail);
    group.userData.swim = 3.2;
    return group;
  },
  turtle(kit) {
    const shell = kit.material('#5b6a35', { rough: 0.7 });
    const scute = kit.material('#3f4a24', { rough: 0.7, flat: true });
    const skin = kit.material('#8f9363', { rough: 0.8 });
    const group = new THREE.Group();
    const back = kit.sphere(0.44, shell, 1.15, 0.38, 0.95);
    back.position.y = -0.05;
    const plates = kit.mesh(new THREE.IcosahedronGeometry(0.3, 1), scute);
    plates.scale.set(1.25, 0.35, 1);
    plates.position.y = 0.04;
    const head = kit.sphere(0.12, skin, 1.4, 0.9, 1);
    head.position.set(0.58, -0.02, 0);
    group.add(back, plates, head);
    for (const [x, z, name] of [[0.3, 0.42, 'flipperA'], [0.3, -0.42, 'flipperB'], [-0.32, 0.3, ''], [-0.32, -0.3, '']] as const) {
      const flipper = kit.sphere(0.16, skin, 1.6, 0.25, 0.8);
      flipper.position.set(x, -0.08, z);
      flipper.name = name;
      group.add(flipper);
    }
    return group;
  },
  seal(kit) {
    const fur = kit.material('#6f6a62', { rough: 0.5 });
    const dark = kit.material('#2a2724', { rough: 0.4 });
    const group = new THREE.Group();
    const body = kit.sphere(0.4, fur, 1.7, 0.5, 0.6);
    body.position.y = -0.1;
    const head = new THREE.Group();
    head.name = 'head';
    const skull = kit.sphere(0.17, fur, 1.15, 1, 1);
    const snout = kit.sphere(0.09, fur, 1.2, 0.8, 1);
    snout.position.set(0.17, -0.03, 0);
    const eyeA = kit.sphere(0.03, dark);
    eyeA.position.set(0.11, 0.06, 0.09);
    const eyeB = eyeA.clone();
    eyeB.position.z = -0.09;
    head.add(skull, snout, eyeA, eyeB);
    head.position.set(0.62, 0.06, 0);
    group.add(body, head);
    return group;
  },
  kelp(kit) {
    const blade = kit.material('#6b5a22', { rough: 0.8, flat: true });
    const bulb = kit.material('#83702c', { rough: 0.6 });
    const group = new THREE.Group();
    for (let k = 0; k < 7; k += 1) {
      const angle = (k / 7) * Math.PI * 2;
      const leaf = kit.mesh(new THREE.BoxGeometry(1.1, 0.02, 0.16), blade);
      leaf.position.set(Math.cos(angle) * 0.35, 0.02 + (k % 2) * 0.02, Math.sin(angle) * 0.35);
      leaf.rotation.y = -angle + 0.4;
      group.add(leaf);
      const float = kit.sphere(0.07, bulb);
      float.position.set(Math.cos(angle) * 0.2, 0.05, Math.sin(angle) * 0.2);
      group.add(float);
    }
    return group;
  },
  coconut(kit) {
    const husk = kit.material('#6e4b2a', { rough: 0.85, flat: true });
    const group = new THREE.Group();
    for (const [x, z] of [[0, 0], [0.22, 0.12], [-0.08, -0.2]]) {
      const nut = kit.mesh(new THREE.IcosahedronGeometry(0.14, 1), husk);
      nut.scale.set(1.15, 1, 1);
      nut.position.set(x, 0, z);
      group.add(nut);
    }
    return group;
  },
  bodysurfer(kit) {
    // Head up, arms out front, swim fins kicking behind: a Wedge regular.
    const suit = kit.material('#16191d', { rough: 0.45 });
    const skin = kit.material('#c99670', { rough: 0.6 });
    const hair = kit.material('#3a2a1c', { rough: 0.8 });
    const finMaterial = kit.material('#2f6fd6', { rough: 0.4 });
    const group = new THREE.Group();
    const torso = kit.sphere(0.24, suit, 1.8, 0.6, 0.9);
    torso.position.set(0, -0.12, 0);
    const head = kit.sphere(0.12, skin, 1, 1.1, 1);
    head.position.set(0.42, 0.06, 0);
    const cap = kit.sphere(0.125, hair, 1, 0.7, 1);
    cap.position.set(0.4, 0.11, 0);
    const arm = kit.sphere(0.06, suit, 5, 1, 1);
    arm.position.set(0.62, -0.02, 0.18);
    const arm2 = arm.clone();
    arm2.position.z = -0.18;
    const fins = new THREE.Group();
    fins.name = 'kick';
    const finA = kit.mesh(new THREE.BoxGeometry(0.34, 0.03, 0.15), finMaterial);
    finA.position.set(-0.75, 0, 0.1);
    const finB = finA.clone();
    finB.position.z = -0.1;
    fins.add(finA, finB);
    group.add(torso, head, cap, arm, arm2, fins);
    return group;
  },
  gull(kit) {
    const white = kit.material('#f3f1ec', { rough: 0.6 });
    const grey = kit.material('#9aa3aa', { rough: 0.6 });
    const beak = kit.material('#f0b43c', { rough: 0.5 });
    const group = new THREE.Group();
    const body = kit.sphere(0.18, white, 1.6, 0.75, 0.85);
    body.position.y = 0.06;
    const wings = kit.sphere(0.17, grey, 1.5, 0.45, 0.95);
    wings.position.set(-0.04, 0.12, 0);
    const head = kit.sphere(0.09, white);
    head.position.set(0.22, 0.2, 0);
    const bill = kit.mesh(new THREE.ConeGeometry(0.025, 0.1, 6), beak);
    bill.rotation.z = -Math.PI / 2;
    bill.position.set(0.33, 0.19, 0);
    group.add(body, wings, head, bill);
    return group;
  },
  dolphin(kit) {
    const skin = kit.material('#7d8a96', { rough: 0.35 });
    const group = new THREE.Group();
    const arc = new THREE.Group();
    arc.name = 'porpoise';
    const body = kit.sphere(0.45, skin, 2.1, 0.5, 0.55);
    const beak = kit.sphere(0.12, skin, 1.8, 0.6, 0.6);
    beak.position.set(0.98, -0.04, 0);
    const dorsal = kit.fin(0.3, 0.34, 0.18, skin);
    dorsal.position.set(0, 0.17, 0);
    const fluke = kit.sphere(0.2, skin, 0.5, 0.12, 1.5);
    fluke.position.set(-0.98, 0, 0);
    arc.add(body, beak, dorsal, fluke);
    group.add(arc);
    return group;
  },
  pelican(kit) {
    const plumage = kit.material('#8a8178', { rough: 0.7 });
    const neckColor = kit.material('#e9e3d6', { rough: 0.7 });
    const billColor = kit.material('#c58a4a', { rough: 0.5 });
    const group = new THREE.Group();
    const body = kit.sphere(0.28, plumage, 1.5, 0.7, 0.85);
    body.position.y = 0.08;
    const neck = kit.mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.36, 8), neckColor);
    neck.position.set(0.3, 0.3, 0);
    neck.rotation.z = -0.35;
    const head = kit.sphere(0.08, neckColor, 1.2, 1, 1);
    head.position.set(0.38, 0.48, 0);
    const bill = kit.mesh(new THREE.ConeGeometry(0.05, 0.42, 6), billColor);
    bill.rotation.z = Math.PI / 2 + 0.5;
    bill.position.set(0.56, 0.38, 0);
    group.add(body, neck, head, bill);
    return group;
  },
  buoy(kit) {
    const red = kit.material('#e6452f', { rough: 0.4 });
    const white = kit.material('#f4f1ea', { rough: 0.4 });
    const group = new THREE.Group();
    const base = kit.mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.3, 16), red);
    base.position.y = 0.02;
    const band = kit.mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.12, 16), white);
    band.position.y = 0.23;
    const top = kit.mesh(new THREE.ConeGeometry(0.2, 0.2, 16), red);
    top.position.y = 0.39;
    group.add(base, band, top);
    return group;
  },
  duck(kit) {
    const yellow = kit.material('#ffd23a', { rough: 0.3 });
    const orange = kit.material('#ff8a1e', { rough: 0.4 });
    const dark = kit.material('#1d1a14', { rough: 0.3 });
    const group = new THREE.Group();
    const body = kit.sphere(0.36, yellow, 1.3, 0.75, 1);
    body.position.y = 0.05;
    const tail = kit.sphere(0.14, yellow, 1, 1, 1);
    tail.position.set(-0.4, 0.22, 0);
    const head = kit.sphere(0.21, yellow);
    head.position.set(0.25, 0.45, 0);
    const beak = kit.sphere(0.1, orange, 1.4, 0.45, 1);
    beak.position.set(0.47, 0.42, 0);
    const eyeA = kit.sphere(0.035, dark);
    eyeA.position.set(0.39, 0.53, 0.11);
    const eyeB = eyeA.clone();
    eyeB.position.z = -0.11;
    group.add(body, tail, head, beak, eyeA, eyeB);
    return group;
  },
  jetski(kit) {
    // A rescue jet ski that got away from its driver, still towing its sled.
    const hull = kit.material('#f2f2ee', { rough: 0.35 });
    const stripe = kit.material('#e2402f', { rough: 0.4 });
    const dark = kit.material('#1b1e22', { rough: 0.5 });
    const sledColor = kit.material('#f5c518', { rough: 0.45 });
    const group = new THREE.Group();
    const body = kit.sphere(0.5, hull, 2.6, 0.42, 0.95);
    body.position.set(0, 0.04, 0);
    const band = kit.sphere(0.5, stripe, 2.62, 0.18, 0.97);
    band.position.set(0, 0.0, 0);
    const seat = kit.sphere(0.22, dark, 2.6, 0.55, 0.9);
    seat.position.set(-0.2, 0.26, 0);
    const bars = kit.mesh(new THREE.BoxGeometry(0.08, 0.06, 0.62), dark);
    bars.position.set(0.48, 0.4, 0);
    const neck = kit.mesh(new THREE.BoxGeometry(0.12, 0.24, 0.12), dark);
    neck.position.set(0.48, 0.28, 0);
    const sled = kit.mesh(new THREE.BoxGeometry(1.5, 0.12, 0.95), sledColor);
    sled.position.set(-2.1, -0.02, 0);
    const handles = kit.mesh(new THREE.BoxGeometry(1.3, 0.05, 0.04), dark);
    handles.position.set(-2.1, 0.07, 0.42);
    const handles2 = handles.clone();
    handles2.position.z = -0.42;
    group.add(body, band, seat, bars, neck, sled, handles, handles2);
    return group;
  },
  ring(kit) {
    const texture = kit.canvasTexture((ctx) => {
      for (let k = 0; k < 8; k += 1) {
        ctx.fillStyle = k % 2 ? '#f6f3ec' : '#ff5a4a';
        ctx.fillRect(k * 32, 0, 32, 128);
      }
    });
    const material = new THREE.MeshStandardMaterial({ map: texture, color: texture ? '#ffffff' : '#ff5a4a', roughness: 0.3 });
    kit.disposables.push(material);
    const ring = kit.mesh(new THREE.TorusGeometry(0.4, 0.13, 12, 32), material);
    ring.rotation.x = Math.PI / 2;
    const group = new THREE.Group();
    group.add(ring);
    return group;
  },
};

export class ObstacleView {
  readonly group = new THREE.Group();
  private readonly kit = new Kit();
  private readonly templates = new Map<ObstacleKindId, THREE.Group>();
  private readonly live = new Map<number, THREE.Group>();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly normal = new THREE.Vector3();
  private readonly tilt = new THREE.Quaternion();
  private readonly yaw = new THREE.Quaternion();

  private template(kind: ObstacleKindId) {
    let template = this.templates.get(kind);
    if (!template) {
      template = BUILDERS[kind](this.kit);
      this.templates.set(kind, template);
    }
    return template;
  }

  update(obstacles: readonly Obstacle[], curlX: number, time: number, camera: THREE.Vector3) {
    const seen = new Set<number>();
    for (const obstacle of obstacles) {
      seen.add(obstacle.id);
      let model = this.live.get(obstacle.id);
      if (!model) {
        model = this.template(obstacle.kind).clone();
        this.live.set(obstacle.id, model);
        this.group.add(model);
      }
      const surface = obstacleSurface(obstacle, curlX);
      const bob = Math.sin(time * 2.2 + obstacle.phase) * 0.04;
      model.position.set(surface.position.x, surface.position.y + bob, surface.position.z);
      // Float level with the water: tip toward the face's normal, then turn to swim or look.
      this.normal.set(surface.normal.x, surface.normal.y, surface.normal.z);
      this.tilt.setFromUnitVectors(this.up, this.normal);
      let heading = obstacle.drift < 0 ? Math.PI : 0;
      if (model.userData.faceCamera) {
        heading = Math.atan2(-(camera.z - model.position.z), camera.x - model.position.x) + Math.PI / 2;
      } else {
        heading += Math.sin(time * 0.7 + obstacle.phase) * 0.25;
      }
      this.yaw.setFromAxisAngle(this.up, heading);
      model.quaternion.copy(this.tilt).multiply(this.yaw);
      this.animate(model, obstacle, time);
    }
    for (const [id, model] of this.live) {
      if (seen.has(id)) continue;
      this.group.remove(model);
      this.live.delete(id);
    }
  }

  private animate(model: THREE.Group, obstacle: Obstacle, time: number) {
    const t = time + obstacle.phase;
    const swim = model.userData.swim as number | undefined;
    if (swim) {
      const tail = model.getObjectByName('tail');
      if (tail) tail.rotation.y = Math.sin(t * swim) * 0.45;
    }
    const flipperA = model.getObjectByName('flipperA');
    const flipperB = model.getObjectByName('flipperB');
    if (flipperA && flipperB) {
      flipperA.rotation.y = Math.sin(t * 2.4) * 0.5;
      flipperB.rotation.y = -Math.sin(t * 2.4) * 0.5;
    }
    const head = model.getObjectByName('head');
    if (head) head.position.y = 0.06 + Math.max(0, Math.sin(t * 0.8)) * 0.08;
    const kick = model.getObjectByName('kick');
    if (kick) kick.rotation.z = Math.sin(t * 6) * 0.25;
    const porpoise = model.getObjectByName('porpoise');
    if (porpoise) {
      // Rolling up through the surface and back down.
      const phase = Math.sin(t * 1.3);
      porpoise.position.y = -0.1 + phase * 0.12;
      porpoise.rotation.z = Math.cos(t * 1.3) * 0.25;
    }
  }

  clear() {
    for (const model of this.live.values()) this.group.remove(model);
    this.live.clear();
  }

  dispose() {
    this.clear();
    for (const item of this.kit.disposables) item.dispose();
  }
}
