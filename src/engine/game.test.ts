import { describe, expect, it } from 'vitest';
import { ctxFor, puzzleFile } from './__fixtures__/data.ts';
import {
  activeProgress,
  canLink,
  createReducer,
  currentWord,
  doneCount,
  groupOfCard,
  guessRows,
  hasGroupInOneRow,
  initialOrder,
  interleave,
  isComplete,
  isFinished,
  judgeLink,
  linkedCards,
  mistakes,
  newGame,
  restoreGame,
  settle,
  summarize,
  transition,
  trioKey,
  unlinkedCards,
  validateGuess,
} from './game.ts';
import { buildShareText } from './share.ts';
import type { Action, GameContext, GameEvent, GameState } from './types.ts';

/* Helpers ----------------------------------------------------------- */

interface Run {
  state: GameState;
  events: GameEvent[];
}

function run(ctx: GameContext, state: GameState, actions: Action[]): Run {
  const events: GameEvent[] = [];
  for (const action of actions) {
    const t = transition(ctx, state, action);
    state = t.state;
    events.push(...t.events);
  }
  return { state, events };
}

const select = (...cards: string[]): Action[] => cards.map((card) => ({ type: 'card/toggle', card }));
const linkTrio = (...cards: string[]): Action[] => [...select(...cards), { type: 'link' }];
const type = (word: string): Action[] => [...word].map((letter) => ({ type: 'input/type', letter }));
const guess = (word: string): Action[] => [...type(word), { type: 'guess/submit' }];

const ctx1 = ctxFor(1);
const P1 = ctx1.puzzle;
const fresh = () => newGame(P1, 1);

// Puzzle 1 groups: 0 Fish (SHARK), 1 Instruments (VIOLA), 2 Cast (DOUBT), 3 ___ paper (GRAPH)
const FISH = ['BASS', 'PERCH', 'SOLE'];
const MUSIC = ['HARP', 'ORGAN', 'FLUTE'];
const CAST = ['VOTE', 'SHADOW', 'SPELL'];
const PAPER = ['WALL', 'NEWS', 'SAND'];

/* Setup --------------------------------------------------------------- */

describe('new game', () => {
  it('starts on the board with nothing linked', () => {
    const s = fresh();
    expect(s).toMatchObject({ v: 1, number: 1, selected: [], attempts: [], groups: [], active: null });
    expect([...s.order].sort()).toEqual([...FISH, ...MUSIC, ...CAST, ...PAPER].sort());
  });

  it('uses a deterministic seeded order keyed on the puzzle number', () => {
    expect(newGame(P1, 1).order).toEqual(newGame(P1, 1).order);
    expect(newGame(P1, 1).order).not.toEqual(newGame(P1, 8).order);
  });

  it('never puts a whole group in one row, for every puzzle and many days', () => {
    for (let n = 1; n <= 60; n++) {
      const puzzle = puzzleFile.puzzles[(n - 1) % puzzleFile.puzzles.length];
      expect(hasGroupInOneRow(puzzle, initialOrder(puzzle, n))).toBe(false);
    }
  });

  it('falls back to dealing one card per group per row', () => {
    const order = initialOrder(P1, 1, 0);
    expect(order).toEqual(interleave(P1));
    expect(hasGroupInOneRow(P1, order)).toBe(false);
  });

  it('detects a group sitting in one row', () => {
    const rowed = [...FISH, 'HARP', ...MUSIC.slice(1), ...CAST, ...PAPER];
    expect(hasGroupInOneRow(P1, rowed)).toBe(true);
  });

  it('maps cards to groups', () => {
    expect(groupOfCard(P1, 'PERCH')).toBe(0);
    expect(groupOfCard(P1, 'SAND')).toBe(3);
    expect(groupOfCard(P1, 'NOPE')).toBe(-1);
  });
});

/* Board ----------------------------------------------------------------- */

