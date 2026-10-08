import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Fail fast with a clear message when the build is missing. */
export default function globalSetup(): void {
  const dist = fileURLToPath(new URL('../../artifacts/offline/index.html', import.meta.url));
  if (!existsSync(dist)) {
    throw new Error('artifacts/offline/index.html not found. Run `npm run build` before `npm run test:e2e`.');
  }
  mkdirSync(fileURLToPath(new URL('../../artifacts/screenshots/', import.meta.url)), { recursive: true });
}
