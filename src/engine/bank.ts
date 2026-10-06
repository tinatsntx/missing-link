import type { Group, PuzzleFile } from './types.ts';

export interface ExtendedBank { groups: Group[]; schedule: number[][] }

/** Compact bank references prevent hundreds of duplicated groups in the offline file. */
export function expandBank(original: PuzzleFile, bank: ExtendedBank): PuzzleFile {
  const groups = [...original.puzzles.flatMap(p => p.groups), ...bank.groups];
  return { ...original, puzzles: [...original.puzzles, ...bank.schedule.map((row, index) => ({
    id: original.puzzles.length + index + 1,
    groups: row.map(i => groups[i]),
  }))] };
}
