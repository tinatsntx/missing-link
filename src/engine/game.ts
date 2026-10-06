import { hashString, mulberry32, seededShuffleChanged, shuffleWith } from './rng.ts';
import { scoreGuess } from './scoring.ts';
import type {
  Action,
  GameContext,
  GameEvent,
  GameState,
  Group,
  GroupProgress,
  GuessRow,
  InvalidReason,
  LinkAttempt,
  LinkResult,
  Puzzle,
} from './types.ts';
import { GROUP_SIZE, MAX_GUESSES, WHEEL_SIZE, WORD_LENGTH } from './types.ts';
import { canForm, dragTile, pressTile, spell, tileForLetter } from './wheel.ts';

export interface Transition {
  state: GameState;
  events: GameEvent[];
}

/* ------------------------------------------------------------------ */
/* Setup                                                               */
/* ------------------------------------------------------------------ */

const COLUMNS = 4;

/** Which `puzzle.groups` index a card belongs to, or -1. */
export function groupOfCard(puzzle: Puzzle, card: string): number {
  return puzzle.groups.findIndex((g) => g.cards.includes(card));
}

/** True if any group has all of its cards in one row of the 4-column grid. */
export function hasGroupInOneRow(puzzle: Puzzle, order: readonly string[]): boolean {
  return puzzle.groups.some((g) => {
    const rows = new Set(g.cards.map((c) => Math.floor(order.indexOf(c) / COLUMNS)));
    return rows.size === 1;
  });
}

/**
 * Deterministic starting order for a puzzle number: a seeded shuffle that is
 * re-drawn until no group sits entirely in one row. A refresh shows the same board.
 */
export function initialOrder(puzzle: Puzzle, number: number, maxDraws = 200): string[] {
  const cards = puzzle.groups.flatMap((g) => g.cards);
  const random = mulberry32(hashString(`missing-link#${number}`));
  for (let attempt = 0; attempt < maxDraws; attempt++) {
    const order = shuffleWith(cards, random);
    if (!hasGroupInOneRow(puzzle, order)) return order;
  }
  // Fallback (practically unreachable): deal one card from each group per row.
  return interleave(puzzle);
}

/** One card from each group per row, so no group can share a row. */
export function interleave(puzzle: Puzzle): string[] {
  const out: string[] = [];
  for (let i = 0; i < GROUP_SIZE; i++) for (const g of puzzle.groups) out.push(g.cards[i]);
  return out;
}

export function identityWheel(size = WHEEL_SIZE): number[] {
  return Array.from({ length: size }, (_, i) => i);
}

export function newGame(puzzle: Puzzle, number: number): GameState {
  return {
    v: 1,
    number,
    order: initialOrder(puzzle, number),
    selected: [],
    attempts: [],
    groups: [],
    active: null,
    input: [],
    wheelOrder: [],
  };
}

/* ------------------------------------------------------------------ */
/* Selectors                                                           */
/* ------------------------------------------------------------------ */

export function linkedCards(state: GameState, puzzle: Puzzle): Set<string> {
  return new Set(state.groups.flatMap((p) => puzzle.groups[p.group].cards));
}

export function unlinkedCards(state: GameState, puzzle: Puzzle): string[] {
  const linked = linkedCards(state, puzzle);
  return state.order.filter((c) => !linked.has(c));
}

export function mistakes(state: GameState): number {
  return state.attempts.filter((a) => !a.correct).length;
}

export function progressFor(state: GameState, group: number): GroupProgress | undefined {
  return state.groups.find((p) => p.group === group);
}

export function activeProgress(state: GameState): GroupProgress | undefined {
  return state.active === null ? undefined : progressFor(state, state.active);
}

export function isDone(p: GroupProgress): boolean {
  return p.status !== 'solving';
}

export function doneCount(state: GameState): number {
  return state.groups.filter(isDone).length;
}

