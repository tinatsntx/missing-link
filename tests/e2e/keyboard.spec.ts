import { card, expect, gridRow, keyboardGuess, panel, rowStates, tabTo, test, toast } from './fixtures.ts';
import type { Page } from '@playwright/test';

/*
 * SPEC §7.2 scenario 1: full keyboard playthrough of puzzle #1 at 390 × 844.
 * Runs with normal motion (flips and all). Only the keyboard is used: Tab
 * to move, Space/Enter to press, letters/Enter to guess.
 */

test.use({ viewport: { width: 390, height: 844 } });

async function selectWithKeyboard(page: Page, words: string[]) {
  for (const w of words) {
    await tabTo(page, card(page, w));
    await page.keyboard.press('Space');
    await expect(card(page, w)).toHaveAttribute('aria-pressed', 'true');
  }
}

async function pressLink(page: Page) {
  await tabTo(page, page.getByTestId('link-button'));
  await page.keyboard.press('Enter');
}

test('full keyboard playthrough of puzzle #1', async ({ page }) => {
  // Capture what Share copies: no native share sheet, clipboard stubbed.
  await page.addInitScript(() => {
    const w = window as unknown as { __copied?: string };
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          w.__copied = text;
        },
      },
    });
  });

  await page.goto('/?p=1');

  // First visit: How to play opens by itself; Escape closes it.
  const help = page.getByRole('dialog', { name: 'How to play' });
  await expect(help).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();

  // 1. A wrong trio counts one mistake.
  await selectWithKeyboard(page, ['BASS', 'HARP', 'VOTE']);
  await pressLink(page);
  await expect(toast(page)).toHaveText('Not a group');
  await expect(page.getByTestId('mistakes')).toHaveAttribute('data-count', '1');
  await expect(page.getByTestId('mistakes')).toContainText('1 wrong link');

  // Linking it again is free.
  await pressLink(page);
  await expect(toast(page)).toHaveText('Already tried');
  await expect(page.getByTestId('mistakes')).toHaveAttribute('data-count', '1');

  // 2. Link BASS / PERCH / SOLE.
  await tabTo(page, page.getByRole('button', { name: 'Deselect all' }));
  await page.keyboard.press('Enter');
  await selectWithKeyboard(page, ['BASS', 'PERCH', 'SOLE']);
  await pressLink(page);
  await expect(panel(page)).toBeVisible();
  await expect(page.locator('#panel-title')).toBeFocused();
  await expect(page.getByTestId('announcer')).toContainText('Linked: bass, perch, sole');

  // 3. SKATE: the rival toast and S correct, K present, A correct, T absent, E absent.
  await keyboardGuess(page, 'SKATE', 0);
  await expect(toast(page)).toHaveText("SKATE fits the link — but it's not the missing word.");
  expect(await rowStates(page, 0)).toEqual(['correct', 'present', 'correct', 'absent', 'absent']);
  const labels = await gridRow(page, 0)
    .locator('.grid-tile')
    .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  expect(labels).toEqual([
    'S, correct',
    'K, in word, wrong spot',
    'A, correct',
    'T, not in word',
    'E, not in word',
  ]);
  await expect(page.getByTestId('announcer')).toContainText(
    'Guess 1 of 6: S correct, K in word, wrong spot, A correct, T not in word, E not in word',
  );

  // 4. SHARK solves the group; the panel returns to the board by itself.
  await keyboardGuess(page, 'SHARK', 1);
  expect(await rowStates(page, 1)).toEqual(['correct', 'correct', 'correct', 'correct', 'correct']);
  await expect(page.locator('.outcome')).toContainText('Solved in 2 guesses');
  await expect(panel(page)).toBeHidden({ timeout: 6000 });
  await expect(page.locator('.row-done[data-group="0"]')).toContainText('Fish');

  // 5a. Next group, solved with a rival on the way.
  await selectWithKeyboard(page, ['HARP', 'ORGAN', 'FLUTE']);
  await pressLink(page);
  await expect(panel(page)).toBeVisible();
  await keyboardGuess(page, 'PIANO', 0);
  await expect(toast(page)).toContainText('PIANO fits the link');
  await keyboardGuess(page, 'VIOLA', 1);
  await expect(panel(page)).toBeHidden({ timeout: 6000 });

  // 5b. Third group, using Reveal the link once.
  await selectWithKeyboard(page, ['VOTE', 'SHADOW', 'SPELL']);
  await pressLink(page);
  await expect(panel(page)).toBeVisible();
  await tabTo(page, page.getByRole('button', { name: 'Reveal the link' }));
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('clue')).toContainText('Things you can cast');
  await keyboardGuess(page, 'DOUBT', 0);
  await expect(page.locator('.outcome')).toContainText('Solved in 1 guess');

  // 6. The last three link themselves and their panel opens.
  await expect(page.locator('.auto-note')).toBeVisible({ timeout: 6000 });
  await expect(page.locator('#panel-title')).toContainText('WALL, NEWS, SAND');
  await expect(page.getByTestId('announcer')).toContainText('Last group linked automatically: wall, news, sand');

  // Miss six times → assisted, answer revealed.
  const misses = ['SCRAP', 'REACH', 'CHAPS', 'GRAPE', 'SHAPE', 'PARCH'];
  for (const [i, word] of misses.entries()) await keyboardGuess(page, word, i);
  await expect(page.locator('.outcome-title')).toHaveText('Out of guesses');
  await expect(page.locator('.outcome-words')).toContainText('GRAPH');
  await expect(page.getByTestId('announcer')).toContainText('Out of guesses. The missing word was GRAPH.');
  await expect(page.locator('.slot')).toHaveAttribute('data-state', 'revealed');
  await expect(page.locator('.slot')).toContainText('GRAPH');
  const continueButton = page.getByRole('button', { name: 'See results' });
  await expect(continueButton).toBeFocused();
  await page.keyboard.press('Enter');

  // 7. Results: share text lines match the play.
  const share = page.getByTestId('share-text');
  await expect(share).toBeVisible();
  const expected = ['Missing Link #001', '❌🔗🔗🔗', '🟨 2/6', '🟩 2/6', '🟦 1/6 💡', '🟪 X/6'].join('\n');
  await expect(share).toHaveText(expected);
  await expect(page.getByTestId('stat-clean')).toHaveText('2/4');
  await expect(page.getByTestId('stat-guesses')).toHaveText('11');
  await expect(page.getByTestId('stat-wrong')).toHaveText('1');
  await expect(page.getByTestId('stat-hints')).toHaveText('1');
  await expect(page.getByTestId('countdown')).toHaveText(/^\d{2}:\d{2}:\d{2}$/);

  // Share falls back to the clipboard and confirms.
  await tabTo(page, page.getByTestId('share-button'));
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('share-button')).toContainText('Copied');
  expect(await page.evaluate(() => (window as unknown as { __copied?: string }).__copied)).toBe(expected);

  // Stats were recorded.
  const stats = await page.evaluate(() => localStorage.getItem('missing-link:v1:stats'));
  expect(JSON.parse(stats ?? '{}')).toEqual({ v: 1, results: { '1': { clean: false } } });
});
