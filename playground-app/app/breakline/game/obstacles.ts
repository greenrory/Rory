// Things floating on the face: optional obstacles to jump. They spawn ahead of the rider, sit at a
// fixed spot on the face (some drift slowly along it), and disappear when the curl reaches them.
// Hitting one while riding is a wipeout; passing above one in the air scores a hurdle trick.

import { OBSTACLES, SCORE } from './config.ts';
import { clamp, lerp } from './mathx.ts';
import type { Rider } from './rider.ts';
import type { TrickAward } from './scoring.ts';
import { OBSTACLE_KINDS, type ObstacleKindId } from './spots.ts';
import { createSample, sampleFace } from './wave.ts';

export interface Obstacle {
  id: number;
  kind: ObstacleKindId;
  x: number;
  sigma: number;
  drift: number;
  /** Random phase for bobbing and animation. */
  phase: number;
  cleared: boolean;
}

export interface ObstacleField {
  enabled: boolean;
  kinds: readonly ObstacleKindId[];
  list: Obstacle[];
  timer: number;
  nextId: number;
  random: () => number;
}

export function createObstacleField(random: () => number): ObstacleField {
  return { enabled: false, kinds: [], list: [], timer: OBSTACLES.firstSpawn, nextId: 1, random };
}

export function resetObstacles(field: ObstacleField) {
  field.list.length = 0;
  field.timer = OBSTACLES.firstSpawn;
}

const sample = createSample();

/** World position of an obstacle's waterline, written into `sample`. */
export function obstacleSurface(obstacle: Obstacle, curlX: number) {
  return sampleFace(obstacle.x, obstacle.sigma, curlX, sample);
}

function spawn(field: ObstacleField, rider: Rider, curlX: number) {
  if (!field.kinds.length || field.list.length >= OBSTACLES.maxAlive) return;
  const random = field.random;
  const ahead = lerp(OBSTACLES.aheadMin, OBSTACLES.aheadMax, random());
  const x = Math.max(rider.x + ahead, curlX + OBSTACLES.minU + ahead * 0.5);
  if (field.list.some((other) => Math.abs(other.x - x) < OBSTACLES.minSpacing)) return;
  const kind = field.kinds[Math.floor(random() * field.kinds.length) % field.kinds.length];
  field.list.push({
    id: field.nextId,
    kind,
    x,
    sigma: lerp(OBSTACLES.sigmaMin, OBSTACLES.sigmaMax, random()),
    drift: OBSTACLE_KINDS[kind].drift,
    phase: random() * Math.PI * 2,
    cleared: false,
  });
  field.nextId += 1;
}

export interface ObstacleStep {
  /** Set when the rider ran into something this step. */
  hit: Obstacle | null;
}

/**
 * Advances the field one step. Spawns only while `live` (the session is running). Pushes hurdle
 * awards into `awards` and reports a collision; the caller decides what a collision does.
 */
export function stepObstacles(field: ObstacleField, rider: Rider, curlX: number, dt: number, live: boolean, awards: TrickAward[]): ObstacleStep {
  const result: ObstacleStep = { hit: null };
  if (!field.enabled) {
    field.list.length = 0;
    return result;
  }
  if (live) {
    field.timer -= dt;
    if (field.timer <= 0) {
      field.timer = lerp(OBSTACLES.spawnMin, OBSTACLES.spawnMax, field.random());
      spawn(field, rider, curlX);
    }
  }

  for (let i = field.list.length - 1; i >= 0; i -= 1) {
    const obstacle = field.list[i];
    obstacle.x += obstacle.drift * dt;
    // The curl swallows what it reaches; things far behind the rider are gone too.
    if (obstacle.x < curlX + 0.5 || obstacle.x < rider.x - 45 || obstacle.x > rider.x + 160) {
      field.list.splice(i, 1);
      continue;
    }
    if (!live) continue;
    const kind = OBSTACLE_KINDS[obstacle.kind];
    const surface = obstacleSurface(obstacle, curlX).position;
    const dx = rider.position.x - surface.x;
    const dz = rider.position.z - surface.z;
    const reach = kind.radius + OBSTACLES.riderRadius;
    if (rider.mode === 'riding') {
      const dy = rider.position.y - surface.y;
      if (!result.hit && rider.invulnerable <= 0 && Math.hypot(dx, dy, dz) < reach) result.hit = obstacle;
    } else if (rider.mode === 'air' && !obstacle.cleared) {
      const above = rider.position.y - surface.y;
      if (Math.hypot(dx, dz) < reach + 0.15 && above > kind.height + 0.05) {
        obstacle.cleared = true;
        awards.push({
          key: `hurdle:${kind.id}`,
          kind: 'hurdle',
          name: kind.trick,
          base: SCORE.hurdle + Math.round(clamp(above - kind.height, 0, 2) * 120),
          speed: Math.hypot(rider.vel.x, rider.vel.z),
          quality: 1,
        });
      }
    }
  }
  return result;
}

/** Clears the water around a point (used where the rider respawns). */
export function clearAround(field: ObstacleField, x: number) {
  field.list = field.list.filter((obstacle) => Math.abs(obstacle.x - x) > OBSTACLES.respawnClear);
}
