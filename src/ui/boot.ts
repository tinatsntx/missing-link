// One-time startup: pick the puzzle from the URL and date, honor ?reset=1,
// and load saved game, stats and preferences through the safe storage wrapper.
import { puzzleFile, validWords } from '../data.ts';
import { dateForPuzzleNumber, resolvePuzzle } from '../engine/daily.ts';
import { isFinished, newGame, restoreGame, summarize } from '../engine/game.ts';
import { hasResult, parseStats, recordResult } from '../engine/stats.ts';
import type { Stats } from '../engine/stats.ts';
import type { GameContext, GameState } from '../engine/types.ts';
import { KEYS, storage } from '../storage.ts';
import { parseRun } from '../engine/run.ts';
import type { Run } from '../engine/run.ts';
import type { Profile } from '../community.ts';

export interface Boot {
  number: number;
  todayNumber: number;
  epoch: string;
  date: Date;
  ctx: GameContext;
  state: GameState;
  stats: Stats;
  seenHelp: boolean;
  highContrast: boolean;
  run: Run | null;
  hosted: boolean;
  ranked: boolean;
  profile: Profile;
  revision: number;
  cloudNotice: string;
  reset: boolean;
  remote?: {
    fingerprint: string;
    rows: import('../engine/types.ts').GuessRow[][];
    groupKeys: string[];
    play: (state: GameState, action: import('../engine/types.ts').Action, token: string | null) => Promise<import('../engine/game.ts').Transition>;
  };
}

export function boot(search: string, now: Date): Boot {
  const resolved = resolvePuzzle(search, now, puzzleFile);
  const { number } = resolved;
  const ctx: GameContext = { puzzle: resolved.puzzle, validWords };

  if (resolved.reset) {
    storage.remove(KEYS.game(number));
    storage.remove(KEYS.run(number));
    storage.remove(KEYS.updatedAt(number));
    stripResetParam();
  }

  const state = restoreGame(storage.getJSON(KEYS.game(number)), ctx, number) ?? newGame(ctx.puzzle, number);

  let stats = parseStats(storage.getJSON(KEYS.stats));
  // A finished game whose result never reached the stats (e.g. storage hiccup).
  if (isFinished(state, ctx.puzzle) && !hasResult(stats, number)) {
    stats = recordResult(stats, number, summarize(state).assisted === 0);
    storage.setJSON(KEYS.stats, stats);
  }

  return {
    number,
    todayNumber: resolved.todayNumber,
    epoch: puzzleFile.epoch,
    date: dateForPuzzleNumber(number, puzzleFile.epoch),
    ctx,
    state,
    stats,
    seenHelp: storage.get(KEYS.seenHelp) === '1',
    highContrast: storage.get(KEYS.highContrast) === '1',
    run: parseRun(storage.getJSON(KEYS.run(number)), ctx.puzzle),
    hosted: false, ranked: false, profile: { signedIn: false }, revision: 0,
    cloudNotice: '', reset: resolved.reset,
  };
}

/** Drop ?reset=1 from the address bar so a later reload does not wipe progress again. */
function stripResetParam(): void {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('reset');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  } catch {
    // Some file:// and sandboxed contexts refuse history edits; harmless.
  }
}
