// Geometry and drawing for the descending world. Pure canvas code, no React.

/** CSS pixels per art pixel. The canvas is drawn at low resolution and scaled up crisply. */
export const ART = 3;
/** CSS pixels per metre of depth. 7,000 m is 12,600 CSS pixels tall. */
export const CSS_PER_M = 1.8;
/** On-screen height of the Bishop sprite (24 art rows at 4 CSS px each). */
export const BISHOP_PX = 96;
/** Camera depth on the landing screen: the Bishop stands on a dock just above the water. */
export const DOCK_DEPTH = -Math.round((BISHOP_PX + 10) / CSS_PER_M);
/** During a dive the top of the sprite sits this many metres below the player's depth. */
export const SWIM_OFFSET = 4;
export const FLOOR_DEPTH = 7000;

/** Camera depth for a player depth (metres). The camera depth is shown at the sprite's top edge. */
export function cameraDepthFor(playerDepth: number): number {
  return playerDepth + SWIM_OFFSET;
}

export interface Camera {
  /** Depth in metres shown at the Bishop's screen position. */
  depth: number;
  /** Bishop's vertical screen position, CSS px. */
  anchorY: number;
  /** Bishop's horizontal centre, CSS px (used to place the dock). */
  anchorX: number;
  width: number;
  height: number;
}

/** CSS y on screen for a given depth. */
export function screenY(camera: Camera, depth: number): number {
  return camera.anchorY + (depth - camera.depth) * CSS_PER_M;
}

export function depthAtScreenY(camera: Camera, y: number): number {
  return camera.depth + (y - camera.anchorY) / CSS_PER_M;
}

type RGB = [number, number, number];
const hex = (value: string): RGB => [
  parseInt(value.slice(1, 3), 16),
  parseInt(value.slice(3, 5), 16),
  parseInt(value.slice(5, 7), 16),
];

// Water: Lowcountry green near the surface, Bishop England green, then deep green and charcoal.
const WATER_STOPS: [number, RGB][] = [
  [0, hex('#2f9c78')],
  [250, hex('#11805a')],
  [800, hex('#0a6342')],
  [1800, hex('#09462f')],
  [3200, hex('#0b3123')],
  [4600, hex('#13231c')],
  [6000, hex('#131815')],
  [7000, hex('#0b0d0c')],
];
const SKY_STOPS: [number, RGB][] = [
  [-420, hex('#7fc4c9')],
  [-150, hex('#b7e2dd')],
  [0, hex('#e3f3ea')],
];

function lerpStops(stops: [number, RGB][], depth: number): RGB {
  if (depth <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i += 1) {
    const [d1, c1] = stops[i];
    if (depth <= d1) {
      const [d0, c0] = stops[i - 1];
      const t = (depth - d0) / (d1 - d0);
      return [0, 1, 2].map((k) => Math.round(c0[k] + (c1[k] - c0[k]) * t)) as RGB;
    }
  }
  return stops[stops.length - 1][1];
}

