import { DatabaseSync } from 'node:sqlite';
import type { SQLInputValue } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newGame, transition } from '../src/engine/game.ts';
import { playMetrics, puzzleFingerprint, replayRun, startRun } from '../src/engine/run.ts';
import type { ReplayStep } from '../src/engine/run.ts';
import type { Puzzle } from '../src/engine/types.ts';
import worker from './worker.ts';
import { bank, validWords } from './data.ts';
import type { Database, Statement } from './database.ts';

class SQLiteD1 implements Database {
  constructor(public db: DatabaseSync) {}
  prepare(sql: string): Statement {
    const statement = this.db.prepare(sql);
    let values: SQLInputValue[] = [];
    const bound: Statement = {
      bind(...params) { values = params as SQLInputValue[]; return bound; },
      async first<T>() { return (statement.get(...values) as T | undefined) ?? null; },
      async all<T>() { return { results: statement.all(...values) as T[] }; },
      async run() { const result = statement.run(...values); return { meta: { changes: Number(result.changes) } }; },
    };
    return bound;
  }
  async batch(statements: Statement[]) {
    this.db.exec('BEGIN');
    try { const result = await Promise.all(statements.map(s => s.run())); this.db.exec('COMMIT'); return result; }
    catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
}

const origin = 'https://game.test';
let db: DatabaseSync, d1: SQLiteD1;
beforeEach(() => {
  db = new DatabaseSync(':memory:');
  for (const file of readdirSync('drizzle').filter(f => f.endsWith('.sql')).sort()) db.exec(readFileSync(`drizzle/${file}`, 'utf8'));
  d1 = new SQLiteD1(db);
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-10-06T18:00:00Z'));
});
afterEach(() => { db.close(); vi.useRealTimers(); });

async function call(path: string, input?: unknown, owner?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Origin: origin };
  // These emulate verified Sites dispatch headers; the production Worker is reachable only through dispatch.
  if (owner) { headers['oai-authenticated-user-id'] = owner; headers['oai-authenticated-user-email'] = `${owner}@example.test`; }
  return worker.fetch(new Request(origin + path, { method: input === undefined ? 'GET' : 'POST', headers,
    ...(input === undefined ? {} : { body: JSON.stringify(input) }) }), { DB: d1 });
}

function proof(puzzle: Puzzle, hint = false): ReplayStep[] {
  return puzzle.groups.flatMap((g, i): ReplayStep[] => [
    ...(i < 3 ? [{ kind: 'link' as const, cards: g.cards }] : []),
    ...(hint && i === 0 ? [{ kind: 'hint' as const }] : []),
    { kind: 'guess', word: g.answer }, ...(i < 3 ? [{ kind: 'close' as const }] : []),
  ]);
}
async function started(owner?: string, legacy = true) {
  const response = await call('/api/session', { number: 1, fingerprint: puzzleFingerprint(bank.puzzles[0]) }, owner);
  expect(response.status).toBe(200);
  const result = await response.json() as { token: string; startedAt: number };
  // Existing tests exercise pre-upgrade sessions and their compatibility path.
  if (legacy) db.prepare('UPDATE sessions SET play_state = NULL WHERE token = ?').run(result.token);
  return result;
}

