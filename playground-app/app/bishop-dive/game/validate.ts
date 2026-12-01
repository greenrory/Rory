import { indexPrompt } from './matcher.ts';
import { normalize, stripWords } from './normalize.ts';
import { TIERS } from './tiers.ts';
import { CATEGORIES, TIER_POINTS, type PromptDef } from './types.ts';

export interface BankReport {
  errors: string[];
  warnings: string[];
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const PROMPT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MIN_ANSWERS_PER_TIER = 2;

function isRealDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/**
 * Checks the question bank for duplicate IDs, conflicting aliases, invalid points,
 * missing sources and anything else that would make scoring inconsistent.
 */
export function validateBank(bank: readonly PromptDef[], minimumPrompts = 7): BankReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const seenIds = new Set<string>();
  const seenWording = new Map<string, string>();

  if (bank.length < minimumPrompts) {
    errors.push(`The bank has ${bank.length} prompts; a run needs at least ${minimumPrompts}.`);
  }

  for (const prompt of bank) {
    const where = `[${prompt.id || '(no id)'}]`;

    if (!PROMPT_ID.test(prompt.id)) errors.push(`${where} ID must be lowercase words joined by hyphens.`);
    if (seenIds.has(prompt.id)) errors.push(`${where} Duplicate prompt ID.`);
    seenIds.add(prompt.id);

    if (!(CATEGORIES as readonly string[]).includes(prompt.category)) {
      errors.push(`${where} Unknown category "${prompt.category}".`);
    }
    for (const field of ['prompt', 'restrictions', 'explanation'] as const) {
      if (!prompt[field]?.trim()) errors.push(`${where} Missing ${field}.`);
    }
    const wording = normalize(prompt.prompt);
    const twin = seenWording.get(wording);
    if (twin) warnings.push(`${where} Same wording as [${twin}].`);
    seenWording.set(wording, prompt.id);

    // Sources
    if (!prompt.sources?.length) errors.push(`${where} Missing sources.`);
    for (const source of prompt.sources ?? []) {
      if (!source.title?.trim()) errors.push(`${where} A source is missing its title.`);
      if (!/^https:\/\/[^\s]+$/.test(source.url)) errors.push(`${where} Source URL must be https: ${source.url}`);
      if (!isRealDate(source.verified)) {
        errors.push(`${where} Source verification date must be YYYY-MM-DD: ${source.verified}`);
      }
    }

    // Answers and points
    if (!prompt.answers?.length) {
      errors.push(`${where} Has no answers.`);
      continue;
    }
    const canonicals = new Set<string>();
    const answersPerTier = new Map<number, number>();
    for (const answer of prompt.answers) {
      const tier = TIERS.find((item) => item.id === answer.tier);
      if (!(TIER_POINTS as readonly number[]).includes(answer.points)) {
        errors.push(`${where} "${answer.canonical}" has invalid points ${answer.points}.`);
      } else if (!tier || tier.points !== answer.points) {
        errors.push(`${where} "${answer.canonical}" tier ${answer.tier} does not match ${answer.points} points.`);
      }
      const canonical = normalize(answer.canonical);
      if (!canonical) errors.push(`${where} An answer has an empty canonical form.`);
      if (canonicals.has(canonical)) errors.push(`${where} Duplicate answer "${answer.canonical}".`);
      if (canonical && !canonicals.has(canonical)) {
        answersPerTier.set(answer.points, (answersPerTier.get(answer.points) ?? 0) + 1);
      }
      canonicals.add(canonical);
      for (const alias of answer.aliases) {
        if (!normalize(alias)) errors.push(`${where} "${answer.canonical}" has an empty alias.`);
      }
    }
    const sparseTiers = TIERS.filter(({ points }) => (answersPerTier.get(points) ?? 0) < MIN_ANSWERS_PER_TIER);
    if (sparseTiers.length) {
      const scores = sparseTiers.map(({ points }) => points).join(', ');
      errors.push(`${where} Needs two distinct answers at each scoring tier. Add answers at ${scores} points.`);
    }

    // Conflicting keys: one spelling that would point at two different answers.
    const index = indexPrompt(prompt);
    for (const [key, targets] of index.keys) {
      if (targets.length > 1) {
        const names = targets.map((target) => prompt.answers[target.answerIndex].canonical).join('", "');
        errors.push(`${where} "${key}" matches more than one answer ("${names}").`);
      }
    }
    for (const term of index.ambiguous.keys()) {
      if (index.keys.has(term)) errors.push(`${where} Ambiguous term "${term}" is also an accepted answer.`);
    }
    for (const term of index.misses.keys()) {
      if (index.keys.has(term)) errors.push(`${where} Miss "${term}" is also an accepted answer.`);
      if (index.ambiguous.has(term)) errors.push(`${where} Miss "${term}" is also an ambiguous term.`);
    }
    for (const word of index.ignore) {
      if (word.includes(' ')) errors.push(`${where} Ignore words must be single words: "${word}".`);
    }
    // An answer whose every form is made of ignore words could never be typed on its own.
    prompt.answers.forEach((answer) => {
      if (!stripWords(normalize(answer.canonical), index.ignore)) {
        warnings.push(`${where} "${answer.canonical}" is made only of ignore words.`);
      }
    });
  }

  return { errors, warnings };
}
