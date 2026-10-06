import { expect, it } from 'vitest';
import original from '../../data/puzzles.json';
import extended from '../../data/extended-bank.json';
import { expandBank } from './bank.ts';
import type { ExtendedBank } from './bank.ts';
import type { PuzzleFile } from './types.ts';
import { canForm, wheelSpells } from './wheel.ts';

it('preserves the seven originals and makes 365 distinct valid combinations', () => {
  const data = expandBank(original as PuzzleFile, extended as ExtendedBank);
  expect(data.puzzles).toHaveLength(365);
  expect(data.puzzles.slice(0, 7)).toEqual(original.puzzles);
  expect(new Set(data.puzzles.map(p => JSON.stringify(p.groups))).size).toBe(365);
  for (const puzzle of data.puzzles) {
    expect(puzzle.groups.map(g => g.difficulty).sort()).toEqual([1, 2, 3, 4]);
    const cards = puzzle.groups.flatMap(g => g.cards);
    expect(new Set(cards).size).toBe(12);
    for (const group of puzzle.groups) {
      expect(group.cards.every(c => /^[A-Z]{2,8}$/.test(c))).toBe(true);
      expect(group.rivals.length).toBeGreaterThan(0);
      for (const target of [group.answer, ...group.rivals]) {
        expect(canForm(target, group.wheel)).toBe(true);
        expect(wheelSpells(group.wheel, target)).toBe(false);
        expect(cards).not.toContain(target);
      }
    }
  }
});
