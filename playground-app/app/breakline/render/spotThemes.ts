// How each spot looks: light, water, coastline and landmarks. The wave itself comes from
// game/spots.ts; this file only colours and dresses the scene around it.

import type { SpotId } from '../game/spots.ts';
import { PALETTE, SUN_DIRECTION } from './palette.ts';

export type Land = 'bay' | 'bluffs' | 'headland' | 'tropical' | 'peninsula' | 'barrier' | 'pool';
export type Landmark = 'lighthouse' | 'radome' | 'fort' | 'lifeguard' | 'jetty' | 'pier' | 'machine';
export type TreeKind = 'palm' | 'cypress' | 'palmetto';

export interface SpotTheme {
  sky: { top: string; mid: string; horizon: string; glow: string; sun: string };
  fog: string;
  fogDensity: number;
  /** Haze toward the horizon over the water. */
  haze: number;
  sunDirection: { x: number; y: number; z: number };
  sunIntensity: number;
  hemisphere: { sky: string; ground: string; intensity: number };
  water: { deep: string; mid: string; lip: string; foam: string };
  ocean: { near: string; deep: string; swell: number };
  /** Waterline: distance from the wave at the start of the bay, how far the bay bends in, wobble. */
  shore: { base: number; bend: number; wobble: number };
  land: Land;
  ground: { wetSand: string; sand: string; dune: string; scrub: string; hillNear: string; hillFar: string };
  trees: { kind: TreeKind; trunk: string; leaf: string; chance: number } | null;
  houses: { walls: readonly string[]; roof: string; chance: number; stilts: boolean } | null;
  landmarks: readonly Landmark[];
}

const AQUAEDGE: SpotTheme = {
  sky: { top: PALETTE.skyTop, mid: PALETTE.skyMid, horizon: PALETTE.horizon, glow: PALETTE.sunGlow, sun: PALETTE.sun },
  fog: PALETTE.fog,
  fogDensity: 0.0011,
  haze: 0.00072,
  sunDirection: SUN_DIRECTION,
  sunIntensity: 2.2,
  hemisphere: { sky: '#cfe6f0', ground: '#2f6f78', intensity: 1.5 },
  water: { deep: PALETTE.waterDeep, mid: PALETTE.waterMid, lip: PALETTE.waterLip, foam: PALETTE.foam },
  ocean: { near: PALETTE.oceanNear, deep: PALETTE.oceanDeep, swell: 1 },
  shore: { base: 128, bend: 112, wobble: 6 },
  land: 'bay',
  ground: { wetSand: PALETTE.wetSand, sand: PALETTE.sand, dune: PALETTE.dune, scrub: PALETTE.scrub, hillNear: PALETTE.hillNear, hillFar: PALETTE.hillFar },
  trees: { kind: 'palm', trunk: PALETTE.palmTrunk, leaf: PALETTE.palmLeaf, chance: 0.75 },
  houses: { walls: PALETTE.houses, roof: PALETTE.roof, chance: 0.7, stilts: false },
  landmarks: ['lighthouse'],
};

