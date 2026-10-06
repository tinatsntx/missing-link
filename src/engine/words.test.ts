import { describe, expect, it } from 'vitest';
import { puzzleFile, validWords, wordListText } from './__fixtures__/data.ts';
import { buildValidWords, parseWordList } from './words.ts';

describe('parseWordList', () => {
  it('reads the fixed-width production dictionary without changing any word', () => {
    expect(parseWordList('appleberry')).toEqual(['APPLE','BERRY']);
    expect(parseWordList('apple')).toEqual(['APPLE']);
    expect(parseWordList('apples')).toEqual(['APPLES']);
    expect(parseWordList(wordListText.replace(/\s/g, ''))).toEqual(parseWordList(wordListText));
  });
  it('uppercases, trims and skips blank lines, with LF or CRLF endings', () => {
    expect(parseWordList('apple\nberry\n\n')).toEqual(['APPLE', 'BERRY']);
    expect(parseWordList('apple\r\nberry\r\n')).toEqual(['APPLE', 'BERRY']);
    expect(parseWordList('  cider \n')).toEqual(['CIDER']);
  });
});

describe('buildValidWords', () => {
  it('loads the shipped list (12,653 words)', () => {
    expect(parseWordList(wordListText)).toHaveLength(12653);
  });

  it('adds every answer and rival, even ones missing from the list', () => {
    expect(wordListText.split(/\r?\n/)).not.toContain('april');
    expect(validWords.has('APRIL')).toBe(true);
    for (const puzzle of puzzleFile.puzzles) {
      for (const group of puzzle.groups) {
        expect(validWords.has(group.answer)).toBe(true);
        for (const rival of group.rivals) expect(validWords.has(rival)).toBe(true);
      }
    }
  });

  it('stores words uppercase', () => {
    expect(validWords.has('SHARK')).toBe(true);
    expect(validWords.has('shark')).toBe(false);
  });

  it('builds the union from scratch for custom inputs', () => {
    const set = buildValidWords('alpha\n', [
      {
        id: 1,
        groups: [
          {
            category: 'x',
            difficulty: 1,
            cards: ['A', 'B', 'C'],
            answer: 'Zebra',
            rivals: ['quark'],
            wheel: 'ZEBRAQUK',
            explain: '',
          },
        ],
      },
    ]);
    expect([...set].sort()).toEqual(['ALPHA', 'QUARK', 'ZEBRA']);
  });
});
