import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App.tsx';
import { bootHosted } from './hosted.ts';
import type { Boot } from './ui/boot.ts';
import './styles.css';

export function Startup() {
  const [ready, setReady] = useState<Boot | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const load = async () => {
    setLoading(true); setError('');
    try { setReady(await bootHosted(window.location.search, new Date())); }
    catch { setError('Unable to load your puzzle. Your saved progress is safe. Check your connection and try again.'); }
    finally { setLoading(false); }
  };
  // The initial request is started outside React; retry is an explicit player action.
  if (ready) return <App boot={ready} />;
  return <main className="app"><h1>Missing Link</h1><p role="status">{error || 'Connect to load your saved puzzle.'}</p>
    <button className="btn btn-primary" type="button" disabled={loading} onClick={() => void load()}>{loading ? 'Loading…' : 'Try again'}</button></main>;
}

const root = document.getElementById('root');
if (root) {
  root.textContent = 'Loading Missing Link…';
  const app = createRoot(root);
  try {
    const ready = await bootHosted(window.location.search, new Date());
    app.render(<StrictMode><App boot={ready} /></StrictMode>);
  } catch {
    app.render(<Startup />);
  }
}
