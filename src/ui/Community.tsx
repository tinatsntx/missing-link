import { useEffect, useState } from 'react';
import { api } from '../community.ts';
import type { LeaderRow, Profile, RunTracker } from '../community.ts';
import { elapsedMs, formatElapsed } from '../engine/run.ts';
import type { Run } from '../engine/run.ts';
import type { Boot } from './boot.ts';
import { useNow } from './hooks.ts';

export function RunBar({ run }: { run: Run | null }) {
  const now = useNow(1000);
  return <div className="run-bar"><span>Elapsed <time data-testid="elapsed-time">{formatElapsed(elapsedMs(run, now.getTime()))}</time></span>
    <span>One daily puzzle. Take your time.</span></div>;
}

export function Community({ boot, tracker, run, finished, status }: { boot: Boot; tracker: RunTracker; run: Run | null; finished: boolean; status: string }) {
  const [consent, setConsent] = useState(tracker.consent);
  const [name, setName] = useState(boot.profile.nickname ?? '');
  const [message, setMessage] = useState('');
  const [division, setDivision] = useState<'unassisted' | 'helped'>('unassisted');
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  const [version, setVersion] = useState(0);
  const [pending, setPending] = useState(false);
  const [posted, setPosted] = useState(false);
  const [loadError, setLoadError] = useState('');
  const now = useNow(1000);
  const [profile, setProfile] = useState(boot.profile);
  const history = profile.history ?? [];
  const best = profile.personalBestMs ?? null;

  useEffect(() => {
    if (finished && boot.profile.signedIn && tracker.verifiedMs !== null) {
      void api<Profile>('/api/profile').then(setProfile).catch(() => {});
    }
  }, [finished, boot.profile.signedIn, tracker, run]);

  useEffect(() => {
    if (!boot.hosted || !finished) return;
    let active = true;
    api<{ rows: LeaderRow[] }>(`/api/leaderboard?n=${boot.number}&division=${division}`)
      .then(data => { if (active) { setRows(data.rows); setLoadError(''); } })
      .catch(() => { if (active) setLoadError('Leaderboard unavailable. Try again in a moment.'); });
    return () => { active = false; };
  }, [boot.hosted, boot.number, division, finished, version]);

  async function postScore() {
    setPending(true); setMessage('');
    try {
      await tracker.finish();
      if (tracker.verifiedMs === null || !run?.token) throw new Error('This practice run has no verified online time.');
      if (boot.profile.signedIn) await api('/api/profile', { nickname: name });
      await api('/api/leaderboard', { token: run.token, nickname: name });
      setPosted(true); setVersion(v => v + 1); setMessage('Your time is on the leaderboard.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not post. Try again.'); }
    finally { setPending(false); }
  }

  async function saveName() {
    setPending(true);
    try { await api('/api/profile', { nickname: name }); setMessage('Nickname saved and reserved for your account.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save.'); }
    finally { setPending(false); }
  }

  return <aside className="community" aria-label="Community and player perks">
    <details className="player-perks">
      <summary>{boot.profile.signedIn ? 'Your player profile' : 'Sign in for player perks'}</summary>
      {boot.profile.signedIn ? <>
        <p>Progress saves across devices. Your nickname is reserved, and your completed times stay in your account.</p>
        <label className="nickname-label">Leaderboard nickname
          <input autoComplete="nickname" value={name} maxLength={20} onChange={e => setName(e.target.value)} placeholder="Choose a nickname" />
        </label>
        <button type="button" className="btn btn-quiet" disabled={pending} onClick={() => void saveName()}>Save nickname</button>
        <p>Personal best: <strong>{formatElapsed(best)}</strong></p>
        {history.length > 0 && <details><summary>Your recent times</summary><ul className="score-history">
          {history.map((r, i) => <li key={`${r.number}-${i}`}>#{r.number} · {formatElapsed(r.elapsedMs)} · {r.division === 'helped' ? 'With help' : 'Unassisted'}</li>)}
        </ul></details>}
        <a className="account-link" href="/signout-with-chatgpt?return_to=%2F" target="_top">Sign out</a>
      </> : <>
        <p>Save your nickname, keep your times, and resume your puzzle on another device. Guest play stays free.</p>
        {boot.hosted ? <a className="btn btn-primary account-link" href={`/signin-with-chatgpt?return_to=${encodeURIComponent(location.pathname + location.search)}`} target="_top">Sign in with ChatGPT</a>
          : <p>Sign-in perks are available on the published game.</p>}
      </>}
    </details>

    <label className="play-consent"><input type="checkbox" checked={consent} onChange={e => {
      setConsent(e.target.checked); tracker.setConsent(e.target.checked);
    }} /> Help improve future puzzles with anonymous play statistics</label>
    <p className="community-note">Optional counts of completion, wrong links, guesses and hints. No names or recorded guesses. Turning this off removes this run’s contribution.</p>
    {status && <p className="community-status" role="status">{status}</p>}

    {finished && <section className="leaderboard" aria-labelledby="leaderboard-title">
      <h2 id="leaderboard-title">Daily leaderboard</h2>
      <p>#{boot.number} · {tracker.verifiedMs !== null ? 'Verified time' : 'Your elapsed time'} <strong>{formatElapsed(tracker.verifiedMs ?? elapsedMs(run, now.getTime()))}</strong></p>
      <div className="division-controls" aria-label="Leaderboard division">
        <button type="button" className="btn btn-quiet" aria-pressed={division === 'unassisted'} onClick={() => setDivision('unassisted')}>Unassisted</button>
        <button type="button" className="btn btn-quiet" aria-pressed={division === 'helped'} onClick={() => setDivision('helped')}>With help</button>
      </div>
      <p className="community-note">With help includes hints or revealed answers. Ranked by time, then guesses, then wrong links.</p>
      {!boot.hosted ? <p>Shared times are available on the published game. This puzzle works offline.</p>
        : loadError ? <p role="status">{loadError} <button className="btn btn-quiet" type="button" onClick={() => setVersion(v => v + 1)}>Retry leaderboard</button></p>
          : rows === null ? <p>Loading today’s times…</p>
            : rows.length === 0 ? <p>No times in this section yet. Be the first.</p>
              : <div className="leader-table-wrap"><table><caption className="sr-only">Daily {division} leaderboard</caption>
                <thead><tr><th scope="col">Place</th><th scope="col">Player</th><th scope="col">Time</th><th scope="col">Guesses</th></tr></thead>
                <tbody>{rows.map((row, i) => <tr key={i}><td>{i + 1}</td><td>{row.nickname}{row.member ? <span className="member-label"> · Member</span> : null}</td><td>{formatElapsed(row.elapsedMs)}</td><td>{row.guesses}</td></tr>)}</tbody>
              </table></div>}
      {boot.hosted && run?.token && !posted && <form onSubmit={e => { e.preventDefault(); void postScore(); }}>
        <label className="nickname-label">Public leaderboard nickname
          <input required minLength={2} maxLength={20} autoComplete="nickname" value={name} onChange={e => setName(e.target.value)} placeholder="2–20 characters" />
        </label>
        <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? 'Posting…' : 'Post my time'}</button>
      </form>}
      {consent && run?.token && <label className="feedback-label">How did today’s puzzle feel?
        <select defaultValue="" onChange={e => { if (e.target.value) void tracker.feedback(e.target.value).then(() => setMessage('Feedback saved. Thank you.')).catch(error => setMessage(String(error.message))); }}>
          <option value="" disabled>Optional feedback</option><option value="easy">Too easy</option><option value="right">Just right</option><option value="hard">Too hard</option><option value="confusing">A link was confusing</option>
        </select>
      </label>}
    </section>}
    {message && <p role="status" className="community-status">{message}</p>}
  </aside>;
}