/** All four groups linked and finished (solved or assisted). */
export function isComplete(state: GameState, puzzle: Puzzle): boolean {
  return state.groups.length === puzzle.groups.length && state.groups.every(isDone);
}

/** The results screen shows once everything is finished and the panel is closed. */
export function isFinished(state: GameState, puzzle: Puzzle): boolean {
  return isComplete(state, puzzle) && state.active === null;
}

export function canLink(state: GameState): boolean {
  return state.active === null && state.selected.length === GROUP_SIZE;
}

export function guessRows(progress: GroupProgress, group: Group): GuessRow[] {
  return progress.guesses.map((word) => ({ word, score: scoreGuess(word, group.answer) }));
}

/** The in-progress word for the open panel. */
export function currentWord(state: GameState, puzzle: Puzzle): string {
  if (state.active === null) return '';
  return spell(puzzle.groups[state.active].wheel, state.input);
}

export interface ResultSummary {
  /** Solved without a hint or assist (0–4). */
  solvedClean: number;
  /** Total word guesses across all groups (an assisted group counts its 6). */
  totalGuesses: number;
  wrongLinks: number;
  hintsUsed: number;
  assisted: number;
}

export function summarize(state: GameState): ResultSummary {
  return {
    solvedClean: state.groups.filter((p) => p.status === 'solved' && !p.hinted).length,
    totalGuesses: state.groups.reduce((n, p) => n + p.guesses.length, 0),
    wrongLinks: mistakes(state),
    hintsUsed: state.groups.filter((p) => p.hinted).length,
    assisted: state.groups.filter((p) => p.status === 'assisted').length,
  };
}

/* ------------------------------------------------------------------ */
/* Rules                                                               */
/* ------------------------------------------------------------------ */

/** Sorted copy, so a trio is the same attempt in any order. */
export function trioKey(cards: readonly string[]): string {
  return [...cards].sort().join('|');
}

/** Judge a trio without changing state. */
export function judgeLink(
  puzzle: Puzzle,
  attempts: readonly LinkAttempt[],
  cards: readonly string[],
): { result: LinkResult; group?: number } {
  const groups = cards.map((c) => groupOfCard(puzzle, c));
  if (groups.every((g) => g === groups[0]) && groups[0] !== -1) {
    return { result: 'correct', group: groups[0] };
  }
  const key = trioKey(cards);
  if (attempts.some((a) => !a.correct && trioKey(a.cards) === key)) {
    return { result: 'alreadyTried' };
  }
  const counts = new Map<number, number>();
  for (const g of groups) counts.set(g, (counts.get(g) ?? 0) + 1);
  const oneAway = [...counts.entries()].some(([g, n]) => g !== -1 && n === GROUP_SIZE - 1);
  return { result: oneAway ? 'oneAway' : 'wrong' };
}

/**
 * Check a guess before it is consumed (SPEC §2.2). Returns null when valid.
 * Order: length, formable from the wheel, dictionary, then repeat.
 */
export function validateGuess(
  word: string,
  group: Group,
  validWords: ReadonlySet<string>,
  previous: readonly string[] = [],
): InvalidReason | null {
  const w = word.toUpperCase();
  if (w.length !== WORD_LENGTH) return 'length';
  if (!canForm(w, group.wheel)) return 'wheel';
  if (!validWords.has(w)) return 'dictionary';
  if (previous.includes(w)) return 'repeat';
  return null;
}

/* ------------------------------------------------------------------ */
/* Reducer                                                             */
/* ------------------------------------------------------------------ */

const NOTHING = (state: GameState): Transition => ({ state, events: [] });

