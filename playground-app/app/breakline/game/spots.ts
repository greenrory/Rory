// The surf spots. Each one tunes the shared wave model (size, steepness, speed, power) and names the
// things that float in its water. Scenery and colours for each spot live in render/spotThemes.ts.
//
// Every wave in BREAKLINE peels toward +x, so every spot is ridden the same way.

export type SpotId = 'aquaedge' | 'mavericks' | 'nazare' | 'pipeline' | 'wedge' | 'isleofpalms' | 'pool';

export interface SpotWave {
  /** Average wave height (m). */
  baseHeight: number;
  /** Scales the gradual height sections along the beach (0 = perfectly even, like a pool). */
  heightVariation: number;
  /** 0 mellow and sloping, 1 hollow and pitching. */
  steepBase: number;
  steepVariation: number;
  /** How fast the curl peels along the beach (m/s). */
  peelSpeed: number;
  /** Thickness of the throwing lip, as a fraction of height. */
  curlRadius: number;
  pocketSteepBoost: number;
  /** Height of the next sets lining up behind the wave (fraction of height). */
  backSwellHeight: number;
  /** Push the wave gives a rider (1 = AquaEdge Island). */
  power: number;
}

export interface Spot {
  id: SpotId;
  name: string;
  place: string;
  /** One line for the picker. */
  blurb: string;
  wave: SpotWave;
  /** What floats in the water here when obstacles are on. */
  obstacles: readonly ObstacleKindId[];
}

export type ObstacleKindId =
  | 'smiley' | 'shark' | 'turtle' | 'seal' | 'kelp' | 'coconut' | 'bodysurfer' | 'gull'
  | 'dolphin' | 'pelican' | 'buoy' | 'duck' | 'ring' | 'jetski';

export interface ObstacleKind {
  id: ObstacleKindId;
  label: string;
  /** Trick name for jumping it. */
  trick: string;
  /** Collision radius (m). */
  radius: number;
  /** How far it sticks up out of the water (m); the board must pass above this. */
  height: number;
  /** Drift along the beach (m/s); negative swims toward the oncoming rider. */
  drift: number;
}

export const OBSTACLE_KINDS: Record<ObstacleKindId, ObstacleKind> = {
  smiley: { id: 'smiley', label: 'Smiley', trick: 'Smiley hop', radius: 0.42, height: 0.34, drift: 0 },
  shark: { id: 'shark', label: 'Shark', trick: 'Jumped the shark', radius: 0.62, height: 0.34, drift: -1.4 },
  turtle: { id: 'turtle', label: 'Sea turtle', trick: 'Turtle hop', radius: 0.48, height: 0.16, drift: 0.5 },
  seal: { id: 'seal', label: 'Harbor seal', trick: 'Seal hop', radius: 0.5, height: 0.2, drift: -0.4 },
  kelp: { id: 'kelp', label: 'Kelp', trick: 'Kelp clear', radius: 0.62, height: 0.1, drift: 0 },
  coconut: { id: 'coconut', label: 'Coconut', trick: 'Coconut hop', radius: 0.3, height: 0.14, drift: 0.3 },
  bodysurfer: { id: 'bodysurfer', label: 'Bodysurfer', trick: 'Bodysurfer hop', radius: 0.55, height: 0.24, drift: 0.8 },
  gull: { id: 'gull', label: 'Gull', trick: 'Gull hop', radius: 0.32, height: 0.22, drift: 0 },
  dolphin: { id: 'dolphin', label: 'Dolphin', trick: 'Dolphin jump', radius: 0.62, height: 0.34, drift: 1.6 },
  pelican: { id: 'pelican', label: 'Pelican', trick: 'Pelican hop', radius: 0.45, height: 0.32, drift: 0 },
  buoy: { id: 'buoy', label: 'Buoy', trick: 'Buoy hop', radius: 0.32, height: 0.36, drift: 0 },
  duck: { id: 'duck', label: 'Rubber duck', trick: 'Duck hop', radius: 0.45, height: 0.4, drift: 0 },
  jetski: { id: 'jetski', label: 'Loose jet ski', trick: 'Jet ski jump', radius: 0.8, height: 0.42, drift: 0.9 },
  ring: { id: 'ring', label: 'Pool ring', trick: 'Ring hop', radius: 0.5, height: 0.14, drift: 0.2 },
};

