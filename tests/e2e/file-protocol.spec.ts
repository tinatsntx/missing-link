import { statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { expect, keyboardGuess, linkByClick, panel, test, wheelTile } from './fixtures.ts';

/* The single-file build must work when opened straight from disk (SPEC §4.1, §7.3). */

const DIST = fileURLToPath(new URL('../../artifacts/offline/index.html', import.meta.url));
const FILE_URL = pathToFileURL(DIST).href;

test.use({ viewport: { width: 390, height: 844 } });

test('artifacts/offline/index.html is one self-contained file under 400 KB', async ({ page }) => {
  expect(statSync(DIST).size).toBeLessThan(400 * 1024);
  const external: string[] = [];
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('file:') && !url.startsWith('data:') && !/fonts\.(googleapis|gstatic)\.com/.test(url)) {
      external.push(url);
    }
  });
  await page.goto(FILE_URL);
  await expect(page.locator('.wordmark')).toHaveText('Missing Link');
  // Only the optional Google Fonts request may leave the file.
  expect(external).toEqual([]);
  const scripts = await page.locator('script[src]').count();
  const sheets = await page.locator('link[rel="stylesheet"][href^="./"], link[rel="stylesheet"][href^="/"]').count();
  expect(scripts + sheets).toBe(0);
});

test('plays correctly from file://, including persistence and swipe', async ({ page }) => {
  await page.goto(`${FILE_URL}?p=1`);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await linkByClick(page, ['BASS', 'PERCH', 'SOLE']);
  await expect(panel(page)).toBeVisible();
  await keyboardGuess(page, 'SKATE', 0);

  // Swipe SHARK with the mouse.
  const pts = [];
  for (const l of ['S', 'H', 'A', 'R', 'K']) {
    const b = await wheelTile(page, l).boundingBox();
    if (!b) throw new Error('missing tile');
    pts.push({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  }
  await page.mouse.move(pts[0].x, pts[0].y);
  await page.mouse.down();
  for (const p of pts.slice(1)) await page.mouse.move(p.x, p.y, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('.outcome')).toContainText('Solved in 2 guesses');
  await expect(panel(page)).toBeHidden({ timeout: 6000 }); // returns to the board by itself

  await page.reload();
  await expect(page.locator('.row-done[data-group="0"]')).toContainText('Fish');
  // The tutorial does not reopen: file:// localStorage persisted the flag.
  await expect(page.getByRole('dialog', { name: 'How to play' })).toBeHidden();
});