/** Pure state transition that also reports what happened. */
export function transition(ctx: GameContext, state: GameState, action: Action): Transition {
  const { puzzle } = ctx;
  switch (action.type) {
    case 'card/toggle': {
      if (state.active !== null) return NOTHING(state);
      if (!unlinkedCards(state, puzzle).includes(action.card)) return NOTHING(state);
      if (state.selected.includes(action.card)) {
        return NOTHING({ ...state, selected: state.selected.filter((c) => c !== action.card) });
      }
      if (state.selected.length >= GROUP_SIZE) return NOTHING(state);
      return NOTHING({ ...state, selected: [...state.selected, action.card] });
    }

    case 'card/deselectAll': {
      if (state.active !== null || state.selected.length === 0) return NOTHING(state);
      return NOTHING({ ...state, selected: [] });
    }

    case 'card/shuffle': {
      if (state.active !== null) return NOTHING(state);
      const linked = linkedCards(state, puzzle);
      const free = state.order.filter((c) => !linked.has(c));
      const shuffled = seededShuffleChanged(free, action.seed);
      let k = 0;
      const order = state.order.map((c) => (linked.has(c) ? c : shuffled[k++]));
      return NOTHING({ ...state, order });
    }

    case 'link':
      return link(ctx, state);

    case 'input/press':
    case 'input/drag': {
      const group = solvingGroup(state, puzzle);
      if (!group) return NOTHING(state);
      const next =
        action.type === 'input/press'
          ? pressTile(state.input, action.tile, group.wheel.length)
          : dragTile(state.input, action.tile, group.wheel.length);
      return NOTHING(sameList(next, state.input) ? state : { ...state, input: next });
    }

    case 'input/type': {
      const group = solvingGroup(state, puzzle);
      const letter = action.letter.toUpperCase();
      if (!group || !/^[A-Z]$/.test(letter)) return NOTHING(state);
      if (state.input.length >= WORD_LENGTH) return NOTHING(state);
      const tile = tileForLetter(group.wheel, state.input, letter, state.wheelOrder);
      if (tile === null) return { state, events: [{ type: 'inputRejected', letter }] };
      return NOTHING({ ...state, input: [...state.input, tile] });
    }

    case 'input/delete': {
      if (!solvingGroup(state, puzzle) || state.input.length === 0) return NOTHING(state);
      return NOTHING({ ...state, input: state.input.slice(0, -1) });
    }

    case 'input/clear': {
      if (state.input.length === 0) return NOTHING(state);
      return NOTHING({ ...state, input: [] });
    }

    case 'wheel/shuffle': {
      if (state.active === null) return NOTHING(state);
      return NOTHING({ ...state, wheelOrder: seededShuffleChanged(state.wheelOrder, action.seed) });
    }

    case 'guess/submit':
      return submitGuess(ctx, state, action.discardInvalid === true);

    case 'hint': {
      const progress = activeProgress(state);
      if (!progress || progress.status !== 'solving' || progress.hinted) return NOTHING(state);
      const group = puzzle.groups[progress.group];
      return {
        state: updateProgress(state, progress.group, { hinted: true }),
        events: [{ type: 'hint', group: progress.group, category: group.category }],
      };
    }

    case 'panel/close': {
      const progress = activeProgress(state);
      if (!progress || progress.status === 'solving') return NOTHING(state);
      return settle(ctx, { ...state, active: null, input: [], wheelOrder: [] });
    }
  }
}

/** Convenience reducer bound to a puzzle, for useReducer-style callers. */
export function createReducer(ctx: GameContext): (state: GameState, action: Action) => GameState {
  return (state, action) => transition(ctx, state, action).state;
}

function link(ctx: GameContext, state: GameState): Transition {
  const { puzzle } = ctx;
  if (!canLink(state)) return NOTHING(state);
  const cards = state.selected.slice();
  const verdict = judgeLink(puzzle, state.attempts, cards);

  if (verdict.result === 'alreadyTried') {
    return { state, events: [{ type: 'link', result: 'alreadyTried', cards }] };
  }

  const attempt: LinkAttempt = { cards: [...cards].sort(), correct: verdict.result === 'correct' };
  if (verdict.result !== 'correct' || verdict.group === undefined) {
    return {
      state: { ...state, attempts: [...state.attempts, attempt] },
      events: [{ type: 'link', result: verdict.result, cards }],
    };
  }

  const g = verdict.group;
  return {
    state: openGroup({ ...state, attempts: [...state.attempts, attempt] }, g, false),
    events: [{ type: 'link', result: 'correct', cards: puzzle.groups[g].cards.slice(), group: g }],
  };
}

