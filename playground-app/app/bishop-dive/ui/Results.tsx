'use client';

import { useEffect, useRef, useState } from 'react';
import { getPrompt } from '../content';
import { MAX_SCORE, depthForScore, totalScore } from '../game/engine';
import { shareText } from '../game/share';
import { bandForScore, tierById } from '../game/tiers';
import type { RoundResult, Run } from '../game/types';
import { tierStyle } from './Hud';
import styles from './bishop-dive.module.css';

interface ResultsProps {
  run: Run;
  personalBest: number;
  completedRuns: number;
  onPlayAgain: () => void;
  onSurface: () => void;
}

function describeAnswer(result: RoundResult): string {
  const typed = result.input.trim();
  if (result.outcome === 'timeout') return 'Time ran out';
  if (!typed) return 'No answer';
  if (result.canonical) {
    return result.canonical.toLowerCase() === typed.toLowerCase() ? `“${typed}”` : `“${typed}” → ${result.canonical}`;
  }
  if (result.outcome === 'ambiguous') return `“${typed}”, too vague`;
  return `“${typed}”, not on the list`;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the textarea method.
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export function Results({ run, personalBest, completedRuns, onPlayAgain, onSurface }: ResultsProps) {
  const playRef = useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState('');
  const score = totalScore(run);
  const band = bandForScore(score);
  const newBest = run.bestBefore !== undefined && score > run.bestBefore && score > 0;

  useEffect(() => {
    playRef.current?.focus({ preventScroll: true });
  }, []);

  const copy = async () => {
    const url = `${window.location.origin}${window.location.pathname}`;
    const ok = await copyText(shareText(run, personalBest, url));
    setStatus(ok ? 'Copied a spoiler-free summary.' : 'Copying isn’t available in this browser.');
  };

  return (
    <section className={`${styles.panel} ${styles.results}`} aria-labelledby="bishop-dive-results">
      <p className={styles.eyebrow}>Dive complete</p>
      <h2 id="bishop-dive-results" className={styles.band}>
        {band.name}
        {newBest && <span className={styles.newBest}>New best</span>}
      </h2>
      <p className={styles.explain}>{band.blurb}</p>

      <div className={styles.resultsHead}>
        <div className={styles.stat}>
          <b>{score}</b>
          <span>Score of {MAX_SCORE}</span>
        </div>
        <div className={styles.stat}>
          <b>{depthForScore(score).toLocaleString('en-US')}m</b>
          <span>Final depth</span>
        </div>
        <div className={styles.stat}>
          <b>{personalBest}</b>
          <span>Personal best</span>
        </div>
      </div>

      <div className={styles.resultsActions}>
        <button ref={playRef} type="button" className={`${styles.button} ${styles.primary} ${styles.big}`} onClick={onPlayAgain}>
          ▼ Play again
        </button>
        <button type="button" className={`${styles.button} ${styles.big}`} onClick={copy}>
          Copy results
        </button>
      </div>
      <p className={styles.status} role="status">
        {status}
      </p>

      <ol className={styles.roundList} aria-label="Your seven prompts">
        {run.results.map((result, round) => {
          const prompt = getPrompt(result.promptId);
          const tier = result.tierId ? tierById(result.tierId) : null;
          return (
            <li key={result.promptId} className={styles.roundRow} style={tierStyle(result.tierId)}>
              <p className={styles.roundPrompt}>
                {round + 1}. {prompt?.prompt ?? result.promptId}
              </p>
              <p className={styles.roundAnswer}>{describeAnswer(result)}</p>
              <div className={styles.roundScore}>
                <b>+{result.points}</b>
                <span>{tier ? tier.name : 'No points'}</span>
              </div>
            </li>
          );
        })}
      </ol>

      <p className={styles.stats}>
        {completedRuns} {completedRuns === 1 ? 'dive' : 'dives'} finished. Rarity tiers are hand-ranked until real player data
        exists. Made by{' '}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className={styles.credit} href="/">
          Rory Green
        </a>
        . Study smarter with{' '}
        <a className={styles.credit} href="https://www.aquaedge.co/" target="_blank" rel="noopener">
          Phil at aquaedge.co
        </a>
        .
      </p>
      <div className={styles.resultsSecondary}>
        <button type="button" className={styles.button} onClick={onSurface}>
          Back to the surface
        </button>
      </div>
    </section>
  );
}
