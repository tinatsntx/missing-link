import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test as base, expect } from '@playwright/test';
import type { BrowserContext, Locator, Page } from '@playwright/test';

/*
 * Shared e2e fixtures.
 *
 * Fonts: the page loads Rokkitt and Atkinson Hyperlegible Next from Google
 * Fonts. Test machines (and the cloud container) may have no route to Google,
 * so requests to fonts.googleapis.com are answered with an equivalent
 * stylesheet pointing at the @fontsource copies in node_modules. Screenshots
 * then show the real typefaces, deterministically, offline.
 */

const FONT_FILES: Array<[family: string, file: (w: number) => string, weights: number[]]> = [
  ['Rokkitt', (w) => `rokkitt/files/rokkitt-latin-${w}-normal.woff2`, [500, 700, 800]],
  [
    'Atkinson Hyperlegible Next',
    (w) => `atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-${w}-normal.woff2`,
    [400, 600, 700],
  ],
];
const FONT_ROOT = fileURLToPath(new URL('../../node_modules/@fontsource/', import.meta.url));
const FONT_CSS = FONT_FILES.flatMap(([family, file, weights]) =>
  weights.map(
    (w) =>
      `@font-face{font-family:'${family}';font-style:normal;font-weight:${w};font-display:swap;` +
      `src:url(https://fonts.gstatic.com/local/${file(w)}) format('woff2');}`,
  ),
).join('\n');

export async function routeFonts(context: BrowserContext): Promise<void> {
  await context.route('https://fonts.googleapis.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/css', body: FONT_CSS }),
  );
  await context.route('https://fonts.gstatic.com/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (!path.startsWith('/local/')) return route.abort();
    try {
      return route.fulfill({ status: 200, contentType: 'font/woff2', body: readFileSync(FONT_ROOT + path.slice(7)) });
    } catch {
      return route.abort();
    }
  });
}

export const test = base.extend<{ fonts: void; pageErrors: string[] }>({
  fonts: [
    async ({ context }, use) => {
      await routeFonts(context);
      await use();
    },
    { auto: true },
  ],
  // Any uncaught page error fails the test.
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (err) => errors.push(err.message));
      await use(errors);
      expect(errors, 'uncaught page errors').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export const KEY = {
  game: (n: number) => `missing-link:v1:game:${n}`,
  stats: 'missing-link:v1:stats',
  seenHelp: 'missing-link:v1:seen-help',
};

/** Mark the tutorial as seen before the page loads (skips the first-run dialog). */
export async function skipHelp(page: Page): Promise<void> {
  await page.addInitScript((key) => {
    try {
      window.localStorage.setItem(key, '1');
    } catch {
      // Storage blocked: the dialog will show and the test closes it.
    }
  }, KEY.seenHelp);
}

/** Seed a saved game before the first load only (reloads keep the app's own saves). */
export async function seedGame(page: Page, number: number, state: unknown): Promise<void> {
  await page.addInitScript(
    ([key, json]) => {
      if (sessionStorage.getItem('seeded:' + key)) return;
      sessionStorage.setItem('seeded:' + key, '1');
      window.localStorage.setItem(key, json);
    },
    [KEY.game(number), JSON.stringify(state)] as const,
  );
}

export const card = (page: Page, word: string): Locator => page.locator(`.card[data-card="${word}"]`);
export const wheelTile = (page: Page, letter: string): Locator =>
  page.locator(`.wheel-tile[data-letter="${letter}"]`).first();
export const gridRow = (page: Page, row: number): Locator => page.locator(`.grid-row[data-row="${row}"]`);
export const panel = (page: Page): Locator => page.locator('section.panel');
export const toast = (page: Page): Locator => page.getByTestId('toast');

/** Press Tab until `target` has focus: real keyboard navigation, no programmatic focus. */
export async function tabTo(page: Page, target: Locator, max = 80): Promise<void> {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Could not reach ${String(target)} with Tab`);
}

/** Feedback states of one guess row, e.g. ['correct', 'present', …]. */
export async function rowStates(page: Page, row: number): Promise<string[]> {
  return gridRow(page, row)
    .locator('.grid-tile')
    .evaluateAll((tiles) => tiles.map((t) => t.getAttribute('data-state') ?? ''));
}

/** Type a guess on the physical keyboard, submit it, and wait for the row to finish flipping. */
export async function keyboardGuess(page: Page, word: string, row: number): Promise<void> {
  await expect(gridRow(page, row)).toHaveAttribute('data-current', '');
  await page.keyboard.type(word);
  await expect(gridRow(page, row)).toHaveAttribute('aria-label', `Current word: ${[...word].join(' ')}`);
  await page.keyboard.press('Enter');
  await expect(gridRow(page, row)).toHaveAttribute('aria-label', `Guess ${row + 1}: ${word}`);
  await expect(page.locator('.grid-row.revealing')).toHaveCount(0);
}

/** Click three cards and Link. */
export async function linkByClick(page: Page, words: readonly string[]): Promise<void> {
  for (const w of words) await card(page, w).click();
  await page.getByTestId('link-button').click();
  await expect(page.getByTestId('toast')).not.toHaveText('Checking your move…');
}

export async function fontsReady(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}
