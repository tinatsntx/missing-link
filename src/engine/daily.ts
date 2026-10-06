import type { Puzzle, PuzzleFile } from './types.ts';

const MS_PER_DAY = 86_400_000;

/** Parse "YYYY-MM-DD" into a day count that ignores time zones and DST. */
function dayIndex(year: number, monthIndex: number, day: number): number {
  return Math.round(Date.UTC(year, monthIndex, day) / MS_PER_DAY);
}

function parseIsoDate(iso: string): [number, number, number] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) throw new Error(`Invalid date "${iso}", expected YYYY-MM-DD`);
  return [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
}

/**
 * Puzzle number for the player's local calendar date: #1 on the epoch date,
 * #2 the next day, and so on. Dates before the epoch clamp to #1.
 */
export function puzzleNumberForDate(date: Date, epoch: string): number {
  const [y, m, d] = parseIsoDate(epoch);
  const today = dayIndex(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.max(1, today - dayIndex(y, m, d) + 1);
}

/** Map a displayed puzzle number onto stored content, cycling past the end. */
export function contentIndexForNumber(number: number, count: number): number {
  if (count < 1) throw new Error('No puzzles available');
  return (number - 1) % count; // 0-based; content id is this + 1
}

/**
 * First value of a query parameter. Hand-rolled so the engine needs no DOM
 * APIs (URLSearchParams is not part of the ES library).
 */
export function getQueryParam(search: string, name: string): string | null {
  const query = search.startsWith('?') ? search.slice(1) : search;
  for (const part of query.split('&')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const key = decode(eq === -1 ? part : part.slice(0, eq));
    if (key === name) return eq === -1 ? '' : decode(part.slice(eq + 1));
  }
  return null;
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text.replace(/\+/g, ' '));
  } catch {
    return text;
  }
}

/** Parse `?p=N`. Only positive integers count; anything else is ignored. */
export function parsePuzzleParam(search: string): number | null {
  const raw = getQueryParam(search, 'p')?.trim();
  if (raw === undefined || !/^\d{1,6}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= 1 ? n : null;
}

/** `?reset=1` (also accepts `true`/`yes`). */
export function parseResetParam(search: string): boolean {
  const raw = getQueryParam(search, 'reset');
  return raw !== null && /^(1|true|yes)$/i.test(raw.trim());
}

export interface ResolvedPuzzle {
  /** Displayed number; keeps counting up past the last stored puzzle. */
  number: number;
  /** Today's number from the date alone (used for streaks and the countdown). */
  todayNumber: number;
  puzzle: Puzzle;
  /** True when `?p=` chose the puzzle. */
  fromParam: boolean;
  /** True when `?reset=1` asked to clear saved state. */
  reset: boolean;
}

/** Decide which puzzle to show for a URL search string and local date. */
export function resolvePuzzle(search: string, date: Date, data: PuzzleFile): ResolvedPuzzle {
  const todayNumber = puzzleNumberForDate(date, data.epoch);
  const param = parsePuzzleParam(search);
  const number = param ?? todayNumber;
  const puzzle = data.puzzles[contentIndexForNumber(number, data.puzzles.length)];
  return { number, todayNumber, puzzle, fromParam: param !== null, reset: parseResetParam(search) };
}

/** Local calendar date on which a puzzle number is (or was) the daily puzzle. */
export function dateForPuzzleNumber(number: number, epoch: string): Date {
  const [y, m, d] = parseIsoDate(epoch);
  return new Date(y, m, d + (number - 1));
}

/** "#001" style label: zero-padded to at least 3 digits. */
export function formatPuzzleNumber(number: number): string {
  return String(number).padStart(3, '0');
}

/** Milliseconds from `now` until the next local midnight. */
export function msUntilLocalMidnight(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return Math.max(0, next.getTime() - now.getTime());
}

/** "HH:MM:SS" countdown text. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}
