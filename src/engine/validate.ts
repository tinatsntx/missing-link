import { canForm, wheelSpells } from './wheel.ts';

/**
 * Puzzle-data validation (SPEC §3.1). Pure: the CLI in
 * scripts/validate-puzzles.ts reads the files and prints the report.
 * Input is `unknown` because the JSON is hand-authored and may be malformed.
 */

export interface InfoRow {
  puzzle: number;
  difficulty: number;
  category: string;
  answer: string;
  rivals: string[];
  /** Dictionary words formable from the wheel. */
  wheelWords: number;
}

export interface ValidationReport {
  errors: string[];
  warnings: string[];
  rows: InfoRow[];
}

export const MIN_WHEEL_WORDS = 10;

const UPPER_WORD = /^[A-Z]+$/;
const FIVE = /^[A-Z]{5}$/;
const EIGHT = /^[A-Z]{8}$/;

export function validatePuzzleFile(data: unknown, dictionary: readonly string[]): ValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const rows: InfoRow[] = [];
  const words = dictionary.map((w) => w.toUpperCase());

  if (!isRecord(data)) {
    return { errors: ['File is not a JSON object'], warnings, rows };
  }
  if (data.version !== 1) errors.push(`version must be 1 (got ${JSON.stringify(data.version)})`);
  if (typeof data.epoch !== 'string' || !isRealDate(data.epoch)) {
    errors.push(`epoch must be a real YYYY-MM-DD date (got ${JSON.stringify(data.epoch)})`);
  }
  if (!Array.isArray(data.puzzles) || data.puzzles.length === 0) {
    errors.push('puzzles must be a non-empty array');
    return { errors, warnings, rows };
  }

  const answersSeen = new Map<string, number>();

  data.puzzles.forEach((raw: unknown, index: number) => {
    const where = `puzzle[${index}]`;
    if (!isRecord(raw)) {
      errors.push(`${where}: not an object`);
      return;
    }
    // 1. Sequential ids from 1.
    if (raw.id !== index + 1) errors.push(`${where}: id must be ${index + 1} (got ${JSON.stringify(raw.id)})`);
    const pid = typeof raw.id === 'number' ? raw.id : index + 1;
    const at = `puzzle #${pid}`;

    // 2. Exactly 4 groups with difficulties {1,2,3,4}.
    const rawGroups: unknown = raw.groups;
    if (!Array.isArray(rawGroups)) {
      errors.push(`${at}: must have exactly 4 groups`);
      return;
    }
    if (rawGroups.length !== 4) errors.push(`${at}: must have exactly 4 groups (got ${rawGroups.length})`);
    const groups = (rawGroups as unknown[]).filter(isRecord);
    if (groups.length !== rawGroups.length) errors.push(`${at}: every group must be an object`);
    const diffs = groups.map((g) => g.difficulty).sort();
    if (JSON.stringify(diffs) !== JSON.stringify([1, 2, 3, 4])) {
      errors.push(`${at}: difficulties must be exactly {1,2,3,4} (got ${JSON.stringify(diffs)})`);
    }

    // 3. Cards: 3 per group, ^[A-Z]+$, unique across the puzzle.
    const allCards: string[] = [];
    for (const g of groups) {
      const gat = `${at} "${String(g.category)}"`;
      if (!isStringArray(g.cards) || g.cards.length !== 3) {
        errors.push(`${gat}: must have exactly 3 cards`);
      }
      for (const card of isStringArray(g.cards) ? g.cards : []) {
        if (!UPPER_WORD.test(card)) errors.push(`${gat}: card "${card}" must match ^[A-Z]+$`);
        allCards.push(card);
      }
      if (typeof g.category !== 'string' || !g.category.trim()) errors.push(`${gat}: category is required`);
      if (typeof g.explain !== 'string' || !g.explain.trim()) errors.push(`${gat}: explain is required`);
    }
    const dupes = allCards.filter((c, i) => allCards.indexOf(c) !== i);
    if (dupes.length) errors.push(`${at}: duplicate cards ${[...new Set(dupes)].join(', ')}`);

    for (const g of groups) {
      const gat = `${at} "${String(g.category)}"`;
      const answer = typeof g.answer === 'string' ? g.answer : '';
      const rivals = isStringArray(g.rivals) ? g.rivals : [];
      const wheel = typeof g.wheel === 'string' ? g.wheel : '';
      if (!isStringArray(g.rivals)) errors.push(`${gat}: rivals must be an array of strings`);

      // 4. Answer and rivals: 5 letters, unique within the group, not a card.
      if (!FIVE.test(answer)) errors.push(`${gat}: answer "${answer}" must match ^[A-Z]{5}$`);
      for (const r of rivals) if (!FIVE.test(r)) errors.push(`${gat}: rival "${r}" must match ^[A-Z]{5}$`);
      const targets = [answer, ...rivals];
      const repeated = targets.filter((w, i) => targets.indexOf(w) !== i);
      if (repeated.length) errors.push(`${gat}: answer/rivals repeat ${[...new Set(repeated)].join(', ')}`);
      for (const w of targets) {
        if (allCards.includes(w)) errors.push(`${gat}: "${w}" is also a card in this puzzle`);
      }

      // 5. Wheel: 8 uppercase letters.
      if (!EIGHT.test(wheel)) errors.push(`${gat}: wheel "${wheel}" must match ^[A-Z]{8}$`);

      if (EIGHT.test(wheel)) {
        for (const w of targets.filter((t) => FIVE.test(t))) {
          // 6. Formable from the wheel as a multiset.
          if (!canForm(w, wheel)) errors.push(`${gat}: "${w}" cannot be formed from wheel ${wheel}`);
          // 7. Not spelled as a contiguous run in display order (with wrap-around).
          if (wheelSpells(wheel, w)) errors.push(`${gat}: wheel ${wheel} spells "${w}" clockwise`);
          // Extra: reading counter-clockwise gives it away too (warning only).
          else if (wheelSpells([...wheel].reverse().join(''), w)) {
            warnings.push(`${gat}: wheel ${wheel} spells "${w}" counter-clockwise`);
          }
        }
      }

      // 8. Difficulty ≥ 2 needs at least one rival; difficulty 1 should have one.
      const difficulty = typeof g.difficulty === 'number' ? g.difficulty : 0;
      if (rivals.length === 0) {
        if (difficulty >= 2) errors.push(`${gat}: difficulty ${difficulty} needs at least one rival`);
        else warnings.push(`${gat}: difficulty-1 group has no rivals`);
      }

      if (FIVE.test(answer)) {
        const first = answersSeen.get(answer);
        if (first !== undefined) {
          warnings.push(`${gat}: answer ${answer} was already used in puzzle #${first}`);
        } else {
          answersSeen.set(answer, pid);
        }
      }

      const wheelWords = EIGHT.test(wheel) ? words.filter((w) => canForm(w, wheel)).length : 0;
      if (EIGHT.test(wheel) && wheelWords < MIN_WHEEL_WORDS) {
        warnings.push(`${gat}: wheel ${wheel} forms only ${wheelWords} dictionary words`);
      }
      rows.push({
        puzzle: pid,
        difficulty,
        category: String(g.category),
        answer,
        rivals,
        wheelWords,
      });
    }
  });

  return { errors, warnings, rows };
}

/** Plain-text table for the CLI. */
export function formatInfoTable(rows: readonly InfoRow[]): string {
  const header = ['Puzzle', 'Diff', 'Category', 'Answer', 'Rivals', 'Wheel words'];
  const body = rows.map((r) => [
    `#${r.puzzle}`,
    String(r.difficulty),
    r.category,
    r.answer,
    r.rivals.join(', ') || '—',
    String(r.wheelWords),
  ]);
  const widths = header.map((h, i) => Math.max(h.length, ...body.map((row) => row[i].length)));
  const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i])).join('  ').trimEnd();
  return [line(header), line(widths.map((w) => '-'.repeat(w))), ...body.map(line)].join('\n');
}

function isRealDate(text: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}
