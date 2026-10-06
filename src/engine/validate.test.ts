import { describe, expect, it } from 'vitest';
import { puzzleFile, wordListText } from './__fixtures__/data.ts';
import { formatInfoTable, validatePuzzleFile } from './validate.ts';
import { parseWordList } from './words.ts';

const dictionary = parseWordList(wordListText);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Validate a copy of the shipped file after `mutate` edits puzzle #1. */
function withEdit(mutate: (file: ReturnType<typeof clone<typeof puzzleFile>>) => void) {
  const file = clone(puzzleFile);
  mutate(file);
  return validatePuzzleFile(file, dictionary);
}

describe('validatePuzzleFile', () => {
  it('passes the shipped puzzles with no errors or warnings', () => {
    const report = validatePuzzleFile(puzzleFile, dictionary);
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
    expect(report.rows).toHaveLength(puzzleFile.puzzles.length * 4);
    expect(report.rows[0]).toEqual({
      puzzle: 1,
      difficulty: 1,
      category: 'Fish',
      answer: 'SHARK',
      rivals: ['SKATE'],
      wheelWords: 119,
    });
  });

  it('rejects a non-object file and missing puzzles', () => {
    expect(validatePuzzleFile([], dictionary).errors).toEqual(['File is not a JSON object']);
    const r = validatePuzzleFile({ version: 2, epoch: '2026-02-30', puzzles: [] }, dictionary);
    expect(r.errors).toEqual([
      'version must be 1 (got 2)',
      'epoch must be a real YYYY-MM-DD date (got "2026-02-30")',
      'puzzles must be a non-empty array',
    ]);
    expect(validatePuzzleFile({ version: 1, epoch: 5, puzzles: [] }, dictionary).errors[0]).toMatch(/epoch/);
    expect(validatePuzzleFile({ version: 1, epoch: '10/06/2026', puzzles: [] }, dictionary).errors[0]).toMatch(
      /epoch/,
    );
  });

  it('1. requires sequential ids from 1', () => {
    const r = withEdit((f) => {
      f.puzzles[1].id = 5;
    });
    expect(r.errors).toContain('puzzle[1]: id must be 2 (got 5)');
    const named = withEdit((f) => {
      (f.puzzles[2] as { id: unknown }).id = 'three';
    });
    expect(named.errors).toContain('puzzle[2]: id must be 3 (got "three")');
    expect(named.rows.filter((row) => row.puzzle === 3)).toHaveLength(4);
    const r2 = withEdit((f) => {
      (f.puzzles as unknown[])[0] = 'oops';
    });
    expect(r2.errors).toContain('puzzle[0]: not an object');
  });

  it('2. requires 4 groups with difficulties {1,2,3,4}', () => {
    expect(
      withEdit((f) => {
        f.puzzles[0].groups.pop();
      }).errors,
    ).toEqual(expect.arrayContaining([expect.stringMatching(/exactly 4 groups \(got 3\)/)]));
    expect(
      withEdit((f) => {
        f.puzzles[0].groups[1].difficulty = 1;
      }).errors,
    ).toContain('puzzle #1: difficulties must be exactly {1,2,3,4} (got [1,1,3,4])');
    expect(
      withEdit((f) => {
        (f.puzzles[0] as { groups: unknown }).groups = null;
      }).errors,
    ).toContain('puzzle #1: must have exactly 4 groups');
    expect(
      withEdit((f) => {
        (f.puzzles[0].groups as unknown[])[0] = 3;
      }).errors,
    ).toContain('puzzle #1: every group must be an object');
  });

  it('3. checks card count, spelling and uniqueness', () => {
    const r = withEdit((f) => {
      f.puzzles[0].groups[0].cards = ['BASS', 'perch'];
      f.puzzles[0].groups[1].cards = ['HARP', 'ORGAN', 'BASS'];
    });
    expect(r.errors).toEqual(
      expect.arrayContaining([
        'puzzle #1 "Fish": must have exactly 3 cards',
        'puzzle #1 "Fish": card "perch" must match ^[A-Z]+$',
        'puzzle #1: duplicate cards BASS',
      ]),
    );
    const r2 = withEdit((f) => {
      (f.puzzles[0].groups[0] as { cards: unknown }).cards = 'BASS';
      f.puzzles[0].groups[0].category = ' ';
      f.puzzles[0].groups[0].explain = '';
    });
    expect(r2.errors).toEqual(
      expect.arrayContaining([
        'puzzle #1 " ": must have exactly 3 cards',
        'puzzle #1 " ": category is required',
        'puzzle #1 " ": explain is required',
      ]),
    );
  });

  it('4. checks answer and rival spelling, repeats and clashes with cards', () => {
    const r = withEdit((f) => {
      const g = f.puzzles[0].groups[0];
      g.answer = 'SHARKS';
      g.rivals = ['SKATE', 'SKATE', 'perch'];
    });
    expect(r.errors).toEqual(
      expect.arrayContaining([
        'puzzle #1 "Fish": answer "SHARKS" must match ^[A-Z]{5}$',
        'puzzle #1 "Fish": rival "perch" must match ^[A-Z]{5}$',
        'puzzle #1 "Fish": answer/rivals repeat SKATE',
      ]),
    );
    const r2 = withEdit((f) => {
      f.puzzles[0].groups[1].rivals = ['PERCH'];
      (f.puzzles[0].groups[2] as { rivals: unknown }).rivals = 'STONE';
      (f.puzzles[0].groups[3] as { answer: unknown }).answer = 7;
    });
    expect(r2.errors).toEqual(
      expect.arrayContaining([
        'puzzle #1 "Musical instruments": "PERCH" is also a card in this puzzle',
        'puzzle #1 "Things you can cast": rivals must be an array of strings',
        'puzzle #1 "___ paper": answer "" must match ^[A-Z]{5}$',
      ]),
    );
  });

  it('5. requires an 8-letter uppercase wheel', () => {
    const r = withEdit((f) => {
      f.puzzles[0].groups[0].wheel = 'HSTRALK';
      (f.puzzles[0].groups[1] as { wheel: unknown }).wheel = null;
    });
    expect(r.errors).toContain('puzzle #1 "Fish": wheel "HSTRALK" must match ^[A-Z]{8}$');
    expect(r.errors).toContain('puzzle #1 "Musical instruments": wheel "" must match ^[A-Z]{8}$');
    expect(r.rows[0].wheelWords).toBe(0);
  });

  it('6. requires the answer and rivals to be formable from the wheel', () => {
    const r = withEdit((f) => {
      f.puzzles[0].groups[0].rivals = ['SHARP'];
    });
    expect(r.errors).toContain('puzzle #1 "Fish": "SHARP" cannot be formed from wheel HSTRALKE');
  });

  it('7. rejects a wheel that spells a target clockwise, and warns counter-clockwise', () => {
    const r = withEdit((f) => {
      f.puzzles[0].groups[0].wheel = 'RKTELSHA'; // SHA|RK wraps around
      f.puzzles[0].groups[1].wheel = 'NTALOIVP'; // VIOLA read counter-clockwise
    });
    expect(r.errors).toContain('puzzle #1 "Fish": wheel RKTELSHA spells "SHARK" clockwise');
    expect(r.warnings).toContain('puzzle #1 "Musical instruments": wheel NTALOIVP spells "VIOLA" counter-clockwise');
  });

  it('8. requires rivals at difficulty ≥ 2 and warns at difficulty 1', () => {
    const r = withEdit((f) => {
      f.puzzles[0].groups[0].rivals = [];
      f.puzzles[0].groups[1].rivals = [];
    });
    expect(r.errors).toContain('puzzle #1 "Musical instruments": difficulty 2 needs at least one rival');
    expect(r.warnings).toContain('puzzle #1 "Fish": difficulty-1 group has no rivals');
    const r2 = withEdit((f) => {
      (f.puzzles[0].groups[1] as { difficulty: unknown }).difficulty = 'two';
      f.puzzles[0].groups[1].rivals = [];
    });
    expect(r2.warnings).toContain('puzzle #1 "Musical instruments": difficulty-1 group has no rivals');
  });

  it('warns about answers reused across puzzles and thin wheels', () => {
    const r = withEdit((f) => {
      f.puzzles[1].groups[0].answer = 'SHARK';
      f.puzzles[1].groups[0].wheel = 'SHARKZZQ';
      f.puzzles[1].groups[0].rivals = [];
    });
    expect(r.warnings).toEqual(
      expect.arrayContaining([
        'puzzle #2 "Basic tastes": answer SHARK was already used in puzzle #1',
        expect.stringMatching(/^puzzle #2 "Basic tastes": wheel SHARKZZQ forms only \d+ dictionary words$/),
      ]),
    );
  });
});

describe('formatInfoTable', () => {
  it('lines up columns and shows a dash for no rivals', () => {
    const table = formatInfoTable([
      { puzzle: 1, difficulty: 1, category: 'Fish', answer: 'SHARK', rivals: [], wheelWords: 9 },
      { puzzle: 12, difficulty: 4, category: '___ paper', answer: 'GRAPH', rivals: ['SCRAP', 'PARCH'], wheelWords: 88 },
    ]);
    expect(table.split('\n')).toEqual([
      'Puzzle  Diff  Category   Answer  Rivals        Wheel words',
      '------  ----  ---------  ------  ------------  -----------',
      '#1      1     Fish       SHARK   —             9',
      '#12     4     ___ paper  GRAPH   SCRAP, PARCH  88',
    ]);
  });
});
