import AxeBuilder from '@axe-core/playwright';
import { expect, seedGame, skipHelp, test } from './fixtures.ts';
import type { Page } from '@playwright/test';
import { P1 } from './states.ts';

/*
 * SPEC §6.2: automated WCAG 2 A/AA checks (names, roles, contrast) on every
 * screen, in light, dark and high-contrast modes; plus structural checks
 * axe cannot make (real buttons, 44 px targets, live region).
 */

test.use({ viewport: { width: 390, height: 844 }, contextOptions: { reducedMotion: 'reduce' } });

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return results.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    nodes: v.nodes.map((n) => `${n.target.join(' ')}: ${n.failureSummary?.split('\n').slice(0, 2).join(' ')}`),
  }));
}

const SCREENS: Array<{ name: string; state: () => unknown; ready: string }> = [
  { name: 'board', state: P1.board, ready: '.cards' },
  { name: 'solve panel', state: P1.midSolve, ready: 'section.panel' },
  { name: 'results', state: P1.finished, ready: '[data-testid="share-text"]' },
];

for (const scheme of ['light', 'dark'] as const) {
  for (const contrast of [false, true]) {
    for (const screen of SCREENS) {
      test(`axe: ${screen.name}, ${scheme}${contrast ? ', high contrast' : ''}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
        await skipHelp(page);
        if (contrast) await page.addInitScript(() => localStorage.setItem('missing-link:v1:high-contrast', '1'));
        await seedGame(page, 1, screen.state());
        await page.goto('/?p=1');
        await expect(page.locator(screen.ready)).toBeVisible();
        expect(await axe(page)).toEqual([]);
      });
    }
  }
}

test('axe: How to play dialog', async ({ page }) => {
  await page.goto('/?p=1');
  await expect(page.getByRole('dialog', { name: 'How to play' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
});

for (const screen of SCREENS) {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 360, height: 640 },
  ]) {
    test(`${screen.name} at ${viewport.width}px: every control is a named button, targets ≥ 44 px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await skipHelp(page);
      await seedGame(page, 1, screen.state());
      await page.goto('/?p=1');
      await expect(page.locator(screen.ready)).toBeVisible();
      const problems = await page.evaluate(() => {
        const out: string[] = [];
        // Clickable things are buttons (or links), never bare divs.
        for (const el of document.querySelectorAll('[onclick], [role="button"]')) {
          out.push(`non-button control: ${el.outerHTML.slice(0, 60)}`);
        }
        for (const b of document.querySelectorAll<HTMLButtonElement>('button')) {
          const r = b.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) continue; // not rendered in this view
          const name = (b.getAttribute('aria-label') ?? b.textContent ?? '').trim();
          if (!name) out.push(`unnamed button: ${b.outerHTML.slice(0, 80)}`);
          if (r.width < 44 || r.height < 44) out.push(`small target ${Math.round(r.width)}×${Math.round(r.height)}: ${name}`);
        }
        return out;
      });
      expect(problems).toEqual([]);
    });
  }
}

test('wheel tiles are buttons in a labeled group; there is a polite live region', async ({ page }) => {
  await skipHelp(page);
  await seedGame(page, 1, P1.midSolve());
  await page.goto('/?p=1');
  await expect(page.getByRole('group', { name: 'Letter wheel' }).getByRole('button')).toHaveCount(8);
  await expect(page.getByTestId('announcer')).toHaveAttribute('aria-live', 'polite');
});

test('board cards use aria-pressed and the board is inert while solving', async ({ page }) => {
  await skipHelp(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?p=1');
  const bass = page.getByRole('button', { name: 'BASS' });
  await expect(bass).toHaveAttribute('aria-pressed', 'false');
  await bass.click();
  await expect(bass).toHaveAttribute('aria-pressed', 'true');
  for (const w of ['PERCH', 'SOLE']) await page.getByRole('button', { name: w }).click();
  await page.getByRole('button', { name: 'Link', exact: true }).click();
  await expect(page.locator('section.board')).toHaveAttribute('inert', '');
  // A click on the visible (but inert) board does nothing.
  await page.locator('.card[data-card="HARP"]').click({ force: true });
  await expect(page.locator('.card[data-card="HARP"]')).toHaveAttribute('aria-pressed', 'false');
});

test('reduced motion: no flip animation runs', async ({ page }) => {
  await skipHelp(page);
  await page.goto('/?p=1');
  for (const w of ['BASS', 'PERCH', 'SOLE']) await page.locator(`.card[data-card="${w}"]`).click();
  await page.getByTestId('link-button').click();
  await page.keyboard.type('SKATE');
  await page.keyboard.press('Enter');
  const names = await page
    .locator('.grid-row[data-row="0"] .grid-tile')
    .evaluateAll((els) => els.map((e) => getComputedStyle(e).animationName));
  expect(names.every((n) => n === 'none')).toBe(true);
});
