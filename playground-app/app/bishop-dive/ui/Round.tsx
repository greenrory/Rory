'use client';

import type { FormEvent, RefObject } from 'react';
import { ANSWER_MS, ROUNDS_PER_RUN, timeLeft } from '../game/engine';
import type { PromptDef, Run } from '../game/types';
import styles from './bishop-dive.module.css';

interface PromptCardProps {
  run: Run;
  prompt: PromptDef;
  now: number;
}

export function PromptCard({ run, prompt, now }: PromptCardProps) {
  const preview = run.phase === 'preview';
  const startsIn = Math.max(1, Math.ceil((run.answerStartsAt - now) / 1000));
  return (
    <section className={`${styles.panel} ${styles.card}`} aria-labelledby="bishop-dive-prompt">
      <p className={styles.eyebrow}>
        Prompt {run.index + 1} of {ROUNDS_PER_RUN} · {prompt.category}
      </p>
      <h2 id="bishop-dive-prompt" className={styles.promptText}>
        {prompt.prompt}
      </h2>
      <p className={styles.restrictions}>{prompt.restrictions}</p>
      {preview && (
        <p className={styles.previewHint}>
          Read it over. The clock starts in {startsIn}…
        </p>
      )}
    </section>
  );
}

/** Feedback under the answer field: a spelling to confirm, or why an answer was turned away. */
export type AnswerHint = { kind: 'confirm'; canonical: string; input: string } | { kind: 'rejected'; text: string };

interface DockProps {
  run: Run | null;
  now: number;
  /** Hidden docks stay mounted so the answer field can take focus inside a tap (iOS keyboards). */
  hidden: boolean;
  value: string;
  hint: AnswerHint | null;
  onChange: (value: string) => void;
  onSubmit: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
}

const RING = 2 * Math.PI * 26;

export function Dock({ run, now, hidden, value, hint, onChange, onSubmit, inputRef }: DockProps) {
  const answering = !hidden && run?.phase === 'answering';
  const preview = !hidden && run?.phase === 'preview';
  const left = run && answering ? timeLeft(run, now) : ANSWER_MS;
  const seconds = Math.ceil(left / 1000);
  const fraction = Math.max(0, Math.min(1, left / ANSWER_MS));
  const urgent = answering && seconds <= 5;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (answering) onSubmit();
  };

  return (
    <form
      className={hidden ? styles.visuallyHidden : `${styles.panel} ${styles.dock}`}
      onSubmit={handleSubmit}
      aria-hidden={hidden || undefined}
      aria-label="Your answer"
    >
      <div className={`${styles.timer} ${urgent ? styles.timerUrgent : ''}`} aria-hidden="true">
        <svg viewBox="0 0 60 60">
          <circle className={styles.timerTrack} cx="30" cy="30" r="26" />
          <circle
            className={styles.timerFill}
            cx="30"
            cy="30"
            r="26"
            strokeDasharray={RING}
            strokeDashoffset={RING * (1 - fraction)}
          />
        </svg>
        <span className={styles.timerNumber}>{seconds}</span>
      </div>
      <div className={styles.answerField}>
        <label htmlFor="bishop-dive-answer" className={styles.visuallyHidden}>
          Your answer
        </label>
        <input
          ref={inputRef}
          id="bishop-dive-answer"
          className={styles.input}
          type="text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={preview ? 'Get ready…' : 'Type one answer'}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="words"
          spellCheck={false}
          enterKeyHint="go"
          maxLength={80}
          tabIndex={hidden ? -1 : 0}
          aria-describedby="bishop-dive-clock bishop-dive-hint"
          aria-invalid={hint?.kind === 'rejected' || undefined}
        />
        <div className={`${styles.timeBar} ${urgent ? styles.timerUrgentBar : ''}`} aria-hidden="true">
          <span style={{ transform: `scaleX(${fraction})` }} />
        </div>
        <p id="bishop-dive-hint" className={hint ? styles.hint : styles.visuallyHidden}>
          {hint?.kind === 'confirm' && (
            <>
              Did you mean <strong>{hint.canonical}</strong>? Press Enter again to lock it in, or keep typing.
            </>
          )}
          {hint?.kind === 'rejected' && hint.text}
        </p>
        <span id="bishop-dive-clock" className={styles.visuallyHidden}>
          {preview ? 'The clock has not started yet.' : `${seconds} seconds left.`}
        </span>
      </div>
      <button
        type="submit"
        className={`${styles.button} ${styles.primary} ${styles.diveButton}`}
        disabled={!answering}
        tabIndex={hidden ? -1 : 0}
      >
        {hint?.kind === 'confirm' ? 'Lock in ▼' : 'Dive ▼'}
      </button>
    </form>
  );
}
