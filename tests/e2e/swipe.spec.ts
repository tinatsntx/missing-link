import { expect, gridRow, linkByClick, panel, rowStates, skipHelp, test, toast, wheelTile } from './fixtures.ts';
import type { Page } from '@playwright/test';

/* SPEC §7.2 scenario 2: swipe input on the wheel with mouse (pointer) events, plus tap fallback. */

test.use({ viewport: { width: 390, height: 844 }, contextOptions: { reducedMotion: 'reduce' } });

async function center(page: Page, letter: string) {
  const box = await wheelTile(page, letter).boundingBox();
  if (!box) throw new Error(`No tile ${letter}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Press on the first letter, drag through the rest, release. */
async function swipe(page: Page, letters: string[], { release = true } = {}) {
  const points = [];
  for (const l of letters) points.push(await center(page, l));
  await page.mouse.move(points[0].x, points[0].y);
  await page.mouse.down();
  for (const p of points.slice(1)) await page.mouse.move(p.x, p.y, { steps: 8 });
  if (release) await page.mouse.up();
}

test.beforeEach(async ({ page }) => {
  await skipHelp(page);
  await page.goto('/?p=1');
  await linkByClick(page, ['BASS', 'PERCH', 'SOLE']);
  await expect(panel(page)).toBeVisible();
});

test('a swipe across five tiles submits the word', async ({ page }) => {
  await swipe(page, ['S', 'K', 'A', 'T', 'E'], { release: false });
  // While dragging: the word builds and the trace line follows.
  await expect(gridRow(page, 0)).toHaveAttribute('aria-label', 'Current word: S K A T E');
  await expect(page.locator('.wheel-trace polyline')).toHaveCount(1);
  await page.mouse.up();
  await expect(gridRow(page, 0)).toHaveAttribute('aria-label', 'Guess 1: SKATE');
  expect(await rowStates(page, 0)).toEqual(['correct', 'present', 'correct', 'absent', 'absent']);
  await expect(toast(page)).toContainText('SKATE fits the link');

  await swipe(page, ['S', 'H', 'A', 'R', 'K']);
  await expect(page.locator('.outcome')).toContainText('Solved in 2 guesses');
});

test('dragging back onto the previous tile un-selects it', async ({ page }) => {
  await swipe(page, ['S', 'H', 'A', 'H'], { release: false });
  await expect(gridRow(page, 0)).toHaveAttribute('aria-label', 'Current word: S H');
  await expect(wheelTile(page, 'A')).toHaveAttribute('aria-pressed', 'false');
  // Continue the same drag to finish SHARK.
  for (const l of ['A', 'R', 'K']) {
    const p = await center(page, l);
    await page.mouse.move(p.x, p.y, { steps: 8 });
  }
  await page.mouse.up();
  await expect(page.locator('.outcome')).toContainText('Solved in 1 guess');
});

test('a short swipe is discarded with a hint and uses no guess', async ({ page }) => {
  await swipe(page, ['S', 'H', 'A']);
  await expect(toast(page)).toHaveText('Needs 5 letters');
  await expect(gridRow(page, 0)).toHaveAttribute('aria-label', 'Current word: empty');
  await expect(page.locator('.guesses-left')).toHaveText('6 guesses left');
});

test('a swipe that is not a word shakes, clears and uses no guess', async ({ page }) => {
  await swipe(page, ['H', 'S', 'T', 'R', 'A']); // neighboring tiles, HSTRA is not a word
  await expect(toast(page)).toHaveText('Not in word list');
  await expect(gridRow(page, 0)).toHaveAttribute('aria-label', 'Current word: empty');
  await expect(page.locator('.guesses-left')).toHaveText('6 guesses left');
});

test('tap fallback: tap tiles, tap the last one to undo, Delete and Enter buttons', async ({ page }) => {
  for (const l of ['S', 'K', 'A', 'T']) await wheelTile(page, l).click();
  await wheelTile(page, 'T').click(); // tapping the last letter removes it
  await expect(gridRow(page, 0)).toHaveAttribute('aria-label', 'Current word: S K A');
  await wheelTile(page, 'S').click(); // an earlier letter is ignored
  await expect(gridRow(page, 0)).toHaveAttribute('aria-label', 'Current word: S K A');
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(gridRow(page, 0)).toHaveAttribute('aria-label', 'Current word: S K');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(toast(page)).toHaveText('Needs 5 letters');
  for (const l of ['A', 'T', 'E']) await wheelTile(page, l).click();
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(gridRow(page, 0)).toHaveAttribute('aria-label', 'Guess 1: SKATE');
});

test('keyboard letters not on the wheel are ignored with a shake', async ({ page }) => {
  await page.keyboard.type('SZ');
  await expect(gridRow(page, 0)).toHaveAttribute('aria-label', 'Current word: S');
  await expect(page.locator('.wheel')).toHaveClass(/shake-/);
  await expect(page.getByTestId('announcer')).toContainText('Z is not on the wheel');
});

test('the wheel shuffle only changes the display order', async ({ page }) => {
  const order = () => page.locator('.wheel-tile').evaluateAll((els) => els.map((e) => e.getAttribute('data-letter')));
  const before = await order();
  expect(before.join('')).toBe('HSTRALKE'); // puzzle order, clockwise from 12 o'clock
  await page.keyboard.type('SH');
  await page.getByRole('button', { name: 'Shuffle letters' }).click();
  const after = await order();
  expect(after.join('')).not.toBe(before.join(''));
  expect([...after].sort()).toEqual([...before].sort());
  await expect(gridRow(page, 0)).toHaveAttribute('aria-label', 'Current word: S H');
});

test('a touch swipe works too (touch pointer events via CDP)', async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  const pts = [];
  for (const l of ['S', 'H', 'A', 'R', 'K']) pts.push(await center(page, l));
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: p ? [{ x: p.x, y: p.y, id: 1, radiusX: 4, radiusY: 4, force: 1 }] : [],
    });
  await touch('touchStart', pts[0]);
  for (let i = 1; i < pts.length; i++) {
    // Interpolate like a finger would.
    for (let k = 1; k <= 6; k++) {
      await touch('touchMove', {
        x: pts[i - 1].x + ((pts[i].x - pts[i - 1].x) * k) / 6,
        y: pts[i - 1].y + ((pts[i].y - pts[i - 1].y) * k) / 6,
      });
    }
  }
  await expect(gridRow(page, 0)).toHaveAttribute('aria-label', 'Current word: S H A R K');
  await touch('touchEnd');
  await expect(page.locator('.outcome')).toContainText('Solved in 1 guess');
  // The page itself did not scroll during the drag.
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
