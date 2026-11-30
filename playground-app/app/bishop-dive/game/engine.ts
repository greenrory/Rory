import { matchAnswer } from './matcher.ts';
import type { MatchResult, PromptDef, RoundResult, Run } from './types.ts';

export const ROUNDS_PER_RUN = 7;
export const PREVIEW_MS = 3000;
export const ANSWER_MS = 25_000;
export const METRES_PER_POINT = 10;
export const MAX_POINTS_PER_ROUND = 100;
export const MAX_SCORE = ROUNDS_PER_RUN * MAX_POINTS_PER_ROUND;
export const MAX_DEPTH = MAX_SCORE * METRES_PER_POINT;

export type PromptLookup = (id: string) => PromptDef | undefined;

export function createRun(promptIds: readonly string[], now: number, id: string): Run {
  if (promptIds.length !== ROUNDS_PER_RUN || new Set(promptIds).size !== ROUNDS_PER_RUN) {
    throw new Error(`A run needs ${ROUNDS_PER_RUN} distinct prompts.`);
  }
  return {
    version: 1,
    id,
    promptIds: [...promptIds],
    index: 0,
    phase: 'preview',
    answerStartsAt: now + PREVIEW_MS,
    deadline: now + PREVIEW_MS + ANSWER_MS,
    results: [],
    startedAt: now,
    completedAt: null,
    recorded: false,
  };
}

export function currentPromptId(run: Run): string {
  return run.promptIds[run.index];
}

function resolve(run: Run, result: RoundResult): Run {
  return { ...run, phase: 'reveal', results: [...run.results, result] };
}

function timeoutResult(run: Run): RoundResult {
  return {
    promptId: currentPromptId(run),
    input: '',
    outcome: 'timeout',
    canonical: null,
    via: null,
    points: 0,
    tierId: null,
    note: null,
    resolvedAt: run.deadline,
  };
}

/**
 * Applies everything the clock implies: a finished preview starts the round, and a passed
 * deadline resolves the round as expired exactly once. Safe to call as often as you like.
 */
export function sync(run: Run, now: number): Run {
  let next = run;
  if (next.phase === 'preview' && now >= next.answerStartsAt) next = { ...next, phase: 'answering' };
  if (next.phase === 'answering' && now >= next.deadline) next = resolve(next, timeoutResult(next));
  return next;
}

export function resultFromMatch(promptId: string, input: string, match: MatchResult, now: number): RoundResult {
  const base = { promptId, input, resolvedAt: now, via: null, canonical: null, tierId: null, points: 0 };
  switch (match.kind) {
    case 'match':
      return {
        ...base,
        outcome: 'match',
        canonical: match.answer.canonical,
        via: match.via,
        points: match.answer.points,
        tierId: match.answer.tier,
        note: match.answer.note ?? null,
      };
    case 'ambiguous':
      return { ...base, outcome: 'ambiguous', note: match.hint };
    case 'miss':
      return { ...base, outcome: 'miss', note: match.note };
    case 'empty':
      return { ...base, outcome: 'empty', note: null };
    default:
      return { ...base, outcome: 'invalid', note: null };
  }
}

/** What happened to a submission, so the interface can respond. */
export type SubmitFeedback =
  /** The answer is valid and the round is scored. */
  | { kind: 'scored' }
  /** A close spelling of a valid answer. Submitting the same text again with `confirmTypo` scores it. */
  | { kind: 'confirm'; canonical: string }
  /** Not a valid answer. The round keeps going so the player can try again before time runs out. */
  | { kind: 'rejected'; reason: 'invalid' | 'ambiguous' | 'miss' | 'empty'; message: string }
  /** Wrong phase, a duplicate, or after the deadline. */
  | { kind: 'ignored' };

export interface SubmitOutcome {
  run: Run;
  /** True only when the submission scored the round. */
  accepted: boolean;
  feedback: SubmitFeedback;
}

function rejection(match: MatchResult, input: string): SubmitFeedback {
  const typed = input.trim();
  switch (match.kind) {
    case 'ambiguous':
      return { kind: 'rejected', reason: 'ambiguous', message: match.hint };
    case 'miss':
      return { kind: 'rejected', reason: 'miss', message: match.note };
    case 'empty':
      return { kind: 'rejected', reason: 'empty', message: 'Type an answer first.' };
    default:
      return { kind: 'rejected', reason: 'invalid', message: `“${typed}” isn’t on the list. Try another answer.` };
  }
}

/**
 * Handles one submission. A valid answer scores the round; anything else is turned away
 * with feedback while the clock keeps running. A close spelling needs a second submission
 * of the same text with `confirmTypo`, so autocorrect never picks an answer for the player.
 */
export function submit(
  run: Run,
  input: string,
  now: number,
  lookup: PromptLookup,
  options: { confirmTypo?: boolean } = {},
): SubmitOutcome {
  const synced = sync(run, now);
  if (synced.phase !== 'answering') return { run: synced, accepted: false, feedback: { kind: 'ignored' } };
  const promptId = currentPromptId(synced);
  const prompt = lookup(promptId);
  const match: MatchResult = prompt ? matchAnswer(prompt, input) : { kind: 'invalid' };
  if (match.kind !== 'match') return { run: synced, accepted: false, feedback: rejection(match, input) };
  if (match.via === 'typo' && !options.confirmTypo) {
    return { run: synced, accepted: false, feedback: { kind: 'confirm', canonical: match.answer.canonical } };
  }
  return {
    run: resolve(synced, resultFromMatch(promptId, input, match, now)),
    accepted: true,
    feedback: { kind: 'scored' },
  };
}

/** Moves from a reveal to the next round's preview, or to the results after round seven. */
export function advance(run: Run, now: number): Run {
  if (run.phase !== 'reveal') return run;
  if (run.index >= ROUNDS_PER_RUN - 1) return { ...run, phase: 'complete', completedAt: now };
  return {
    ...run,
    index: run.index + 1,
    phase: 'preview',
    answerStartsAt: now + PREVIEW_MS,
    deadline: now + PREVIEW_MS + ANSWER_MS,
  };
}

export function totalScore(run: Pick<Run, 'results'>): number {
  return run.results.reduce((sum, result) => sum + result.points, 0);
}

export function depthForScore(score: number): number {
  return score * METRES_PER_POINT;
}

/** Milliseconds left on the clock (0 outside the answering phase). */
export function timeLeft(run: Run, now: number): number {
  if (run.phase === 'preview') return ANSWER_MS;
  if (run.phase !== 'answering') return 0;
  return Math.max(0, run.deadline - now);
}
