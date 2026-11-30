// Text normalization shared by answer matching and bank validation.

/** Leading words that are titles rather than part of a name ("Mrs. Rieger" -> "rieger"). */
const HONORIFICS = new Set([
  'mr',
  'mrs',
  'ms',
  'miss',
  'mx',
  'dr',
  'doctor',
  'coach',
  'deacon',
  'father',
  'fr',
  'rev',
  'reverend',
  'msgr',
  'monsignor',
  'sister',
  'sr',
]);

/** Whole-word spellings treated as the same word. */
const TOKEN_SYNONYMS: Record<string, string> = {
  st: 'saint',
  '&': 'and',
};

/**
 * Lowercases, strips accents, removes apostrophes and periods, turns other punctuation
 * into spaces, expands a few synonyms, drops leading honorifics and a leading "the",
 * and collapses whitespace.
 */
export function normalize(raw: string): string {
  let text = raw
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' & ')
    .replace(/['’‘`´.]/g, '')
    .replace(/[^a-z0-9&]+/g, ' ')
    .trim();
  if (!text) return '';

  const tokens = text.split(' ').map((token) => TOKEN_SYNONYMS[token] ?? token);
  while (tokens.length > 1 && HONORIFICS.has(tokens[0])) tokens.shift();
  if (tokens.length > 1 && tokens[0] === 'the') tokens.shift();
  text = tokens.join(' ');
  return text;
}

/** Removes the given (already normalized) words. Returns '' if nothing would be left. */
export function stripWords(normalized: string, words: ReadonlySet<string>): string {
  if (words.size === 0) return normalized;
  const kept = normalized.split(' ').filter((token) => !words.has(token));
  return kept.join(' ');
}

/** Levenshtein distance with an early exit once the distance exceeds `limit`. */
export function editDistance(a: string, b: string, limit = Infinity): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      current.push(value);
      if (value < rowMin) rowMin = value;
    }
    if (rowMin > limit) return limit + 1;
    previous = current;
  }
  return previous[b.length];
}

/**
 * How many typos to forgive for a key of this length. Short keys and anything with digits
 * (years, "AP Physics 1") must be exact. Typo matches are only suggestions: the player
 * confirms them with a second Enter, so this can afford to be a little generous.
 */
export function typoAllowance(key: string): number {
  if (/[0-9]/.test(key)) return 0;
  const letters = key.replace(/ /g, '').length;
  if (letters >= 9) return 2;
  if (letters >= 5) return 1;
  return 0;
}
