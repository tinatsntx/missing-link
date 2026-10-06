import { expect, fontsReady, skipHelp, test } from './fixtures.ts';

for (const number of [8, 365]) test(`extended puzzle #${number} fits at 360px`, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await skipHelp(page); await page.goto(`/?p=${number}`); await fontsReady(page);
  await expect(page.locator('.card')).toHaveCount(12);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(await page.locator('.card-word').evaluateAll(words => words.filter(w => w.scrollWidth > w.clientWidth + .5).map(w => w.textContent))).toEqual([]);
});

test('WebMCP tools share visible state and reject invalid selections (emulated registry)', async ({ page }) => {
  await page.addInitScript(() => {
    const tools: Record<string, unknown> = {};
    Object.defineProperty(document, 'modelContext', { value: { registerTool(tool: { name: string }, options: { signal: AbortSignal }) {
      tools[tool.name] = tool;
      options.signal.addEventListener('abort', () => { if (tools[tool.name] === tool) delete tools[tool.name]; });
    } } });
    Object.assign(window, { missingLinkTools: tools });
  });
  await skipHelp(page); await page.goto('/?p=1'); await expect(page.locator('.card')).toHaveCount(12);
  const result = await page.evaluate(async () => {
    const tools = (window as unknown as { missingLinkTools: Record<string, { annotations: { readOnlyHint: boolean }; execute(input: unknown): Promise<unknown> }> }).missingLinkTools;
    const staged = await tools.select_missing_link_cards.execute({ cards: ['BASS','PERCH','SOLE'] });
    let rejected = false;
    try { await tools.select_missing_link_cards.execute({ cards: ['BASS','BASS','SOLE'] }); } catch { rejected = true; }
    return { staged, rejected, readOnly: tools.read_missing_link_board.annotations.readOnlyHint, read: await tools.read_missing_link_board.execute({}) };
  });
  expect(result.rejected).toBe(true); expect(result.readOnly).toBe(true);
  expect(result.staged).toMatchObject({ selected: ['BASS','PERCH','SOLE'], linked: [] });
  expect(JSON.stringify(result.read)).not.toContain('SHARK');
  await expect(page.locator('.card[aria-pressed="true"]')).toHaveCount(3);
  await expect(page.locator('.panel')).toHaveCount(0);
});
