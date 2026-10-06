import { describe, expect, it } from 'vitest';
import { describeScore, describeTile, scoreGuess } from './scoring.ts';
import type { TileState } from './types.ts';

const LETTER: Record<string, TileState> = { c: 'correct', p: 'present', a: 'absent' };
const parse = (code: string): TileState[] => code.split(' ').map((ch) => LETTER[ch]);

describe('scoreGuess (SPEC §5 required cases)', () => {
  const cases: Array<[answer: string, guess: string, result: string]> = [
    ['SHARK', 'SKATE', 'c p c a a'],
    ['DOUBT', 'STONE', 'a p p a a'],
    ['ALARM', 'LLAMA', 'a c c p p'],
    ['HORSE', 'HOUSE', 'c c a c c'],
    ['GRAPH', 'SCRAP', 'a a p p p'],
    ['SPEED', 'EERIE', 'p p a a a'],
    ['ABBEY', 'BABES', 'p p c c a'],
  ];

  it.each(cases)('answer %s, guess %s → %s', (answer, guess, result) => {
    expect(scoreGuess(guess, answer)).toEqual(parse(result));
  });
});

describe('scoreGuess (more duplicate handling)', () => {
  it('marks everything correct for the answer itself', () => {
    expect(scoreGuess('SHARK', 'SHARK')).toEqual(parse('c c c c c'));
  });

  it('marks everything absent when no letters match', () => {
    expect(scoreGuess('PIOUS', 'TRACK')).toEqual(parse('a a a a a'));
  });

  it('gives an exact match priority over an earlier present copy', () => {
    // Only one E in the answer, and it is matched exactly at the end.
    expect(scoreGuess('EAGLE', 'HORSE')).toEqual(parse('a a a a c'));
  });

  it('marks only as many presents as the answer has copies, left to right', () => {
    // CREEP has two Es at positions 2 and 3; guess EEEEE: positions 2,3 correct, rest absent.
    expect(scoreGuess('EEEEE', 'CREEP')).toEqual(parse('a a c c a'));
    // One spare E (answer has one E, matched nowhere): only the first guessed E is present.
    expect(scoreGuess('EERIE', 'TOWEL')).toEqual(parse('p a a a a'));
  });

  it('is case-insensitive', () => {
    expect(scoreGuess('skate', 'shark')).toEqual(parse('c p c a a'));
  });

  it('rejects mismatched lengths', () => {
    expect(() => scoreGuess('SHARKS', 'SHARK')).toThrow(/length mismatch/);
  });
});

describe('describe helpers', () => {
  it('describes each tile state in words', () => {
    expect(describeTile('correct')).toBe('correct');
    expect(describeTile('present')).toBe('in word, wrong spot');
    expect(describeTile('absent')).toBe('not in word');
  });

  it('describes a whole guess for screen readers', () => {
    expect(describeScore('SHARK', scoreGuess('SHARK', 'SKATE'))).toBe(
      'S correct, H not in word, A correct, R not in word, K in word, wrong spot',
    );
  });
});
