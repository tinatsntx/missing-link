import { expect, keyboardGuess, linkByClick, panel, test } from './fixtures.ts';

/* SPEC §7.2 scenario 4: localStorage throws on every access; the game still plays. */

test.use({ viewport: { width: 390, height: 844 }, contextOptions: { reducedMotion: 'reduce' } });

test('the game is playable when localStorage throws', async ({ page }) => {
  await page.addInitScript(() => {
    const blocked = () => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    };
    Object.defineProperty(window, 'localStorage', { configurable: true, get: blocked });
  });
  await page.goto('/?p=1');

  // No stored "seen" flag, so the tutorial opens; closing it still works.
  const help = page.getByRole('dialog', { name: 'How to play' });
  await expect(help).toBeVisible();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(help).toBeHidden();

  await linkByClick(page, ['BASS', 'HARP', 'VOTE']);
  await expect(page.getByTestId('mistakes')).toHaveAttribute('data-count', '1');
  await page.getByRole('button', { name: 'Deselect all' }).click();
  await linkByClick(page, ['BASS', 'PERCH', 'SOLE']);
  await expect(panel(page)).toBeVisible();
  await keyboardGuess(page, 'SHARK', 0);
  await expect(page.locator('.outcome')).toContainText('Solved in 1 guess');
  await page.getByRole('button', { name: 'Back to board' }).click();
  await expect(page.locator('.row-done[data-group="0"]')).toContainText('Fish');

  // High contrast still toggles (preference just is not persisted).
  await page.getByRole('button', { name: 'High contrast colors' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-high-contrast', '');
});

test('the game is playable when localStorage writes fail (quota)', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    };
  });
  await page.goto('/?p=2');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await linkByClick(page, ['SOUR', 'BITTER', 'UMAMI']);
  await expect(panel(page)).toBeVisible();
  await keyboardGuess(page, 'SALTY', 0);
  await expect(page.locator('.outcome')).toContainText('Solved in 1 guess');
});
