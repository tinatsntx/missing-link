import { describe, expect, it } from 'vitest';
import { emptyStats, hasResult, parseStats, recordResult, summarizeStats } from './stats.ts';
import type { Stats } from './stats.ts';

const withResults = (...entries: Array<[number, boolean]>): Stats =>
  entries.reduce((s, [n, clean]) => recordResult(s, n, clean), emptyStats());

describe('stats', () => {
  it('starts empty', () => {
    expect(summarizeStats(emptyStats(), 5)).toEqual({
      played: 0,
      cleanCompletions: 0,
      currentStreak: 0,
      maxStreak: 0,
    });
  });

  it('records each puzzle number once (first completion wins)', () => {
    let s = recordResult(emptyStats(), 3, true);
    const again = recordResult(s, 3, false);
    expect(again).toBe(s);
    s = recordResult(s, 4, false);
    expect(hasResult(s, 3)).toBe(true);
    expect(hasResult(s, 5)).toBe(false);
    expect(summarizeStats(s, 4)).toMatchObject({ played: 2, cleanCompletions: 1 });
  });

  it('counts consecutive puzzle days as the streak', () => {
    const s = withResults([1, true], [2, true], [3, false], [5, true], [6, true]);
    expect(summarizeStats(s, 6)).toMatchObject({ currentStreak: 2, maxStreak: 3 });
  });

  it('keeps the streak alive today if yesterday was completed', () => {
    const s = withResults([4, true], [5, true]);
    expect(summarizeStats(s, 6).currentStreak).toBe(2);
  });

  it('drops the current streak to 0 after a missed day, keeping the max', () => {
    const s = withResults([1, true], [2, true], [3, true]);
    expect(summarizeStats(s, 5)).toMatchObject({ currentStreak: 0, maxStreak: 3 });
  });

  it('parses stored stats defensively', () => {
    expect(parseStats(null)).toEqual(emptyStats());
    expect(parseStats('nope')).toEqual(emptyStats());
    expect(parseStats({ v: 2, results: {} })).toEqual(emptyStats());
    expect(parseStats({ v: 1, results: [] })).toEqual(emptyStats());
    expect(parseStats({ v: 1, results: null })).toEqual(emptyStats());
    expect(
      parseStats({
        v: 1,
        results: { '1': { clean: true }, '2': { clean: 'yes' }, x: { clean: true }, '0': {}, '3': 7 },
      }),
    ).toEqual({ v: 1, results: { '1': { clean: true }, '2': { clean: false } } });
  });
});
