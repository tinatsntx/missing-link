import { expect, KEY, keyboardGuess, linkByClick, panel, skipHelp, test } from './fixtures.ts';
import type { Page } from '@playwright/test';

/* SPEC §7.2 scenario 3: reloading mid-solve restores the identical state. Also ?reset=1 and ?p=. */

test.use({ viewport: { width: 390, height: 844 }, contextOptions: { reducedMotion: 'reduce' } });

/** Everything visible about the game, for before/after comparison. */
async function snapshot(page: Page) {
  return page.evaluate(() => {
    const attr = (sel: string, name: string) =>
      [...document.querySelectorAll(sel)].map((el) => el.getAttribute(name) ?? el.textContent ?? '');
    return {
      view: document.querySelector('.app')?.getAttribute('data-view'),
      title: document.querySelector('#panel-title')?.textContent,
      rows: attr('.grid-row', 'aria-label'),
      tiles: attr('.grid-tile', 'data-state'),
      wheel: attr('.wheel-tile', 'data-letter'),
      wheelStates: attr('.wheel-tile', 'data-state'),
      used: attr('.wheel-tile', 'aria-pressed'),
      clue: document.querySelector('[data-testid="clue"]')?.textContent ?? null,
      linked: attr('.row', 'data-group'),
      cards: attr('.card', 'data-card'),
      mistakes: document.querySelector('[data-testid="mistakes"]')?.getAttribute('data-count') ?? null,
      left: document.querySelector('.guesses-left')?.textContent ?? null,
    };
  });
}

test('reloading mid-solve restores the exact state', async ({ page }) => {
  await skipHelp(page);
  await page.goto('/?p=1');
  await linkByClick(page, ['BASS', 'HARP', 'VOTE']);
  await page.getByRole('button', { name: 'Deselect all' }).click();
  await page.getByRole('button', { name: 'Shuffle', exact: true }).click();
  await linkByClick(page, ['BASS', 'PERCH', 'SOLE']);
  await expect(panel(page)).toBeVisible();
  await keyboardGuess(page, 'SKATE', 0);
  await page.getByRole('button', { name: 'Reveal the link' }).click();
  await page.getByRole('button', { name: 'Shuffle letters' }).click();
  await page.keyboard.type('SH');

  const saved = await page.evaluate((k) => localStorage.getItem(k), KEY.game(1));
  const before = await snapshot(page);
  expect(before.view).toBe('panel');
  expect(before.rows[1]).toBe('Current word: S H');

  await page.reload();
  await expect(panel(page)).toBeVisible();
  const after = await snapshot(page);
  expect(after).toEqual(before);
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY.game(1))).toBe(saved);

  // And play continues from there.
  await page.keyboard.type('ARK');
  await page.keyboard.press('Enter');
  await expect(page.locator('.outcome')).toContainText('Solved in 2 guesses');
});

test('the board order survives a reload, and shuffling is saved', async ({ page }) => {
  await skipHelp(page);
  await page.goto('/?p=2');
  const order = async () => {
    await expect(page.locator('.card')).toHaveCount(12);
    return page.locator('.card').evaluateAll((els) => els.map((e) => e.getAttribute('data-card')));
  };
  const first = await order();
  await page.reload();
  expect(await order()).toEqual(first);
  await page.getByRole('button', { name: 'Shuffle', exact: true }).click();
  const shuffled = await order();
  expect(shuffled).not.toEqual(first);
  await page.reload();
  expect(await order()).toEqual(shuffled);
});

test('?reset=1 clears saved state for the loaded puzzle only', async ({ page }) => {
  await skipHelp(page);
  await page.goto('/?p=3');
  await linkByClick(page, ['OAK', 'ELM', 'ASH']);
  await expect(panel(page)).toBeVisible();
  await page.goto('/?p=4');
  await linkByClick(page, ['OWL', 'WREN', 'HAWK']);
  await expect(panel(page)).toBeVisible();

  await page.goto('/?p=3&reset=1');
  await expect(page.locator('.app')).toHaveAttribute('data-view', 'board');
  await expect(page.locator('.card')).toHaveCount(12);
  await expect(page).toHaveURL(/\?p=3$/); // reset is dropped so a reload keeps new progress
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY.game(4))).not.toBeNull();
});

test('?p=N loads that puzzle and saves under its own number', async ({ page }) => {
  await skipHelp(page);
  await page.goto('/?p=367'); // past the 365-day bank: content cycles to #2
  await expect(page.locator('.issue-number')).toHaveText('#367');
  await expect(page.locator('.card[data-card="UMAMI"]')).toBeVisible();
  await linkByClick(page, ['SOUR', 'BITTER', 'UMAMI']);
  await expect(panel(page)).toBeVisible();
  const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes(':game:')));
  expect(keys).toEqual([KEY.game(367)]);
});
