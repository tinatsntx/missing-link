import { expect, keyboardGuess, linkByClick, skipHelp, test } from '../e2e/fixtures.ts';
import type { Page } from '@playwright/test';
import { ctxFor } from '../e2e/states.ts';
import { dayOne } from './clock.ts';
test.beforeEach(async ({ context }) => { await dayOne(context); });

async function complete(page: Page, hint = false) {
  for (const [i, g] of ctxFor(1).puzzle.groups.entries()) {
    if (i < 3) await linkByClick(page, g.cards);
    if (hint && i === 0) await page.getByRole('button', { name: 'Reveal the link' }).click();
    await keyboardGuess(page, g.answer, 0);
    await page.getByRole('button', { name: i === 3 ? 'See results' : i === 2 ? 'On to the last group' : 'Back to board', exact: true }).click();
  }
}

test('real D1 guest run: time, reload, optional counts, verified leaderboard and connection retry', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await skipHelp(page); await page.goto('/?p=1&reset=1');
  await expect(page.getByTestId('elapsed-time')).toHaveText('—');
  await page.getByRole('checkbox', { name: 'Help improve future puzzles with anonymous play statistics' }).check();
  await linkByClick(page, ['BASS','PERCH','SOLE']);
  await keyboardGuess(page, 'SKATE', 0);
  await page.reload();
  await expect(page.locator('.grid-row[data-row="0"]')).toHaveAttribute('aria-label', 'Guess 1: SKATE');
  await expect(page.getByTestId('elapsed-time')).not.toHaveText('—');
  await keyboardGuess(page, 'SHARK', 1);
  await page.getByRole('button', { name: 'Back to board', exact: true }).click();
  const groups = ctxFor(1).puzzle.groups;
  for (const [i, g] of groups.slice(1).entries()) {
    if (i < 2) await linkByClick(page, g.cards);
    await keyboardGuess(page, g.answer, 0);
    await page.getByRole('button', { name: i === 2 ? 'See results' : i === 1 ? 'On to the last group' : 'Back to board', exact: true }).click();
  }
  await expect(page.getByRole('heading', { name: 'Daily leaderboard' })).toBeVisible();
  const name = `Guest${Date.now().toString().slice(-9)}`;
  await page.getByLabel('Public leaderboard nickname').fill(name);
  await page.getByRole('button', { name: 'Post my time' }).click();
  await expect(page.getByRole('cell', { name, exact: true })).toBeVisible();
  await page.screenshot({ path: 'artifacts/screenshots/online-leaderboard-light.png', fullPage: true });
  await page.getByLabel('How did today’s puzzle feel?').selectOption('right');
  await expect(page.getByText('Feedback saved. Thank you.')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Help improve future puzzles with anonymous play statistics' }).uncheck();
  const oldRun = await page.evaluate(() => JSON.parse(localStorage.getItem('missing-link:v1:run:1')!));
  const oldStats = await page.evaluate(() => localStorage.getItem('missing-link:v1:stats'));
  await page.reload();
  await expect(page.getByTestId('share-text')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('missing-link:v1:stats'))).toBe(oldStats);
  await page.goto('/?p=1&reset=1');
  await page.locator('.card').first().click();
  await expect.poll(async () => (await page.evaluate(() => JSON.parse(localStorage.getItem('missing-link:v1:run:1')!)))?.token).not.toBeNull();
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem('missing-link:v1:run:1')!))).token).not.toBe(oldRun.token);
  expect(await page.evaluate(() => localStorage.getItem('missing-link:v1:stats'))).toBe(oldStats);
  await page.route('**/api/**', r => r.abort());
  await page.goto('/?p=8');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page.locator('.card')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('member run keeps a reserved nickname, account time and cross-device progress', async ({ browser }) => {
  const owner = `member-${Date.now()}`;
  const identity = { 'oai-authenticated-user-id': owner, 'oai-authenticated-user-email': 'player@example.test' };
  const first = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', extraHTTPHeaders: identity });
  await dayOne(first);
  const page = await first.newPage(); await skipHelp(page);
  await page.goto('http://127.0.0.1:8796/?p=1&reset=1');
  await page.getByText('Your player profile', { exact: true }).click();
  const name = `Member${Date.now().toString().slice(-9)}`;
  await page.getByLabel('Leaderboard nickname', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'Save nickname' }).click();
  await expect(page.getByText('Nickname saved and reserved for your account.')).toBeVisible();
  await linkByClick(page, ['BASS','PERCH','SOLE']);
  await keyboardGuess(page, 'SKATE', 0);
  await expect(page.getByText('Progress saved to your account.', { exact: true })).toBeVisible();
  const second = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', extraHTTPHeaders: identity });
  await dayOne(second);
  const resumed = await second.newPage(); await skipHelp(resumed);
  await resumed.goto('http://127.0.0.1:8796/?p=1');
  await expect(resumed.locator('.grid-row[data-row="0"]')).toHaveAttribute('aria-label', 'Guess 1: SKATE');
  // The automatic save can replace the startup notice; the restored guess proves hydration.
  await expect(resumed.getByText('Your player profile', { exact: true })).toBeVisible();
  await keyboardGuess(resumed, 'SHARK', 1);
  await resumed.getByRole('button', { name: 'Back to board', exact: true }).click();
  for (const [i, g] of ctxFor(1).puzzle.groups.slice(1).entries()) {
    if (i < 2) await linkByClick(resumed, g.cards);
    if (i === 0) await resumed.getByRole('button', { name: 'Reveal the link' }).click();
    await keyboardGuess(resumed, g.answer, 0);
    await resumed.getByRole('button', { name: i === 2 ? 'See results' : i === 1 ? 'On to the last group' : 'Back to board', exact: true }).click();
  }
  await resumed.getByLabel('Public leaderboard nickname').fill(name);
  await resumed.getByRole('button', { name: 'Post my time' }).click();
  await resumed.getByRole('button', { name: 'With help', exact: true }).click();
  await expect(resumed.getByRole('cell', { name: `${name} · Member`, exact: true })).toBeVisible();
  await resumed.getByText('Your player profile', { exact: true }).click();
  await resumed.getByText('Your recent times', { exact: true }).click();
  await expect(resumed.locator('.score-history')).toContainText('#1');
  await resumed.screenshot({ path: 'artifacts/screenshots/member-profile-light.png', fullPage: true });
  await first.close(); await second.close();
});

test('helped runs stay out of the unassisted division and sign-in is a top-level platform link', async ({ page }) => {
  await skipHelp(page); await page.goto('/?p=1&reset=1');
  await page.getByText('Sign in for player perks', { exact: true }).click();
  const signIn = page.getByRole('link', { name: 'Sign in with ChatGPT' });
  await expect(signIn).toHaveAttribute('href', '/signin-with-chatgpt?return_to=%2F%3Fp%3D1');
  await expect(signIn).toHaveAttribute('target', '_top');
  await complete(page, true);
  const name = `Help${Date.now().toString().slice(-9)}`;
  await page.getByLabel('Public leaderboard nickname').fill(name);
  await page.getByRole('button', { name: 'Post my time' }).click();
  await expect(page.getByText('Your time is on the leaderboard.')).toBeVisible();
  await expect(page.getByRole('cell', { name, exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'With help', exact: true }).click();
  await expect(page.getByRole('cell', { name, exact: true })).toBeVisible();
});
