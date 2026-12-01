import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BANK } from '../content/index.ts';
import { DRAFTS } from '../content/drafts.ts';
import { a } from '../content/helpers.ts';
import { matchAnswer } from '../game/matcher.ts';
import { validateBank } from '../game/validate.ts';
import { TIER_POINTS, type PromptDef } from '../game/types.ts';

const sample: PromptDef = {
  id: 'sample',
  category: 'Clubs',
  prompt: 'Name a thing.',
  restrictions: 'Anything.',
  explanation: 'Because.',
  answers: [
    a(10, 'Key Club'), a(10, 'Drama Club'),
    a(15, 'Book Club'), a(15, 'Spanish Club'),
    a(30, 'Chess Club'), a(30, 'Photography Club'),
    a(60, 'Sailing Club'), a(60, 'Pickleball Club'),
    a(85, 'Archery Club'), a(85, 'Investment Club'),
    a(100, 'Moses Club'), a(100, 'Anthology Club'),
  ],
  sources: [{ title: 'BEHS', url: 'https://www.behs.com/', verified: '2026-11-30' }],
};

describe('question bank', () => {
  it('passes validation with no errors', () => {
    const report = validateBank(BANK);
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.warnings, []);
  });

  it('has at least 40 distinct prompts', () => {
    assert.ok(BANK.length >= 40, `only ${BANK.length} prompts`);
    assert.equal(new Set(BANK.map((prompt) => prompt.id)).size, BANK.length);
  });

  it('keeps drafts out of the playable bank', () => {
    const ids = new Set(BANK.map((prompt) => prompt.id));
    for (const draft of DRAFTS) assert.ok(!ids.has(draft.id), `${draft.id} is still a draft`);
  });

  it('records a source and verification date for every prompt', () => {
    for (const prompt of BANK) {
      assert.ok(prompt.sources.length > 0, prompt.id);
      for (const source of prompt.sources) assert.match(source.verified, /^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('accepts every authored answer and alias at its assigned depth', () => {
    for (const prompt of BANK) {
      for (const answer of prompt.answers) {
        for (const text of [answer.canonical, ...answer.aliases]) {
          const match = matchAnswer(prompt, text);
          assert.equal(match.kind, 'match', `${prompt.id}: ${text}`);
          if (match.kind === 'match') assert.equal(match.answer, answer, `${prompt.id}: ${text}`);
        }
      }
    }
  });
});

describe('validateBank', () => {
  const bank = (...prompts: PromptDef[]) => validateBank(prompts, 1).errors;

  it('accepts a minimal valid prompt', () => {
    assert.deepEqual(bank(sample), []);
  });

  it('catches duplicate IDs', () => {
    assert.ok(bank(sample, sample).some((error) => error.includes('Duplicate prompt ID')));
  });

  it('catches aliases that point at two answers', () => {
    const errors = bank({ ...sample, answers: [a(10, 'Key Club', ['KC']), a(100, 'Moses Club', ['K.C.'])] });
    assert.ok(errors.some((error) => error.includes('matches more than one answer')));
  });

  it('catches invalid points and tiers that disagree with points', () => {
    const bad = { ...a(10, 'Key Club'), points: 20 as unknown as 10 };
    assert.ok(bank({ ...sample, answers: [bad, a(100, 'Moses Club')] }).some((error) => error.includes('invalid points')));
    const mismatched = { ...a(10, 'Key Club'), tier: 'mitre' as const };
    assert.ok(bank({ ...sample, answers: [mismatched, a(100, 'Moses Club')] }).some((error) => error.includes('does not match')));
  });

  it('catches missing sources and bad dates', () => {
    assert.ok(bank({ ...sample, sources: [] }).some((error) => error.includes('Missing sources')));
    const badDate = { ...sample, sources: [{ ...sample.sources[0], verified: '2026-13-40' }] };
    assert.ok(bank(badDate).some((error) => error.includes('verification date')));
  });

  it('requires answers at each of the six scoring tiers', () => {
    for (const tier of TIER_POINTS) {
      const answers = sample.answers.filter((answer) => answer.points !== tier);
      assert.ok(bank({ ...sample, answers }).some((error) => error.includes(`at ${tier} points`)));
    }
  });

  it('rejects tiers with only one answer even if it has several aliases', () => {
    const answers = [
      ...sample.answers.filter((answer) => answer.points !== 100),
      a(100, 'Moses Club', ['Moses', 'The Moses Club', 'Moses Therapy Dog Club']),
    ];
    assert.ok(bank({ ...sample, answers }).some((error) => error.includes('at 100 points')));
  });

  it('counts a canonical answer only once toward a tier', () => {
    const answers = [...sample.answers.slice(0, -1), a(100, 'moses club')];
    const errors = bank({ ...sample, answers });
    assert.ok(errors.some((error) => error.includes('Duplicate answer')));
    assert.ok(errors.some((error) => error.includes('at 100 points')));
  });

  it('catches ambiguous terms and misses that are also accepted answers', () => {
    const errors = bank({
      ...sample,
      ambiguous: [{ terms: ['Key Club'], hint: 'x' }],
      misses: [{ text: 'Moses Club', note: 'x' }],
    });
    assert.ok(errors.some((error) => error.includes('Ambiguous term')));
    assert.ok(errors.some((error) => error.includes('Miss')));
  });

  it('requires at least seven prompts by default', () => {
    assert.ok(validateBank([sample]).errors.some((error) => error.includes('at least 7')));
  });
});
