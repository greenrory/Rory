import type { Points, TierId } from './types.ts';

export interface Tier {
  id: TierId;
  name: string;
  points: Points;
  /** One-line reveal copy. */
  blurb: string;
  /** How-to-play description. */
  rule: string;
  /** Glyph used in the share text. */
  emoji: string;
}

// Ordered from most common to rarest.
export const TIERS: readonly Tier[] = [
  {
    id: 'carpool',
    name: 'Carpool Line',
    points: 10,
    blurb: 'Everybody is in this line. It still counts.',
    rule: 'The answer most of the school says first.',
    emoji: '⬜',
  },
  {
    id: 'courtyard',
    name: 'Courtyard Crowd',
    points: 15,
    blurb: 'Plenty of Bishops gathered here too.',
    rule: 'Well known. Expect company.',
    emoji: '🟨',
  },
  {
    id: 'homeroom',
    name: 'Homeroom Hero',
    points: 30,
    blurb: 'Solid. A real Bishop answer.',
    rule: 'Known to people who pay attention.',
    emoji: '🟧',
  },
  {
    id: 'honor-roll',
    name: 'Honor Roll',
    points: 60,
    blurb: 'Below the surface. Nicely done.',
    rule: 'Takes real Bishop England knowledge.',
    emoji: '🟩',
  },
  {
    id: 'archives',
    name: 'Deep Archives',
    points: 85,
    blurb: 'Straight out of the school archives.',
    rule: 'Known to the truly devoted.',
    emoji: '🟦',
  },
  {
    id: 'mitre',
    name: 'Mitre Moment',
    points: 100,
    blurb: 'One in a Bishop. Almost nobody goes this deep.',
    rule: 'The rarest valid answers in the bank.',
    emoji: '🟪',
  },
];

const BY_POINTS = new Map<number, Tier>(TIERS.map((tier) => [tier.points, tier]));
const BY_ID = new Map<TierId, Tier>(TIERS.map((tier) => [tier.id, tier]));

export function tierForPoints(points: Points): Tier {
  const tier = BY_POINTS.get(points);
  if (!tier) throw new Error(`No tier is worth ${points} points`);
  return tier;
}

export function tierById(id: TierId): Tier {
  const tier = BY_ID.get(id);
  if (!tier) throw new Error(`Unknown tier ${id}`);
  return tier;
}

export const ZERO_EMOJI = '⬛';

/** Final-score bands shown on the results screen. */
export const SCORE_BANDS = [
  { min: 0, max: 150, name: 'Still on the Dock', blurb: 'Plenty of water left below.' },
  { min: 151, max: 250, name: 'Courtyard Depth', blurb: 'Swimming with the crowd.' },
  { min: 251, max: 350, name: 'Below the Wando', blurb: 'The light is fading. Nice.' },
  { min: 351, max: 449, name: 'Deep Green', blurb: 'A seriously deep Bishop dive.' },
  { min: 450, max: 700, name: 'Hall of Fame', blurb: 'Trench-floor Bishop. Absurd.' },
] as const;

export function bandForScore(score: number) {
  return SCORE_BANDS.find((band) => score >= band.min && score <= band.max) ?? SCORE_BANDS[0];
}