export const SPOT_THEMES: Record<SpotId, SpotTheme> = {
  aquaedge: AQUAEDGE,
  // Cold Northern California: grey-green water, marine-layer sky, bluffs and cypress on Pillar Point.
  mavericks: {
    sky: { top: '#6f8ea6', mid: '#aebfc8', horizon: '#dde2df', glow: '#f2dfc2', sun: '#fff4e2' },
    fog: '#ccd5d4',
    fogDensity: 0.0016,
    haze: 0.0011,
    sunDirection: { x: 0.55, y: 0.24, z: -0.8 },
    sunIntensity: 1.6,
    hemisphere: { sky: '#cdd8de', ground: '#2c4a4c', intensity: 1.6 },
    water: { deep: '#0a3640', mid: '#1b6466', lip: '#86cbbd', foam: '#eef5f2' },
    ocean: { near: '#174a55', deep: '#0b2c3c', swell: 1.45 },
    shore: { base: 150, bend: 100, wobble: 9 },
    land: 'bluffs',
    ground: { wetSand: '#7d7362', sand: '#a99b80', dune: '#7d6c55', scrub: '#5a6847', hillNear: '#55654a', hillFar: '#87938c' },
    trees: { kind: 'cypress', trunk: '#4a3a2c', leaf: '#2f4a33', chance: 0.6 },
    houses: null,
    landmarks: ['radome'],
  },
  // Nazaré in winter: deep Atlantic blue, soft grey light, the tall headland with the fort and its
  // red lighthouse, white houses with terracotta roofs on the clifftop and pines behind the beach.
  nazare: {
    sky: { top: '#5a83ab', mid: '#a7bdcb', horizon: '#e2e3dc', glow: '#f4dcb6', sun: '#fff3df' },
    fog: '#d0d8d9',
    fogDensity: 0.0015,
    haze: 0.001,
    sunDirection: { x: 0.6, y: 0.24, z: -0.76 },
    sunIntensity: 1.8,
    hemisphere: { sky: '#d0dce4', ground: '#2a4a58', intensity: 1.55 },
    water: { deep: '#093850', mid: '#1b687f', lip: '#8ccdc8', foam: '#f0f6f4' },
    ocean: { near: '#144b66', deep: '#0a2b46', swell: 1.6 },
    shore: { base: 150, bend: 100, wobble: 7 },
    land: 'headland',
    ground: { wetSand: '#9d8c70', sand: '#dccaa0', dune: '#8c7a62', scrub: '#6f7a52', hillNear: '#56684a', hillFar: '#8a958c' },
    trees: { kind: 'cypress', trunk: '#5a4632', leaf: '#34543a', chance: 0.45 },
    houses: { walls: ['#f6f4ee', '#f1ede4', '#eef0ee', '#f5efe2'], roof: '#b5582f', chance: 0.8, stilts: false },
    landmarks: ['fort'],
  },
  // Tropical North Shore: glassy turquoise, bright sun, palms, beach houses and green mountains.
  pipeline: {
    sky: { top: '#2a78cc', mid: '#86c0e8', horizon: '#e4f2f4', glow: '#fff0c4', sun: '#fffbe8' },
    fog: '#d9ecef',
    fogDensity: 0.0009,
    haze: 0.0006,
    sunDirection: { x: 0.5, y: 0.36, z: -0.79 },
    sunIntensity: 2.4,
    hemisphere: { sky: '#d4ecf6', ground: '#2a7a7c', intensity: 1.5 },
    water: { deep: '#07577a', mid: '#14a8bd', lip: '#9ff5e6', foam: '#f6fdfb' },
    ocean: { near: '#0c86ab', deep: '#073f7c', swell: 1.1 },
    shore: { base: 122, bend: 96, wobble: 5 },
    land: 'tropical',
    ground: { wetSand: '#c9ad7c', sand: '#efd9a6', dune: '#cdb682', scrub: '#4f8a3c', hillNear: '#3b6e37', hillFar: '#6e9479' },
    trees: { kind: 'palm', trunk: '#80613f', leaf: '#3a7a3e', chance: 0.85 },
    houses: { walls: ['#f3efe3', '#d8ece6', '#f4e0c8', '#e3e9d2', '#f0d6cf'], roof: '#4f5a4c', chance: 0.55, stilts: false },
    landmarks: ['lifeguard'],
  },
  // Newport Beach: hazy SoCal light, a wide flat beach, the rock jetty and packed houses.
  wedge: {
    sky: { top: '#4d8bc4', mid: '#a6c8db', horizon: '#f0dcc2', glow: '#ffd59c', sun: '#fff1d8' },
    fog: '#e8d6c0',
    fogDensity: 0.0012,
    haze: 0.0008,
    sunDirection: { x: 0.6, y: 0.22, z: -0.77 },
    sunIntensity: 2.1,
    hemisphere: { sky: '#d6e6ee', ground: '#33686e', intensity: 1.5 },
    water: { deep: '#0b4558', mid: '#1a8192', lip: '#86ddcb', foam: '#f2faf7' },
    ocean: { near: '#11607e', deep: '#0a3459', swell: 1.15 },
    shore: { base: 112, bend: 70, wobble: 3 },
    land: 'peninsula',
    ground: { wetSand: '#b49a72', sand: '#e6cfa2', dune: '#d9c08f', scrub: '#8e9a6a', hillNear: '#9c9068', hillFar: '#b3a08a' },
    trees: { kind: 'palm', trunk: '#7a5c3c', leaf: '#3f6b45', chance: 0.4 },
    houses: { walls: ['#f6f2ea', '#e9e4da', '#dfe7ec', '#f2e3cf', '#e5ddd2', '#d9e4dc'], roof: '#5c5450', chance: 0.95, stilts: false },
    landmarks: ['jetty', 'lifeguard', 'pier'],
  },
  // Isle of Palms on a good day: warm Atlantic light, greener water, dunes, palmettos and the pier.
  isleofpalms: {
    sky: { top: '#4a88c2', mid: '#a7c8d8', horizon: '#f3dfc2', glow: '#ffcf92', sun: '#fff2d8' },
    fog: '#e6d8c2',
    fogDensity: 0.0012,
    haze: 0.0008,
    sunDirection: { x: 0.62, y: 0.2, z: -0.76 },
    sunIntensity: 2.1,
    hemisphere: { sky: '#d6e6e6', ground: '#3a6658', intensity: 1.5 },
    water: { deep: '#1d4b4f', mid: '#3b7f72', lip: '#9bd8bf', foam: '#f2f8f2' },
    ocean: { near: '#2a6264', deep: '#173f55', swell: 0.75 },
    shore: { base: 104, bend: 60, wobble: 3 },
    land: 'barrier',
    ground: { wetSand: '#a8916c', sand: '#e2cc9d', dune: '#cdb985', scrub: '#8fa065', hillNear: '#466b44', hillFar: '#5f7d5e' },
    trees: { kind: 'palmetto', trunk: '#7c6a52', leaf: '#3f6d3e', chance: 0.7 },
    houses: { walls: ['#f2efe6', '#e4ecef', '#f3e6cf', '#dfe8dd', '#f1dcd4', '#e8e2f0'], roof: '#58606a', chance: 0.85, stilts: true },
    landmarks: ['pier'],
  },
  // A long machine-made pool: glassy aqua water, concrete deck, lawns, palms and the wave machine.
  pool: {
    sky: { top: '#3a8ad6', mid: '#9ccbea', horizon: '#f4e4c6', glow: '#ffd9a0', sun: '#fff5e0' },
    fog: '#efe0c6',
    fogDensity: 0.0009,
    haze: 0.0006,
    sunDirection: { x: 0.58, y: 0.3, z: -0.76 },
    sunIntensity: 2.3,
    hemisphere: { sky: '#d8ecf4', ground: '#3b7f86', intensity: 1.5 },
    water: { deep: '#0a6c86', mid: '#16b4c6', lip: '#a6f6ea', foam: '#f7fdfc' },
    ocean: { near: '#12a2bb', deep: '#0c86a4', swell: 0 },
    shore: { base: 96, bend: 0, wobble: 0 },
    land: 'pool',
    ground: { wetSand: '#bfc4c4', sand: '#dcd8cf', dune: '#cfcabe', scrub: '#6f9a4a', hillNear: '#7a8f5a', hillFar: '#b9a58a' },
    trees: { kind: 'palm', trunk: '#80613f', leaf: '#3d7a45', chance: 0.9 },
    houses: { walls: ['#f4f1ea', '#e9eef0'], roof: '#45505a', chance: 0.25, stilts: false },
    landmarks: ['machine'],
  },
};

/** Where the back wall of the wave pool sits (z, metres seaward of the lip). */
export const POOL_BACK_WALL = -66;
