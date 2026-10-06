import original from '../data/puzzles.json';
import extended from '../data/extended-bank.json';
import dictionary from '../data/words5.txt?raw';
import { expandBank } from '../src/engine/bank.ts';
import type { ExtendedBank } from '../src/engine/bank.ts';
import { buildValidWords } from '../src/engine/words.ts';
import type { PuzzleFile } from '../src/engine/types.ts';
export const bank = expandBank(original as PuzzleFile, extended as ExtendedBank);
export const validWords = buildValidWords(dictionary, bank.puzzles);
