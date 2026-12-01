'use client';

import logo from '../assets/be-logo.svg';
import { BANK } from '../content';
import styles from './bishop-dive.module.css';

interface LandingProps {
  ready: boolean;
  personalBest: number;
  completedRuns: number;
  storageAvailable: boolean;
  onStart: () => void;
  onHelp: () => void;
}

const logoSrc: string = typeof logo === 'string' ? logo : (logo as { src: string }).src;

export function Landing({ ready, personalBest, completedRuns, storageAvailable, onStart, onHelp }: LandingProps) {
  return (
    <section className={styles.landing} aria-labelledby="bishop-dive-title">
      <a className={styles.promo} href="https://www.aquaedge.co/" target="_blank" rel="noopener">
        <span>
          Try <b>Phil</b>, the interactive tutor, free at <b>aquaedge.co</b> ↗
        </span>
      </a>
      <div className={styles.brand}>
        {/* The official Bishop England High School logo, at its original 311 x 97 proportions. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={styles.logo} src={logoSrc} width={311} height={97} alt="Bishop England High School" />
        <h1 id="bishop-dive-title" className={styles.title}>
          Bishop Dive
        </h1>
        <p className={styles.studentLine}>student-made Bishop England trivia</p>
        <p className={styles.tagline}>7 prompts · 25 seconds each · rarer answers sink deeper</p>
      </div>

      <div className={styles.landingBottom}>
        {!storageAvailable && ready && (
          <p className={styles.notice} role="status">
            This browser is blocking storage, so your best score and dive history won’t be saved.
          </p>
        )}
        <button type="button" className={`${styles.button} ${styles.primary} ${styles.big}`} onClick={onStart} disabled={!ready}>
          ▼ Start the dive ▼
        </button>
        <div className={styles.landingLinks}>
          <button type="button" className={styles.button} onClick={onHelp}>
            How to play
          </button>
        </div>
        <p className={styles.stats}>
          {completedRuns > 0
            ? `Best ${personalBest} of 700 · ${completedRuns} ${completedRuns === 1 ? 'dive' : 'dives'} finished · unlimited replays`
            : `${BANK.length} prompts · unlimited free dives`}
        </p>
      </div>
    </section>
  );
}
