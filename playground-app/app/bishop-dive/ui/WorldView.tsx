'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { descentMs } from './hooks';
import { CSS_PER_M, DEPTH_MARKERS, FLOOR_DEPTH, ART, drawWorld, type Camera } from './world';
import styles from './bishop-dive.module.css';

interface WorldProps {
  /** Camera depth to glide to (metres). */
  cameraDepth: number;
  /** Bishop position as fractions of the viewport. */
  anchorX: number;
  anchorY: number;
  dock: boolean;
  /** Depth labels and the ruler (hidden on the landing screen to keep it uncluttered). */
  markers: boolean;
  reducedMotion: boolean;
  /** The Bishop sprite, positioned at the anchor. */
  children: ReactNode;
}

const TICKS = Array.from({ length: FLOOR_DEPTH / 100 + 1 }, (_, index) => index * 100);
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

interface Motion {
  depth: number;
  from: number;
  to: number;
  start: number;
  duration: number;
  anchorY: number;
  width: number;
  height: number;
}

/** The descending world: a low-resolution canvas scaled up crisply, with DOM depth labels. */
export function World({ cameraDepth, anchorX, anchorY, dock, markers, reducedMotion, children }: WorldProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const target = useRef({ cameraDepth, anchorX, anchorY, dock, reducedMotion });
  const motion = useRef<Motion | null>(null);
  const kick = useRef<() => void>(() => undefined);

  useEffect(() => {
    target.current = { cameraDepth, anchorX, anchorY, dock, reducedMotion };
    kick.current();
  }, [cameraDepth, anchorX, anchorY, dock, reducedMotion]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!wrap || !canvas || !ctx) return;

    let frameId = 0;
    let running = false;

    const frame = (time: number) => {
      const goal = target.current;
      const state = motion.current;
      if (!state) {
        running = false;
        return;
      }
      if (goal.cameraDepth !== state.to) {
        state.from = state.depth;
        state.to = goal.cameraDepth;
        state.start = time;
        state.duration = goal.reducedMotion ? 0 : descentMs(Math.abs(state.to - state.from));
      }
      const progress = state.duration > 0 ? Math.min(1, (time - state.start) / state.duration) : 1;
      state.depth = state.from + (state.to - state.from) * easeInOut(progress);

      const anchorGoal = goal.anchorY * state.height;
      const gap = anchorGoal - state.anchorY;
      state.anchorY = goal.reducedMotion || Math.abs(gap) < 0.5 ? anchorGoal : state.anchorY + gap * 0.14;
      const anchorXPx = goal.anchorX * state.width;

      const camera: Camera = {
        depth: state.depth,
        anchorY: state.anchorY,
        anchorX: anchorXPx,
        width: state.width,
        height: state.height,
      };
      drawWorld(ctx, camera, { time, animate: !goal.reducedMotion, dock: goal.dock });
      if (railRef.current) {
        railRef.current.style.transform = `translate3d(0, ${Math.round(state.anchorY - state.depth * CSS_PER_M)}px, 0)`;
      }
      if (slotRef.current) {
        slotRef.current.style.transform = `translate3d(${Math.round(anchorXPx)}px, ${Math.round(state.anchorY)}px, 0)`;
      }

      const moving = progress < 1 || state.anchorY !== anchorGoal;
      if (moving || !goal.reducedMotion) {
        frameId = requestAnimationFrame(frame);
      } else {
        running = false;
      }
    };

    const start = () => {
      if (running) return;
      running = true;
      frameId = requestAnimationFrame(frame);
    };
    kick.current = start;

    const resize = () => {
      const { width, height } = wrap.getBoundingClientRect();
      if (width === 0 || height === 0) return;
      canvas.width = Math.ceil(width / ART);
      canvas.height = Math.ceil(height / ART);
      const goal = target.current;
      if (!motion.current) {
        motion.current = {
          depth: goal.cameraDepth,
          from: goal.cameraDepth,
          to: goal.cameraDepth,
          start: 0,
          duration: 0,
          anchorY: goal.anchorY * height,
          width,
          height,
        };
      } else {
        // Resizing (rotation, browser zoom, the keyboard) snaps the Bishop into place
        // instead of gliding, so the scene doesn't wobble.
        motion.current.width = width;
        motion.current.height = height;
        motion.current.anchorY = goal.anchorY * height;
      }
      start();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    resize();

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frameId);
      running = false;
      kick.current = () => undefined;
    };
  }, []);

  return (
    <div ref={wrapRef} className={styles.world} aria-hidden="true">
      <canvas ref={canvasRef} className={styles.canvas} />
      <div ref={railRef} className={`${styles.rail} ${markers ? '' : styles.railHidden}`}>
        {DEPTH_MARKERS.map((marker, index) => (
          <div
            key={marker.depth}
            className={`${styles.marker} ${index % 2 === 0 ? styles.markerLeft : styles.markerRight} ${marker.zone ? styles.zone : ''}`}
            style={{ top: marker.depth * CSS_PER_M }}
          >
            <span>{marker.text}</span>
          </div>
        ))}
        <div className={styles.ruler}>
          {TICKS.map((depth) => {
            const major = depth % 500 === 0;
            return (
              <div key={depth} style={{ top: depth * CSS_PER_M, position: 'absolute', right: 0 }}>
                <span className={`${styles.tick} ${major ? styles.tickMajor : ''}`} />
                {major && <span className={styles.tickLabel}>{depth.toLocaleString('en-US')}m</span>}
              </div>
            );
          })}
        </div>
      </div>
      <div ref={slotRef} className={styles.bishopSlot}>
        {children}
      </div>
    </div>
  );
}
