'use client';

import { useEffect, useRef } from 'react';
import { METRES_PER_POINT, ROUNDS_PER_RUN } from '../game/engine';
import { TIERS, tierById } from '../game/tiers';
import type { PromptDef, RoundResult } from '../game/types';
import { tierStyle } from './Hud';
import styles from './bishop-dive.module.css';

interface RevealProps {
  result: RoundResult;
  prompt: PromptDef;
  round: number;
  onNext: () => void;
}

const HEADLINES: Record<Exclude<RoundResult['outcome'], 'match'>, string> = {
  ambiguous: 'Too vague',
  miss: 'Not on the list',
  invalid: 'Not on the list',
  empty: 'No answer',
  timeout: 'Time’s up',
};

export function Reveal({ result, prompt, round, onNext }: RevealProps) {
  const nextRef = useRef<HTMLButtonElement>(null);
  const last = round >= ROUNDS_PER_RUN - 1;
  const tier = result.tierId ? tierById(result.tierId) : null;
  const hitMitre = tier?.id === 'mitre';

  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section className={`${styles.panel} ${styles.reveal}`} aria-labelledby="bishop-dive-verdict" style={tierStyle(result.tierId)}>
      <p className={styles.eyebrow}>
        Prompt {round + 1} of {ROUNDS_PER_RUN} · {prompt.category}
      </p>
      <p className={styles.revealPrompt}>{prompt.prompt}</p>

      <div className={styles.verdict} role="status">
        <h2 id="bishop-dive-verdict" className={`${styles.verdictName} ${hitMitre ? styles.mitreFlash : ''}`}>
          {tier ? tier.name : HEADLINES[result.outcome as keyof typeof HEADLINES]}
        </h2>
        <span className={styles.verdictPoints}>
          +{result.points} pts · {result.points > 0 ? `sank ${(result.points * METRES_PER_POINT).toLocaleString('en-US')} m` : 'no depth'}
        </span>
      </div>

      <p className={styles.answerLine}>
        {result.outcome === 'timeout' ? (
          <span className={styles.muted}>Time ran out.</span>
        ) : result.input.trim() === '' ? (
          <span className={styles.muted}>You sent a blank answer.</span>
        ) : (
          <>
            <span className={styles.muted}>You said </span>“{result.input.trim()}”
            {result.canonical && (
              <>
                <span className={styles.muted}> → </span>
                <strong>{result.canonical}</strong>
                {result.via === 'alias' && <span className={styles.muted}> (accepted name)</span>}
                {result.via === 'typo' && <span className={styles.muted}> (spelling confirmed)</span>}
              </>
            )}
          </>
        )}
        {!result.canonical && (
          <>
            <span className={styles.muted}> One answer </span>
            <strong>{prompt.answers[0].canonical}</strong>
          </>
        )}
      </p>

      {result.note && <p className={styles.explain}>{result.note}</p>}
      {tier && <p className={styles.explain}>{tier.blurb}</p>}

      <ol className={styles.ladder} aria-label="Rarity tiers">
        {TIERS.map((step) => {
          const hit = step.id === result.tierId;
          return (
            <li
              key={step.id}
              className={`${styles.rung} ${hit ? styles.rungHit : ''}`}
              style={tierStyle(step.id)}
              aria-current={hit ? 'true' : undefined}
            >
              <b>{step.points}</b>
              {step.name}
            </li>
          );
        })}
      </ol>

      <p className={styles.explain}>
        <span className={styles.muted}>About this prompt: </span>
        {prompt.explanation}
      </p>

      <div className={styles.revealActions}>
        <button ref={nextRef} type="button" className={`${styles.button} ${styles.primary}`} onClick={onNext}>
          {last ? 'See results' : 'Keep diving ▼'}
        </button>
      </div>
      <details className={styles.revealSources}>
        <summary>Answer examples and sources</summary>
        <ul aria-label="Example answers by depth">
          {TIERS.map(({ id, points }) => {
            const names = prompt.answers
              .filter((answer) => answer.tier === id)
              .slice(0, 2)
              .map((answer) => answer.canonical);
            return (
              <li key={id}>
                <strong>{points} pts</strong> · {names.join(' / ')}
              </li>
            );
          })}
        </ul>
        <ul>
          {prompt.sources.map((source) => (
            <li key={source.url}>
              <a href={source.url} target="_blank" rel="noopener noreferrer">
                {source.title}
              </a>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
