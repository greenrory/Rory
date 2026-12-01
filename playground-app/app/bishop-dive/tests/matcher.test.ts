import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getPrompt } from '../content/index.ts';
import { matchAnswer } from '../game/matcher.ts';
import { editDistance, normalize } from '../game/normalize.ts';
import type { MatchResult, PromptDef } from '../game/types.ts';

function prompt(id: string): PromptDef {
  const found = getPrompt(id);
  assert.ok(found, `missing prompt ${id}`);
  return found;
}

function expectMatch(result: MatchResult, canonical: string, via?: 'exact' | 'alias' | 'typo') {
  assert.equal(result.kind, 'match', `expected a match for ${canonical}, got ${JSON.stringify(result)}`);
  if (result.kind !== 'match') return;
  assert.equal(result.answer.canonical, canonical);
  if (via) assert.equal(result.via, via);
}

describe('normalize', () => {
  it('handles case, whitespace, punctuation, accents and titles', () => {
    assert.equal(normalize('  KEY   club!! '), 'key club');
    assert.equal(normalize('Mrs. Rieger'), 'rieger');
    assert.equal(normalize('Rev. Msgr. John L. Manning'), 'john l manning');
    assert.equal(normalize('O’Brien'), 'obrien');
    assert.equal(normalize("O'Brien"), 'obrien');
    assert.equal(normalize('Dymphná'), 'dymphna');
    assert.equal(normalize('U.S. History'), 'us history');
    assert.equal(normalize('St. Blaise'), 'saint blaise');
    assert.equal(normalize('Johnson & Wales'), 'johnson and wales');
    assert.equal(normalize('The Citadel'), 'citadel');
    assert.equal(normalize('   '), '');
  });

  it('keeps a lone title so it is not erased entirely', () => {
    assert.equal(normalize('Coach'), 'coach');
  });

  it('measures edit distance', () => {
    assert.equal(editDistance('wofford', 'woford'), 1);
    assert.equal(editDistance('kitten', 'sitting'), 3);
    assert.equal(editDistance('abc', 'abcdef', 1), 2);
  });
});

