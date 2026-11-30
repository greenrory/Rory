'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getPrompt } from '../content';
import { ROUNDS_PER_RUN, currentPromptId, depthForScore, timeLeft, totalScore } from '../game/engine';
import { TIERS } from '../game/tiers';
import { Bishop } from './Bishop';
import { HowToPlay, Settings } from './Dialogs';
import { descentMs, useViewportVars } from './hooks';
import { Hud, TopBar } from './Hud';
import { Landing } from './Landing';
import { Results } from './Results';
import { Reveal } from './Reveal';
import { Dock, PromptCard, type AnswerHint } from './Round';
import { play, unlockAudio, type Cue } from './sound';
import type { BishopPose } from './sprites';
import { useBishopDive } from './useBishopDive';
import { World } from './WorldView';
import { DOCK_DEPTH, cameraDepthFor } from './world';
import styles from './bishop-dive.module.css';

type Screen = 'landing' | 'round' | 'reveal' | 'results';
type DialogName = 'help' | 'settings' | null;

function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 640px)');
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return narrow;
}

export function BishopDive() {
  const game = useBishopDive();
  const { run, save, now, ready, reducedMotion } = game;
  const appRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [answer, setAnswer] = useState('');
  const [dialog, setDialog] = useState<DialogName>(null);
  const [announcement, setAnnouncement] = useState('');
  const narrow = useNarrow();
  useViewportVars(appRef);

  const screen: Screen = !run
    ? 'landing'
    : run.phase === 'complete'
      ? 'results'
      : run.phase === 'reveal'
        ? 'reveal'
        : 'round';
  const score = run ? totalScore(run) : 0;
  const depth = depthForScore(score);
  const prompt = run ? getPrompt(currentPromptId(run)) : undefined;
  const revealed = run && run.phase === 'reveal' ? run.results[run.index] : undefined;
  const roundKey = run ? `${run.id}:${run.index}` : 'none';

  const cue = useCallback(
    (name: Cue, level?: number) => {
      if (save.sound) play(name, level);
    },
    [save.sound],
  );

  // Feedback under the answer field: a spelling to confirm, or why an answer was turned away.
  const [hint, setHint] = useState<AnswerHint | null>(null);

  // Clear the answer field and its feedback at the start of each round.
  const [answerKey, setAnswerKey] = useState(roundKey);
  if (answerKey !== roundKey) {
    setAnswerKey(roundKey);
    setAnswer('');
    setHint(null);
  }

  // Bishop pose: dive while the camera sinks, then react to the answer.
  const [revealPose, setRevealPose] = useState<{ key: string; pose: BishopPose } | null>(null);
  useEffect(() => {
    if (!revealed) return;
    const key = roundKey;
    const reaction: BishopPose = revealed.points === 0 ? 'incorrect' : revealed.points === 100 ? 'celebrate' : 'correct';
    if (revealed.points === 0) {
      cue('miss');
      const frame = requestAnimationFrame(() => setRevealPose({ key, pose: reaction }));
      return () => cancelAnimationFrame(frame);
    }
    const level = TIERS.findIndex((tier) => tier.id === revealed.tierId) + 1;
    cue('reveal', level);
    const sinkStart = window.setTimeout(() => {
      setRevealPose({ key, pose: 'descending' });
      cue('descend');
    }, 0);
    const settle = window.setTimeout(
      () => setRevealPose({ key, pose: reaction }),
      reducedMotion ? 0 : descentMs(revealed.points * 10),
    );
    return () => {
      window.clearTimeout(sinkStart);
      window.clearTimeout(settle);
    };
    // Runs once per revealed round.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundKey, revealed?.resolvedAt]);

  const pose: BishopPose =
    screen === 'reveal' && revealPose?.key === roundKey
      ? revealPose.pose
      : screen === 'results'
        ? score > 0
          ? 'celebrate'
          : 'incorrect'
        : 'idle';

  // Sound and announcements for the clock and the finish.
  const secondsLeft = run && run.phase === 'answering' ? Math.ceil(timeLeft(run, now) / 1000) : null;
  const lastTick = useRef<number | null>(null);
  useEffect(() => {
    if (secondsLeft === null) {
      lastTick.current = null;
      return;
    }
    if (secondsLeft === lastTick.current) return;
    lastTick.current = secondsLeft;
    if (secondsLeft <= 5 && secondsLeft > 0) cue('tick');
    if (secondsLeft === 10 || secondsLeft === 5) {
      const frame = requestAnimationFrame(() => setAnnouncement(`${secondsLeft} seconds left.`));
      return () => cancelAnimationFrame(frame);
    }
  }, [secondsLeft, cue]);

  const phase = run?.phase;
  useEffect(() => {
    if (phase === 'answering') {
      const frame = requestAnimationFrame(() => setAnnouncement('The clock has started. 25 seconds.'));
      return () => cancelAnimationFrame(frame);
    }
    if (phase === 'complete') cue('finish');
    // Close the on-screen keyboard once a round resolves, so the reveal is readable.
    if (phase === 'reveal' || phase === 'complete') inputRef.current?.blur();
  }, [phase, roundKey, cue]);

  // Put the cursor in the answer field when a round starts (desktop and Android).
  useEffect(() => {
    if (screen === 'round' && document.activeElement !== inputRef.current && !dialog) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [screen, roundKey, dialog]);

  // Focusing inside the tap itself lets iOS open the keyboard for the next round.
  const focusAnswer = () => inputRef.current?.focus({ preventScroll: true });

  const start = () => {
    unlockAudio();
    focusAnswer();
    game.start();
    cue('start');
  };

  const submit = () => {
    // Read the field itself so a keystroke that lands just before Enter is never lost.
    const typed = inputRef.current?.value ?? answer;
    const confirming = hint?.kind === 'confirm' && hint.input === typed;
    const feedback = game.submit(typed, confirming);
    if (feedback.kind === 'scored') {
      setHint(null);
      cue('submit');
    } else if (feedback.kind === 'confirm') {
      setHint({ kind: 'confirm', canonical: feedback.canonical, input: typed });
      setAnnouncement(`Did you mean ${feedback.canonical}? Press Enter again to lock it in.`);
      cue('click');
    } else if (feedback.kind === 'rejected') {
      setHint({ kind: 'rejected', text: feedback.message });
      setAnnouncement(feedback.message);
      cue('nope');
      // Select the text so the next guess replaces it.
      inputRef.current?.select();
    }
  };

  const changeAnswer = (value: string) => {
    setAnswer(value);
    if (hint) setHint(null);
  };

  const next = () => {
    unlockAudio();
    if (run && run.index < ROUNDS_PER_RUN - 1) focusAnswer();
    game.next();
    cue('click');
  };

  const toggleSound = () => {
    unlockAudio();
    game.setSound(!save.sound);
  };

  const cameraDepth = screen === 'landing' ? DOCK_DEPTH : cameraDepthFor(depth);
  const anchorY = screen === 'landing' ? (narrow ? 0.5 : 0.57) : narrow ? 0.2 : 0.62;
  const anchorX = screen === 'landing' ? (narrow ? 0.24 : 0.3) : 0.5;

  return (
    <div
      ref={appRef}
      className={styles.app}
      data-motion={reducedMotion ? 'reduce' : 'full'}
      data-screen={screen}
      onPointerDownCapture={unlockAudio}
      onKeyDownCapture={unlockAudio}
    >
      <World cameraDepth={cameraDepth} anchorX={anchorX} anchorY={anchorY} dock={screen === 'landing'} markers={screen !== 'landing'} reducedMotion={reducedMotion}>
        <Bishop pose={pose} reducedMotion={reducedMotion} />
      </World>

      <main className={styles.ui}>
        <TopBar
          sound={save.sound}
          onToggleSound={toggleSound}
          onHelp={() => setDialog('help')}
          onSettings={() => setDialog('settings')}
        />
        {run && screen !== 'results' && <Hud run={run} score={score} depth={depth} reducedMotion={reducedMotion} />}
        {screen === 'landing' && (
          <Landing
            ready={ready}
            personalBest={save.personalBest}
            completedRuns={save.completedRuns}
            storageAvailable={game.storageAvailable}
            onStart={start}
            onHelp={() => setDialog('help')}
          />
        )}
        {screen === 'results' && run && (
          <Results
            run={run}
            personalBest={save.personalBest}
            completedRuns={save.completedRuns}
            onPlayAgain={start}
            onSurface={game.surface}
          />
        )}
        {(screen === 'round' || screen === 'reveal') && run && prompt && (
          <div className={styles.stage}>
            {screen === 'round' && <PromptCard run={run} prompt={prompt} now={now} />}
            {screen === 'reveal' && revealed && (
              <Reveal key={roundKey} result={revealed} prompt={prompt} round={run.index} onNext={next} />
            )}
          </div>
        )}
        <Dock
          run={run}
          now={now}
          hidden={screen !== 'round'}
          value={answer}
          hint={screen === 'round' ? hint : null}
          onChange={changeAnswer}
          onSubmit={submit}
          inputRef={inputRef}
        />
        <p className={styles.visuallyHidden} aria-live="polite">
          {announcement}
        </p>
      </main>

      <HowToPlay open={dialog === 'help'} onClose={() => setDialog(null)} />
      <Settings
        open={dialog === 'settings'}
        onClose={() => setDialog(null)}
        sound={save.sound}
        motion={save.motion}
        diveActive={Boolean(run && run.phase !== 'complete')}
        personalBest={save.personalBest}
        completedRuns={save.completedRuns}
        storageAvailable={game.storageAvailable}
        onSound={game.setSound}
        onMotion={game.setMotion}
        onEndDive={() => {
          game.abandon();
          setDialog(null);
        }}
        onReset={() => {
          game.resetProgress();
          setDialog(null);
        }}
      />
    </div>
  );
}
