# Missing Link

*Find what connects three words. Build the missing fourth.*

Missing Link is a daily word puzzle that combines Connections, Wordscapes, and Wordle. Twelve cards hide four groups of three. Link a group, then spell its missing five-letter fourth word from an 8-letter wheel, with Wordle-style feedback deciding between the plausible candidates. The full design is in [`docs/SPEC.md`](docs/SPEC.md); judgment calls are in [`docs/DECISIONS.md`](docs/DECISIONS.md).

## Requirements

- Node.js 22.12 or newer and npm.
- For end-to-end tests on a fresh machine (including Windows), install the browser once:
  `npx playwright install chromium`
  (`@playwright/test` is pinned to 1.56.1, which uses Chromium build 1194.)

All npm scripts are cross-platform (Windows, macOS, Linux).

## Run, build, test

| Task | Command |
|---|---|
| Install exact dependencies | `npm ci` |
| Dev server (http://localhost:5173) | `npm run dev` |
| Type check (engine, app, tooling) | `npm run typecheck` |
| Lint | `npm run lint` |
| Unit tests (Vitest) | `npm test` |
| Unit tests with 100% engine coverage gate | `npm run coverage` |
| Validate puzzle data | `npm run validate` |
| Build the single file `dist/index.html` | `npm run build` |
| Preview the build (http://localhost:4173) | `npm run preview` |
| End-to-end tests (Playwright, Chromium) | `npm run test:e2e` |

The full definition-of-done chain:

```sh
npm ci && npm run typecheck && npm run lint && npm test && npm run validate && npm run build && npm run test:e2e
```

`npm run test:e2e` tests the **built** file, so run `npm run build` first. It serves `dist/` with `vite preview`, also opens `dist/index.html` over `file://`, and writes screenshots to `artifacts/screenshots/` (board, a solve panel mid-game, the solved board and the results, each at 390×844 light, 390×844 dark and 1280×800 light). The HTML report goes to `playwright-report/`.

### The single-file build

`npm run build` produces one self-contained `dist/index.html` (about 370 KB) with all JavaScript, CSS, puzzles and the word list inlined. Open it straight from disk or host it anywhere. The only network request is the optional Google Fonts stylesheet; without it the game falls back to system fonts.

## URL parameters

| Parameter | Effect |
|---|---|
| `?p=N` | Load puzzle number `N` directly (for testing and sharing). Its progress is saved under its own number. Numbers past the last stored puzzle cycle through the content: `((N-1) % count) + 1`. |
| `?reset=1` | Clear the saved game for the loaded puzzle (today's, or the one chosen with `?p=`), then drop `reset` from the address bar so a reload keeps new progress. Stats are kept. |

Example: `dist/index.html?p=4&reset=1` starts puzzle #4 from scratch.

Without `?p=`, the puzzle is chosen by the player's **local** date: puzzle #1 is the `epoch` date in `data/puzzles.json`, #2 the next day, and so on.

## Adding a puzzle

1. Append an object to `puzzles` in `data/puzzles.json` with the next `id` (ids are sequential from 1).
2. Give it exactly four groups, with difficulties 1 (yellow, easiest) to 4 (purple, trickiest). Each group needs:
   - `category`, three uppercase `cards`, and a one-line `explain`;
   - a five-letter `answer`;
   - `rivals`: other plausible five-letter members the wheel can also spell (required at difficulty 2 and above);
   - an 8-letter `wheel` that can spell the answer **and** every rival, without spelling any of them as a run in display order.
3. **Run `npm run validate` and fix every error before committing.** It checks ids, difficulties, cards, answers, rivals and wheels, warns about thin wheels (fewer than 10 dictionary words) and reused answers, and prints a table of every group with its wheel's dictionary-word count.

Do not hand-edit an existing puzzle to make it pass. Each wheel is built so it spells two or three plausible answers, so that the colors, not just the meaning, pick the right one. Answers and rivals are always valid guesses, even when they are missing from `data/words5.txt`.

## Project layout

```
src/
  engine/        pure TypeScript game rules (no React, no DOM), 100% unit-tested
  ui/            React components: board, solve panel, wheel, results, help
  storage.ts     safe localStorage wrapper with an in-memory fallback
  data.ts        bundles data/puzzles.json and data/words5.txt
  main.tsx       entry point
scripts/validate-puzzles.ts   npm run validate
tests/e2e/                    Playwright tests
data/                         puzzles and the 5-letter word list
docs/                         SPEC.md and DECISIONS.md
```

The engine has its own TypeScript project without the DOM library, and lint rules that forbid React, browser globals and imports from outside the engine. Breaking either fails `npm run typecheck` or `npm run lint`.

## Storage

Progress is saved after every action under `missing-link:v1:game:<number>`, with stats under `missing-link:v1:stats`, the tutorial flag under `missing-link:v1:seen-help`, and the high-contrast preference under `missing-link:v1:high-contrast`. If `localStorage` is missing or throws (private mode, sandboxed frames, a full quota), the game keeps working in memory without persistence.
