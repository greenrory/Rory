// The board and the articulated surfer. The pose is solved procedurally each frame:
// feet stay planted on the deck, knees bend by two-bone IK, and the torso, arms and head respond
// to compression, rail angle, turning, grabs and wipeouts.

import * as THREE from 'three';
import { boardById, DEFAULT_BOARD, type BoardShape } from '../game/boards.ts';
import { clamp, lerp, rng } from '../game/mathx.ts';
import { PALETTE } from './palette.ts';

export interface SurferPose {
  /** 0 standing tall, 1 deeply compressed. */
  compress: number;
  /** Extra crouch while loading a pop. */
  crouch: number;
  /** Rail angle (rad), positive leaning right. */
  rail: number;
  /** Board turn rate, for upper-body twist and arm balance. */
  turn: number;
  grab: boolean;
  /** 0..1 how far into a wipeout tumble. */
  tumble: number;
  airborne: boolean;
  time: number;
}

// Boards are built from their shape numbers (game/boards.ts): outline, foil, rocker, tail and fins.
// Carbon builds have a white deck with a carbon-fibre strip down the middle instead of a timber
// stringer and a full carbon-fibre bottom; PU builds are white with a timber stringer.
const CARBON_STRIP_HALF = 0.03;
/** Tail pad length (m) and the kick at its back edge. */
const PAD_LENGTH = 0.3;
const KICK_LENGTH = 0.125;
const SWALLOW_DEPTH = 0.13;
const AROUND = 28;

/** Half width of the outline at t (0 tail, 1 nose). */
function boardHalfWidth(shape: BoardShape, t: number) {
  const tail = shape.tailWidth + (1 - shape.tailWidth) * Math.pow(Math.sin(Math.min(1, t / shape.widePoint) * Math.PI * 0.5), 0.7);
  const nose = Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, t - shape.noseStart) / (1 - shape.noseStart), shape.noseCurve)), shape.noseFull);
  return Math.max(0.01, shape.halfWidth * tail * nose);
}

function boardThickness(shape: BoardShape, t: number) {
  return shape.thickness * (0.4 + 0.6 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t * 1.04 - 0.02))), 0.6));
}

function boardRocker(shape: BoardShape, t: number) {
  return shape.noseRocker * Math.pow(Math.max(0, t - 0.55) / 0.45, 2.3) + 0.04 * Math.pow(Math.max(0, 0.3 - t) / 0.3, 2);
}

/** Tail pad lift and kick at t. */
function padLift(shape: BoardShape, t: number) {
  if (!shape.pad) return 0;
  const metres = t * shape.length;
  if (metres >= PAD_LENGTH) return 0;
  return 0.006 + (metres < KICK_LENGTH ? 0.022 * Math.sin((metres / KICK_LENGTH) * Math.PI) : 0);
}

/** Height of the deck's centreline at board-space x (including the tail pad and its kick). */
export function deckHeight(shape: BoardShape, x: number) {
  const t = Math.min(1, Math.max(0, x / shape.length + 0.5));
  return boardRocker(shape, t) + boardThickness(shape, t) * 0.72 + padLift(shape, t) + 0.02;
}

/** Where the feet go: back foot over the fins, front foot a stance width ahead. On longer boards the
 * rider stands further forward, toward the middle, like trimming a log. */
export function stance(shape: BoardShape) {
  const back = -shape.length / 2 + 0.33 + Math.max(0, shape.length - 2.2) * 0.9;
  return { back, front: back + 0.76 };
}

