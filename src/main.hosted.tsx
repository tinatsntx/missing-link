import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App.tsx';
import { ApiError } from './community.ts';
import { bootHosted } from './hosted.ts';
import type { Boot } from './ui/boot.ts';
import './styles.css';

export function Startup({ initialError }: { initialError: unknown }) {
  const [ready, setReady] = useState<Boot | null>(null);
  const [error, setError] = useState(initialError);
  const [loading, setLoading] = useState(false);
  const needsSignIn = error instanceof ApiError && (error.status === 401 || error.status === 403);
  const load = async () => {
    setLoading(true);
    try { setReady(await bootHosted(window.location.search, new Date())); }
    catch (cause) { setError(cause); }
    finally { setLoading(false); }
  };
  if (ready) return <App boot={ready} />;
  return <main className="app"><h1>Missing Link</h1>
    <p role="status">{needsSignIn
      ? 'Sign in with the account that started this puzzle to resume it. Your saved progress and timer are safe.'
      : 'Unable to load your puzzle. Your saved progress is safe. Check your connection and try again.'}</p>
    {needsSignIn && <a className="btn btn-primary account-link"
      href={`/signin-with-chatgpt?return_to=${encodeURIComponent(location.pathname + location.search)}`}
      target="_top">Sign in with ChatGPT</a>}
    <button className="btn btn-quiet" type="button" disabled={loading} onClick={() => void load()}>{loading ? 'Loading…' : 'Try again'}</button>
  </main>;
}

const root = document.getElementById('root');
if (root) {
  root.textContent = 'Loading Missing Link…';
  const app = createRoot(root);
  try {
    const ready = await bootHosted(window.location.search, new Date());
    app.render(<StrictMode><App boot={ready} /></StrictMode>);
  } catch (error) {
    app.render(<Startup initialError={error} />);
  }
}
