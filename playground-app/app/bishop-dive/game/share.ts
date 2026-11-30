import { MAX_SCORE, depthForScore, totalScore } from './engine.ts';
import { TIERS, ZERO_EMOJI, bandForScore } from './tiers.ts';
import type { Run } from './types.ts';

const formatNumber = (value: number) => value.toLocaleString('en-US');

/** A spoiler-free summary: no prompts and no answers, just the shape of the dive. */
export function shareText(run: Pick<Run, 'results'>, personalBest: number, url?: string): string {
  const score = totalScore(run);
  const squares = run.results
    .map((result) => TIERS.find((tier) => tier.id === result.tierId)?.emoji ?? ZERO_EMOJI)
    .join('');
  const lines = [
    `Bishop Dive · ${bandForScore(score).name}`,
    `${squares} ${score}/${MAX_SCORE}`,
    `Depth ${formatNumber(depthForScore(score))} m · Best ${personalBest}`,
  ];
  if (url) lines.push(url);
  return lines.join('\n');
}
