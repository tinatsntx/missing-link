import { expect, fontsReady, seedGame, skipHelp, test } from './fixtures.ts';
import type { Page } from '@playwright/test';
import { P1, puzzleFile, solvingState } from './states.ts';

/* SPEC §2.1 and §6.1: everything fits at 360 × 640 with no horizontal scroll; long words never wrap. */

test.use({ viewport: { width: 360, height: 640 }, contextOptions: { reducedMotion: 'reduce' } });

async function horizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

/** Cards whose word is clipped or wrapped. */
async function clippedCards(page: Page) {
  return page.locator('.card-word').evaluateAll((els) =>
    els
      .filter((el) => el.scrollWidth > el.clientWidth + 0.5 || el.getClientRects().length > 1)
      .map((el) => el.textContent),
  );
}

for (const puzzle of puzzleFile.puzzles) {
  test(`puzzle #${puzzle.id}: board and solve panel fit at 360×640`, async ({ page }) => {
    await skipHelp(page);
    await page.goto(`/?p=${puzzle.id}`);
    await fontsReady(page);
    await expect(page.locator('.card')).toHaveCount(12);
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    expect(await clippedCards(page)).toEqual([]);
    // Each word sits on one line.
    const lineCounts = await page.locator('.card-word').evaluateAll((els) =>
      els.map((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight))),
    );
    expect(lineCounts.every((n) => n <= 1)).toBe(true);

    // The open solve panel fits without scrolling in either direction.
    await page.evaluate(() => localStorage.clear());
    await seedGame(page, puzzle.id, solvingState(puzzle.id));
    await page.addInitScript(() => localStorage.setItem('missing-link:v1:seen-help', '1'));
    await page.reload();
    await expect(page.locator('section.panel')).toBeVisible();
    await fontsReady(page);
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    const bottom = await page.evaluate(() => document.querySelector('.wheel-row')?.getBoundingClientRect().bottom ?? 0);
    expect(bottom).toBeLessThanOrEqual(640);
    // Wheel tiles stay at least 44 px even on the smallest supported screen.
    const smallest = await page
      .locator('.wheel-tile')
      .evaluateAll((els) => Math.min(...els.map((e) => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height))));
    expect(smallest).toBeGreaterThanOrEqual(44);
  });
}

test('FOXTROT fits on its card at 360 px', async ({ page }) => {
  await skipHelp(page);
  await page.goto('/?p=4');
  await fontsReady(page);
  const word = page.locator('.card[data-card="FOXTROT"] .card-word');
  const fits = await word.evaluate((el) => el.scrollWidth <= el.clientWidth + 0.5);
  expect(fits).toBe(true);
  const size = await word.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(size).toBeGreaterThanOrEqual(12);
});

test('results and the solved board fit at 360×640 without horizontal scroll', async ({ page }) => {
  await skipHelp(page);
  await seedGame(page, 1, P1.finished());
  await page.goto('/?p=1');
  await expect(page.getByTestId('share-text')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'View the board' }).click();
  await expect(page.locator('.row-done')).toHaveCount(4);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test('toasts do not shift the layout', async ({ page }) => {
  await skipHelp(page);
  await page.goto('/?p=1');
  const top = () => page.locator('.cards').evaluate((el) => el.getBoundingClientRect().top);
  const before = await top();
  for (const w of ['BASS', 'HARP', 'VOTE']) await page.locator(`.card[data-card="${w}"]`).click();
  await page.getByTestId('link-button').click();
  await expect(page.getByTestId('toast')).toBeVisible();
  expect(await top()).toBe(before);
});
