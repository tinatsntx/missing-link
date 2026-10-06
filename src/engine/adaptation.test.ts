import { expect, it } from 'vitest';
import { ctxFor } from './__fixtures__/data.ts';
import { chooseFuturePuzzle } from './adaptation.ts';
import { puzzleFingerprint } from './run.ts';
const baseline = ctxFor(1).puzzle, candidate = ctxFor(2).puzzle;
const key = puzzleFingerprint({ id: 0, groups: [baseline.groups[0]] });
const difficult = { key, samples: 20, completed: 10, hints: 8, assists: 10, guesses: 90 };

it('keeps baseline until 20 observations, then prefers a bounded validated alternative', () => {
  expect(chooseFuturePuzzle(baseline, [candidate], [], [])).toBe(baseline);
  expect(chooseFuturePuzzle(baseline, [candidate], [{ ...difficult, samples: 19 }], [])).toBe(baseline);
  expect(chooseFuturePuzzle(baseline, [candidate], [difficult], [])).toBe(candidate);
  expect(chooseFuturePuzzle(baseline, [], [difficult], [])).toBe(baseline);
  const perfect = { ...difficult, completed: 20, hints: 0, assists: 0, guesses: 20, confusing: 0, wrongLinks: 0 };
  expect(chooseFuturePuzzle(baseline, [candidate], [perfect], candidate.groups.map(g => puzzleFingerprint({ id: 0, groups: [g] })))).toBe(baseline);
});
