import { fileURLToPath } from 'node:url';
import { expect, fontsReady, seedGame, skipHelp, test } from './fixtures.ts';
import type { Page } from '@playwright/test';
import { P1 } from './states.ts';

/*
 * SPEC §7.2 scenario 5: screenshots of the board, a solve panel mid-game,
 * the solved board and the results, each at 390×844 light, 390×844 dark and
 * 1280×800 light. Saved to artifacts/screenshots/.
 * States are built with the real engine and seeded into localStorage.
 */

const OUT = fileURLToPath(new URL('../../artifacts/screenshots/', import.meta.url));

const VARIANTS = [
  { name: '390x844-light', viewport: { width: 390, height: 844 }, colorScheme: 'light' as const },
  { name: '390x844-dark', viewport: { width: 390, height: 844 }, colorScheme: 'dark' as const },
  { name: '1280x800-light', viewport: { width: 1280, height: 800 }, colorScheme: 'light' as const },
];

const STATES: Array<{ name: string; state: () => unknown; prepare?: (page: Page) => Promise<void> }> = [
  {
    name: 'board',
    state: P1.board,
    prepare: async (page) => {
      await expect(page.locator('.card[aria-pressed="true"]')).toHaveCount(2);
    },
  },
  {
    name: 'solve-panel',
    state: P1.midSolve,
    prepare: async (page) => {
      await expect(page.locator('section.panel')).toBeVisible();
    },
  },
  {
    name: 'solved-board',
    state: P1.finished,
    prepare: async (page) => {
      const back = page.getByRole('button', { name: 'View the board' });
      if (await back.isVisible()) await back.click();
      await expect(page.locator('.row-done')).toHaveCount(4);
      await expect(page.locator('.board')).toBeVisible();
    },
  },
  {
    name: 'results',
    state: P1.finished,
    prepare: async (page) => {
      await expect(page.getByTestId('share-text')).toBeVisible();
    },
  },
];

for (const variant of VARIANTS) {
  test.describe(variant.name, () => {
    test.use({ viewport: variant.viewport, colorScheme: variant.colorScheme, contextOptions: { reducedMotion: 'reduce' } });

    for (const s of STATES) {
      test(`screenshot: ${s.name}`, async ({ page }) => {
        await skipHelp(page);
        await seedGame(page, 1, s.state());
        await page.goto('/?p=1');
        await expect(page.locator('.app')).toBeVisible();
        await s.prepare?.(page);
        await fontsReady(page);
        // Nothing may overflow sideways.
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
        await page.screenshot({ path: `${OUT}${s.name}-${variant.name}.png` });
      });
    }
  });
}
