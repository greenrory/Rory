// The AquaEdge quiver. Handling multiplies the base riding and air tuning in config.ts
// (1 = the Razor shortboard). Shape numbers drive the 3D board in render/surfer.ts.

export type BoardId = 'razor' | 'riptide' | 'current' | 'glider' | 'bigblue';

export interface Handling {
  /** Drive from the wave. */
  thrust: number;
  /** Water drag (lower glides further). */
  drag: number;
  /** Turn rate. */
  turn: number;
  /** How hard the fins hold the line (lower is looser and skatier). */
  grip: number;
  /** Speed lost while sliding sideways. */
  scrub: number;
  /** Pop off the lip. */
  pop: number;
  /** Spin and flip speed. */
  spin: number;
  maxSpeed: number;
}

export interface BoardShape {
  /** Metres. */
  length: number;
  halfWidth: number;
  thickness: number;
  /** Tail width as a fraction of the widest point. */
  tailWidth: number;
  /** Where (0 tail .. 1 nose) the outline reaches full width. */
  widePoint: number;
  /** Where the nose starts to pull in, and how sharply. */
  noseStart: number;
  noseCurve: number;
  /** Lower is a fuller, rounder nose. */
  noseFull: number;
  tail: 'squash' | 'swallow' | 'roundpin';
  noseRocker: number;
  fins: 'thruster' | 'twin' | 'single';
  /** Carbon: white deck with a carbon strip and a carbon bottom. PU: white with a timber stringer. */
  construction: 'carbon' | 'pu';
  /** A grippy tail pad (longboards are ridden bare, walked from tail to nose). */
  pad: boolean;
}

export interface Board {
  id: BoardId;
  model: string;
  size: string;
  kind: string;
  construction: string;
  blurb: string;
  /** 1..5 for the picker. */
  stats: { speed: number; turn: number; air: number; glide: number };
  handling: Handling;
  shape: BoardShape;
}

const inches = (value: number) => value * 0.0254;

export const BOARDS: readonly Board[] = [
  {
    id: 'razor',
    model: 'AquaEdge Razor',
    size: '5\'10"',
    kind: 'Shortboard',
    construction: 'Carbon',
    blurb: 'High-performance thruster. Snappy turns and big airs.',
    stats: { speed: 3, turn: 5, air: 5, glide: 2 },
    handling: { thrust: 1, drag: 1, turn: 1, grip: 1, scrub: 1, pop: 1, spin: 1, maxSpeed: 1 },
    shape: {
      length: inches(70), halfWidth: inches(19) / 2, thickness: inches(2.44),
      tailWidth: 0.33, widePoint: 0.46, noseStart: 0.47, noseCurve: 2.4, noseFull: 0.62,
      tail: 'squash', noseRocker: 0.115, fins: 'thruster', construction: 'carbon', pad: true,
    },
  },
  {
    id: 'riptide',
    model: 'AquaEdge Riptide',
    size: '5\'6"',
    kind: 'Fish',
    construction: 'Carbon',
    blurb: 'A loose, skatey groveller that flies through flat sections.',
    stats: { speed: 5, turn: 4, air: 4, glide: 4 },
    handling: { thrust: 1.14, drag: 0.9, turn: 1.04, grip: 0.8, scrub: 0.82, pop: 1, spin: 1.08, maxSpeed: 1 },
    shape: {
      length: inches(66), halfWidth: inches(20.5) / 2, thickness: inches(2.5),
      tailWidth: 0.66, widePoint: 0.42, noseStart: 0.44, noseCurve: 2.1, noseFull: 0.5,
      tail: 'swallow', noseRocker: 0.07, fins: 'twin', construction: 'carbon', pad: true,
    },
  },
  {
    id: 'current',
    model: 'AquaEdge Current',
    size: '7\'0"',
    kind: 'Mid-length',
    construction: 'Carbon',
    blurb: 'Twin-fin mid-length. Fast, smooth, long drawn-out lines.',
    stats: { speed: 4, turn: 3, air: 3, glide: 5 },
    handling: { thrust: 1.12, drag: 0.86, turn: 0.82, grip: 0.86, scrub: 0.8, pop: 0.88, spin: 0.86, maxSpeed: 1.04 },
    shape: {
      length: inches(84), halfWidth: inches(21) / 2, thickness: inches(2.75),
      tailWidth: 0.44, widePoint: 0.44, noseStart: 0.5, noseCurve: 2.2, noseFull: 0.5,
      tail: 'squash', noseRocker: 0.1, fins: 'twin', construction: 'carbon', pad: true,
    },
  },
  {
    id: 'glider',
    model: 'AquaEdge Glider',
    size: '9\'0"',
    kind: 'Longboard',
    construction: 'PU',
    blurb: 'A classic single-fin log. Cruisy trim, huge glide, gentle turns.',
    stats: { speed: 4, turn: 1, air: 1, glide: 5 },
    handling: { thrust: 1.2, drag: 0.74, turn: 0.62, grip: 1, scrub: 0.7, pop: 0.72, spin: 0.7, maxSpeed: 1.06 },
    shape: {
      length: inches(108), halfWidth: inches(22.5) / 2, thickness: inches(3),
      tailWidth: 0.6, widePoint: 0.5, noseStart: 0.62, noseCurve: 2.2, noseFull: 0.42,
      tail: 'squash', noseRocker: 0.09, fins: 'single', construction: 'pu', pad: false,
    },
  },
  {
    id: 'bigblue',
    model: 'AquaEdge Big Blue',
    size: '6\'8"',
    kind: 'Step-up',
    construction: 'PU',
    blurb: 'A step-up for big, powerful surf. Holds its line at speed.',
    stats: { speed: 4, turn: 3, air: 3, glide: 3 },
    handling: { thrust: 1.03, drag: 0.95, turn: 0.86, grip: 1.25, scrub: 0.9, pop: 0.94, spin: 0.9, maxSpeed: 1.1 },
    shape: {
      length: inches(80), halfWidth: inches(19.875) / 2, thickness: inches(2.625),
      tailWidth: 0.22, widePoint: 0.5, noseStart: 0.5, noseCurve: 2.6, noseFull: 0.7,
      tail: 'roundpin', noseRocker: 0.13, fins: 'thruster', construction: 'pu', pad: true,
    },
  },
];

export const DEFAULT_BOARD: BoardId = 'razor';

export const isBoardId = (value: unknown): value is BoardId => BOARDS.some((board) => board.id === value);

export function boardById(id: BoardId): Board {
  return BOARDS.find((board) => board.id === id) ?? BOARDS[0];
}