describe('selecting cards', () => {
  it('toggles selection and allows at most three', () => {
    let { state } = run(ctx1, fresh(), select('BASS', 'HARP', 'VOTE', 'WALL'));
    expect(state.selected).toEqual(['BASS', 'HARP', 'VOTE']);
    ({ state } = run(ctx1, state, select('HARP')));
    expect(state.selected).toEqual(['BASS', 'VOTE']);
    expect(canLink(state)).toBe(false);
    ({ state } = run(ctx1, state, select('WALL')));
    expect(canLink(state)).toBe(true);
  });

  it('ignores unknown cards and clears with Deselect all', () => {
    let { state } = run(ctx1, fresh(), [...select('NOPE', 'BASS'), { type: 'card/deselectAll' }]);
    expect(state.selected).toEqual([]);
    const same = transition(ctx1, state, { type: 'card/deselectAll' });
    expect(same.state).toBe(state);
    ({ state } = run(ctx1, state, [{ type: 'link' }]));
    expect(state.attempts).toEqual([]);
  });

  it('shuffles only unlinked cards, deterministically, and always changes the order', () => {
    const { state: linked } = run(ctx1, fresh(), [
      ...linkTrio(...FISH),
      ...guess('SHARK'),
      { type: 'panel/close' },
    ]);
    const a = transition(ctx1, linked, { type: 'card/shuffle', seed: 5 }).state;
    const b = transition(ctx1, linked, { type: 'card/shuffle', seed: 5 }).state;
    expect(a.order).toEqual(b.order);
    expect(a.order).not.toEqual(linked.order);
    for (const card of FISH) expect(a.order.indexOf(card)).toBe(linked.order.indexOf(card));
    expect([...unlinkedCards(a, P1)].sort()).toEqual([...unlinkedCards(linked, P1)].sort());
  });
});

describe('linking', () => {
  it('locks a correct trio, opens its solve panel and hides nothing else', () => {
    const { state, events } = run(ctx1, fresh(), linkTrio('SOLE', 'BASS', 'PERCH'));
    expect(state.active).toBe(0);
    expect(state.selected).toEqual([]);
    expect(state.groups).toEqual([{ group: 0, guesses: [], hinted: false, status: 'solving', auto: false }]);
    expect(state.attempts).toEqual([{ cards: ['BASS', 'PERCH', 'SOLE'], correct: true }]);
    expect(state.wheelOrder).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(events).toEqual([{ type: 'link', result: 'correct', cards: FISH, group: 0 }]);
    expect([...linkedCards(state, P1)].sort()).toEqual([...FISH].sort());
    expect(mistakes(state)).toBe(0);
  });

  it('counts a wrong trio as a mistake and keeps the selection', () => {
    const { state, events } = run(ctx1, fresh(), linkTrio('BASS', 'HARP', 'VOTE'));
    expect(mistakes(state)).toBe(1);
    expect(state.selected).toEqual(['BASS', 'HARP', 'VOTE']);
    expect(state.active).toBeNull();
    expect(events).toEqual([{ type: 'link', result: 'wrong', cards: ['BASS', 'HARP', 'VOTE'] }]);
  });

  it('says "one away" when exactly two cards share a group', () => {
    const { state, events } = run(ctx1, fresh(), linkTrio('BASS', 'PERCH', 'HARP'));
    expect(events[0]).toMatchObject({ type: 'link', result: 'oneAway' });
    expect(mistakes(state)).toBe(1);
  });

  it('does not count the same wrong trio twice, in any order', () => {
    const { state, events } = run(ctx1, fresh(), [
      ...linkTrio('BASS', 'PERCH', 'HARP'),
      { type: 'card/deselectAll' },
      ...linkTrio('HARP', 'BASS', 'PERCH'),
    ]);
    expect(events.map((e) => (e.type === 'link' ? e.result : e.type))).toEqual(['oneAway', 'alreadyTried']);
    expect(mistakes(state)).toBe(1);
    expect(state.attempts).toHaveLength(1);
  });

  it('judges trios without state', () => {
    expect(judgeLink(P1, [], ['WALL', 'NEWS', 'SAND'])).toEqual({ result: 'correct', group: 3 });
    expect(judgeLink(P1, [], ['WALL', 'NEWS', 'HARP'])).toEqual({ result: 'oneAway' });
    expect(judgeLink(P1, [], ['WALL', 'BASS', 'HARP'])).toEqual({ result: 'wrong' });
    expect(judgeLink(P1, [], ['X', 'Y', 'Z'])).toEqual({ result: 'wrong' });
    expect(trioKey(['C', 'A', 'B'])).toBe('A|B|C');
  });

  it('makes the board inert while a solve panel is open', () => {
    const { state } = run(ctx1, fresh(), linkTrio(...FISH));
    for (const action of [
      ...select('HARP'),
      { type: 'card/deselectAll' },
      { type: 'card/shuffle', seed: 1 },
      { type: 'link' },
    ] as Action[]) {
      expect(transition(ctx1, state, action).state).toBe(state);
    }
  });
});

