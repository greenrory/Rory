'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { BANK } from '../content';
import { ANSWER_MS, METRES_PER_POINT, ROUNDS_PER_RUN } from '../game/engine';
import type { MotionSetting } from '../game/storage';
import { TIERS } from '../game/tiers';
import { tierStyle } from './Hud';
import styles from './bishop-dive.module.css';

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

function Modal({ open, title, onClose, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = `bishop-dive-dialog-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog ref={ref} className={styles.dialog} aria-labelledby={titleId} onClose={onClose}>
      <div className={styles.dialogBody}>
        <h2 id={titleId} className={styles.dialogTitle}>
          {title}
        </h2>
        {children}
        <div className={styles.dialogActions}>
          <button type="button" className={`${styles.button} ${styles.primary}`} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </dialog>
  );
}

export function HowToPlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} title="How to play" onClose={onClose}>
      <ol>
        <li>
          Each dive has {ROUNDS_PER_RUN} prompts about Bishop England. Every scoring tier has multiple possible answers.
        </li>
        <li>
          You have {ANSWER_MS / 1000} seconds to land one valid answer. Press Enter or Dive to send it. If it isn’t on
          the list, it won’t go through, so keep guessing. If time runs out first, the round scores zero.
        </li>
        <li>
          Any valid answer scores. Rarer answers score more, and every point sinks the Bishop {METRES_PER_POINT} metres.
          A perfect dive is 700 points, or 7,000 m.
        </li>
      </ol>
      <table className={styles.tierTable}>
        <caption className={styles.visuallyHidden}>Rarity tiers</caption>
        <thead>
          <tr>
            <th scope="col">Tier</th>
            <th scope="col">Points</th>
            <th scope="col">Meaning</th>
          </tr>
        </thead>
        <tbody>
          {[...TIERS].reverse().map((tier) => (
            <tr key={tier.id}>
              <th scope="row">
                <span className={styles.swatch} style={tierStyle(tier.id)} aria-hidden="true" />
                {tier.name}
              </th>
              <td>{tier.points}</td>
              <td>{tier.rule}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Rarity is an editorial ranking for now. Common answers score less and less obvious valid answers score more. The
        tiers will be adjusted once there’s real player data.
      </p>
      <p>
        Capitals, punctuation and accents don’t matter, and titles like Mr. or Fr. are optional. If you’re close, the
        game asks “Did you mean…?” Press Enter again to lock it in, or keep typing. A surname shared by two people, or a
        sport with both a boys and a girls team, needs more detail.
      </p>
      <p>
        Each dive mixes topics. This browser works through all {BANK.length} prompts before reshuffling, and a prompt
        only appears once per dive. You can compare answers and look up the sources after each round.
      </p>
    </Modal>
  );
}

interface SettingsProps {
  open: boolean;
  onClose: () => void;
  sound: boolean;
  motion: MotionSetting;
  diveActive: boolean;
  personalBest: number;
  completedRuns: number;
  storageAvailable: boolean;
  onSound: (on: boolean) => void;
  onMotion: (motion: MotionSetting) => void;
  onEndDive: () => void;
  onReset: () => void;
}

export function Settings(props: SettingsProps) {
  const { open, onClose, sound, motion, diveActive, personalBest, completedRuns, storageAvailable } = props;
  return (
    <Modal open={open} title="Settings" onClose={onClose}>
      <fieldset className={styles.fieldset}>
        <legend>Sound</legend>
        <label className={styles.choice}>
          <input type="checkbox" checked={sound} onChange={(event) => props.onSound(event.target.checked)} />
          Sound effects
        </label>
      </fieldset>
      <fieldset className={styles.fieldset}>
        <legend>Motion</legend>
        {(
          [
            ['system', 'Match my device'],
            ['reduce', 'Reduced'],
            ['full', 'Full'],
          ] as const
        ).map(([value, label]) => (
          <label key={value} className={styles.choice}>
            <input
              type="radio"
              name="bishop-dive-motion"
              value={value}
              checked={motion === value}
              onChange={() => props.onMotion(value)}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <p>
        {BANK.length} prompts in the bank · {completedRuns} {completedRuns === 1 ? 'dive' : 'dives'} finished · best{' '}
        {personalBest} of 700
      </p>
      {!storageAvailable && <p>Storage is blocked in this browser, so progress resets when you leave.</p>}
      <div className={styles.dialogActions}>
        {diveActive && (
          <button
            type="button"
            className={`${styles.button} ${styles.danger}`}
            onClick={() => {
              if (window.confirm('End this dive? It won’t count toward your stats.')) props.onEndDive();
            }}
          >
            End this dive
          </button>
        )}
        <button
          type="button"
          className={`${styles.button} ${styles.danger}`}
          onClick={() => {
            if (window.confirm('Reset your best score, dive count and prompt history?')) props.onReset();
          }}
        >
          Reset progress
        </button>
      </div>
    </Modal>
  );
}
