// Original pixel art for the Battling Bishop: a green-and-white mitre, green robes with a
// white stole, and a gold crozier. Each frame is 16 x 24; "." is transparent.

export const SPRITE_W = 16;
export const SPRITE_H = 24;

export const PALETTE: Record<string, string> = {
  K: '#0d1c14', // outline
  W: '#f6f8f3', // white
  w: '#c9d6ce', // white shade
  G: '#00874f', // Bishop England green
  g: '#005c36', // green shade
  S: '#f0c39c', // skin
  s: '#d99f78', // skin shade
  M: '#8c3a2c', // mouth
  Y: '#f4c542', // gold
  y: '#c9971f', // gold shade (staff)
};

const HEAD = [
  '.......KK...YYY.',
  '......KWWK.Y...Y',
  '.....KWGGWKY...Y',
  '.....KWGGWK.Y..y',
  '....KWWYYWWK...y',
  '....KWYYYYWK...y',
  '....KWWYYWWK...y',
  '....KGGGGGGK...y',
  '....KSSSSSSK...y',
  '....KSKSSKSK...y',
  '....KsSSSSsK...y',
];

const BODY = [
  '...KGWGGGGWGK..y',
  '..KGGWGGGGWGGK.y',
  '..KGGWGGGGWGKSSy',
  '..KGGWGGGGWGKSSy',
  '..KGgWGGGGWgGK.y',
  '.KGGgWGGGGWgGGKy',
  '.KGgGWGGGGWGgGKy',
  '.KGgGWGGGGWGgGKy',
  'KGGgGWGGGGWGgGKy',
  'KWWWWWWWWWWWWWKy',
  '.KKKKKKKKKKKKK.y',
  '...KK.....KK...y',
];

const idle = [...HEAD, '.....KSMMSK....y', ...BODY];

const smile = [...HEAD, '.....KMMMMK....y', ...BODY];

const dive = [
  ...HEAD.slice(0, 9),
  '....KSKSSKSK...y',
  '....KsSSSSsK...y',
  '.....KSKKSK....y',
  'S..KGWGGGGWGK..y',
  'KGKGGWGGGGWGGKSy',
  '.KGGGWGGGGWGGGKy',
  '..KGGWGGGGWGGK.y',
  '..KGgWGGGGWgGK.y',
  '..KGgWGGGGWgGK.y',
  '.KGGgWGGGGWgGGKy',
  'KWGgGWGGGGWGgWKy',
  '.KWKKWWWWWWKKWKy',
  '..K..KKKKKK..K.y',
  '.....KK..KK....y',
  '.....KK..KK....y',
];

const cheer = [
  '.......KK...YYY.',
  '......KWWK.Y...Y',
  '.....KWGGWKY...Y',
  '..S..KWGGWK.Y..y',
  '..S.KWWYYWWK...y',
  '..G.KWYYYYWK...y',
  '..G.KWWYYWWK...y',
  '..G.KGGGGGGK...y',
  '..G.KSSSSSSK...y',
  '..G.KSKSSKSK...y',
  '..G.KsSSSSsK...y',
  '..G..KMMMMK....y',
  '..GKGWGGGGWGK..y',
  ...BODY.slice(1),
];

const slump = [
  ...HEAD.slice(0, 9),
  '....KKKSSKKK...y',
  '....KsSSSSsK...y',
  '.....KMSSMK....y',
  ...BODY,
];

export type BishopPose = 'idle' | 'descending' | 'correct' | 'incorrect' | 'celebrate';

export const FRAMES = { idle, smile, dive, cheer, slump } as const;
export type FrameName = keyof typeof FRAMES;

/** Frames cycled for each pose, and how long each frame shows. */
export const POSES: Record<BishopPose, { frames: readonly FrameName[]; ms: number }> = {
  idle: { frames: ['idle', 'idle', 'idle', 'smile'], ms: 520 },
  descending: { frames: ['dive', 'idle'], ms: 220 },
  correct: { frames: ['cheer', 'smile'], ms: 260 },
  incorrect: { frames: ['slump'], ms: 600 },
  celebrate: { frames: ['cheer', 'smile', 'cheer', 'idle'], ms: 200 },
};

export interface PixelRun {
  x: number;
  y: number;
  w: number;
  color: string;
}

/** Collapses each row into horizontal runs of one color, for compact SVG output. */
export function toRuns(frame: readonly string[]): PixelRun[] {
  const runs: PixelRun[] = [];
  frame.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const key = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === key) end += 1;
      const color = PALETTE[key];
      if (color) runs.push({ x, y, w: end - x, color });
      x = end;
    }
  });
  return runs;
}
