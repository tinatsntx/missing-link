import { describe, expect, it } from 'vitest';
import { scoreGuess } from './scoring.ts';
import {
  canForm,
  dragTile,
  letterState,
  letterStates,
  pressTile,
  spell,
  tileForLetter,
  wheelSpells,
} from './wheel.ts';

describe('canForm', () => {
  it('forms words whose letters are all on the wheel', () => {
    expect(canForm('SHARK', 'HSTRALKE')).toBe(true);
    expect(canForm('SKATE', 'HSTRALKE')).toBe(true);
    expect(canForm('DOUBT', 'UDTBSNEO')).toBe(true);
  });

  it('rejects a letter that is not on the wheel', () => {
    expect(canForm('SHARP', 'HSTRALKE')).toBe(false);
  });

  it('needs one tile per copy of a duplicated letter', () => {
    expect(canForm('ALARM', 'SRAALTOM')).toBe(true); // two As on the wheel
    expect(canForm('LLAMA', 'SRAALTOM')).toBe(false); // only one L
    expect(canForm('SWEET', 'ASTYWELE')).toBe(true); // two Es
    expect(canForm('EERIE', 'ASTYWELE')).toBe(false); // three Es needed
    expect(canForm('ABBEY', 'ABEYXXXX')).toBe(false);
    expect(canForm('ABBEY', 'ABBEYXXX')).toBe(true);
  });

  it('is case-insensitive and accepts the empty word', () => {
    expect(canForm('shark', 'hstralke')).toBe(true);
    expect(canForm('', 'HSTRALKE')).toBe(true);
  });
});

describe('wheelSpells', () => {
  it('finds a contiguous run in display order', () => {
    expect(wheelSpells('XXSHARKX', 'SHARK')).toBe(true);
  });

  it('finds a run that wraps around from the last tile to the first', () => {
    expect(wheelSpells('ARKXXXSH', 'SHARK')).toBe(true);
  });

  it('does not match a scattered or reversed spelling', () => {
    expect(wheelSpells('HSTRALKE', 'SHARK')).toBe(false);
    expect(wheelSpells('KRAHSXXX', 'SHARK')).toBe(false);
  });

  it('never matches a word longer than the wheel', () => {
    expect(wheelSpells('ABC', 'ABCDE')).toBe(false);
  });
});

describe('letterStates', () => {
  it('keeps the best state per letter: correct > present > absent', () => {
    const rows = [
      { word: 'SKATE', score: scoreGuess('SKATE', 'SHARK') }, // S c, K p, A c, T a, E a
      { word: 'TAKES', score: scoreGuess('TAKES', 'SHARK') }, // T a, A p, K p, E a, S p
    ];
    const states = letterStates(rows);
    expect(states.get('S')).toBe('correct');
    expect(states.get('A')).toBe('correct');
    expect(states.get('K')).toBe('present');
    expect(states.get('T')).toBe('absent');
    expect(states.get('E')).toBe('absent');
    expect(letterState(states, 'h')).toBe('unknown');
  });

  it('upgrades an absent duplicate when another copy is present', () => {
    // SPEED vs EERIE: first two Es present, last E absent → E is present overall.
    const states = letterStates([{ word: 'EERIE', score: scoreGuess('EERIE', 'SPEED') }]);
    expect(states.get('E')).toBe('present');
  });

  it('is empty before any guess', () => {
    expect(letterStates([]).size).toBe(0);
  });
});

describe('building a word from tiles', () => {
  const W = 8;

  it('spells tile ids against the wheel', () => {
    expect(spell('HSTRALKE', [1, 0, 4, 3, 6])).toBe('SHARK');
    expect(spell('HSTRALKE', [])).toBe('');
  });

  it('tap: appends unused tiles, removes the last one, ignores others', () => {
    expect(pressTile([], 3, W)).toEqual([3]);
    expect(pressTile([3, 5], 1, W)).toEqual([3, 5, 1]);
    expect(pressTile([3, 5], 5, W)).toEqual([3]); // tap last → undo
    expect(pressTile([3, 5], 3, W)).toEqual([3, 5]); // tap earlier → ignored
  });

  it('tap: stops at five letters and ignores bad tile ids', () => {
    expect(pressTile([0, 1, 2, 3, 4], 5, W)).toEqual([0, 1, 2, 3, 4]);
    expect(pressTile([0], 8, W)).toEqual([0]);
    expect(pressTile([0], -1, W)).toEqual([0]);
    expect(pressTile([0], 1.5, W)).toEqual([0]);
  });

  it('swipe: appends, backs up onto the previous tile, ignores the rest', () => {
    expect(dragTile([2], 4, W)).toEqual([2, 4]);
    expect(dragTile([2, 4, 6], 4, W)).toEqual([2, 4]); // back onto previous → un-select last
    expect(dragTile([2, 4, 6], 6, W)).toEqual([2, 4, 6]); // still on the current tile
    expect(dragTile([2, 4, 6], 2, W)).toEqual([2, 4, 6]); // older tile → ignored
    expect(dragTile([0, 1, 2, 3, 4], 7, W)).toEqual([0, 1, 2, 3, 4]); // max 5
    expect(dragTile([0], 9, W)).toEqual([0]);
  });

  it('keyboard: picks an unused tile with the letter, earliest in display order', () => {
    const wheel = 'SRAALTOM'; // As at ids 2 and 3
    expect(tileForLetter(wheel, [], 'a', [0, 1, 2, 3, 4, 5, 6, 7])).toBe(2);
    expect(tileForLetter(wheel, [2], 'A', [0, 1, 2, 3, 4, 5, 6, 7])).toBe(3);
    expect(tileForLetter(wheel, [], 'A', [3, 2, 0, 1, 4, 5, 6, 7])).toBe(3);
    expect(tileForLetter(wheel, [2, 3], 'A', [0, 1, 2, 3, 4, 5, 6, 7])).toBeNull();
    expect(tileForLetter(wheel, [], 'Z', [0, 1, 2, 3, 4, 5, 6, 7])).toBeNull();
  });
});