describe('shared daily puzzle and leaderboard', () => {
  it('uses observed friction for an unserved future day but never changes a frozen day', async () => {
    vi.setSystemTime(new Date('2026-10-14T18:00:00Z'));
    const frozen = await (await call('/api/puzzle?n=8')).json();
    for (const g of bank.puzzles[8].groups) {
      const key = puzzleFingerprint({ id: 0, groups: [g] });
      for (let i = 0; i < 20; i++) db.prepare(`INSERT INTO group_observations
        (session_key, group_key, completed, guesses, hinted, assisted) VALUES (?, ?, 0, 6, 1, 1)`).run(`sample-${i}`, key);
    }
    const changed = await (await call('/api/puzzle?n=9')).json();
    expect(changed.strategy).toBe('play-informed');
    expect(changed.fingerprint).not.toBe(puzzleFingerprint(bank.puzzles[8]));
    expect(changed.puzzle.groups).toHaveLength(4);
    expect(await (await call('/api/puzzle?n=8')).json()).toEqual(frozen);
    db.prepare('DELETE FROM group_observations').run();
    expect(await (await call('/api/puzzle?n=9')).json()).toEqual(changed);
  });
  it('freezes one assignment, retains the original seven, and does not freeze future previews', async () => {
    const first = await (await call('/api/puzzle?n=1')).json();
    expect(first.state.order).toEqual(newGame(bank.puzzles[0], 1).order);
    expect(JSON.parse(String(db.prepare('SELECT puzzle FROM daily_puzzles WHERE number = 1').get()?.puzzle))).toEqual(bank.puzzles[0]);
    expect(await (await call('/api/puzzle?n=1')).json()).toEqual(first);
    expect((await call('/api/puzzle?n=999999')).status).toBe(404);
    expect((await call('/api/play', { number: 999999 })).status).toBe(404);
    expect(db.prepare('SELECT COUNT(*) AS n FROM daily_puzzles').get()?.n).toBe(1);
    expect((await call('/api/puzzle?n=no')).status).toBe(400);
    expect((await call('/api/puzzle?n=0')).status).toBe(400);
  });
  it('accepts only replayed complete runs, freezes time on retries, and ranks in separate divisions', async () => {
    const session = await started();
    expect((await call('/api/finish', { token: session.token, steps: [] })).status).toBe(400);
    expect((await call('/api/finish', { token: session.token, steps: proof(bank.puzzles[0]) })).status).toBe(400);
    vi.setSystemTime(Date.now() + 10000);
    const result = await (await call('/api/finish', { token: session.token, steps: proof(bank.puzzles[0]) })).json();
    expect(result.elapsedMs).toBe(10000);
    vi.setSystemTime(Date.now() + 10000);
    expect((await (await call('/api/finish', { token: session.token, steps: [] })).json()).elapsedMs).toBe(10000);
    expect((await call('/api/leaderboard', { token: session.token, nickname: '<script>' })).status).toBe(400);
    expect((await call('/api/leaderboard', { token: session.token, nickname: 'Guest Puzzle' })).status).toBe(200);
    await call('/api/leaderboard', { token: session.token, nickname: 'Guest Puzzle' });
    expect(db.prepare('SELECT COUNT(*) AS n FROM leaderboard').get()?.n).toBe(1);
    const helped = await started(); vi.setSystemTime(Date.now() + 5000);
    await call('/api/finish', { token: helped.token, steps: proof(bank.puzzles[0], true) });
    await call('/api/leaderboard', { token: helped.token, nickname: 'Hint User' });
    expect((await (await call('/api/leaderboard?n=1')).json()).rows).toMatchObject([{ nickname: 'Guest Puzzle', elapsedMs: 10000, member: 0 }]);
    expect((await (await call('/api/leaderboard?n=1&division=helped')).json()).rows).toMatchObject([{ nickname: 'Hint User', elapsedMs: 5000 }]);
  });
  it('rejects unknown sessions, cross-origin writes, malformed JSON and mismatched practice puzzles', async () => {
    expect((await call('/api/session', { number: 999, fingerprint: 'x' })).status).toBe(400);
    expect((await call('/api/session', { number: 1, fingerprint: 'x' })).status).toBe(409);
    expect((await call('/api/finish', { token: 'x', steps: [] })).status).toBe(401);
    expect((await call('/api/finish', { token: 'a'.repeat(64), steps: [] })).status).toBe(401);
    const session = await started();
    expect((await call('/api/leaderboard', { token: session.token, nickname: 'Valid' })).status).toBe(400);
    const cross = await worker.fetch(new Request(origin + '/api/session', { method: 'POST', headers: { Origin: 'https://evil.test' } }), { DB: d1 });
    expect(cross.status).toBe(403);
    const malformed = await worker.fetch(new Request(origin + '/api/session', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{' }), { DB: d1 });
    expect(malformed.status).toBe(400);
    expect((await call('/api/unknown')).status).toBe(404);
  });
});

describe('account perks and opt-in observations', () => {
  it('reserves member nicknames, protects progress by identity, and detects concurrent saves', async () => {
    expect(await (await call('/api/profile')).json()).toEqual({ signedIn: false });
    expect((await call('/api/profile', { nickname: 'Member' })).status).toBe(401);
    expect((await call('/api/profile', { nickname: 'Member' }, 'one')).status).toBe(200);
    expect((await call('/api/profile', { nickname: 'member' }, 'two')).status).toBe(409);
    const game = newGame(bank.puzzles[0], 1);
    const save = { number: 1, game, run: null, revision: 0 };
    expect((await call('/api/progress', save, 'one')).status).toBe(200);
    expect((await call('/api/progress', save, 'one')).status).toBe(409);
    expect((await call('/api/progress', { ...save, revision: 1 }, 'one')).status).toBe(200);
    expect((await (await call('/api/progress?n=1', undefined, 'one')).json()).game).toEqual(game);
    expect(await (await call('/api/progress?n=1', undefined, 'two')).json()).toEqual({ revision: 0 });
    expect((await call('/api/progress?n=1')).status).toBe(401);
    expect((await call('/api/progress', { ...save, game: {} }, 'one')).status).toBe(400);
  });
  it('keeps member times in history and disallows using another member’s run token', async () => {
    const member = await started('one'); vi.setSystemTime(Date.now() + 12000);
    expect((await call('/api/finish', { token: member.token, steps: proof(bank.puzzles[0]) }, 'two')).status).toBe(401);
    await call('/api/finish', { token: member.token, steps: proof(bank.puzzles[0]) }, 'one');
    await call('/api/profile', { nickname: 'Reserved' }, 'one');
    await call('/api/leaderboard', { token: member.token, nickname: 'Reserved' }, 'one');
    expect((await (await call('/api/profile', undefined, 'one')).json()).history).toMatchObject([{ number: 1, elapsedMs: 12000 }]);
    expect((await (await call('/api/leaderboard?n=1')).json()).rows[0].member).toBe(1);
    const guest = await started(); vi.setSystemTime(Date.now() + 3000);
    await call('/api/finish', { token: guest.token, steps: proof(bank.puzzles[0]) });
    expect((await call('/api/leaderboard', { token: guest.token, nickname: 'reserved' })).status).toBe(409);
    const savedRun = { ...startRun(bank.puzzles[0], 1), token: member.token };
    expect((await call('/api/progress', { number: 1, game: newGame(bank.puzzles[0], 1), run: savedRun, revision: 0 }, 'two')).status).toBe(401);
  });
  it('stores counts only, deduplicates retries and removes a withdrawn contribution', async () => {
    const session = await started();
    expect(db.prepare('SELECT COUNT(*) AS n FROM play_statistics').get()?.n).toBe(0);
    const state = replayRun({ puzzle: bank.puzzles[0], validWords }, 1, proof(bank.puzzles[0]))!;
    const metrics = playMetrics(state, bank.puzzles[0]);
    const input = { token: session.token, consent: true, metrics, feedback: 'confusing' };
    expect((await call('/api/telemetry', input)).status).toBe(200); await call('/api/telemetry', input);
    expect(db.prepare('SELECT COUNT(*) AS n FROM group_observations').get()?.n).toBe(4);
    expect(db.prepare('SELECT feedback FROM play_statistics').get()?.feedback).toBe('confusing');
    expect(JSON.stringify(db.prepare('SELECT * FROM group_observations').all())).not.toContain('SHARK');
    expect((await call('/api/telemetry', { ...input, metrics: { ...metrics, groups: [metrics.groups[0], metrics.groups[0]] } })).status).toBe(400);
    await call('/api/telemetry', { token: session.token, consent: false });
    expect(db.prepare('SELECT COUNT(*) AS n FROM group_observations').get()?.n).toBe(0);
    expect(db.prepare('SELECT COUNT(*) AS n FROM play_statistics').get()?.n).toBe(0);
  });
});

describe('hosted answer boundary', () => {
  it('does not send answers, rivals, categories, explanations, or hidden trios on puzzle load', async () => {
    const response = await call('/api/puzzle?n=1');
    const payload = await response.json();
    const text = JSON.stringify(payload);
    for (const g of bank.puzzles[0].groups) {
      expect(text).not.toContain(g.answer);
      expect(text).not.toContain(g.category);
      expect(text).not.toContain(g.explain);
      for (const rival of g.rivals) expect(text).not.toContain(rival);
    }
    expect(payload.state.order).toHaveLength(12);
    expect(payload.puzzle.groups.every((g: { cards: string[] }) => g.cards.length === 0)).toBe(true);
  });
});

async function protectedSteps(token: string, steps: ReplayStep[], owner?: string) {
  const ctx = { puzzle: bank.puzzles[0], validWords };
  let state = newGame(ctx.puzzle, 1);
  for (const [i, step] of steps.entries()) {
    let action: import('../src/engine/types.ts').Action;
    if (step.kind === 'link') {
      state = transition(ctx, state, { type: 'card/deselectAll' }).state;
      for (const card of step.cards) state = transition(ctx, state, { type: 'card/toggle', card }).state;
      action = { type: 'link' };
    } else if (step.kind === 'guess') {
      for (const letter of step.word) state = transition(ctx, state, { type: 'input/type', letter }).state;
      action = { type: 'guess/submit' };
    } else action = { type: step.kind === 'hint' ? 'hint' : 'panel/close' };
    const response = await call('/api/play', { number: 1, fingerprint: puzzleFingerprint(ctx.puzzle), token, moveId: `step-${i}`, game: state, action }, owner);
    expect(response.status).toBe(200);
    state = (await response.json()).state;
  }
  return state;
}

describe('protected hosted moves and ranked sessions', () => {
  it('reveals only earned clues/feedback, keeps hints, and reveals on a solve', async () => {
    const session = await started(undefined, false);
    const ctx = { puzzle: bank.puzzles[0], validWords };
    let state = await protectedSteps(session.token, [{ kind: 'link', cards: ctx.puzzle.groups[0].cards }, { kind: 'guess', word: 'SKATE' }, { kind: 'hint' }]);
    let view = await (await call('/api/play', { number: 1, fingerprint: sessionFingerprint(), token: session.token, game: state })).json();
    expect(view.puzzle.groups[0]).toMatchObject({ answer: '', category: 'Fish', explain: '', rivals: [] });
    expect(view.rows[0][0].score).toEqual(['correct','present','correct','absent','absent']);
    expect(view.state.groups[0].hinted).toBe(true);
    expect(view.puzzle.groups.slice(1).every((g: { cards: string[]; answer: string }) => !g.cards.length && !g.answer)).toBe(true);
    for (const letter of 'SHARK') state = transition(ctx, state, { type: 'input/type', letter }).state;
    const payload = { number: 1, fingerprint: sessionFingerprint(), token: session.token, moveId: 'solve', game: state, action: { type: 'guess/submit' } };
    view = await (await call('/api/play', payload)).json();
    expect(view.puzzle.groups[0].answer).toBe('SHARK');
    expect(view.events.some((e: { type: string }) => e.type === 'solved')).toBe(true);
    expect(await (await call('/api/play', payload)).json()).toEqual(view);
    expect(db.prepare('SELECT play_revision FROM sessions WHERE token = ?').get(session.token)?.play_revision).toBe(4);
    const stale = await call('/api/play', { ...payload, moveId: 'different' });
    expect(stale.status).toBe(409);
    // A reload after a lost response hydrates the authoritative result.
    const resumed = await (await call('/api/play', { ...payload, action: undefined })).json();
    expect(resumed.state.groups[0].status).toBe('solved');
  });
  it('rejects invented completion, illegal reveals, erased hints and cross-session/puzzle claims', async () => {
    const session = await started('alice', false);
    const fake = replayRun({ puzzle: bank.puzzles[0], validWords }, 1, proof(bank.puzzles[0]))!;
    expect((await call('/api/finish', { token: session.token, steps: proof(bank.puzzles[0]) }, 'alice')).status).toBe(400);
    expect((await call('/api/progress', { number: 1, game: fake, run: { ...startRun(bank.puzzles[0], Date.now()), token: session.token }, revision: 0 }, 'alice')).status).toBe(409);
    expect((await call('/api/play', { number: 1, fingerprint: sessionFingerprint(), token: session.token, game: fake, action: { type: 'panel/close' }, moveId: 'fake' }, 'alice')).status).toBe(409);
    const state = await protectedSteps(session.token, [{ kind: 'link', cards: bank.puzzles[0].groups[0].cards }, { kind: 'hint' }], 'alice');
    state.groups[0].hinted = false;
    expect((await call('/api/play', { number: 1, fingerprint: sessionFingerprint(), token: session.token, game: state, action: { type: 'hint' }, moveId: 'erase' }, 'alice')).status).toBe(409);
    expect((await call('/api/play', { number: 1, fingerprint: sessionFingerprint(), token: session.token, game: state }, 'bob')).status).toBe(401);
    expect((await call('/api/play', { number: 2, fingerprint: puzzleFingerprint(bank.puzzles[1]), token: session.token, game: null }, 'alice')).status).toBe(409);
    const forged = { ...newGame(bank.puzzles[0], 1), groups: [{ group: 0, guesses: Array(6).fill('XXXXX'), status: 'assisted', hinted: false, auto: false }], active: 0 };
    expect((await call('/api/play', { number: 1, fingerprint: sessionFingerprint(), game: forged })).status).toBe(400);
  });
  it('accepts verified completion, freezes time, and retains the helped ranking division', async () => {
    const session = await started(undefined, false);
    vi.setSystemTime(Date.now() + 10000);
    await protectedSteps(session.token, proof(bank.puzzles[0], true));
    vi.setSystemTime(Date.now() + 5000); // The final response could have been lost.
    const result = await (await call('/api/finish', { token: session.token, steps: [] })).json();
    expect(result).toMatchObject({ verified: true, elapsedMs: 10000 });
    vi.setSystemTime(Date.now() + 5000);
    expect(await (await call('/api/finish', { token: session.token, steps: [] })).json()).toEqual(result);
    await call('/api/leaderboard', { token: session.token, nickname: 'Protected Player' });
    expect((await (await call('/api/leaderboard?n=1&division=unassisted')).json()).rows).toHaveLength(0);
    expect((await (await call('/api/leaderboard?n=1&division=helped')).json()).rows).toHaveLength(1);
  });
  it('releases an answer after six legal misses and prevents duplicate guesses consuming a row', async () => {
    const session = await started(undefined, false);
    const state = await protectedSteps(session.token, [{ kind: 'link', cards: bank.puzzles[0].groups[0].cards },
      ...['SKATE','STAKE','STEAK','STARE','TEARS','RATES'].map(word => ({ kind: 'guess' as const, word }))]);
    const view = await (await call('/api/play', { number: 1, fingerprint: sessionFingerprint(), token: session.token, game: state })).json();
    expect(view.state.groups[0].status).toBe('assisted');
    expect(view.puzzle.groups[0].answer).toBe('SHARK');
    expect(view.puzzle.groups[1].answer).toBe('');
  });
  it('keeps future previews closed across the UTC release-window boundary', async () => {
    vi.setSystemTime(new Date('2026-10-07T09:59:59Z'));
    expect((await call('/api/puzzle?n=3')).status).toBe(404);
    vi.setSystemTime(new Date('2026-10-07T10:00:00Z'));
    expect((await call('/api/puzzle?n=3')).status).toBe(200);
    expect((await call('/api/puzzle?n=4')).status).toBe(404);
  });
});
function sessionFingerprint() { return puzzleFingerprint(bank.puzzles[0]); }


describe('ranked move concurrency', () => {
  it('accepts only one concurrent move from a revision and permits an idempotent retry', async () => {
    const session = await started(undefined, false);
    const ctx = { puzzle: bank.puzzles[0], validWords };
    let game = newGame(ctx.puzzle, 1);
    for (const card of ctx.puzzle.groups[0].cards) game = transition(ctx, game, { type: 'card/toggle', card }).state;
    const first = { number: 1, fingerprint: sessionFingerprint(), token: session.token, moveId: 'concurrent-one', game, action: { type: 'link' } };
    const second = { ...first, moveId: 'concurrent-two' };
    const responses = await Promise.all([call('/api/play', first), call('/api/play', second)]);
    expect(responses.map(r => r.status).sort()).toEqual([200, 409]);
    const accepted = responses[0].status === 200 ? first : second;
    expect((await call('/api/play', accepted)).status).toBe(200);
    expect(db.prepare('SELECT play_revision FROM sessions WHERE token = ?').get(session.token)?.play_revision).toBe(1);
  });
});