describe('matchAnswer', () => {
  it('accepts canonical answers in any case or spacing', () => {
    expectMatch(matchAnswer(prompt('clubs-any'), 'key club'), 'Key Club', 'exact');
    expectMatch(matchAnswer(prompt('clubs-any'), '  KEY   CLUB '), 'Key Club', 'exact');
  });

  it('accepts aliases and abbreviations and reports the canonical answer', () => {
    expectMatch(matchAnswer(prompt('clubs-any'), 'NHS'), 'National Honor Society', 'alias');
    expectMatch(matchAnswer(prompt('academics-ap'), 'APUSH'), 'U.S. History', 'alias');
    expectMatch(matchAnswer(prompt('academics-ap'), 'AP Calc BC'), 'Calculus BC', 'alias');
    expectMatch(matchAnswer(prompt('college-commits'), 'CofC'), 'College of Charleston', 'alias');
    expectMatch(matchAnswer(prompt('school-leaders'), 'Doc O’Brien'), 'Joseph L. O’Brien', 'alias');
  });

  it('lets prompt ignore words be left off', () => {
    expectMatch(matchAnswer(prompt('clubs-any'), 'Chess'), 'Chess Club');
    expectMatch(matchAnswer(prompt('sports-any'), 'Girls Lacrosse'), 'Lacrosse');
    expectMatch(matchAnswer(prompt('history-streets'), 'Calhoun St.'), 'Calhoun Street');
  });

  it('handles titles and surnames for people', () => {
    expectMatch(matchAnswer(prompt('clubs-moderators'), 'Mrs. Rieger'), 'Mrs. Rieger');
    expectMatch(matchAnswer(prompt('clubs-moderators'), 'Morgan Rieger'), 'Mrs. Rieger');
    expectMatch(matchAnswer(prompt('staff-directory'), 'Coach Hall'), 'Logan Hall');
    expectMatch(matchAnswer(prompt('staff-directory'), 'Fr. Ghattas'), 'Fr. Rafael Ghattas');
    expectMatch(matchAnswer(prompt('staff-directory'), 'moses the therapy dog'), 'Moses');
  });

  it('requires a first name for shared surnames', () => {
    const result = matchAnswer(prompt('staff-directory'), 'Mrs. Murphy');
    assert.equal(result.kind, 'ambiguous');
    expectMatch(matchAnswer(prompt('staff-directory'), 'Lauren Murphy'), 'Lauren Murphy');
    assert.equal(matchAnswer(prompt('school-leaders'), 'Bolchoz').kind, 'ambiguous');
  });

  it('requires boys or girls where both teams exist', () => {
    assert.equal(matchAnswer(prompt('titles-any'), 'Soccer').kind, 'ambiguous');
    assert.equal(matchAnswer(prompt('titles-any'), 'volleyball').kind, 'ambiguous');
    expectMatch(matchAnswer(prompt('titles-any'), 'girls volleyball'), 'Girls Volleyball');
    expectMatch(matchAnswer(prompt('titles-any'), 'Football'), 'Football');
  });

  it('requires enough detail for short or shared abbreviations', () => {
    assert.equal(matchAnswer(prompt('academics-ap'), 'Calc').kind, 'ambiguous');
    assert.equal(matchAnswer(prompt('academics-ap'), 'English').kind, 'ambiguous');
    assert.equal(matchAnswer(prompt('college-commits'), 'Charleston').kind, 'ambiguous');
  });

  it('forgives a small typo in longer answers', () => {
    expectMatch(matchAnswer(prompt('college-commits'), 'Woffford'), 'Wofford College', 'typo');
    expectMatch(matchAnswer(prompt('faith-relics'), 'St. Dymphnaa'), 'St. Dymphna', 'typo');
    expectMatch(matchAnswer(prompt('clubs-any'), 'Mu Alpa Theta'), 'Mu Alpha Theta', 'typo');
    expectMatch(matchAnswer(prompt('faith-mercy'), 'Admonish the Siner'), 'Admonish the Sinner', 'typo');
  });

  it('never forgives typos in short answers or anything with digits', () => {
    assert.equal(matchAnswer(prompt('staff-directory'), 'Mosz').kind, 'invalid');
    assert.equal(matchAnswer(prompt('academics-ap'), 'Physics 2').kind, 'miss');
    assert.equal(matchAnswer(prompt('academics-requirements'), '4.6 GPA').kind, 'invalid');
  });

  it('suggests the one answer that starts with what was typed', () => {
    expectMatch(matchAnswer(prompt('clubs-any'), 'Mu Alpha'), 'Mu Alpha Theta', 'typo');
    expectMatch(matchAnswer(prompt('staff-directory'), 'Mose'), 'Moses', 'typo');
    // Too short, or more than one answer starts that way: no suggestion.
    assert.equal(matchAnswer(prompt('clubs-any'), 'Mu').kind, 'invalid');
    assert.equal(matchAnswer(prompt('staff-directory'), 'Chris').kind, 'invalid');
  });

  it('refuses a typo that is close to two different answers', () => {
    // "calculus ac" is one edit from AB and two from BC; both are within reach, so no guess.
    assert.equal(matchAnswer(prompt('academics-ap'), 'Calculus AC').kind, 'invalid');
  });

  it('rejects invalid answers and explains known misses', () => {
    assert.equal(matchAnswer(prompt('clubs-any'), 'Quidditch Club').kind, 'invalid');
    const duke = matchAnswer(prompt('college-commits'), 'Duke');
    assert.equal(duke.kind, 'miss');
    const wrestling = matchAnswer(prompt('titles-any'), 'wrestling');
    assert.equal(wrestling.kind, 'miss');
    if (wrestling.kind === 'miss') assert.match(wrestling.note, /runner-up/);
  });

  it('treats blank input as empty', () => {
    assert.equal(matchAnswer(prompt('clubs-any'), '   ').kind, 'empty');
    assert.equal(matchAnswer(prompt('clubs-any'), '!!!').kind, 'empty');
  });

  it('scores consistently: the same input always earns the same points', () => {
    const first = matchAnswer(prompt('faith-relics'), 'Gertrude');
    const second = matchAnswer(prompt('faith-relics'), 'gertrude the great');
    assert.equal(first.kind, 'match');
    assert.equal(second.kind, 'match');
    if (first.kind === 'match' && second.kind === 'match') {
      assert.equal(first.answer.points, 100);
      assert.equal(second.answer.points, 100);
    }
  });
});
