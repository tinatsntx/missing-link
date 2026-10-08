import { isComplete, newGame, restoreGame, summarize, transition } from '../src/engine/game.ts';
import { parseRun, puzzleFingerprint, rankDivision, replayRun } from '../src/engine/run.ts';
import type { GameState } from '../src/engine/types.ts';
import { bank, validWords } from './data.ts';
import { contentIndexForNumber } from '../src/engine/daily.ts';
import { playCore, playView, restorePlay } from './play.ts';
import { dailyPuzzle, latestNumber } from './daily.ts';
import { query } from './database.ts';
import type { Env } from './database.ts';

declare const GAME_HTML: string;

interface Session {
  token: string; number: number; fingerprint: string; started_at: number;
  finished_at: number | null; elapsed_ms: number | null; owner_id: string | null;
  play_state: string | null; play_revision: number; last_move: string | null;
}
class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
const fail = (status: number, text: string): never => { throw new HttpError(status, text); };
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
const numberParam = (value: unknown): number => {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > 999999) return fail(400, 'Invalid puzzle number');
  return number;
};
const userId = (req: Request): string | null => req.headers.get('oai-authenticated-user-id') && req.headers.get('oai-authenticated-user-email')
  ? req.headers.get('oai-authenticated-user-id') : null;
const requireUser = (req: Request): string => userId(req) ?? fail(401, 'Sign in to save your profile');
const nickname = (value: unknown): string => {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9 _-]{1,19}$/.test(value.trim())) return fail(400, 'Use 2–20 letters, numbers, spaces, hyphens or underscores');
  return value.trim();
};

async function body(req: Request): Promise<Record<string, unknown>> {
  if (!req.headers.get('content-type')?.startsWith('application/json')) return fail(415, 'Send JSON');
  if (Number(req.headers.get('content-length')) > 100000) return fail(413, 'Request too large');
  const text = await req.text();
  if (text.length > 100000) return fail(413, 'Request too large');
  try {
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return fail(400, 'Invalid request');
    return value as Record<string, unknown>;
  } catch { return fail(400, 'Invalid JSON'); }
}

async function sessionFor(req: Request, env: Env, token: unknown): Promise<Session> {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return fail(401, 'This run has no online session');
  const session = await query(env.DB, 'SELECT * FROM sessions WHERE token = ?', token).first<Session>();
  if (!session || (session.owner_id && session.owner_id !== userId(req))) return fail(401, 'Session unavailable');
  return session;
}

async function recordCompletion(env: Env, session: Session, state: GameState): Promise<boolean> {
  if (session.finished_at !== null) return true;
  const finishedAt = Date.now(), elapsed = finishedAt - session.started_at;
  if (elapsed < 1000 || elapsed > 172800000) return false;
  const summary = summarize(state);
  await query(env.DB, `UPDATE sessions SET finished_at = ?, elapsed_ms = ?, division = ?, guesses = ?,
    wrong_links = ?, hints = ?, assists = ? WHERE token = ? AND finished_at IS NULL`, finishedAt, elapsed,
    rankDivision(state), summary.totalGuesses, summary.wrongLinks, summary.hintsUsed, summary.assisted, session.token).run();
  return true;
}

