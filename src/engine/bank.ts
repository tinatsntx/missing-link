import type { Group, PuzzleFile } from './types.ts';

/**
 * Category pairs whose cards fit each other's link (RAIN is weather, SNOW makes
 * snowfall), so a day holding both can have more than one valid grouping.
 */
export const CATEGORY_CLASHES: readonly (readonly [string, string])[] = [
  ['Weather', '___fall'], ['Clothing', 'Footwear'], ['Colors', 'Gemstones'],
  ['Gemstones', 'Kinds of stone'], ['Herbs', 'Spices'], ['Birds', 'Water birds'],
  ['___line', '___land'], ['___room', 'Fire___'], ['___room', '___time'], ['___man', '___work'],
  ['___man', '___side'], ['Bodies of water', 'Rivers'], ['In a deck of cards', 'Golf terms'],
  ['Things you draw', 'Things you can hold'], ['Things you can cast', 'Things you can throw'],
  ['Units of measurement', 'Units of time'], ['Clothing', 'Hats'], ['Kitchen utensils', 'Tools'],
  ['Hot ___', 'Cold ___'], ['Hot ___', 'Sauces'], ['Hot ___', '___time'], ['Hot ___', '___board'],
  ['Colors', '___water'], ['Colors', 'Flowers'], ['Things you can run', 'Things you draw'],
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

export type BankGroup = Omit<Group, 'explain'>;
export interface ExtendedBank { groups: BankGroup[]; schedule: number[][] }

/** Bank explanations follow one pattern, so they are derived instead of stored. */
export function explainGroup({ category, cards, answer }: BankGroup): string {
  const words = [...cards, answer];
  return category.includes('___')
    ? words.map(w => category.replace('___', w.toLowerCase())).join(', ') + '.'
    : `${words.map(w => w.toLowerCase()).join(', ')}: ${category.toLowerCase()}.`;
}

/** Compact bank references prevent hundreds of duplicated groups in the offline file. */
export function expandBank(original: PuzzleFile, bank: ExtendedBank): PuzzleFile {
  const groups = [...original.puzzles.flatMap(p => p.groups), ...bank.groups.map(g => ({ ...g, explain: explainGroup(g) }))];
  return { ...original, puzzles: [...original.puzzles, ...bank.schedule.map((row, index) => ({
    id: original.puzzles.length + index + 1,
    groups: row.map(i => groups[i]),
  }))] };
}
