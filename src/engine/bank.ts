import type { Group, PuzzleFile } from './types.ts';

/**
 * Category pairs whose cards fit each other's link (RAIN is weather, SNOW makes
 * snowfall), so a day holding both can have more than one valid grouping.
 */
export const CATEGORY_CLASHES: readonly (readonly [string, string])[] = [
  ['Weather', '___fall'], ['Clothing', 'Footwear'], ['Colors', 'Gemstones'],
  ['Gemstones', 'Kinds of stone'], ['Herbs', 'Spices'], ['Birds', 'Water birds'],
  ['___line', '___land'], ['___room', 'Fire___'],
];

/** Why a remixed day is unfair, or null: clashing categories or a word that is a target twice. */
export function remixConflict(groups: readonly Group[]): string | null {
  const categories = groups.map(g => g.category);
  const clash = CATEGORY_CLASHES.find(([a, b]) => categories.includes(a) && categories.includes(b));
  if (clash) return `${clash[0]} and ${clash[1]} share cards`;
  const targets = groups.flatMap(g => [g.answer, ...g.rivals]);
  const repeated = targets.find((t, i) => targets.indexOf(t) !== i);
  return repeated ? `${repeated} is a target in two groups` : null;
}

export interface ExtendedBank { groups: Group[]; schedule: number[][] }

/** Compact bank references prevent hundreds of duplicated groups in the offline file. */
export function expandBank(original: PuzzleFile, bank: ExtendedBank): PuzzleFile {
  const groups = [...original.puzzles.flatMap(p => p.groups), ...bank.groups];
  return { ...original, puzzles: [...original.puzzles, ...bank.schedule.map((row, index) => ({
    id: original.puzzles.length + index + 1,
    groups: row.map(i => groups[i]),
  }))] };
}