const rgb = (c: RGB, alpha = 1) => (alpha >= 1 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${alpha})`);

/** Deterministic hash so scenery stays put as the camera moves. */
function hash(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

// --- Pixel shapes -----------------------------------------------------------------

/** The school: a long two-storey building with a central entrance tower and a cross. */
const SCHOOL = [
  '..............................+..............................',
  '.............................+++.............................',
  '..............................+..............................',
  '.............................###.............................',
  '............................#####............................',
  '...........................#######...........................',
  '..........................#########..........................',
  '..........................#o#o#o#o#..........................',
  '..........................#########..........................',
  '..........................#o#o#o#o#..........................',
  '..........................#########..........................',
  '######################....#########....######################',
  '#o#o#o#o#o#o#o#o#o#o#o....#o#o#o#o#....o#o#o#o#o#o#o#o#o#o#o#',
  '#############################################################',
  '#o#o#o#o#o#o#o#o#o#o#o#o#o#o#ooo#o#o#o#o#o#o#o#o#o#o#o#o#o#o#',
  '#############################ooo#############################',
  '#############################ooo#############################',
];

const PALMETTO = [
  '..#.#.#..',
  '.#######.',
  '#..###..#',
  '..#.#.#..',
  '....#....',
  '....#....',
  '....#....',
  '....#....',
  '....#....',
  '....#....',
];

const FISH = ['.##..#', '######', '.##..#'];
const JELLY = ['.###.', '#####', '#.#.#', '.#.#.', '#...#'];

function drawShape(
  ctx: CanvasRenderingContext2D,
  shape: readonly string[],
  x: number,
  y: number,
  colors: Record<string, string>,
  flip = false,
) {
  const width = shape[0].length;
  shape.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx += 1) {
      const color = colors[row[rx]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x + (flip ? width - 1 - rx : rx)), Math.round(y + ry), 1, 1);
    }
  });
}

// --- Frame ---------------------------------------------------------------------------

export interface DrawOptions {
  time: number;
  animate: boolean;
  /** Draw the dock under the Bishop (landing screen). */
  dock: boolean;
}

/** Draws one frame of the world into a canvas sized width/ART x height/ART. */
export function drawWorld(ctx: CanvasRenderingContext2D, camera: Camera, options: DrawOptions) {
  const W = Math.ceil(camera.width / ART);
  const H = Math.ceil(camera.height / ART);
  const t = options.animate ? options.time / 1000 : 0;
  const toArtY = (depth: number) => screenY(camera, depth) / ART;
  const depthAtRow = (row: number) => depthAtScreenY(camera, row * ART);

  // 1. Sky and water, in stepped bands for a pixel-art feel.
  for (let row = 0; row < H; row += 1) {
    const depth = depthAtRow(row);
    const band = depth < 0 ? Math.floor(depth / 12) * 12 : Math.floor(depth / 18) * 18;
    ctx.fillStyle = rgb(depth < 0 ? lerpStops(SKY_STOPS, band) : lerpStops(WATER_STOPS, band));
    ctx.fillRect(0, row, W, 1);
  }

  const surfaceY = toArtY(0);

  // 2. Sky details: sun, clouds, the island and the school.
  if (surfaceY > 0) {
    // The sun only fits beside the title on wider screens.
    ctx.fillStyle = W >= 220 ? '#fff6cf' : 'transparent';
    // Kept clear of the top-right buttons and the centred title.
    const sunX = Math.round(W * 0.74);
    const sunY = Math.round(surfaceY - 92);
    ctx.fillRect(sunX, sunY, 14, 14);
    ctx.fillRect(sunX - 2, sunY + 2, 18, 10);
    ctx.fillRect(sunX + 2, sunY - 2, 10, 18);

    for (let i = 0; i < 6; i += 1) {
      const speed = 1.5 + hash(i + 40) * 2;
      const cx = ((hash(i) * (W + 80) + t * speed) % (W + 80)) - 40;
      const cy = surfaceY - 60 - hash(i + 9) * 110;
      const cw = 16 + Math.floor(hash(i + 3) * 22);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillRect(cx, cy, cw, 4);
      ctx.fillRect(cx + 3, cy - 3, cw - 8, 3);
      ctx.fillRect(cx + 7, cy - 5, Math.max(4, cw - 18), 2);
      ctx.fillStyle = 'rgba(201,226,220,0.9)';
      ctx.fillRect(cx + 1, cy + 4, cw - 2, 1);
    }

    // Distant island strip.
    ctx.fillStyle = '#5f9c6a';
    ctx.fillRect(0, surfaceY - 4, W, 4);
    ctx.fillStyle = '#3f7a50';
    ctx.fillRect(0, surfaceY - 2, W, 2);

    // School silhouette, right of centre.
    const schoolX = Math.round(Math.min(W - SCHOOL[0].length - 6, Math.max(W * 0.55, W / 2 + 20)));
    const schoolY = Math.round(surfaceY - 3 - SCHOOL.length);
    drawShape(ctx, SCHOOL, schoolX, schoolY, { '#': '#1f4d39', o: '#f3e7a7', '+': '#f6f8f3' });
    drawShape(ctx, PALMETTO, schoolX - 12, surfaceY - 3 - PALMETTO.length, { '#': '#234b33' });
    drawShape(ctx, PALMETTO, schoolX + SCHOOL[0].length + 3, surfaceY - 3 - PALMETTO.length, { '#': '#234b33' });
  }

  // 3. Dock under the Bishop on the landing screen.
  if (options.dock && surfaceY > -10 && surfaceY < H + 10) {
    const dockX = Math.round(camera.anchorX / ART);
    const dockTop = Math.round(toArtY(DOCK_DEPTH) + BISHOP_PX / ART);
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(dockX - 26, dockTop, 52, 3);
    ctx.fillStyle = '#4a321c';
    for (const px of [-24, -8, 8, 22]) ctx.fillRect(dockX + px, dockTop + 3, 2, Math.max(2, Math.round(surfaceY - dockTop + 4)));
  }

  // 4. Water surface waves.
  if (surfaceY > -4 && surfaceY < H + 4) {
    for (let x = 0; x < W; x += 1) {
      const wave = Math.round(Math.sin(x / 7 + t * 1.6) * 1.2 + Math.sin(x / 3.1 - t) * 0.6);
      ctx.fillStyle = 'rgba(234,250,242,0.85)';
      ctx.fillRect(x, Math.round(surfaceY + wave), 1, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      if ((x + Math.floor(t * 6)) % 9 === 0) ctx.fillRect(x, Math.round(surfaceY + wave + 2), 2, 1);
    }
  }

  // 5. Light rays in the shallows.
  const raysTop = Math.max(0, surfaceY);
  const raysBottom = Math.min(H, toArtY(650));
  if (raysBottom > raysTop) {
    for (let i = 0; i < 5; i += 1) {
      const baseX = ((hash(i + 70) * W + Math.sin(t * 0.3 + i) * 6) | 0) - 10;
      for (let row = raysTop; row < raysBottom; row += 2) {
        const depth = depthAtRow(row);
        const alpha = Math.max(0, 0.09 * (1 - depth / 650));
        ctx.fillStyle = `rgba(214,255,232,${alpha.toFixed(3)})`;
        ctx.fillRect(baseX + Math.round((row - surfaceY) * 0.35), row, 8, 2);
      }
    }
  }

  // 6. Scenery placed per 40 m chunk: kelp, fish, jellies and drifting motes.
  const topDepth = Math.max(0, depthAtRow(0) - 40);
  const bottomDepth = Math.min(FLOOR_DEPTH + 40, depthAtRow(H) + 40);
  const CHUNK = 40;
  for (let chunk = Math.floor(topDepth / CHUNK); chunk * CHUNK <= bottomDepth; chunk += 1) {
    const chunkDepth = chunk * CHUNK;
    if (chunkDepth < 0) continue;
    const deep = Math.min(1, chunkDepth / FLOOR_DEPTH);

    // Motes and bubbles.
    for (let m = 0; m < 5; m += 1) {
      const seed = chunk * 31 + m;
      const depth = chunkDepth + hash(seed) * CHUNK - (t * (2 + hash(seed + 5) * 4)) % CHUNK;
      const x = (hash(seed + 1) * W + Math.sin(t * 0.7 + seed) * 2) % W;
      const y = toArtY(depth);
      if (y < -2 || y > H + 2) continue;
      const glow = deep > 0.55 && hash(seed + 2) > 0.6;
      ctx.fillStyle = glow ? `rgba(120,255,190,${0.55 + 0.35 * Math.sin(t * 2 + seed)})` : `rgba(220,255,236,${0.45 - deep * 0.3})`;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }

    // Kelp along the edges in the shallows.
    if (chunkDepth > 30 && chunkDepth < 1400 && hash(chunk * 7) > 0.45) {
      const left = hash(chunk * 7 + 1) > 0.5;
      const baseX = left ? 2 + hash(chunk) * 14 : W - 4 - hash(chunk) * 14;
      const top = toArtY(chunkDepth);
      const height = 16 + Math.floor(hash(chunk * 7 + 2) * 18);
      ctx.fillStyle = 'rgba(6,52,33,0.75)';
      for (let k = 0; k < height; k += 1) {
        const sway = Math.round(Math.sin(k / 4 + t + chunk) * 1.5);
        ctx.fillRect(Math.round(baseX + sway), Math.round(top + k), 2, 1);
        if (k % 5 === 2) ctx.fillRect(Math.round(baseX + sway + (left ? 2 : -2)), Math.round(top + k), 2, 1);
      }
    }

    // A small school of fish every so often.
    if (chunkDepth > 60 && chunkDepth < 4200 && hash(chunk * 13) > 0.72) {
      const dir = hash(chunk * 13 + 1) > 0.5;
      const speed = 6 + hash(chunk * 13 + 2) * 6;
      const span = W + 60;
      const startX = (hash(chunk * 13 + 3) * span + (dir ? 1 : -1) * t * speed) % span;
      const x = (startX + span) % span - 30;
      const y = toArtY(chunkDepth + hash(chunk * 13 + 4) * CHUNK);
      const shade = deep > 0.35 ? 'rgba(5,20,14,0.85)' : 'rgba(6,58,38,0.8)';
      for (let f = 0; f < 3; f += 1) drawShape(ctx, FISH, x + f * 9, y + (f % 2) * 4, { '#': shade }, !dir);
    }

    // Glowing jellies in the deep.
    if (chunkDepth > 3600 && chunkDepth < 6800 && hash(chunk * 17) > 0.78) {
      const x = hash(chunk * 17 + 1) * (W - 10) + Math.sin(t * 0.5 + chunk) * 3;
      const y = toArtY(chunkDepth + hash(chunk * 17 + 2) * CHUNK) + Math.sin(t + chunk) * 2;
      const pulse = 0.55 + 0.3 * Math.sin(t * 1.5 + chunk);
      drawShape(ctx, JELLY, x, y, { '#': `rgba(140,255,200,${pulse.toFixed(2)})` });
    }
  }

  // 7. Trench walls and floor.
  const wallTop = toArtY(5600);
  if (wallTop < H) {
    ctx.fillStyle = '#0a0f0c';
    for (let row = Math.max(0, Math.floor(wallTop)); row < H; row += 1) {
      const depth = depthAtRow(row);
      const reach = Math.min(1, (depth - 5600) / 1400);
      const jag = Math.round(hash(Math.floor(depth / 6)) * 4);
      const width = Math.round(4 + reach * W * 0.16) + jag;
      ctx.fillRect(0, row, width, 1);
      ctx.fillRect(W - width - Math.round(hash(Math.floor(depth / 6) + 3) * 3), row, W, 1);
    }
  }
  const floorY = toArtY(cameraDepthFor(FLOOR_DEPTH) + BISHOP_PX / CSS_PER_M);
  if (floorY < H) {
    ctx.fillStyle = '#1d2621';
    ctx.fillRect(0, Math.round(floorY), W, H);
    ctx.fillStyle = '#2b3a31';
    for (let x = 0; x < W; x += 1) if (hash(x) > 0.6) ctx.fillRect(x, Math.round(floorY) - 1, 1, 1);
  }
}

// --- Depth markers (rendered as DOM text for crisp, readable type) -------------------

export interface DepthMarker {
  depth: number;
  text: string;
  zone?: boolean;
}

export const DEPTH_MARKERS: readonly DepthMarker[] = [
  { depth: 60, text: 'the light begins to fade' },
  { depth: 176, text: '176 state championships, and counting' },
  { depth: 203, text: '203 Calhoun St., the old downtown address' },
  { depth: 363, text: '363 Seven Farms Drive, straight down' },
  { depth: 500, text: 'THE GREEN ZONE', zone: true },
  { depth: 740, text: '740 students enrolled by 1960' },
  { depth: 1000, text: 'the harbor is far above now' },
  { depth: 1915, text: '1915: Catholic High School opens on Queen Street' },
  { depth: 1963, text: '1963: the first state title, in boys basketball' },
  { depth: 1998, text: '1998: the move to Daniel Island' },
  { depth: 2001, text: '2001: the performing arts center is dedicated' },
  { depth: 2007, text: '2007: the Options Program begins' },
  { depth: 2500, text: 'THE DEEP GREEN', zone: true },
  { depth: 3500, text: 'halfway to a perfect dive' },
  { depth: 4000, text: 'THE ARCHIVES', zone: true },
  { depth: 4500, text: '4,500 m: Hall of Fame depth' },
  { depth: 4600, text: 'the water turns charcoal' },
  { depth: 6000, text: 'THE TRENCH OF TRADITION', zone: true },
  { depth: 6600, text: 'quiet enough to hear the bell' },
  { depth: 7000, text: '7,000 m: the floor. A perfect dive.' },
];

export function zoneForDepth(depth: number): string {
  if (depth < 15) return 'Surface';
  const zones = DEPTH_MARKERS.filter((marker) => marker.zone && marker.depth <= depth);
  return zones.length ? zones[zones.length - 1].text.replace(/^THE /, '').toLowerCase() : 'shallows';
}
