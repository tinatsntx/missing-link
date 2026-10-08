import { readFileSync } from 'node:fs';
import { expect, keyboardGuess, linkByClick, skipHelp, test } from '../e2e/fixtures.ts';
import { ctxFor } from '../e2e/states.ts';
import { replayRun, startRun } from '../../src/engine/run.ts';
import { dayOne } from './clock.ts';


test('member sign-out and account switching preserve the run and offer sign-in recovery', async ({ page, context }) => {
  const identity = { 'oai-authenticated-user-id': `recovery-${Date.now()}`, 'oai-authenticated-user-email': 'player@example.test' };
  await context.setExtraHTTPHeaders(identity);
  await skipHelp(page); await page.goto('/?p=1&reset=1');
  await linkByClick(page, ['BASS','PERCH','SOLE']);
  await keyboardGuess(page, 'SKATE', 0);
  await expect(page.getByText('Progress saved to your account.', { exact: true })).toBeVisible();
  const saved = await page.evaluate(() => ({
    game: localStorage.getItem('missing-link:v1:game:1'),
    run: localStorage.getItem('missing-link:v1:run:1'),
  }));
  for (const headers of [{}, { 'oai-authenticated-user-id': 'different-account', 'oai-authenticated-user-email': 'other@example.test' }] as Record<string, string>[]) {
    await context.setExtraHTTPHeaders(headers);
    await page.reload();
    await expect(page.getByRole('status')).toContainText('account that started this puzzle');
    const signIn = page.getByRole('link', { name: 'Sign in with ChatGPT' });
    await expect(signIn).toHaveAttribute('href', '/signin-with-chatgpt?return_to=%2F%3Fp%3D1');
    await expect(signIn).toHaveAttribute('target', '_top');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeEnabled();
    expect(await page.evaluate(() => ({
      game: localStorage.getItem('missing-link:v1:game:1'),
      run: localStorage.getItem('missing-link:v1:run:1'),
    }))).toEqual(saved);
  }
  await page.screenshot({ path: 'artifacts/screenshots/protected-sign-in-recovery.png', fullPage: true });
  await context.setExtraHTTPHeaders(identity);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('.grid-row[data-row="0"]')).toHaveAttribute('aria-label', 'Guess 1: SKATE');
  const resumed = await page.evaluate(() => JSON.parse(localStorage.getItem('missing-link:v1:run:1')!));
  expect(resumed.startedAt).toBe(JSON.parse(saved.run!).startedAt);
  expect(resumed.token).toBe(JSON.parse(saved.run!).token);
  await keyboardGuess(page, 'SHARK', 1);
  await expect(page.locator('.outcome')).toContainText('Solved in 2 guesses');
});

test.beforeEach(async ({ context }) => { await dayOne(context); });

test('published artifact and unauthenticated endpoints contain no private answer bank', async ({ request, page }) => {
  const html = readFileSync('dist/index.html', 'utf8');
  for (const group of ctxFor(1).puzzle.groups) {
    expect(html).not.toContain(group.answer);
    expect(html).not.toContain(group.explain);
  }
  expect(html).not.toContain('designNotes');
  expect(html).not.toContain('sourceMappingURL');
  const daily = await (await request.get('/api/puzzle?n=1')).json();
  expect(daily.state.order).toHaveLength(12);
  expect(daily.puzzle.groups.every((g: { answer: string; cards: string[] }) => !g.answer && !g.cards.length)).toBe(true);
  for (const path of ['/api/puzzle?n=999999', '/data/puzzles.json', '/server/index.js', '/artifacts/offline/index.html', '/index.html.map']) {
    expect((await request.get(path)).status()).toBe(404);
  }
  await skipHelp(page); await page.goto('/?p=1&reset=1');
  await expect(page.locator('.card')).toHaveCount(12);
  await page.screenshot({ path: 'artifacts/screenshots/protected-board-light.png', fullPage: true });
  await linkByClick(page, ['BASS','PERCH','SOLE']);
  await keyboardGuess(page, 'SKATE', 0);
  await page.screenshot({ path: 'artifacts/screenshots/protected-panel-light.png', fullPage: true });
});

