import { describe, expect, it } from 'vitest';
import { puzzleFile } from './__fixtures__/data.ts';
import {
  contentIndexForNumber,
  dateForPuzzleNumber,
  formatCountdown,
  formatPuzzleNumber,
  getQueryParam,
  msUntilLocalMidnight,
  parsePuzzleParam,
  parseResetParam,
  puzzleNumberForDate,
  resolvePuzzle,
} from './daily.ts';

const EPOCH = '2026-10-06';
const local = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min);

describe('puzzleNumberForDate', () => {
  it('is #1 on the epoch date and counts up by local day', () => {
    expect(puzzleNumberForDate(local(2026, 10, 6), EPOCH)).toBe(1);
    expect(puzzleNumberForDate(local(2026, 10, 7), EPOCH)).toBe(2);
    expect(puzzleNumberForDate(local(2026, 10, 12), EPOCH)).toBe(7);
    expect(puzzleNumberForDate(local(2026, 10, 13), EPOCH)).toBe(8);
    expect(puzzleNumberForDate(local(2027, 10, 6), EPOCH)).toBe(366);
  });

  it('uses the local calendar date at both ends of the day', () => {
    expect(puzzleNumberForDate(local(2026, 10, 6, 0, 0), EPOCH)).toBe(1);
    expect(puzzleNumberForDate(local(2026, 10, 6, 23, 59), EPOCH)).toBe(1);
    expect(puzzleNumberForDate(local(2026, 10, 7, 0, 1), EPOCH)).toBe(2);
  });

  it('is unaffected by daylight-saving changes', () => {
    // Spans the northern-hemisphere DST change dates in late Oct / early Nov and March.
    expect(puzzleNumberForDate(local(2026, 11, 2), EPOCH)).toBe(28);
    expect(puzzleNumberForDate(local(2027, 3, 29), EPOCH)).toBe(175);
  });

  it('clamps dates before the epoch to #1', () => {
    expect(puzzleNumberForDate(local(2026, 1, 1), EPOCH)).toBe(1);
  });

  it('rejects a malformed epoch', () => {
    expect(() => puzzleNumberForDate(local(2026, 10, 6), '10/06/2026')).toThrow(/Invalid date/);
  });
});

describe('dateForPuzzleNumber', () => {
  it('is the local date on which a number is the daily puzzle', () => {
    expect(dateForPuzzleNumber(1, EPOCH)).toEqual(new Date(2026, 9, 6));
    expect(dateForPuzzleNumber(27, EPOCH)).toEqual(new Date(2026, 10, 1));
    for (const n of [1, 2, 30, 200]) {
      expect(puzzleNumberForDate(dateForPuzzleNumber(n, EPOCH), EPOCH)).toBe(n);
    }
  });
});

describe('cycling past the last puzzle', () => {
  it('maps numbers onto content with ((n-1) % count) + 1', () => {
    expect(contentIndexForNumber(1, 7) + 1).toBe(1);
    expect(contentIndexForNumber(7, 7) + 1).toBe(7);
    expect(contentIndexForNumber(8, 7) + 1).toBe(1);
    expect(contentIndexForNumber(15, 7) + 1).toBe(1);
    expect(contentIndexForNumber(20, 7) + 1).toBe(6);
  });

  it('throws when there are no puzzles', () => {
    expect(() => contentIndexForNumber(1, 0)).toThrow();
  });
});

describe('query params', () => {
  it('reads a parameter, decoding values', () => {
    expect(getQueryParam('?p=3&reset=1', 'p')).toBe('3');
    expect(getQueryParam('p=3&reset=1', 'reset')).toBe('1');
    expect(getQueryParam('?a=hello+world%21', 'a')).toBe('hello world!');
    expect(getQueryParam('?flag&x=1', 'flag')).toBe('');
    expect(getQueryParam('?&&x=1', 'x')).toBe('1');
    expect(getQueryParam('?x=%E0%A4%A', 'x')).toBe('%E0%A4%A'); // bad escape kept as-is
    expect(getQueryParam('', 'p')).toBeNull();
  });

  it('accepts only positive integers for ?p=', () => {
    expect(parsePuzzleParam('?p=1')).toBe(1);
    expect(parsePuzzleParam('?p=12')).toBe(12);
    expect(parsePuzzleParam('?p= 4 ')).toBe(4);
    expect(parsePuzzleParam('?p=0')).toBeNull();
    expect(parsePuzzleParam('?p=-2')).toBeNull();
    expect(parsePuzzleParam('?p=2.5')).toBeNull();
    expect(parsePuzzleParam('?p=abc')).toBeNull();
    expect(parsePuzzleParam('?p=')).toBeNull();
    expect(parsePuzzleParam('?q=1')).toBeNull();
  });

  it('recognises ?reset=1', () => {
    expect(parseResetParam('?reset=1')).toBe(true);
    expect(parseResetParam('?p=2&reset=true')).toBe(true);
    expect(parseResetParam('?reset=0')).toBe(false);
    expect(parseResetParam('?p=2')).toBe(false);
  });
});

describe('resolvePuzzle', () => {
  it("uses today's local date by default", () => {
    const r = resolvePuzzle('', local(2026, 10, 8), puzzleFile);
    expect(r).toMatchObject({ number: 3, todayNumber: 3, fromParam: false, reset: false });
    expect(r.puzzle.id).toBe(3);
  });

  it('loads ?p=N directly, keeping today’s number separately', () => {
    const r = resolvePuzzle('?p=5', local(2026, 10, 6), puzzleFile);
    expect(r).toMatchObject({ number: 5, todayNumber: 1, fromParam: true });
    expect(r.puzzle.id).toBe(5);
  });

  it('cycles content past the last puzzle while the number keeps counting', () => {
    const byDate = resolvePuzzle('', local(2026, 10, 13), puzzleFile);
    expect(byDate.number).toBe(8);
    expect(byDate.puzzle.id).toBe(1);
    const byParam = resolvePuzzle('?p=9', local(2026, 10, 6), puzzleFile);
    expect(byParam.number).toBe(9);
    expect(byParam.puzzle.id).toBe(2);
  });

  it('ignores an invalid ?p= and reports ?reset=1', () => {
    const r = resolvePuzzle('?p=nope&reset=1', local(2026, 10, 7), puzzleFile);
    expect(r).toMatchObject({ number: 2, fromParam: false, reset: true });
  });
});

describe('formatting', () => {
  it('zero-pads puzzle numbers to three digits', () => {
    expect(formatPuzzleNumber(1)).toBe('001');
    expect(formatPuzzleNumber(42)).toBe('042');
    expect(formatPuzzleNumber(1234)).toBe('1234');
  });

  it('counts down to local midnight', () => {
    expect(msUntilLocalMidnight(local(2026, 10, 6, 23, 0))).toBe(3_600_000);
    expect(msUntilLocalMidnight(new Date(2026, 9, 6, 0, 0, 0, 0))).toBe(86_400_000);
    expect(msUntilLocalMidnight(new Date(2026, 9, 6, 23, 59, 59, 500))).toBe(500);
  });

  it('formats a countdown as HH:MM:SS', () => {
    expect(formatCountdown(3_600_000)).toBe('01:00:00');
    expect(formatCountdown(86_399_999)).toBe('23:59:59');
    expect(formatCountdown(61_000)).toBe('00:01:01');
    expect(formatCountdown(-5)).toBe('00:00:00');
  });
});