function boardGeometry(shape: BoardShape) {
  const lengthSteps = 72;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const length = shape.length;
  for (let i = 0; i <= lengthSteps; i += 1) {
    const t = i / lengthSteps;
    const halfWidth = boardHalfWidth(shape, t);
    // Foil: thickest under the chest, thin rails toward both ends. Rocker: lifted nose, a little tail kick.
    const thickness = boardThickness(shape, t);
    const rocker = boardRocker(shape, t);
    const lift = padLift(shape, t);
    // One extra vertex closes the ring so the texture has no seam smear at the rail.
    for (let k = 0; k <= AROUND; k += 1) {
      const a = (k / AROUND) * Math.PI * 2;
      const c = Math.cos(a);
      const sn = Math.sin(a);
      const deckSide = sn > 0;
      const concave = deckSide ? 0 : 0.006 * (1 - Math.abs(c)) * Math.sin(Math.PI * t);
      let y = rocker + (deckSide ? Math.pow(sn, 0.8) * thickness * 0.72 : sn * thickness * 0.28 + concave);
      if (deckSide && lift > 0 && sn > 0.35) y += 0.006 + (lift - 0.006) * sn;
      let along = t * length;
      if (shape.tail === 'swallow') {
        // Cut a V into the tail: the centre of the tail is pulled forward, leaving two points.
        along = Math.max(along, SWALLOW_DEPTH * Math.pow(1 - Math.abs(c), 1.3));
      } else if (shape.tail === 'roundpin') {
        // Round the tail corners off into a pin.
        along = Math.max(along, 0.05 * Math.abs(c) * Math.max(0, 1 - t / 0.03));
      }
      const z = c * halfWidth * (deckSide ? 0.97 : 1);
      positions.push(along - length / 2, y + 0.02, z);
      uvs.push(t, k / AROUND);
    }
  }
  const ring = AROUND + 1;
  for (let i = 0; i < lengthSteps; i += 1) {
    for (let k = 0; k < AROUND; k += 1) {
      const a = i * ring + k;
      const b = a + 1;
      const c = a + ring;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Paints a 2x2 twill carbon weave into a rectangle of the canvas. */
function carbonWeave(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, cell: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  ctx.fillStyle = PALETTE.carbonDark;
  ctx.fillRect(x, y, width, height);
  for (let row = Math.floor(y / cell); row * cell < y + height; row += 1) {
    for (let col = Math.floor(x / cell); col * cell < x + width; col += 1) {
      // Twill: tows go over two and under two, stepping one cell each row.
      const horizontal = (Math.floor((col + row) / 2) % 2) === 0;
      const px = col * cell;
      const py = row * cell;
      const gradient = horizontal
        ? ctx.createLinearGradient(px, py, px, py + cell)
        : ctx.createLinearGradient(px, py, px + cell, py);
      gradient.addColorStop(0, PALETTE.carbonDark);
      gradient.addColorStop(0.5, horizontal ? PALETTE.carbonLight : PALETTE.carbonMid);
      gradient.addColorStop(1, PALETTE.carbonDark);
      ctx.fillStyle = gradient;
      ctx.fillRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
    }
  }
  ctx.restore();
}

/** The board's paint job as a texture: u runs tail to nose, v runs around the rail (deck centre at 0.25). */
function boardTexture(shape: BoardShape) {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const vOf = (angle: number) => (angle / (Math.PI * 2)) * height;
  /** Paints a band of constant width (metres) down the centreline of the deck or the bottom. */
  const centreBand = (halfMetres: number, centre: number, paint: (px: number, top: number, bottom: number) => void) => {
    for (let px = 0; px < width; px += 2) {
      const ratio = Math.min(1, halfMetres / boardHalfWidth(shape, px / width));
      const half = Math.PI / 2 - Math.acos(ratio);
      paint(px, vOf(centre - half), vOf(centre + half));
    }
  };
  // Clean white deck and rails.
  ctx.fillStyle = PALETTE.board;
  ctx.fillRect(0, 0, width, height);
  if (shape.construction === 'carbon') {
    // Carbon bottom: everything below the rail line, wrapping just under the rail edge.
    const railBelow = Math.PI + 0.12;
    carbonWeave(ctx, 0, vOf(railBelow), width, vOf(Math.PI * 2 - 0.12) - vOf(railBelow), 6);
    // Carbon strip down the middle of the deck, a constant width in metres along the whole board.
    centreBand(CARBON_STRIP_HALF, Math.PI / 2, (px, top, bottom) => carbonWeave(ctx, px, top, 2, bottom - top, 6));
    // Fine white pinlines either side of the strip.
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    centreBand(CARBON_STRIP_HALF + 0.003, Math.PI / 2, (px, top, bottom) => {
      ctx.fillRect(px, top - 1, 2, 1.4);
      ctx.fillRect(px, bottom, 2, 1.4);
    });
  } else {
    // Polyurethane: glassy white with a thin timber stringer on deck and bottom.
    ctx.fillStyle = PALETTE.boardBottom;
    ctx.fillRect(0, vOf(Math.PI + 0.12), width, vOf(Math.PI * 2 - 0.12) - vOf(Math.PI + 0.12));
    ctx.fillStyle = '#b98d57';
    centreBand(0.0025, Math.PI / 2, (px, top, bottom) => ctx.fillRect(px, top, 2, Math.max(1, bottom - top)));
    centreBand(0.0025, Math.PI * 1.5, (px, top, bottom) => ctx.fillRect(px, top, 2, Math.max(1, bottom - top)));
  }
  if (shape.pad) paintPad(ctx, shape, width, vOf);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  // Canvas rows map straight to v (deck centre at v = 0.25), so no vertical flip.
  texture.flipY = false;
  return texture;
}

/** Black three-piece tail pad with arch grooves. */
function paintPad(ctx: CanvasRenderingContext2D, shape: BoardShape, width: number, vOf: (angle: number) => number) {
  const padWidth = Math.min(0.4, PAD_LENGTH / shape.length) * width;
  const padTop = vOf(0.36);
  const padBottom = vOf(Math.PI - 0.36);
  ctx.fillStyle = PALETTE.tailPad;
  ctx.fillRect(0, padTop, padWidth, padBottom - padTop);
  ctx.fillStyle = PALETTE.tailPadGroove;
  for (let px = 4; px < padWidth; px += 9) ctx.fillRect(px, padTop, 3, padBottom - padTop);
  // Split lines between the three pieces.
  ctx.fillStyle = '#0a0b0d';
  ctx.fillRect(0, vOf(Math.PI / 2 - 0.55), padWidth, 2);
  ctx.fillRect(0, vOf(Math.PI / 2 + 0.55), padWidth, 2);
}

function finGeometry(base: number, depth: number) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(base, 0);
  shape.quadraticCurveTo(base * 0.2, -depth * 0.3, -base * 0.22, -depth);
  shape.quadraticCurveTo(-base * 0.02, -depth * 0.45, 0, 0);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.007, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 });
  geometry.translate(-base * 0.5, 0, -0.0035);
  return geometry;
}