async function requestHandler(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const method = req.method;
  if (!url.pathname.startsWith('/api/')) {
    if (url.pathname === '/' || url.pathname === '/index.html') return new Response(GAME_HTML, { headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin',
    } });
    return json({ error: 'Not found' }, 404);
  }
  if (method !== 'GET') {
    if (req.headers.get('origin') !== url.origin || req.headers.get('sec-fetch-site') === 'cross-site') return fail(403, 'Use this game’s own page');
  }
  if (url.pathname === '/api/puzzle' && method === 'GET') {
    const number = numberParam(url.searchParams.get('n'));
    if (number > latestNumber()) return fail(404, 'This puzzle is not available yet.');
    const result = await dailyPuzzle(env.DB, number);
    const ctx = { puzzle: result.puzzle, validWords };
    return json({ number, strategy: result.strategy, ranked: result.ranked, ...playView(ctx, newGame(ctx.puzzle, number)) });
  }
  if (url.pathname === '/api/play' && method === 'POST') {
    const input = await body(req), number = numberParam(input.number);
    if (number > latestNumber()) return fail(404, 'This puzzle is not available yet.');
    let { puzzle } = await dailyPuzzle(env.DB, number);
    if (input.fingerprint !== puzzleFingerprint(puzzle)) {
      // Preserve a started offline fallback when the frozen online assignment differs.
      const fallback = bank.puzzles[contentIndexForNumber(number, bank.puzzles.length)];
      if (input.fingerprint !== puzzleFingerprint(fallback)) return fail(409, 'Saved puzzle does not match. Your progress has been kept.');
      puzzle = fallback;
    }
    const ctx = { puzzle, validWords };
    let state = restorePlay(input.game, ctx, number);
    if (!state) return fail(400, 'Saved progress could not be verified. Your progress has been kept.');
    const session = input.token ? await sessionFor(req, env, input.token) : null;
    if (session && (session.number !== number || session.fingerprint !== puzzleFingerprint(puzzle))) return fail(409, 'Session and puzzle do not match.');
    const stored = session?.play_state ? restorePlay(JSON.parse(session.play_state), ctx, number) : null;
    if (session?.play_state && !stored) return fail(409, 'Saved online run is unavailable.');
    if (input.action === undefined) {
      // Resume the authoritative game after a lost response or a stale cloud/local save.
      if (stored && playCore(stored) !== playCore(state)) state = stored;
      return json({ ...playView(ctx, state), finishedAt: session?.finished_at ?? null });
    }
    if (session?.last_move && typeof input.moveId === 'string') {
      const previous = JSON.parse(session.last_move) as { id: string; events: import('../src/engine/types.ts').GameEvent[] };
      if (previous.id === input.moveId && stored) {
        if (isComplete(stored, puzzle)) await recordCompletion(env, session, stored);
        return json(playView(ctx, stored, previous.events));
      }
    }
    if (stored && playCore(stored) !== playCore(state)) return fail(409, 'Your online run changed. Reload to resume it.');
    const action = input.action as { type?: unknown; discardInvalid?: unknown } | null;
    if (!action || !['link', 'guess/submit', 'hint', 'panel/close'].includes(String(action.type))) return fail(400, 'Invalid play action');
    const checked = action.type === 'guess/submit'
      ? { type: 'guess/submit' as const, discardInvalid: action.discardInvalid === true }
      : { type: action.type as 'link' | 'hint' | 'panel/close' };
    const result = transition(ctx, state, checked);
    if (session) {
      if (typeof input.moveId !== 'string' || !/^[a-zA-Z0-9-]{1,64}$/.test(input.moveId)) return fail(400, 'Invalid move identity');
      const saved = await query(env.DB, 'UPDATE sessions SET play_state = ?, play_revision = play_revision + 1, last_move = ? WHERE token = ? AND play_revision = ?',
        JSON.stringify(result.state), JSON.stringify({ id: input.moveId, events: result.events }), session.token, session.play_revision).run();
      if (!saved.meta.changes) return fail(409, 'Your online run changed. Reload to resume it.');
      if (isComplete(result.state, puzzle)) await recordCompletion(env, session, result.state);
    }
    return json(playView(ctx, result.state, result.events));
  }
  if (url.pathname === '/api/session' && method === 'POST') {
    const input = await body(req);
    const number = numberParam(input.number);
    if (number < latestNumber() - 2 || number > latestNumber()) return fail(400, 'Past and future puzzles are practice runs');
    const { puzzle, ranked } = await dailyPuzzle(env.DB, number);
    if (!ranked || input.fingerprint !== puzzleFingerprint(puzzle)) return fail(409, 'This is an offline practice puzzle');
    const token = [...crypto.getRandomValues(new Uint8Array(32))].map(v => v.toString(16).padStart(2, '0')).join('');
    const startedAt = Date.now();
    await query(env.DB, 'INSERT INTO sessions (token, number, fingerprint, started_at, owner_id, play_state) VALUES (?, ?, ?, ?, ?, ?)',
      token, number, input.fingerprint, startedAt, userId(req), JSON.stringify(newGame(puzzle, number))).run();
    return json({ token, startedAt });
  }
  if (url.pathname === '/api/finish' && method === 'POST') {
    const input = await body(req);
    const session = await sessionFor(req, env, input.token);
    if (!session.owner_id && userId(req)) {
      await query(env.DB, 'UPDATE sessions SET owner_id = ? WHERE token = ? AND owner_id IS NULL', userId(req), session.token).run();
      await sessionFor(req, env, session.token);
    }
    if (session.finished_at !== null) return json({ elapsedMs: session.elapsed_ms, verified: true });
    const { puzzle } = await dailyPuzzle(env.DB, session.number);
    if (session.fingerprint !== puzzleFingerprint(puzzle)) return fail(409, 'Puzzle mismatch');
    // Existing pre-upgrade sessions retain their replay path; all new sessions
    // must finish the game actually accepted by /api/play.
    const state = session.play_state
      ? restorePlay(JSON.parse(session.play_state), { puzzle, validWords }, session.number)
      : replayRun({ puzzle, validWords }, session.number, input.steps);
    if (!state || !isComplete(state, puzzle)) return fail(400, 'Complete the puzzle before posting a time');
    if (!await recordCompletion(env, session, state)) return fail(400, 'This run is outside the timed session window');
    const result = await sessionFor(req, env, session.token);
    return json({ elapsedMs: result.elapsed_ms, verified: true });
  }
  if (url.pathname === '/api/leaderboard' && method === 'GET') {
    const number = numberParam(url.searchParams.get('n'));
    const division = url.searchParams.get('division') === 'helped' ? 'helped' : 'unassisted';
    const rows = (await query(env.DB, `SELECT l.nickname, s.elapsed_ms AS elapsedMs, s.guesses,
      s.wrong_links AS wrongLinks, CASE WHEN s.owner_id IS NULL THEN 0 ELSE 1 END AS member
      FROM leaderboard l JOIN sessions s ON s.token = l.token
      WHERE s.number = ? AND s.division = ?
      ORDER BY s.elapsed_ms, s.guesses, s.wrong_links, l.posted_at LIMIT 25`, number, division).all()).results;
    return json({ rows, division });
  }
  if (url.pathname === '/api/leaderboard' && method === 'POST') {
    const input = await body(req);
    let session = await sessionFor(req, env, input.token);
    if (session.finished_at === null) return fail(400, 'Finish this run first');
    const name = nickname(input.nickname), owner = userId(req);
    if (!session.owner_id && owner) {
      await query(env.DB, 'UPDATE sessions SET owner_id = ? WHERE token = ? AND owner_id IS NULL', owner, session.token).run();
      session = await sessionFor(req, env, session.token);
    }
    const reserved = await query(env.DB, 'SELECT owner_id FROM profiles WHERE name_key = ?', name.toLowerCase()).first<{ owner_id: string }>();
    if (reserved && reserved.owner_id !== owner) return fail(409, 'That nickname belongs to a signed-in player');
    if (session.owner_id) {
      // A member has one leaderboard entry per daily puzzle; resetting cannot farm rows.
      const existing = await query(env.DB, `SELECT l.token FROM leaderboard l JOIN sessions s ON l.token = s.token
        WHERE s.owner_id = ? AND s.number = ? AND l.token <> ?`, session.owner_id, session.number, session.token).first();
      if (existing) return fail(409, 'You already posted this day’s result');
    }
    const inserted = await query(env.DB, 'INSERT OR IGNORE INTO leaderboard (token, nickname, posted_at, owner_id, number) VALUES (?, ?, ?, ?, ?)',
      session.token, name, Date.now(), session.owner_id, session.number).run();
    if (!inserted.meta.changes && !await query(env.DB, 'SELECT token FROM leaderboard WHERE token = ?', session.token).first()) {
      return fail(409, 'You already posted this day’s result');
    }
    return json({ posted: true });
  }
  if (url.pathname === '/api/profile' && method === 'GET') {
    const owner = userId(req);
    if (!owner) return json({ signedIn: false });
    const profile = await query(env.DB, 'SELECT nickname FROM profiles WHERE owner_id = ?', owner).first<{ nickname: string }>();
    const history = (await query(env.DB, `SELECT number, elapsed_ms AS elapsedMs, division, guesses, wrong_links AS wrongLinks
      FROM sessions WHERE owner_id = ? AND finished_at IS NOT NULL ORDER BY number DESC LIMIT 30`, owner).all()).results;
    const best = await query(env.DB, 'SELECT MIN(elapsed_ms) AS best FROM sessions WHERE owner_id = ? AND finished_at IS NOT NULL', owner).first<{ best: number | null }>();
    return json({ signedIn: true, nickname: profile?.nickname ?? '', history, personalBestMs: best?.best ?? null });
  }
  if (url.pathname === '/api/profile' && method === 'POST') {
    const owner = requireUser(req), input = await body(req), name = nickname(input.nickname);
    const existing = await query(env.DB, 'SELECT owner_id FROM profiles WHERE name_key = ?', name.toLowerCase()).first<{ owner_id: string }>();
    if (existing && existing.owner_id !== owner) return fail(409, 'That nickname is already reserved');
    try {
      await query(env.DB, `INSERT INTO profiles (owner_id, nickname, name_key) VALUES (?, ?, ?)
        ON CONFLICT(owner_id) DO UPDATE SET nickname = excluded.nickname, name_key = excluded.name_key`, owner, name, name.toLowerCase()).run();
    } catch { return fail(409, 'That nickname is already reserved'); }
    return json({ saved: true, nickname: name });
  }
  if (url.pathname === '/api/progress' && method === 'GET') {
    const owner = requireUser(req), number = numberParam(url.searchParams.get('n'));
    const saved = await query(env.DB, 'SELECT game, run, revision, updated_at AS updatedAt FROM progress WHERE owner_id = ? AND number = ?', owner, number)
      .first<{ game: string; run: string | null; revision: number; updatedAt: number }>();
    return json(saved ? { ...saved, game: JSON.parse(saved.game), run: saved.run ? JSON.parse(saved.run) : null } : { revision: 0 });
  }
  if (url.pathname === '/api/progress' && method === 'POST') {
    const owner = requireUser(req), input = await body(req), number = numberParam(input.number);
    const { puzzle } = await dailyPuzzle(env.DB, number);
    const game = restoreGame(input.game, { puzzle, validWords }, number);
    const run = input.run === null ? null : parseRun(input.run, puzzle);
    if (!game || (input.run !== null && !run) || !Number.isInteger(input.revision) || Number(input.revision) < 0) return fail(400, 'Invalid saved progress');
    if (run?.token) {
      const session = await sessionFor(req, env, run.token);
      if (session.number !== number || session.fingerprint !== run.fingerprint) return fail(409, 'Session and puzzle do not match.');
      if (session.play_state && playCore(JSON.parse(session.play_state) as GameState) !== playCore(game)) return fail(409, 'Your online run changed. Reload to resume it.');
    }
    const revision = Number(input.revision);
    const result = revision === 0
      ? await query(env.DB, 'INSERT OR IGNORE INTO progress (owner_id, number, game, run, revision, updated_at) VALUES (?, ?, ?, ?, 1, ?)',
        owner, number, JSON.stringify(game), run ? JSON.stringify(run) : null, Date.now()).run()
      : await query(env.DB, 'UPDATE progress SET game = ?, run = ?, revision = revision + 1, updated_at = ? WHERE owner_id = ? AND number = ? AND revision = ?',
        JSON.stringify(game), run ? JSON.stringify(run) : null, Date.now(), owner, number, revision).run();
    if (!result.meta.changes) return fail(409, 'Progress changed on another device. Reload to resume it.');
    return json({ saved: true, revision: revision + 1 });
  }
  if (url.pathname === '/api/telemetry' && method === 'POST') {
    const input = await body(req), session = await sessionFor(req, env, input.token);
    const sessionKey = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(session.token)))].map(v => v.toString(16).padStart(2, '0')).join('');
    if (input.consent !== true) {
      await env.DB.batch([query(env.DB, 'DELETE FROM group_observations WHERE session_key = ?', sessionKey), query(env.DB, 'DELETE FROM play_statistics WHERE session_key = ?', sessionKey)]);
      return json({ removed: true });
    }
    const { puzzle } = await dailyPuzzle(env.DB, session.number);
    const metrics = input.metrics as { complete: boolean; wrongLinks: number; groups: Array<{ key: string; complete: boolean; guesses: number; hinted: boolean; assisted: boolean }> };
    if (!metrics || typeof metrics.complete !== 'boolean' || !Array.isArray(metrics.groups) || metrics.groups.length > 4 ||
      !Number.isInteger(metrics.wrongLinks) || metrics.wrongLinks < 0 || metrics.wrongLinks > 500) return fail(400, 'Invalid play counts');
    const allowed = puzzle.groups.map(g => puzzleFingerprint({ id: 0, groups: [g] }));
    if (new Set(metrics.groups.map(g => g.key)).size !== metrics.groups.length) return fail(400, 'Duplicate group counts');
    const statements = metrics.groups.map(g => {
      if (!allowed.includes(g.key) || !Number.isInteger(g.guesses) || g.guesses < 0 || g.guesses > 6 ||
        typeof g.complete !== 'boolean' || typeof g.hinted !== 'boolean' || typeof g.assisted !== 'boolean') return fail(400, 'Invalid group counts');
      return query(env.DB, `INSERT INTO group_observations (session_key, group_key, completed, guesses, hinted, assisted) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(session_key, group_key) DO UPDATE SET completed = excluded.completed, guesses = excluded.guesses,
        hinted = excluded.hinted, assisted = excluded.assisted`, sessionKey, g.key, +g.complete, g.guesses, +g.hinted, +g.assisted);
    });
    const feedback = ['easy', 'right', 'hard', 'confusing'].includes(String(input.feedback)) ? String(input.feedback) : null;
    statements.push(query(env.DB, `INSERT INTO play_statistics (session_key, number, complete, wrong_links, elapsed_ms, feedback) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(session_key) DO UPDATE SET complete = excluded.complete, wrong_links = excluded.wrong_links,
      elapsed_ms = excluded.elapsed_ms, feedback = COALESCE(excluded.feedback, play_statistics.feedback)`, sessionKey, session.number,
      +metrics.complete, metrics.wrongLinks, Math.max(0, Date.now() - session.started_at), feedback));
    await env.DB.batch(statements);
    return json({ saved: true });
  }
  return json({ error: 'Not found' }, 404);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    try { return await requestHandler(req, env); }
    catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      console.error('Missing Link request unavailable', error instanceof Error ? error.message : 'unknown');
      return json({ error: 'Connection unavailable. Your progress is saved; please try again.' }, 503);
    }
  },
};

// No app-owned SIWC routes: Sites dispatch owns sign-in, sign-out and callback.
export type SavedGame = GameState;