export const SPOTS: readonly Spot[] = [
  {
    id: 'aquaedge',
    name: 'AquaEdge Island',
    place: 'The original break',
    blurb: 'Warm, punchy wave in a palm-lined bay.',
    wave: {
      baseHeight: 4.3, heightVariation: 1, steepBase: 0.55, steepVariation: 1, peelSpeed: 9.2,
      curlRadius: 0.27, pocketSteepBoost: 0.3, backSwellHeight: 0.3, power: 1,
    },
    obstacles: ['smiley', 'shark', 'turtle'],
  },
  {
    id: 'mavericks',
    name: 'Mavericks',
    place: 'Half Moon Bay, California',
    blurb: 'Cold, heavy big wave off Pillar Point.',
    wave: {
      baseHeight: 8.2, heightVariation: 0.75, steepBase: 0.6, steepVariation: 0.7, peelSpeed: 10.6,
      curlRadius: 0.3, pocketSteepBoost: 0.26, backSwellHeight: 0.42, power: 1.12,
    },
    obstacles: ['seal', 'kelp', 'shark'],
  },
  {
    id: 'nazare',
    name: 'Nazaré',
    place: 'Praia do Norte, Portugal',
    blurb: 'The biggest waves on Earth, under the lighthouse.',
    wave: {
      baseHeight: 10.5, heightVariation: 0.7, steepBase: 0.62, steepVariation: 0.6, peelSpeed: 11.2,
      curlRadius: 0.3, pocketSteepBoost: 0.26, backSwellHeight: 0.45, power: 1.16,
    },
    obstacles: ['jetski', 'gull', 'dolphin'],
  },
  {
    id: 'pipeline',
    name: 'Pipeline',
    place: 'North Shore, Oʻahu',
    blurb: 'Hollow and fast, pitching over shallow reef.',
    wave: {
      baseHeight: 5.2, heightVariation: 0.6, steepBase: 0.86, steepVariation: 0.5, peelSpeed: 10.8,
      curlRadius: 0.38, pocketSteepBoost: 0.34, backSwellHeight: 0.3, power: 1.08,
    },
    obstacles: ['turtle', 'coconut', 'shark'],
  },
  {
    id: 'wedge',
    name: 'The Wedge',
    place: 'Newport Beach, California',
    blurb: 'Peaky and wedging, bouncing off the jetty.',
    wave: {
      baseHeight: 5.3, heightVariation: 1.7, steepBase: 0.84, steepVariation: 0.8, peelSpeed: 9.8,
      curlRadius: 0.36, pocketSteepBoost: 0.32, backSwellHeight: 0.36, power: 1.04,
    },
    obstacles: ['bodysurfer', 'gull', 'kelp'],
  },
  {
    id: 'isleofpalms',
    name: 'Isle of Palms',
    place: 'The Pier, South Carolina',
    blurb: 'A good day at the pier: fun, rolling beach break.',
    wave: {
      baseHeight: 2.3, heightVariation: 1.2, steepBase: 0.32, steepVariation: 1, peelSpeed: 7.6,
      curlRadius: 0.2, pocketSteepBoost: 0.22, backSwellHeight: 0.2, power: 0.9,
    },
    obstacles: ['dolphin', 'pelican', 'buoy'],
  },
  {
    id: 'pool',
    name: 'Wave Pool',
    place: 'Machine-made',
    blurb: 'The same perfect wave, every time.',
    wave: {
      baseHeight: 2.8, heightVariation: 0, steepBase: 0.64, steepVariation: 0, peelSpeed: 8.4,
      curlRadius: 0.27, pocketSteepBoost: 0.3, backSwellHeight: 0, power: 1,
    },
    obstacles: ['duck', 'ring', 'buoy'],
  },
];

export const DEFAULT_SPOT: SpotId = 'aquaedge';

export const isSpotId = (value: unknown): value is SpotId => SPOTS.some((spot) => spot.id === value);

export function spotById(id: SpotId): Spot {
  return SPOTS.find((spot) => spot.id === id) ?? SPOTS[0];
}