function openGroup(state: GameState, group: number, auto: boolean): GameState {
  const progress: GroupProgress = { group, guesses: [], hinted: false, status: 'solving', auto };
  return {
    ...state,
    selected: [],
    groups: [...state.groups, progress],
    active: group,
    input: [],
    wheelOrder: identityWheel(),
  };
}

function submitGuess(ctx: GameContext, state: GameState, discardInvalid: boolean): Transition {
  const progress = activeProgress(state);
  if (!progress || progress.status !== 'solving') return NOTHING(state);
  const group = ctx.puzzle.groups[progress.group];
  const word = spell(group.wheel, state.input);

  const reason = validateGuess(word, group, ctx.validWords, progress.guesses);
  if (reason) {
    return {
      state: discardInvalid && state.input.length > 0 ? { ...state, input: [] } : state,
      events: [{ type: 'invalidGuess', reason, word }],
    };
  }

  const guesses = [...progress.guesses, word];
  const solved = word === group.answer;
  const status = solved ? 'solved' : guesses.length >= MAX_GUESSES ? 'assisted' : 'solving';
  const events: GameEvent[] = [
    {
      type: 'guess',
      group: progress.group,
      word,
      score: scoreGuess(word, group.answer),
      row: guesses.length - 1,
      rival: group.rivals.includes(word),
    },
  ];
  if (status === 'solved') events.push({ type: 'solved', group: progress.group, guesses: guesses.length });
  if (status === 'assisted') events.push({ type: 'assisted', group: progress.group, answer: group.answer });

  return {
    state: { ...updateProgress(state, progress.group, { guesses, status }), input: [] },
    events,
  };
}

/**
 * Apply automatic follow-ups once the board is idle: when three groups are
 * finished, the last three cards link themselves and their panel opens.
 */
export function settle(ctx: GameContext, state: GameState): Transition {
  const { puzzle } = ctx;
  if (state.active !== null) return NOTHING(state);
  const remaining = puzzle.groups.length - state.groups.length;
  if (remaining === 1 && state.groups.every(isDone)) {
    const last = puzzle.groups.findIndex((_, i) => !progressFor(state, i));
    return {
      state: openGroup(state, last, true),
      events: [{ type: 'autoLink', group: last, cards: puzzle.groups[last].cards.slice() }],
    };
  }
  if (isComplete(state, puzzle)) return { state, events: [{ type: 'complete' }] };
  return NOTHING(state);
}

function solvingGroup(state: GameState, puzzle: Puzzle): Group | undefined {
  const progress = activeProgress(state);
  return progress && progress.status === 'solving' ? puzzle.groups[progress.group] : undefined;
}

function updateProgress(state: GameState, group: number, patch: Partial<GroupProgress>): GameState {
  return { ...state, groups: state.groups.map((p) => (p.group === group ? { ...p, ...patch } : p)) };
}

