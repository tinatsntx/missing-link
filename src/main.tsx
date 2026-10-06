import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App.tsx';
import { boot } from './ui/boot.ts';
import './styles.css';
import { hostedBoot } from './community.ts';

const root = document.getElementById('root');
if (root) {
  const initial = boot(window.location.search, new Date());
  const ready = await hostedBoot(initial);
  createRoot(root).render(
    <StrictMode>
      <App boot={ready} />
    </StrictMode>,
  );
}
