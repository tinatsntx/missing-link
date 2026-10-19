import { expect, it } from 'vitest';
import original from '../../data/puzzles.json';
import extended from '../../data/extended-bank.json';
import { expandBank, explainGroup, remixConflict } from './bank.ts';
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

it('keeps clashing categories and shared targets out of remixed days', () => {
  const data = expandBank(original as PuzzleFile, extended as ExtendedBank);
  // #1–14 were published before this check and stay as served: original #7 pairs
  // weather with ___fall by design, and #10 and #13 repeat a target as a rival.
  const conflicts = data.puzzles.flatMap(p => remixConflict(p.groups) ? [`#${p.id} ${remixConflict(p.groups)}`] : []);
  expect(conflicts).toEqual([
    '#7 Weather and ___fall share cards',
    '#10 ELBOW is a target in two groups',
    '#13 STORM is a target in two groups',
  ]);
  const [fish, music] = data.puzzles[0].groups;
  expect(remixConflict([fish, { ...music, rivals: ['SKATE'] }])).toBe('SKATE is a target in two groups');
  expect(remixConflict(data.puzzles[0].groups)).toBeNull();
});

it('rotates groups so none returns within four weeks after the served days', () => {
  const data = expandBank(original as PuzzleFile, extended as ExtendedBank);
  const lastSeen = new Map<string, number>();
  for (const puzzle of data.puzzles) {
    for (const group of puzzle.groups) {
      const previous = lastSeen.get(group.category);
      // #1–15 were served before rotation began.
      if (previous !== undefined && puzzle.id > 15) expect(puzzle.id - previous, `${group.category} #${puzzle.id}`).toBeGreaterThanOrEqual(28);
      lastSeen.set(group.category, puzzle.id);
    }
  }
  expect(explainGroup({ category: '___fly', cards: ['BUTTER'], answer: 'HORSE' } as never)).toBe('butterfly, horsefly.');
});