/** Fin placements in board space: [x, z, toe, cant, base, depth]. */
function finLayout(shape: BoardShape): [number, number, number, number, number, number][] {
  const tail = -shape.length / 2;
  const sideAt = (fromTail: number, inset: number) => boardHalfWidth(shape, fromTail / shape.length) - inset;
  if (shape.fins === 'single') {
    // One big, raked centre fin set forward of the tail.
    return [[tail + 0.26, 0, 0, 0, 0.22, 0.21]];
  }
  if (shape.fins === 'twin') {
    // Twin: two big, upright-ish keels set wide near the rails.
    const x = tail + 0.3;
    const z = sideAt(0.3, 0.055);
    return [
      [x, z, 0.06, -0.12, 0.15, 0.13],
      [x, -z, -0.06, 0.12, 0.15, 0.13],
    ];
  }
  // Thruster: a centre fin near the tail and two toed-in, canted side fins.
  const z = sideAt(0.29, 0.032);
  return [
    [tail + 0.128, 0, 0, 0, 0.105, 0.112],
    [tail + 0.29, z, 0.07, -0.11, 0.11, 0.115],
    [tail + 0.29, -z, -0.07, 0.11, 0.11, 0.115],
  ];
}

type Limb = { mesh: THREE.Mesh; radius: number };