/* Solve panel ------------------------------------------------------------- */

describe('building a guess on the wheel', () => {
  const open = () => run(ctx1, fresh(), linkTrio(...FISH)).state; // wheel HSTRALKE

  it('taps, drags, types, deletes and clears', () => {
    let s = open();
    s = run(ctx1, s, [
      { type: 'input/press', tile: 1 }, // S
      { type: 'input/drag', tile: 0 }, // H
      { type: 'input/drag', tile: 4 }, // A
      { type: 'input/drag', tile: 0 }, // back onto H → removes A
    ]).state;
    expect(currentWord(s, P1)).toBe('SH');
    s = run(ctx1, s, type('ark')).state;
    expect(currentWord(s, P1)).toBe('SHARK');
    s = run(ctx1, s, [{ type: 'input/delete' }]).state;
    expect(currentWord(s, P1)).toBe('SHAR');
    s = run(ctx1, s, [{ type: 'input/press', tile: 3 }]).state; // tap last (R) → undo
    expect(currentWord(s, P1)).toBe('SHA');
    s = run(ctx1, s, [{ type: 'input/clear' }]).state;
    expect(s.input).toEqual([]);
    expect(transition(ctx1, s, { type: 'input/clear' }).state).toBe(s);
    expect(transition(ctx1, s, { type: 'input/delete' }).state).toBe(s);
  });

  it('ignores presses that change nothing', () => {
    const s = run(ctx1, open(), [{ type: 'input/press', tile: 1 }, { type: 'input/press', tile: 0 }]).state;
    expect(transition(ctx1, s, { type: 'input/press', tile: 1 }).state).toBe(s);
    expect(transition(ctx1, s, { type: 'input/drag', tile: 0 }).state).toBe(s);
  });

  it('rejects typed letters that are not on the wheel or already used', () => {
    const s = open();
    expect(transition(ctx1, s, { type: 'input/type', letter: 'Z' }).events).toEqual([
      { type: 'inputRejected', letter: 'Z' },
    ]);
    const withS = run(ctx1, s, type('S')).state;
    expect(transition(ctx1, withS, { type: 'input/type', letter: 's' }).events).toEqual([
      { type: 'inputRejected', letter: 'S' },
    ]);
    // Non-letters and a full word are ignored silently.
    expect(transition(ctx1, s, { type: 'input/type', letter: '1' })).toEqual({ state: s, events: [] });
    const full = run(ctx1, s, type('SHARK')).state;
    expect(transition(ctx1, full, { type: 'input/type', letter: 'E' })).toEqual({ state: full, events: [] });
  });

  it('uses duplicate wheel letters one tile at a time', () => {
    // Puzzle 2, Fire___ group: wheel SRAALTOM has two As.
    const ctx2 = ctxFor(2);
    let s = run(ctx2, newGame(ctx2.puzzle, 2), linkTrio('WORK', 'WOOD', 'ARM')).state;
    s = run(ctx2, s, type('AAA')).state;
    expect(currentWord(s, ctx2.puzzle)).toBe('AA');
  });

  it('shuffles the wheel display without touching the word', () => {
    let s = run(ctx1, open(), type('SH')).state;
    const shuffled = transition(ctx1, s, { type: 'wheel/shuffle', seed: 9 }).state;
    expect(shuffled.wheelOrder).not.toEqual(s.wheelOrder);
    expect([...shuffled.wheelOrder].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(shuffled.input).toEqual(s.input);
    s = fresh();
    expect(transition(ctx1, s, { type: 'wheel/shuffle', seed: 9 }).state).toBe(s);
  });

  it('ignores wheel input when no panel is open', () => {
    const s = fresh();
    expect(currentWord(s, P1)).toBe('');
    for (const action of [
      { type: 'input/press', tile: 0 },
      { type: 'input/drag', tile: 0 },
      { type: 'input/type', letter: 'A' },
      { type: 'input/delete' },
      { type: 'guess/submit' },
      { type: 'hint' },
      { type: 'panel/close' },
    ] as Action[]) {
      expect(transition(ctx1, s, action)).toEqual({ state: s, events: [] });
    }
  });
});

describe('guess validation', () => {
  const group = P1.groups[0]; // SHARK, wheel HSTRALKE
  const open = () => run(ctx1, fresh(), linkTrio(...FISH)).state;

  it('requires exactly five letters', () => {
    expect(validateGuess('SHAR', group, ctx1.validWords)).toBe('length');
    expect(validateGuess('SHARKS', group, ctx1.validWords)).toBe('length');
  });

  it('requires the word to be formable from the wheel', () => {
    expect(validateGuess('SHARP', group, ctx1.validWords)).toBe('wheel');
    expect(validateGuess('STATS', group, ctx1.validWords)).toBe('wheel'); // needs two Ts and two Ss
  });

  it('requires a dictionary word', () => {
    expect(validateGuess('HKRTS', group, ctx1.validWords)).toBe('dictionary');
    expect(validateGuess('slate', group, ctx1.validWords)).toBeNull();
  });

  it('always accepts answers and rivals, even outside the word list', () => {
    const ctx7 = ctxFor(7);
    const months = ctx7.puzzle.groups[0]; // MARCH, rival APRIL (not in the list)
    expect(validateGuess('APRIL', months, ctx7.validWords)).toBeNull();
    expect(validateGuess('MARCH', months, ctx7.validWords)).toBeNull();
    expect(validateGuess('APRIL', months, new Set())).toBe('dictionary');
  });

  it('rejects a repeated guess without using a turn', () => {
    expect(validateGuess('SLATE', group, ctx1.validWords, ['SLATE'])).toBe('repeat');
    const s = run(ctx1, open(), guess('SLATE')).state;
    const again = run(ctx1, s, guess('SLATE'));
    expect(again.events).toEqual([{ type: 'invalidGuess', reason: 'repeat', word: 'SLATE' }]);
    expect(activeProgress(again.state)?.guesses).toEqual(['SLATE']);
  });

  it('keeps a short word for tap/keyboard but discards it after a swipe', () => {
    const s = run(ctx1, open(), type('SHA')).state;
    const kept = transition(ctx1, s, { type: 'guess/submit' });
    expect(kept.events).toEqual([{ type: 'invalidGuess', reason: 'length', word: 'SHA' }]);
    expect(kept.state).toBe(s);
    const dropped = transition(ctx1, s, { type: 'guess/submit', discardInvalid: true });
    expect(dropped.state.input).toEqual([]);
    expect(activeProgress(dropped.state)?.guesses).toEqual([]);
  });

  it('does not use a guess for a word outside the list', () => {
    const s = run(ctx1, open(), type('HKRTS')).state;
    const t = transition(ctx1, s, { type: 'guess/submit' });
    expect(t.events).toEqual([{ type: 'invalidGuess', reason: 'dictionary', word: 'HKRTS' }]);
    expect(activeProgress(t.state)?.guesses).toEqual([]);
    expect(t.state.input).toEqual(s.input);
  });

  it('reports an unformable word in a corrupted input', () => {
    const s = { ...open(), input: [0, 0, 0, 0, 0] }; // HHHHH: not possible via the UI
    expect(transition(ctx1, s, { type: 'guess/submit' }).events).toEqual([
      { type: 'invalidGuess', reason: 'wheel', word: 'HHHHH' },
    ]);
  });

  it('reports an empty submit as too short without changing state', () => {
    const s = open();
    const t = transition(ctx1, s, { type: 'guess/submit', discardInvalid: true });
    expect(t.state).toBe(s);
    expect(t.events).toEqual([{ type: 'invalidGuess', reason: 'length', word: '' }]);
  });
});

describe('scoring guesses', () => {
  it('scores, flags rivals and solves (the SPEC e2e path)', () => {
    let { state } = run(ctx1, fresh(), linkTrio(...FISH));
    const skate = run(ctx1, state, guess('SKATE'));
    expect(skate.events).toEqual([
      {
        type: 'guess',
        group: 0,
        word: 'SKATE',
        score: ['correct', 'present', 'correct', 'absent', 'absent'],
        row: 0,
        rival: true,
      },
    ]);
    state = skate.state;
    expect(state.input).toEqual([]);
    const shark = run(ctx1, state, guess('SHARK'));
    expect(shark.events.map((e) => e.type)).toEqual(['guess', 'solved']);
    expect(shark.events[1]).toEqual({ type: 'solved', group: 0, guesses: 2 });
    state = shark.state;
    expect(activeProgress(state)?.status).toBe('solved');
    expect(guessRows(state.groups[0], P1.groups[0]).map((r) => r.word)).toEqual(['SKATE', 'SHARK']);
    // The finished panel accepts no more input until it is closed.
    expect(transition(ctx1, state, { type: 'input/type', letter: 'S' }).state).toBe(state);
    expect(transition(ctx1, state, { type: 'hint' }).state).toBe(state);
    state = transition(ctx1, state, { type: 'panel/close' }).state;
    expect(state.active).toBeNull();
    expect(state.wheelOrder).toEqual([]);
  });

  it('cannot close the panel while still solving', () => {
    const { state } = run(ctx1, fresh(), linkTrio(...FISH));
    expect(transition(ctx1, state, { type: 'panel/close' }).state).toBe(state);
  });

  it('marks the group assisted after six misses', () => {
    let { state } = run(ctx1, fresh(), linkTrio(...FISH));
    const misses = ['SLATE', 'STALK', 'HEART', 'LATHE', 'STEAK'];
    state = run(ctx1, state, misses.flatMap(guess)).state;
    expect(activeProgress(state)?.status).toBe('solving');
    const last = run(ctx1, state, guess('TRASH'));
    expect(last.events.map((e) => e.type)).toEqual(['guess', 'assisted']);
    expect(last.events[1]).toEqual({ type: 'assisted', group: 0, answer: 'SHARK' });
    expect(activeProgress(last.state)).toMatchObject({ status: 'assisted', guesses: [...misses, 'TRASH'] });
  });

  it('can solve on the sixth guess', () => {
    let { state } = run(ctx1, fresh(), linkTrio(...FISH));
    state = run(ctx1, state, ['SLATE', 'STALK', 'HEART', 'LATHE', 'STEAK', 'SHARK'].flatMap(guess)).state;
    expect(activeProgress(state)?.status).toBe('solved');
  });
});

describe('Reveal the link', () => {
  it('sets the hinted flag once and reports the category', () => {
    let { state } = run(ctx1, fresh(), linkTrio(...CAST));
    const hint = transition(ctx1, state, { type: 'hint' });
    expect(hint.events).toEqual([{ type: 'hint', group: 2, category: 'Things you can cast' }]);
    state = hint.state;
    expect(activeProgress(state)?.hinted).toBe(true);
    expect(transition(ctx1, state, { type: 'hint' }).state).toBe(state);
  });

  it('can be used mid-solve and survives to the end', () => {
    let { state } = run(ctx1, fresh(), [...linkTrio(...CAST), ...guess('STONE')]);
    state = run(ctx1, state, [{ type: 'hint' }, ...guess('DOUBT')]).state;
    expect(state.groups[0]).toMatchObject({ hinted: true, status: 'solved' });
  });
});

describe('automatic final link and completion', () => {
  it('links the last three cards after three groups finish, then completes', () => {
    let r = run(ctx1, fresh(), [
      ...linkTrio(...FISH),
      ...guess('SHARK'),
      { type: 'panel/close' },
      ...linkTrio(...MUSIC),
      ...guess('VIOLA'),
      { type: 'panel/close' },
      ...linkTrio(...CAST),
      ...guess('DOUBT'),
    ]);
    expect(r.state.active).toBe(2);
    r = run(ctx1, r.state, [{ type: 'panel/close' }]);
    expect(r.events).toEqual([{ type: 'autoLink', group: 3, cards: PAPER }]);
    expect(r.state.active).toBe(3);
    expect(r.state.groups[3]).toEqual({ group: 3, guesses: [], hinted: false, status: 'solving', auto: true });
    expect(r.state.attempts).toHaveLength(3); // the automatic link is not an attempt
    expect(doneCount(r.state)).toBe(3);
    expect(isComplete(r.state, P1)).toBe(false);

    r = run(ctx1, r.state, guess('GRAPH'));
    expect(isComplete(r.state, P1)).toBe(true);
    expect(isFinished(r.state, P1)).toBe(false); // panel still showing the solve
    r = run(ctx1, r.state, [{ type: 'panel/close' }]);
    expect(r.events).toEqual([{ type: 'complete' }]);
    expect(isFinished(r.state, P1)).toBe(true);
  });

  it('settle does nothing mid-game', () => {
    const s = fresh();
    expect(settle(ctx1, s)).toEqual({ state: s, events: [] });
  });
});

/* Share text ------------------------------------------------------------------ */

describe('share text', () => {
  it('matches the exact spoiler-free format for a scripted game', () => {
    const { state } = run(ctx1, fresh(), [
      // 🔗 Fish in 2/6
      ...linkTrio(...FISH),
      ...guess('SKATE'),
      ...guess('SHARK'),
      { type: 'panel/close' },
      // ❌ wrong, then ❌ one away, then a repeat that is not recorded
      ...linkTrio('HARP', 'VOTE', 'WALL'),
      { type: 'card/deselectAll' },
      ...linkTrio('HARP', 'ORGAN', 'WALL'),
      { type: 'link' },
      { type: 'card/deselectAll' },
      // 🔗 ___ paper in 1/6 with a hint
      ...linkTrio(...PAPER),
      { type: 'hint' },
      ...guess('GRAPH'),
      { type: 'panel/close' },
      // 🔗 Cast in 3/6
      ...linkTrio(...CAST),
      ...guess('STONE'),
      ...guess('NOTED'),
      ...guess('DOUBT'),
      { type: 'panel/close' },
      // Instruments link automatically and are missed six times
      ...['PIANO', 'PLAIN', 'PILOT', 'TONAL', 'VITAL', 'PAINT'].flatMap(guess),
      { type: 'panel/close' },
    ]);
    expect(isFinished(state, P1)).toBe(true);
    expect(buildShareText(state, P1)).toBe(
      ['Missing Link #001', '🔗❌❌🔗🔗', '🟨 2/6', '🟪 1/6 💡', '🟦 3/6', '🟩 X/6'].join('\n'),
    );
    expect(summarize(state)).toEqual({
      solvedClean: 2,
      totalGuesses: 12,
      wrongLinks: 2,
      hintsUsed: 1,
      assisted: 1,
    });
  });

  it('pads the number and lists only finished groups', () => {
    const { state } = run(ctx1, newGame(P1, 42), linkTrio(...FISH));
    expect(buildShareText(state, P1)).toBe('Missing Link #042\n🔗');
  });
});

/* Persistence ---------------------------------------------------------------- */

describe('restoreGame', () => {
  const midSolve = () =>
    run(ctx1, fresh(), [
      ...linkTrio('BASS', 'HARP', 'VOTE'),
      { type: 'card/deselectAll' },
      ...linkTrio(...FISH),
      { type: 'hint' },
      ...guess('SKATE'),
      { type: 'wheel/shuffle', seed: 3 },
      ...type('SHA'),
    ]).state;

  it('round-trips a mid-solve game exactly through JSON', () => {
    const state = midSolve();
    const restored = restoreGame(JSON.parse(JSON.stringify(state)), ctx1, 1);
    expect(restored).toEqual(state);
  });

  it('round-trips a board with a selection and a finished game', () => {
    const board = run(ctx1, fresh(), select('BASS', 'HARP')).state;
    expect(restoreGame(JSON.parse(JSON.stringify(board)), ctx1, 1)).toEqual(board);
    const done = run(ctx1, fresh(), [
      ...linkTrio(...FISH),
      ...guess('SHARK'),
      { type: 'panel/close' },
      ...linkTrio(...MUSIC),
      ...guess('VIOLA'),
      { type: 'panel/close' },
      ...linkTrio(...CAST),
      ...guess('DOUBT'),
      { type: 'panel/close' },
      ...guess('GRAPH'),
    ]).state;
    expect(restoreGame(JSON.parse(JSON.stringify(done)), ctx1, 1)).toEqual(done);
  });

  it('rejects data for another puzzle or with the wrong shape', () => {
    const good = JSON.parse(JSON.stringify(midSolve())) as Record<string, unknown>;
    const bad = (patch: Record<string, unknown>) => restoreGame({ ...good, ...patch }, ctx1, 1);
    expect(restoreGame(good, ctx1, 2)).toBeNull();
    expect(restoreGame(null, ctx1, 1)).toBeNull();
    expect(restoreGame([], ctx1, 1)).toBeNull();
    expect(bad({ v: 2 })).toBeNull();
    expect(bad({ order: ['BASS'] })).toBeNull();
    const order = fresh().order;
    expect(bad({ order: [order[1], ...order.slice(1)] })).toBeNull(); // duplicate card
    expect(bad({ order: [...fresh().order.slice(1), 'NOPE'] })).toBeNull();
    expect(bad({ groups: 'x' })).toBeNull();
    expect(bad({ groups: [{ group: 9, guesses: [], status: 'solving' }] })).toBeNull();
    expect(bad({ groups: [{ group: 0, guesses: 'x', status: 'solving' }] })).toBeNull();
    expect(bad({ groups: [{ group: 0, guesses: ['sk'], status: 'solving' }] })).toBeNull();
    expect(bad({ groups: [{ group: 0, guesses: [], status: 'solved' }] })).toBeNull(); // status lies
    expect(bad({ groups: [{ group: 0, guesses: ['SHARK', 'SKATE'], status: 'solved' }] })).toBeNull();
    expect(bad({ groups: [0] })).toBeNull();
    const sixMisses = ['SLATE', 'STALK', 'HEART', 'LATHE', 'STEAK', 'TRASH'];
    expect(bad({ groups: [{ group: 0, guesses: sixMisses, status: 'solving' }] })).toBeNull();
    expect(bad({ groups: [{ group: 0, guesses: [...sixMisses, 'SHARK'], status: 'solved' }] })).toBeNull();
    expect(
      bad({
        groups: [
          { group: 0, guesses: [], status: 'solving' },
          { group: 0, guesses: [], status: 'solving' },
        ],
      }),
    ).toBeNull();
    expect(
      bad({
        groups: [
          { group: 0, guesses: [], status: 'solving' },
          { group: 1, guesses: [], status: 'solving' },
        ],
      }),
    ).toBeNull();
    expect(bad({ attempts: 'x' })).toBeNull();
    expect(bad({ attempts: [{ cards: ['BASS'], correct: true }] })).toBeNull();
    expect(bad({ attempts: [{ cards: ['BASS', 'SOLE', 'NOPE'], correct: true }] })).toBeNull();
    expect(bad({ attempts: [{ cards: ['BASS', 'SOLE', 'PERCH'] }] })).toBeNull();
    expect(bad({ attempts: [7] })).toBeNull();
    expect(bad({ active: 3 })).toBeNull();
    expect(bad({ active: 'zero' })).toBeNull();
  });

  it('repairs small inconsistencies instead of discarding progress', () => {
    const good = JSON.parse(JSON.stringify(midSolve())) as GameState;
    // Panel closed while a group is still solving → reopen it.
    expect(restoreGame({ ...good, active: null }, ctx1, 1)?.active).toBe(0);
    // Bad wheel order or input → reset those parts only.
    const r = restoreGame({ ...good, wheelOrder: [0, 0, 1], input: [9, 9] }, ctx1, 1);
    expect(r?.wheelOrder).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(r?.input).toEqual([]);
    expect(restoreGame({ ...good, input: 'x' }, ctx1, 1)?.input).toEqual([]);
    // A selection cannot include linked cards or exist while a panel is open.
    const board = run(ctx1, fresh(), [
      ...linkTrio(...FISH),
      ...guess('SHARK'),
      { type: 'panel/close' },
      ...select('HARP'),
    ]).state;
    const restored = restoreGame({ ...board, selected: ['BASS', 'HARP', 'HARP', 'NOPE'] }, ctx1, 1);
    expect(restored?.selected).toEqual(['HARP']);
    expect(restoreGame({ ...board, selected: 5 }, ctx1, 1)?.selected).toEqual([]);
    // Missing active key is treated as the board.
    const { active: _drop, ...noActive } = board;
    expect(restoreGame(noActive, ctx1, 1)?.active).toBeNull();
  });

  it('auto-links on restore if the save stopped right before it', () => {
    const three = run(ctx1, fresh(), [
      ...linkTrio(...FISH),
      ...guess('SHARK'),
      { type: 'panel/close' },
      ...linkTrio(...MUSIC),
      ...guess('VIOLA'),
      { type: 'panel/close' },
      ...linkTrio(...CAST),
      ...guess('DOUBT'),
    ]).state;
    const saved = { ...three, active: null, wheelOrder: [], input: [] };
    const restored = restoreGame(JSON.parse(JSON.stringify(saved)), ctx1, 1);
    expect(restored?.active).toBe(3);
    expect(restored?.groups[3]?.auto).toBe(true);
  });
});

describe('createReducer', () => {
  it('wraps transition for useReducer-style callers', () => {
    const reduce = createReducer(ctx1);
    const s = reduce(fresh(), { type: 'card/toggle', card: 'BASS' });
    expect(s.selected).toEqual(['BASS']);
  });
});
