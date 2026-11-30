// Core data types for Bishop Dive. Nothing in app/bishop-dive/game imports React or
// touches the DOM (except storage.ts, which only uses an injected Storage).

export const TIER_POINTS = [10, 15, 30, 60, 85, 100] as const;
export type Points = (typeof TIER_POINTS)[number];

export type TierId = 'carpool' | 'courtyard' | 'homeroom' | 'honor-roll' | 'archives' | 'mitre';

export const CATEGORIES = [
  'Clubs',
  'People',
  'Athletics',
  'History',
  'Campus',
  'Faith & Traditions',
  'Academics',
  'Arts',
] as const;
export type Category = (typeof CATEGORIES)[number];

/** A public page that supports a prompt, with the date it was last checked (YYYY-MM-DD). */
export interface Source {
  title: string;
  url: `https://${string}`;
  verified: string;
}

export interface AnswerDef {
  /** The answer as shown on the reveal and results screens. */
  canonical: string;
  /** Other accepted spellings: abbreviations, verified nicknames, surnames, shorter forms. */
  aliases: readonly string[];
  tier: TierId;
  points: Points;
  /** Optional one-line fact shown when this answer is revealed. */
  note?: string;
}

/** A plausible answer that is not valid. Matching one scores zero but explains why. */
export interface MissDef {
  text: string;
  aliases?: readonly string[];
  note: string;
}

/** Inputs that could mean more than one valid answer, such as a shared surname. */
export interface AmbiguityDef {
  terms: readonly string[];
  hint: string;
}

export interface PromptDef {
  id: string;
  category: Category;
  prompt: string;
  /** What counts. Shown with the prompt. */
  restrictions: string;
  /** Short explanation shown at the reveal. */
  explanation: string;
  answers: readonly AnswerDef[];
  misses?: readonly MissDef[];
  ambiguous?: readonly AmbiguityDef[];
  /** Words that may be left off an answer, such as "club" or "team". */
  ignoreWords?: readonly string[];
  sources: readonly Source[];
}

export type MatchVia = 'exact' | 'alias' | 'typo';

export type MatchResult =
  | { kind: 'match'; answer: AnswerDef; via: MatchVia }
  | { kind: 'ambiguous'; hint: string }
  | { kind: 'miss'; note: string; text: string }
  | { kind: 'invalid' }
  | { kind: 'empty' };

export type Outcome = 'match' | 'ambiguous' | 'miss' | 'invalid' | 'empty' | 'timeout';

export interface RoundResult {
  promptId: string;
  /** Exactly what the player submitted ('' for timeouts and blank submissions). */
  input: string;
  outcome: Outcome;
  canonical: string | null;
  via: MatchVia | null;
  points: number;
  tierId: TierId | null;
  /** Answer note, miss note, or ambiguity hint. */
  note: string | null;
  resolvedAt: number;
}

export type RunPhase = 'preview' | 'answering' | 'reveal' | 'complete';

export interface Run {
  version: 1;
  id: string;
  promptIds: readonly string[];
  /** Index of the current round, 0-6. */
  index: number;
  phase: RunPhase;
  /** When the clock starts for the current round (end of the preview). */
  answerStartsAt: number;
  /** When the current round expires. */
  deadline: number;
  results: readonly RoundResult[];
  startedAt: number;
  completedAt: number | null;
  /** True once this run has been added to personal best and completed-run totals. */
  recorded: boolean;
  /** Personal best before this run was recorded, so results can announce a new best. */
  bestBefore?: number;
}

export interface PromptHistory {
  /** Prompt IDs left in the current shuffled cycle, in draw order. */
  deck: readonly string[];
  /** Serve counter value when each prompt was last drawn. */
  lastSeen: Readonly<Record<string, number>>;
  serial: number;
  /** Most recently drawn prompt IDs, oldest first. */
  recent: readonly string[];
}
