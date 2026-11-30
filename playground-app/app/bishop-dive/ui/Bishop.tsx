'use client';

import { useEffect, useMemo, useState } from 'react';
import { FRAMES, POSES, SPRITE_H, SPRITE_W, toRuns, type BishopPose, type FrameName } from './sprites';
import styles from './bishop-dive.module.css';

const RUNS = Object.fromEntries(
  (Object.keys(FRAMES) as FrameName[]).map((name) => [name, toRuns(FRAMES[name])]),
) as Record<FrameName, ReturnType<typeof toRuns>>;

interface BishopProps {
  pose: BishopPose;
  reducedMotion: boolean;
}

/** The Battling Bishop. Frame changes run on a timer; bobbing and hops are CSS. */
export function Bishop({ pose, reducedMotion }: BishopProps) {
  const [counter, setCounter] = useState({ pose, tick: 0 });
  const tick = counter.pose === pose ? counter.tick : 0;
  const config = POSES[pose];

  useEffect(() => {
    if (reducedMotion || config.frames.length < 2) return;
    const timer = window.setInterval(
      () => setCounter((value) => (value.pose === pose ? { pose, tick: value.tick + 1 } : { pose, tick: 1 })),
      config.ms,
    );
    return () => window.clearInterval(timer);
  }, [pose, reducedMotion, config]);

  const frame = reducedMotion ? config.frames[0] : config.frames[tick % config.frames.length];
  const runs = RUNS[frame];
  const rects = useMemo(
    () => runs.map((run) => <rect key={`${run.x}-${run.y}`} x={run.x} y={run.y} width={run.w} height={1} fill={run.color} />),
    [runs],
  );

  return (
    <div className={styles.bishop} data-pose={pose} aria-hidden="true">
      <div className={styles.bishopBody}>
        <svg viewBox={`0 0 ${SPRITE_W} ${SPRITE_H}`} shapeRendering="crispEdges" className={styles.bishopSvg}>
          {rects}
        </svg>
        {pose === 'descending' && (
          <span className={styles.bubbles}>
            <i />
            <i />
            <i />
          </span>
        )}
        {(pose === 'correct' || pose === 'celebrate') && (
          <span className={styles.sparkles}>
            <i />
            <i />
            <i />
            <i />
          </span>
        )}
        {pose === 'incorrect' && <span className={styles.drop} />}
      </div>
    </div>
  );
}
