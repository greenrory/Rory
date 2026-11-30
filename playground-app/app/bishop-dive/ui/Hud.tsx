'use client';

import type { CSSProperties } from 'react';
import { ROUNDS_PER_RUN } from '../game/engine';
import { tierById } from '../game/tiers';
import type { Run, TierId } from '../game/types';
import { useCountUp } from './hooks';
import { zoneForDepth } from './world';
import styles from './bishop-dive.module.css';

/** Interface colors per tier. Every use is paired with the tier's name, never color alone. */
export const TIER_COLORS: Record<TierId, string> = {
  carpool: '#e9efe9',
  courtyard: '#f2d45c',
  homeroom: '#f29a4a',
  'honor-roll': '#3fd18a',
  archives: '#5aa9f0',
  mitre: '#c58cf2',
};

export const tierStyle = (tierId: TierId | null): CSSProperties | undefined =>
  tierId ? ({ '--tier': TIER_COLORS[tierId] } as CSSProperties) : undefined;

interface TopBarProps {
  sound: boolean;
  onToggleSound: () => void;
  onHelp: () => void;
  onSettings: () => void;
}

export function TopBar({ sound, onToggleSound, onHelp, onSettings }: TopBarProps) {
  return (
    <div className={styles.topbar}>
      <a className={styles.backLink} href="/playground/">
        ← Playground
      </a>
      {/* The homepage sits outside this Next app, so a plain link is correct. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a className={styles.madeBy} href="/">
        Made by <b>Rory Green</b>
      </a>
      <div className={styles.topbarRight}>
        <button
          type="button"
          className={styles.iconButton}
          aria-pressed={sound}
          onClick={onToggleSound}
        >
          {sound ? 'Sound on' : 'Sound off'}
        </button>
        <button type="button" className={styles.iconButton} onClick={onHelp}>
          Help
        </button>
        <button type="button" className={styles.iconButton} onClick={onSettings}>
          Menu
        </button>
      </div>
    </div>
  );
}

interface HudProps {
  run: Run;
  score: number;
  depth: number;
  reducedMotion: boolean;
}

export function Hud({ run, score, depth, reducedMotion }: HudProps) {
  const shownDepth = useCountUp(depth, reducedMotion);
  const shownScore = useCountUp(score, reducedMotion, 10);
  const roundLive = run.phase === 'preview' || run.phase === 'answering';
  const roundNumber = Math.min(run.index + 1, ROUNDS_PER_RUN);

  return (
    <div className={styles.hud}>
      <div className={styles.gauge}>
        <span className={styles.gaugeLabel}>Depth</span>
        <span className={styles.gaugeValue}>{shownDepth.toLocaleString('en-US')}m</span>
        <span className={styles.gaugeSub}>{zoneForDepth(shownDepth)}</span>
      </div>
      <div className={styles.pips}>
        <ol className={styles.pipRow} aria-label="Dive progress">
          {Array.from({ length: ROUNDS_PER_RUN }, (_, round) => {
            const result = run.results[round];
            const current = roundLive && round === run.index;
            const label = result
              ? `Prompt ${round + 1}: ${result.tierId ? `${tierById(result.tierId).name}, ${result.points} points` : 'no points'}`
              : `Prompt ${round + 1}: ${current ? 'now' : 'to come'}`;
            return (
              <li
                key={round}
                aria-label={label}
                className={`${styles.pip} ${result ? styles.pipDone : ''} ${current ? styles.pipCurrent : ''}`}
                style={tierStyle(result?.tierId ?? null)}
              />
            );
          })}
        </ol>
        <span className={styles.pipLabel}>
          Prompt {roundNumber} of {ROUNDS_PER_RUN}
        </span>
      </div>
      <div className={`${styles.gauge} ${styles.gaugeRight}`}>
        <span className={styles.gaugeLabel}>Score</span>
        <span className={styles.gaugeValue}>{shownScore}</span>
        <span className={styles.gaugeSub}>of 700</span>
      </div>
    </div>
  );
}