test('legacy local progress, hints, input, timer and preferences survive removal of the answer cache', async ({ page }) => {
  const ctx = ctxFor(1);
  const steps = [{ kind: 'link' as const, cards: ctx.puzzle.groups[0].cards }, { kind: 'guess' as const, word: 'SKATE' }, { kind: 'hint' as const }];
  const state = replayRun(ctx, 1, steps)!;
  const startedAt = new Date('2026-10-06T17:55:00Z').getTime();
  const run = { ...startRun(ctx.puzzle, startedAt), steps };
  await skipHelp(page);
  await page.addInitScript(({ state, run, puzzle }) => {
    if (sessionStorage.getItem('legacy-seeded')) return;
    sessionStorage.setItem('legacy-seeded', '1');
    localStorage.setItem('missing-link:v1:game:1', JSON.stringify(state));
    localStorage.setItem('missing-link:v1:run:1', JSON.stringify(run));
    localStorage.setItem('missing-link:v1:puzzle:1', JSON.stringify(puzzle));
    localStorage.setItem('missing-link:v1:high-contrast', '1');
  }, { state, run, puzzle: ctx.puzzle });
  await page.goto('/?p=1');
  await expect(page.getByTestId('clue')).toContainText('Fish');
  await expect(page.locator('.grid-row[data-row="0"]')).toHaveAttribute('aria-label', 'Guess 1: SKATE');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('missing-link:v1:run:1')!).startedAt)).toBe(startedAt);
  expect(await page.evaluate(() => localStorage.getItem('missing-link:v1:puzzle:1'))).toBeNull();
  await expect(page.locator('html')).toHaveAttribute('data-high-contrast', '');
  await page.reload();
  await expect(page.getByTestId('clue')).toContainText('Fish');
  await keyboardGuess(page, 'SHARK', 1);
  await expect(page.locator('.outcome')).toContainText('Solved in 2 guesses');
});

test('a failed guess request retains input and retry consumes exactly one guess', async ({ page }) => {
  await skipHelp(page); await page.goto('/?p=1&reset=1');
  await linkByClick(page, ['BASS','PERCH','SOLE']);
  await page.route('**/api/play', route => route.abort());
  await page.keyboard.type('SKATE'); await page.keyboard.press('Enter');
  await expect(page.getByTestId('toast')).toContainText('Retry your move');
  await expect(page.locator('.grid-row[data-row="0"]')).toHaveAttribute('aria-label', 'Current word: S K A T E');
  await page.unroute('**/api/play');
  await page.keyboard.press('Enter');
  await expect(page.locator('.grid-row[data-row="0"]')).toHaveAttribute('aria-label', 'Guess 1: SKATE');
  await page.reload();
  await expect(page.locator('.grid-row[data-row="0"]')).toHaveAttribute('aria-label', 'Guess 1: SKATE');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('missing-link:v1:game:1')!).groups[0].guesses)).toEqual(['SKATE']);
});

test('six misses reveal only the finished group and survive reload', async ({ page }) => {
  await skipHelp(page); await page.goto('/?p=1&reset=1');
  await linkByClick(page, ['BASS','PERCH','SOLE']);
  for (const [i, word] of ['SKATE','STAKE','STEAK','STARE','TEARS','RATES'].entries()) await keyboardGuess(page, word, i);
  await expect(page.locator('.outcome')).toContainText('Out of guesses');
  await expect(page.locator('.outcome')).toContainText('SHARK');
  await page.reload();
  await expect(page.locator('.outcome')).toContainText('SHARK');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.locator('.row-done')).toHaveCount(1);
  await expect(page.locator('.card')).toHaveCount(9);
  await page.screenshot({ path: 'artifacts/screenshots/protected-assisted-light.png', fullPage: true });
});