function sameList(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/* ------------------------------------------------------------------ */
/* Persistence                                                         */
/* ------------------------------------------------------------------ */

/**
 * Rebuild a saved game, rejecting anything that does not fit this puzzle.
 * Returns null for missing or invalid data so the caller can start fresh.
 */
export function restoreGame(raw: unknown, ctx: GameContext, number: number): GameState | null {
  const { puzzle } = ctx;
  if (!isRecord(raw) || raw.v !== 1 || raw.number !== number) return null;

  const allCards = puzzle.groups.flatMap((g) => g.cards);
  const order = raw.order;
  if (!isStringArray(order) || order.length !== allCards.length) return null;
  if (new Set(order).size !== order.length || !allCards.every((c) => order.includes(c))) return null;

  const groups: GroupProgress[] = [];
  if (!Array.isArray(raw.groups) || raw.groups.length > puzzle.groups.length) return null;
  for (const item of raw.groups as unknown[]) {
    const p = restoreProgress(item, puzzle);
    if (!p || groups.some((q) => q.group === p.group)) return null;
    groups.push(p);
  }
  const solving = groups.filter((p) => p.status === 'solving');
  if (solving.length > 1) return null;

  const attempts: LinkAttempt[] = [];
  if (!Array.isArray(raw.attempts)) return null;
  for (const item of raw.attempts as unknown[]) {
    if (!isRecord(item) || typeof item.correct !== 'boolean' || !isStringArray(item.cards)) return null;
    if (item.cards.length !== GROUP_SIZE || !item.cards.every((c) => allCards.includes(c))) return null;
    attempts.push({ cards: [...item.cards].sort(), correct: item.correct });
  }

  // The open panel must be the one group still being solved, or a finished
  // group whose result is still showing.
  let active: number | null = null;
  if (raw.active !== null && raw.active !== undefined) {
    if (typeof raw.active !== 'number' || !groups.some((p) => p.group === raw.active)) return null;
    active = raw.active;
  }
  if (solving.length === 1 && active !== solving[0].group) active = solving[0].group;

  const linked = new Set(groups.flatMap((p) => puzzle.groups[p.group].cards));
  const selected = isStringArray(raw.selected)
    ? raw.selected.filter((c, i, arr) => order.includes(c) && !linked.has(c) && arr.indexOf(c) === i)
    : [];

  let input: number[] = [];
  let wheelOrder: number[] = [];
  if (active !== null) {
    const size = puzzle.groups[active].wheel.length;
    wheelOrder = isPermutation(raw.wheelOrder, size) ? raw.wheelOrder : identityWheel(size);
    const inp = raw.input;
    const solvingActive = groups.some((p) => p.group === active && p.status === 'solving');
    if (
      solvingActive &&
      Array.isArray(inp) &&
      inp.length <= WORD_LENGTH &&
      inp.every((t) => Number.isInteger(t) && t >= 0 && t < size) &&
      new Set(inp).size === inp.length
    ) {
      input = inp as number[];
    }
  }

  const state: GameState = {
    v: 1,
    number,
    order: order.slice(),
    selected: active === null ? selected.slice(0, GROUP_SIZE) : [],
    attempts,
    groups,
    active,
    input,
    wheelOrder,
  };
  return settle(ctx, state).state;
}

function restoreProgress(raw: unknown, puzzle: Puzzle): GroupProgress | null {
  if (!isRecord(raw)) return null;
  const g = raw.group;
  if (typeof g !== 'number' || !Number.isInteger(g) || g < 0 || g >= puzzle.groups.length) return null;
  const group = puzzle.groups[g];
  const guesses = raw.guesses;
  if (!isStringArray(guesses) || guesses.length > MAX_GUESSES) return null;
  if (!guesses.every((w) => /^[A-Z]{5}$/.test(w))) return null;
  // Recompute the status from the guesses instead of trusting the stored value.
  const solvedAt = guesses.indexOf(group.answer);
  if (solvedAt !== -1 && solvedAt !== guesses.length - 1) return null;
  const status = solvedAt !== -1 ? 'solved' : guesses.length >= MAX_GUESSES ? 'assisted' : 'solving';
  if (raw.status !== status) return null;
  return {
    group: g,
    guesses: guesses.slice(),
    hinted: raw.hinted === true,
    status,
    auto: raw.auto === true,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}

function isPermutation(value: unknown, size: number): value is number[] {
  if (!Array.isArray(value) || value.length !== size) return false;
  const seen = new Set(value);
  return seen.size === size && value.every((v) => Number.isInteger(v) && v >= 0 && v < size);
}
