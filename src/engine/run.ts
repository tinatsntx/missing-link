import { isComplete, newGame, summarize, transition } from './game.ts';
import { hashString } from './rng.ts';
import type { Action, GameContext, GameEvent, GameState, Puzzle } from './types.ts';

export type ReplayStep =
  | { kind: 'link'; cards: string[] }
  | { kind: 'guess'; word: string }
  | { kind: 'hint' }
  | { kind: 'close' };

export interface Run {
  fingerprint: string;
  startedAt: number;
  finishedAt: number | null;
  steps: ReplayStep[];
  /** Opaque server session; never printed in shares or telemetry. */
  token: string | null;
}

export function puzzleFingerprint(puzzle: Puzzle): string {
  return hashString(JSON.stringify(puzzle.groups)).toString(16);
}

export function startRun(puzzle: Puzzle, now: number): Run {
  return { fingerprint: puzzleFingerprint(puzzle), startedAt: now, finishedAt: null, steps: [], token: null };
}

export function recordMove(run: Run, action: Action, events: GameEvent[], next: GameState, puzzle: Puzzle, now: number): Run {
  if (run.finishedAt !== null) return run;
  const steps = [...run.steps];
  for (const event of events) {
    if (event.type === 'link' && event.result !== 'alreadyTried') steps.push({ kind: 'link', cards: event.cards });
    if (event.type === 'guess') steps.push({ kind: 'guess', word: event.word });
    if (event.type === 'hint') steps.push({ kind: 'hint' });
  }
  if (action.type === 'panel/close') steps.push({ kind: 'close' });
  return { ...run, steps, finishedAt: isComplete(next, puzzle) ? now : null };
}

export function elapsedMs(run: Run | null, now: number): number | null {
  return run ? Math.max(0, (run.finishedAt ?? now) - run.startedAt) : null;
}

export function formatElapsed(ms: number | null): string {
  if (ms === null) return '—';
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export function parseRun(value: unknown, puzzle: Puzzle, fingerprint = puzzleFingerprint(puzzle)): Run | null {
  if (!value || typeof value !== 'object') return null;
  const r = value as Run;
  if (r.fingerprint !== fingerprint || !Number.isFinite(r.startedAt) || r.startedAt < 0) return null;
  if (r.finishedAt !== null && (!Number.isFinite(r.finishedAt) || r.finishedAt < r.startedAt)) return null;
  if (!Array.isArray(r.steps) || r.steps.length > 1000) return null;
  if (r.token !== null && (typeof r.token !== 'string' || !/^[a-f0-9]{64}$/.test(r.token))) return null;
  for (const step of r.steps) if (!validStep(step)) return null;
  return r;
}

function validStep(value: unknown): value is ReplayStep {
  if (!value || typeof value !== 'object') return false;
  const step = value as ReplayStep;
  if (step.kind === 'close' || step.kind === 'hint') return true;
  if (step.kind === 'guess') return typeof step.word === 'string' && /^[A-Z]{5}$/.test(step.word);
  if (step.kind === 'link') return Array.isArray(step.cards) && step.cards.length === 3 &&
    step.cards.every(c => typeof c === 'string' && /^[A-Z]{2,8}$/.test(c)) && new Set(step.cards).size === 3;
  return false;
}

/** The server derives all score/assistance fields by replaying the actual game rules. */
export function replayRun(ctx: GameContext, number: number, input: unknown): GameState | null {
  if (!Array.isArray(input) || input.length > 1000) return null;
  let state = newGame(ctx.puzzle, number);
  for (const raw of input as unknown[]) {
    if (!validStep(raw) || isComplete(state, ctx.puzzle)) return null;
    if (raw.kind === 'link') {
      if (state.active !== null) return null;
      state = transition(ctx, state, { type: 'card/deselectAll' }).state;
      for (const card of raw.cards) state = transition(ctx, state, { type: 'card/toggle', card }).state;
      const result = transition(ctx, state, { type: 'link' });
      if (!result.events.some(e => e.type === 'link' && e.result !== 'alreadyTried')) return null;
      state = result.state;
    } else if (raw.kind === 'guess') {
      state = transition(ctx, state, { type: 'input/clear' }).state;
      for (const letter of raw.word) state = transition(ctx, state, { type: 'input/type', letter }).state;
      const result = transition(ctx, state, { type: 'guess/submit' });
      if (!result.events.some(e => e.type === 'guess' && e.word === raw.word)) return null;
      state = result.state;
    } else {
      const result = transition(ctx, state, { type: raw.kind === 'hint' ? 'hint' : 'panel/close' });
      if (result.state === state) return null;
      state = result.state;
    }
  }
  return state;
}

export function rankDivision(state: GameState): 'unassisted' | 'helped' {
  return state.groups.some(g => g.hinted || g.status === 'assisted') ? 'helped' : 'unassisted';
}

/** Counts only; never includes words, nicknames, or pointer/keyboard paths. */
export function playMetrics(state: GameState, puzzle: Puzzle) {
  return {
    complete: isComplete(state, puzzle),
    ...summarize(state),
    groups: state.groups.map(g => ({
      key: puzzleFingerprint({ id: 0, groups: [puzzle.groups[g.group]] }),
      difficulty: puzzle.groups[g.group].difficulty,
      complete: g.status !== 'solving',
      guesses: g.guesses.length,
      hinted: g.hinted,
      assisted: g.status === 'assisted',
    })),
  };
}
