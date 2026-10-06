import { puzzleFingerprint } from './run.ts';
import type { Puzzle } from './types.ts';

export interface GroupMetric { key: string; samples: number; completed: number; hints: number; assists: number; guesses: number; confusing?: number; wrongLinks?: number }
export const MIN_SAMPLES = 20;

/** Bounded adaptation among validated combinations; never generates or changes clues. */
export function chooseFuturePuzzle(baseline: Puzzle, candidates: readonly Puzzle[], metrics: readonly GroupMetric[], recentKeys: readonly string[]): Puzzle {
  const byKey = new Map(metrics.filter(m => m.samples >= MIN_SAMPLES).map(m => [m.key, m]));
  if (byKey.size === 0) return baseline;
  const recent = new Set(recentKeys);
  const score = (p: Puzzle) => p.groups.reduce((sum, g) => {
    const key = puzzleFingerprint({ id: 0, groups: [g] });
    const m = byKey.get(key);
    // Prior keeps changes gradual; incomplete runs also indicate friction.
    const target = [0, .08, .15, .23, .32][g.difficulty];
    const friction = m ? (m.assists + .5 * m.hints + .25 * (m.samples - m.completed) +
      .1 * Math.max(0, m.guesses - m.completed) + .25 * (m.confusing ?? 0) +
      .05 * Math.min(m.samples * 5, m.wrongLinks ?? 0) + 20 * target) / (m.samples + 20) : target;
    return sum + Math.min(.4, Math.abs(friction - target)) + (recent.has(key) ? .5 : 0);
  }, 0);
  return [baseline, ...candidates].reduce((best, candidate) => score(candidate) < score(best) ? candidate : best, baseline);
}
