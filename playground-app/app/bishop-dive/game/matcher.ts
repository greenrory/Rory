import { editDistance, normalize, stripWords, typoAllowance } from './normalize.ts';
import type { AnswerDef, MatchResult, MatchVia, PromptDef } from './types.ts';

interface KeyTarget {
  answerIndex: number;
  via: Exclude<MatchVia, 'typo'>;
}

export interface PromptIndex {
  ignore: ReadonlySet<string>;
  /** Normalized key -> every answer it points to (more than one means a conflict). */
  keys: ReadonlyMap<string, readonly KeyTarget[]>;
  ambiguous: ReadonlyMap<string, string>;
  misses: ReadonlyMap<string, { note: string; text: string }>;
}

const cache = new WeakMap<PromptDef, PromptIndex>();

function addKey(map: Map<string, KeyTarget[]>, key: string, target: KeyTarget) {
  if (!key) return;
  const list = map.get(key) ?? [];
  if (!list.some((item) => item.answerIndex === target.answerIndex)) list.push(target);
  else if (target.via === 'exact') {
    // Prefer reporting an exact hit when a canonical and alias normalize identically.
    const existing = list.find((item) => item.answerIndex === target.answerIndex);
    if (existing) existing.via = 'exact';
  }
  map.set(key, list);
}

/** Builds (and caches) the lookup tables for one prompt. */
export function indexPrompt(prompt: PromptDef): PromptIndex {
  const cached = cache.get(prompt);
  if (cached) return cached;

  const ignore = new Set((prompt.ignoreWords ?? []).map((word) => normalize(word)).filter(Boolean));
  const keys = new Map<string, KeyTarget[]>();
  prompt.answers.forEach((answer, answerIndex) => {
    const forms: [string, KeyTarget['via']][] = [
      [answer.canonical, 'exact'],
      ...answer.aliases.map((alias): [string, KeyTarget['via']] => [alias, 'alias']),
    ];
    for (const [form, via] of forms) {
      const key = normalize(form);
      addKey(keys, key, { answerIndex, via });
      addKey(keys, stripWords(key, ignore), { answerIndex, via });
    }
  });

  const ambiguous = new Map<string, string>();
  for (const group of prompt.ambiguous ?? []) {
    for (const term of group.terms) {
      const key = normalize(term);
      if (key) ambiguous.set(key, group.hint);
    }
  }

  const misses = new Map<string, { note: string; text: string }>();
  for (const miss of prompt.misses ?? []) {
    for (const form of [miss.text, ...(miss.aliases ?? [])]) {
      const key = normalize(form);
      if (key) misses.set(key, { note: miss.note, text: miss.text });
    }
  }

  const index: PromptIndex = { ignore, keys, ambiguous, misses };
  cache.set(prompt, index);
  return index;
}

function lookup(index: PromptIndex, key: string, answers: readonly AnswerDef[]): MatchResult | null {
  const targets = index.keys.get(key);
  if (!targets || targets.length === 0) return null;
  // A key that points to two answers is a bank error; validation rejects it, but never guess.
  if (targets.length > 1) return { kind: 'ambiguous', hint: 'That could mean more than one answer.' };
  return { kind: 'match', answer: answers[targets[0].answerIndex], via: targets[0].via };
}

/** Matches a player's answer against a prompt's authored answers. */
export function matchAnswer(prompt: PromptDef, raw: string): MatchResult {
  const key = normalize(raw);
  if (!key) return { kind: 'empty' };
  const index = indexPrompt(prompt);
  const stripped = stripWords(key, index.ignore);

  for (const candidate of [key, stripped]) {
    if (!candidate) continue;
    const found = lookup(index, candidate, prompt.answers);
    if (found) return found;
  }
  for (const candidate of [key, stripped]) {
    const hint = candidate ? index.ambiguous.get(candidate) : undefined;
    if (hint) return { kind: 'ambiguous', hint };
  }
  for (const candidate of [key, stripped]) {
    const miss = candidate ? index.misses.get(candidate) : undefined;
    if (miss) return { kind: 'miss', note: miss.note, text: miss.text };
  }

  const typo = matchTypo(index, key, stripped, prompt.answers);
  return typo.kind === 'invalid' ? matchPrefix(index, key, stripped, prompt.answers) : typo;
}

/**
 * Suggests the one answer that starts with what the player typed ("mu alpha" -> Mu Alpha
 * Theta). Needs at least four letters and exactly one answer in reach. Reported as 'typo'
 * so the player has to confirm it.
 */
function matchPrefix(index: PromptIndex, key: string, stripped: string, answers: readonly AnswerDef[]): MatchResult {
  for (const input of new Set([key, stripped])) {
    if (!input || /[0-9]/.test(input) || input.replace(/ /g, '').length < 4) continue;
    const hits = new Set<number>();
    for (const [candidate, targets] of index.keys) {
      if (candidate.length > input.length && candidate.startsWith(input)) {
        targets.forEach((target) => hits.add(target.answerIndex));
      }
    }
    if (hits.size === 1) {
      const [answerIndex] = hits;
      return { kind: 'match', answer: answers[answerIndex], via: 'typo' };
    }
  }
  return { kind: 'invalid' };
}

/**
 * Conservative typo tolerance: only for keys of six or more letters without digits, and
 * only when exactly one answer is within reach and no ambiguous term is just as close.
 */
function matchTypo(
  index: PromptIndex,
  key: string,
  stripped: string,
  answers: readonly AnswerDef[],
): MatchResult {
  const inputs = [...new Set([key, stripped].filter(Boolean))];
  if (inputs.every((input) => typoAllowance(input) === 0)) return { kind: 'invalid' };

  let best = Infinity;
  const hits = new Set<number>();
  let ambiguousHint: string | null = null;
  let ambiguousBest = Infinity;

  for (const input of inputs) {
    const inputAllowance = typoAllowance(input);
    if (inputAllowance === 0) continue;
    for (const [candidate, targets] of index.keys) {
      const allowance = Math.min(inputAllowance, typoAllowance(candidate));
      if (allowance === 0) continue;
      const distance = editDistance(input, candidate, allowance);
      if (distance > allowance) continue;
      if (distance < best) {
        best = distance;
        hits.clear();
      }
      if (distance === best) targets.forEach((target) => hits.add(target.answerIndex));
    }
    for (const [term, hint] of index.ambiguous) {
      const allowance = Math.min(inputAllowance, typoAllowance(term));
      if (allowance === 0) continue;
      const distance = editDistance(input, term, allowance);
      if (distance <= allowance && distance < ambiguousBest) {
        ambiguousBest = distance;
        ambiguousHint = hint;
      }
    }
  }

  if (ambiguousHint && ambiguousBest <= best) return { kind: 'ambiguous', hint: ambiguousHint };
  if (hits.size === 1) {
    const [answerIndex] = hits;
    return { kind: 'match', answer: answers[answerIndex], via: 'typo' };
  }
  return { kind: 'invalid' };
}