export class Surfer {
  readonly root = new THREE.Group();
  readonly board: THREE.Mesh;
  private shape: BoardShape;
  private readonly boardMaterial: THREE.MeshPhysicalMaterial;
  private readonly finMaterial: THREE.MeshStandardMaterial;
  /** Geometry and paint that belong to the current board, replaced on a board change. */
  private boardParts: { dispose(): void }[] = [];
  private readonly rider = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly limbs: Record<string, Limb> = {};
  private readonly joints: Record<string, THREE.Mesh> = {};
  private readonly torso: THREE.Mesh;
  private readonly head: THREE.Group;
  private readonly cylinder: THREE.CylinderGeometry;
  private readonly sphere: THREE.SphereGeometry;
  // Scratch
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(shape: BoardShape = boardById(DEFAULT_BOARD).shape) {
    this.boardMaterial = this.track(
      new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.32, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12 }),
    );
    this.finMaterial = this.track(new THREE.MeshStandardMaterial({ color: PALETTE.fin, roughness: 0.25, transparent: true, opacity: 0.88 }));
    // Full-length black steamer with fluoro and graphite panels.
    const suit = this.track(new THREE.MeshStandardMaterial({ color: PALETTE.wetsuit, roughness: 0.42, metalness: 0.05 }));
    const accent = this.track(new THREE.MeshStandardMaterial({ color: PALETTE.wetsuitAccent, roughness: 0.4, emissive: PALETTE.wetsuitAccent, emissiveIntensity: 0.12 }));
    const panel = this.track(new THREE.MeshStandardMaterial({ color: PALETTE.wetsuitPanel, roughness: 0.5 }));
    const skin = this.track(new THREE.MeshStandardMaterial({ color: PALETTE.skin, roughness: 0.62 }));
    const hair = this.track(new THREE.MeshStandardMaterial({ color: PALETTE.hair, roughness: 0.7, flatShading: true }));

    this.board = new THREE.Mesh(undefined, this.boardMaterial);
    this.board.castShadow = false;
    this.shape = shape;
    this.setBoard(shape);
    this.root.add(this.board);
    this.root.add(this.rider);

    this.cylinder = this.geo(new THREE.CylinderGeometry(1, 1, 1, 10, 1));
    this.sphere = this.geo(new THREE.SphereGeometry(1, 14, 10));
    const limb = (name: string, radius: number, material: THREE.Material) => {
      const mesh = new THREE.Mesh(this.cylinder, material);
      this.rider.add(mesh);
      this.limbs[name] = { mesh, radius };
    };
    const joint = (name: string, radius: number, material: THREE.Material) => {
      const mesh = new THREE.Mesh(this.sphere, material);
      mesh.scale.setScalar(radius);
      this.rider.add(mesh);
      this.joints[name] = mesh;
    };
    limb('frontThigh', 0.075, suit);
    limb('frontShin', 0.06, suit);
    limb('backThigh', 0.075, suit);
    limb('backShin', 0.06, suit);
    limb('frontUpper', 0.05, suit);
    limb('frontLower', 0.043, suit);
    limb('backUpper', 0.05, suit);
    limb('backLower', 0.043, suit);
    joint('frontKnee', 0.068, panel);
    joint('backKnee', 0.068, panel);
    joint('frontFoot', 0.055, skin);
    joint('backFoot', 0.055, skin);
    joint('frontElbow', 0.048, suit);
    joint('backElbow', 0.048, suit);
    joint('frontHand', 0.05, skin);
    joint('backHand', 0.05, skin);
    joint('hips', 0.13, suit);
    joint('frontShoulder', 0.07, panel);
    joint('backShoulder', 0.07, panel);
    // Bands around the limbs: fluoro on the thighs and upper arms, graphite cuffs at wrists and ankles.
    const band = this.geo(new THREE.CylinderGeometry(1.06, 1.06, 1, 14, 1, true));
    const addBand = (limbName: string, at: number, height: number, material: THREE.Material) => {
      const ring = new THREE.Mesh(band, material);
      ring.position.y = at;
      ring.scale.y = height;
      this.limbs[limbName].mesh.add(ring);
    };
    // An almost all-black suit: thin red flashes on the upper arms only, with subtle graphite cuffs.
    addBand('frontUpper', -0.15, 0.07, accent);
    addBand('backUpper', -0.15, 0.07, accent);
    addBand('frontLower', 0.45, 0.08, panel);
    addBand('backLower', 0.45, 0.08, panel);
    addBand('frontShin', 0.45, 0.08, panel);
    addBand('backShin', 0.45, 0.08, panel);
    for (const name of ['frontFoot', 'backFoot']) this.joints[name].scale.set(0.11, 0.04, 0.06);

    this.torso = new THREE.Mesh(this.geo(new THREE.CapsuleGeometry(0.15, 0.32, 4, 12)), suit);
    this.torso.scale.set(1, 1, 0.78);
    // Bold fluoro chest panel over graphite side panels, like a modern performance steamer.
    // A small red chest mark and a black collar; the rest of the suit stays black.
    const mark = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.07, 0.022, 0.02)), accent);
    mark.position.set(0.07, 0.13, 0.11);
    mark.rotation.y = 0.55;
    this.torso.add(mark);
    const collar = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.06, 0.075, 0.05, 12)), suit);
    collar.position.y = 0.3;
    this.torso.add(collar);
    this.rider.add(this.torso);

    this.head = new THREE.Group();
    const skull = new THREE.Mesh(this.sphere, skin);
    skull.scale.set(0.105, 0.125, 0.105);
    // Short wavy-curly dark hair: a close base layer with small clustered curls on top.
    const hairBase = new THREE.Mesh(this.sphere, hair);
    hairBase.scale.set(0.11, 0.108, 0.11);
    hairBase.position.set(-0.01, 0.03, 0);
    const neck = new THREE.Mesh(this.cylinder, skin);
    neck.scale.set(0.045, 0.1, 0.045);
    neck.position.y = -0.12;
    this.head.add(skull, hairBase, neck);
    const curl = this.geo(new THREE.IcosahedronGeometry(1, 1));
    const random = rng(1234);
    for (let i = 0; i < 64; i += 1) {
      // Spread curls over the crown and back of the head, kept off the face (+x) and short at the sides.
      const theta = Math.acos(1 - random() * 1.25);
      const phi = random() * Math.PI * 2;
      const dx = Math.sin(theta) * Math.cos(phi);
      const dy = Math.cos(theta);
      const dz = Math.sin(theta) * Math.sin(phi);
      if (dx > 0.5 && dy < 0.8) continue;
      const lift = 0.98 + random() * 0.05;
      const bump = new THREE.Mesh(curl, hair);
      bump.scale.setScalar(0.017 + random() * 0.01);
      bump.position.set(-0.01 + dx * 0.105 * lift, 0.03 + dy * 0.11 * lift, dz * 0.105 * lift);
      bump.rotation.set(random() * 3, random() * 3, random() * 3);
      this.head.add(bump);
    }
    this.rider.add(this.head);
  }

  /** Swaps in another board: new outline, fins and paint. The rider's stance follows its length. */
  setBoard(shape: BoardShape) {
    this.shape = shape;
    for (const part of this.boardParts) part.dispose();
    this.boardParts = [];
    for (const fin of [...this.board.children]) this.board.remove(fin);
    this.board.geometry.dispose();
    this.board.geometry = boardGeometry(shape);
    const paint = boardTexture(shape);
    this.boardMaterial.map = paint;
    this.boardMaterial.color.set(paint ? '#ffffff' : PALETTE.board);
    this.boardMaterial.needsUpdate = true;
    if (paint) this.boardParts.push(paint);
    for (const [x, z, toe, cant, base, depth] of finLayout(shape)) {
      const finGeo = finGeometry(base, depth);
      this.boardParts.push(finGeo);
      const mesh = new THREE.Mesh(finGeo, this.finMaterial);
      mesh.position.set(x, 0.022, z);
      mesh.rotation.set(cant, toe, 0);
      this.board.add(mesh);
    }
  }

  private track<T extends THREE.Material>(material: T): T {
    this.materials.push(material);
    return material;
  }

  private geo<T extends THREE.BufferGeometry>(geometry: T): T {
    this.geometries.push(geometry);
    return geometry;
  }

  private placeLimb(name: string, from: THREE.Vector3, to: THREE.Vector3) {
    const { mesh, radius } = this.limbs[name];
    const direction = this.a.subVectors(to, from);
    const length = direction.length();
    mesh.position.addVectors(from, to).multiplyScalar(0.5);
    mesh.scale.set(radius, Math.max(length, 0.001), radius);
    mesh.quaternion.setFromUnitVectors(this.up, direction.normalize());
  }

  private placeJoint(name: string, at: THREE.Vector3) {
    this.joints[name].position.copy(at);
  }

  /** Two-bone IK: returns the middle joint between root and end, bending toward `pole`. */
  private solve(root: THREE.Vector3, end: THREE.Vector3, upper: number, lower: number, pole: THREE.Vector3, out: THREE.Vector3) {
    const axis = this.b.subVectors(end, root);
    const distance = clamp(axis.length(), 0.01, upper + lower - 0.001);
    axis.normalize();
    const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
    const height = Math.sqrt(Math.max(0, upper * upper - along * along));
    const bend = pole.clone().sub(axis.clone().multiplyScalar(pole.dot(axis))).normalize();
    out.copy(root).addScaledVector(axis, along).addScaledVector(bend, height);
    return out;
  }

  /**
   * Tilts the rider's body toward world up (given in board space) so they stand balanced over the
   * board instead of perpendicular to a steep face. `amount` 0 keeps them on the board normal.
   */
  balance(worldUpInBoard: THREE.Vector3, amount: number) {
    // Lean across the board freely, but only a little toward nose or tail so both feet stay reachable.
    const lean = this.a.set(worldUpInBoard.x * 0.3, Math.max(worldUpInBoard.y, 0.2), worldUpInBoard.z).normalize();
    const target = this.b.set(0, 1, 0).lerp(lean, amount).normalize();
    this.balanceQuat.setFromUnitVectors(this.up, target);
  }

  private readonly balanceQuat = new THREE.Quaternion();

  /** Poses the rider in board space: +x toward the nose, +y up off the deck, +z the toe-side rail. */
  pose(p: SurferPose) {
    const compress = clamp(Math.max(p.compress, p.crouch), 0, 1);
    const tumble = p.tumble;
    const lean = clamp(p.rail, -1, 1);
    const sway = Math.sin(p.time * 2.1) * 0.015;
    const grabDepth = p.grab ? 1 : 0;

    // Feet planted on the deck: back foot on the tail pad over the fins, front foot just ahead of centre.
    // The sole sits on the deck surface, so the feet never sink into the board.
    const FOOT_HALF_HEIGHT = 0.04;
    const shape = this.shape;
    const feet = stance(shape);
    const frontFoot = new THREE.Vector3(feet.front, deckHeight(shape, feet.front) + FOOT_HALF_HEIGHT, 0.0);
    const backFoot = new THREE.Vector3(feet.back, deckHeight(shape, feet.back) + FOOT_HALF_HEIGHT, 0.0);
    // The body balances over gravity by leaning about the point between the feet.
    const pivot = new THREE.Vector3((frontFoot.x + backFoot.x) / 2, (frontFoot.y + backFoot.y) / 2, 0);
    const q = this.balanceQuat;
    const leanPoint = (point: THREE.Vector3) => point.sub(pivot).applyQuaternion(q).add(pivot);

    const hipHeight = lerp(0.9, 0.62, compress) - grabDepth * 0.16 + sway;
    // Hips shift over the toe or heel rail with the lean, and slightly toward the front foot.
    const hips = leanPoint(new THREE.Vector3(pivot.x + 0.01 + p.turn * 0.02, hipHeight, lean * 0.16 + 0.05));
    const hipAxis = new THREE.Vector3(0.09, 0, 0).applyQuaternion(q);
    const frontHip = hips.clone().add(hipAxis);
    const backHip = hips.clone().sub(hipAxis);
    const kneePole = new THREE.Vector3(0.25, 0, 1).normalize().applyQuaternion(q);
    const backPole = new THREE.Vector3(-0.1, 0, 1).normalize().applyQuaternion(q);
    const frontKnee = this.solve(frontHip, frontFoot, 0.46, 0.46, kneePole, new THREE.Vector3());
    const backKnee = this.solve(backHip, backFoot, 0.46, 0.46, backPole, new THREE.Vector3());

    // Torso bends forward toward the chest-facing (toe) side, more when compressed.
    const bend = 0.28 + compress * 0.45 + grabDepth * 0.35 + Math.max(0, lean) * 0.2;
    const twist = clamp(p.turn * 0.12, -0.35, 0.35);
    const spine = new THREE.Vector3(0.05 + twist * 0.2, Math.cos(bend), Math.sin(bend) * 0.9 + lean * 0.15).normalize().applyQuaternion(q);
    const bodyUp = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const chest = hips.clone().addScaledVector(spine, 0.42);
    const neck = hips.clone().addScaledVector(spine, 0.6);
    const head = neck.clone().addScaledVector(spine, 0.12).add(new THREE.Vector3(0.04, 0, 0.03).applyQuaternion(q));
    const shoulderAxis = new THREE.Vector3(Math.cos(twist), 0, -Math.sin(twist)).applyQuaternion(q);
    const frontShoulder = chest.clone().addScaledVector(shoulderAxis, 0.2).addScaledVector(bodyUp, 0.08);
    const backShoulder = chest.clone().addScaledVector(shoulderAxis, -0.2).addScaledVector(bodyUp, 0.08);

    // Arms balance against the turn; in the air they spread; a grab reaches for the toe rail.
    const balance = clamp(p.turn * 0.25, -0.5, 0.5);
    const lift = p.airborne ? 0.25 : 0;
    const reach = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(q);
    let frontHand = frontShoulder.clone().add(reach(0.48, -0.12 + balance + lift + sway * 3, 0.18 - lean * 0.15));
    let backHand = backShoulder.clone().add(reach(-0.46, -0.2 - balance + lift, 0.16 + lean * 0.1));
    if (p.grab) {
      // The grabbing hand holds the toe rail, which stays put in board space.
      const railX = pivot.x + 0.13;
      frontHand = new THREE.Vector3(railX, deckHeight(shape, railX) + 0.02, Math.min(0.22, boardHalfWidth(shape, railX / shape.length + 0.5) - 0.02));
      backHand = backShoulder.clone().add(reach(-0.42, 0.1, 0.12));
    }
    if (tumble > 0) {
      const flail = p.time * 9;
      frontHand = frontShoulder.clone().add(reach(Math.sin(flail) * 0.4, 0.4, Math.cos(flail) * 0.4));
      backHand = backShoulder.clone().add(reach(-Math.cos(flail * 1.3) * 0.4, 0.3, Math.sin(flail) * 0.4));
    }
    const elbowPole = new THREE.Vector3(0, -1, -0.4).normalize().applyQuaternion(q);
    const frontElbow = this.solve(frontShoulder, frontHand, 0.3, 0.3, elbowPole, new THREE.Vector3());
    const backElbow = this.solve(backShoulder, backHand, 0.3, 0.3, elbowPole, new THREE.Vector3());

    this.placeLimb('frontThigh', frontHip, frontKnee);
    this.placeLimb('frontShin', frontKnee, frontFoot);
    this.placeLimb('backThigh', backHip, backKnee);
    this.placeLimb('backShin', backKnee, backFoot);
    this.placeLimb('frontUpper', frontShoulder, frontElbow);
    this.placeLimb('frontLower', frontElbow, frontHand);
    this.placeLimb('backUpper', backShoulder, backElbow);
    this.placeLimb('backLower', backElbow, backHand);
    this.placeJoint('frontKnee', frontKnee);
    this.placeJoint('backKnee', backKnee);
    this.placeJoint('frontFoot', frontFoot);
    this.placeJoint('backFoot', backFoot);
    this.placeJoint('frontElbow', frontElbow);
    this.placeJoint('backElbow', backElbow);
    this.placeJoint('frontHand', frontHand);
    this.placeJoint('backHand', backHand);
    this.placeJoint('hips', hips);
    this.placeJoint('frontShoulder', frontShoulder);
    this.placeJoint('backShoulder', backShoulder);
    this.joints.hips.scale.set(0.15, 0.12, 0.12);

    this.torso.position.copy(hips).addScaledVector(spine, 0.27);
    this.torso.quaternion.setFromUnitVectors(this.up, spine);
    this.torso.rotateY(-twist);
    this.head.position.copy(head);
    // Look along the board toward the nose, tilting with the lean.
    this.head.quaternion.setFromUnitVectors(this.up, spine.clone().lerp(bodyUp, 0.6).normalize());
    this.head.rotateY(-0.25 - twist);

    // While tumbling, the rider separates a little from the board.
    this.rider.position.set(0, tumble * 0.35, tumble * 0.25);
    this.rider.rotation.set(tumble * 1.2, 0, tumble * 0.9);
  }

  dispose() {
    for (const part of this.boardParts) part.dispose();
    this.board.geometry.dispose();
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
  }
}
