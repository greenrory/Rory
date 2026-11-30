'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { BANK_IDS, getPrompt } from '../content';
import { ROUNDS_PER_RUN, advance, createRun, submit as submitAnswer, sync, type SubmitFeedback } from '../game/engine';
import { drawPrompts } from '../game/selection';
import {
  DEFAULT_SAVE,
  browserStore,
  loadSave,
  recordCompletedRun,
  writeSave,
  type KeyValueStore,
  type MotionSetting,
  type SaveData,
} from '../game/storage';
import type { Run } from '../game/types';

const promptExists = (id: string) => getPrompt(id) !== undefined;
const newRunId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Applies the clock to the saved run, and records the run once it is complete. */
function settle(save: SaveData, now: number): SaveData {
  if (!save.activeRun) return save;
  const run = sync(save.activeRun, now);
  const next = run === save.activeRun ? save : { ...save, activeRun: run };
  return recordCompletedRun(next);
}

function subscribeReducedMotion(callback: () => void) {
  const query = window.matchMedia('(prefers-reduced-motion: reduce)');
  query.addEventListener('change', callback);
  return () => query.removeEventListener('change', callback);
}
const systemReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface GameApi {
  ready: boolean;
  save: SaveData;
  run: Run | null;
  now: number;
  storageAvailable: boolean;
  reducedMotion: boolean;
  start: () => void;
  submit: (input: string, confirmTypo?: boolean) => SubmitFeedback;
  next: () => void;
  surface: () => void;
  abandon: () => void;
  setSound: (on: boolean) => void;
  setMotion: (motion: MotionSetting) => void;
  resetProgress: () => void;
}

export function useBishopDive(): GameApi {
  const storeRef = useRef<KeyValueStore | null>(null);
  const [ready, setReady] = useState(false);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [save, setSave] = useState<SaveData>(DEFAULT_SAVE);
  const [now, setNow] = useState(0);
  // Updated by commit(), the initial load and the storage listener, never during render.
  const saveRef = useRef(save);

  const systemReduced = useSyncExternalStore(subscribeReducedMotion, systemReducedMotion, () => false);
  const reducedMotion = save.motion === 'reduce' || (save.motion === 'system' && systemReduced);

  /** Every state change goes through here so it is persisted immediately. */
  const commit = useCallback((update: (current: SaveData) => SaveData) => {
    const next = update(saveRef.current);
    if (next === saveRef.current) return;
    saveRef.current = next;
    setSave(next);
    writeSave(storeRef.current, next);
  }, []);

  // Load once on mount. Restoring a timed round keeps its original deadline; a deadline
  // that passed while the page was closed resolves as expired.
  useEffect(() => {
    const store = browserStore();
    storeRef.current = store;
    const loaded = settle(loadSave(store, promptExists), Date.now());
    saveRef.current = loaded;
    writeSave(store, loaded);
    // Loading from localStorage must happen after hydration, so these updates belong here.
    /* eslint-disable react-hooks/set-state-in-effect */
    setStorageAvailable(store !== null);
    setSave(loaded);
    setNow(Date.now());
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const tick = useCallback(() => {
    const time = Date.now();
    setNow(time);
    commit((current) => settle(current, time));
  }, [commit]);

  // While a round is in preview or on the clock, tick often. Deadlines are absolute
  // timestamps, so a throttled background tab still resolves correctly on its next tick.
  const phase = save.activeRun?.phase;
  useEffect(() => {
    if (!ready || (phase !== 'preview' && phase !== 'answering')) return;
    const timer = window.setInterval(tick, 200);
    return () => window.clearInterval(timer);
  }, [ready, phase, tick]);

  useEffect(() => {
    if (!ready) return;
    const wake = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('pageshow', wake);
    return () => {
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
      window.removeEventListener('pageshow', wake);
    };
  }, [ready, tick]);

  // Keep other tabs' changes from being silently overwritten: adopt the newest save.
  useEffect(() => {
    if (!ready) return;
    const onStorage = (event: StorageEvent) => {
      if (event.key !== 'bishop-dive:v1' || !event.newValue) return;
      const incoming = settle(loadSave(storeRef.current, promptExists), Date.now());
      saveRef.current = incoming;
      setSave(incoming);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [ready]);

  const start = useCallback(() => {
    const time = Date.now();
    commit((current) => {
      const { ids, history } = drawPrompts(BANK_IDS, current.history, ROUNDS_PER_RUN);
      return { ...current, history, activeRun: createRun(ids, time, newRunId()) };
    });
    setNow(time);
  }, [commit]);

  const submit = useCallback(
    (input: string, confirmTypo = false) => {
      const time = Date.now();
      let feedback: SubmitFeedback = { kind: 'ignored' };
      commit((current) => {
        if (!current.activeRun) return current;
        const outcome = submitAnswer(current.activeRun, input, time, getPrompt, { confirmTypo });
        feedback = outcome.feedback;
        return outcome.run === current.activeRun ? current : { ...current, activeRun: outcome.run };
      });
      setNow(time);
      return feedback;
    },
    [commit],
  );

  const next = useCallback(() => {
    const time = Date.now();
    commit((current) => {
      if (!current.activeRun) return current;
      const run = advance(current.activeRun, time);
      return run === current.activeRun ? current : recordCompletedRun({ ...current, activeRun: run });
    });
    setNow(time);
  }, [commit]);

  const surface = useCallback(() => {
    commit((current) => (current.activeRun?.phase === 'complete' ? { ...current, activeRun: null } : current));
  }, [commit]);

  const abandon = useCallback(() => {
    commit((current) => (current.activeRun ? { ...current, activeRun: null } : current));
  }, [commit]);

  const setSound = useCallback((on: boolean) => commit((current) => ({ ...current, sound: on })), [commit]);
  const setMotion = useCallback((motion: MotionSetting) => commit((current) => ({ ...current, motion })), [commit]);
  const resetProgress = useCallback(
    () => commit((current) => ({ ...DEFAULT_SAVE, sound: current.sound, motion: current.motion })),
    [commit],
  );

  return {
    ready,
    save,
    run: save.activeRun,
    now,
    storageAvailable,
    reducedMotion,
    start,
    submit,
    next,
    surface,
    abandon,
    setSound,
    setMotion,
    resetProgress,
  };
}
