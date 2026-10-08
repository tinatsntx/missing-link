# Missing Link

*Find what connects three words. Build the missing fourth.*

Missing Link is a daily word puzzle that combines Connections, Wordscapes, and Wordle. Twelve cards hide four groups of three. Link a group, then spell its missing five-letter fourth word from an 8-letter wheel, with Wordle-style feedback deciding between the plausible candidates. The full design is in [`docs/SPEC.md`](docs/SPEC.md); judgment calls are in [`docs/DECISIONS.md`](docs/DECISIONS.md).

The v2 expansion adds **365 distinct daily combinations**, elapsed time, a shared
leaderboard, optional anonymous play statistics, and ChatGPT sign-in perks. The
original seven puzzles are preserved. The year uses 75 curated groups, including
47 newly authored groups; categories and answers recur across combinations.

Guests can play and post times. Signed-in players can reserve a nickname, keep
their personal best and recent times, and resume progress on another device.
Hints and revealed answers put a run in the **With help** leaderboard section.
Posting a nickname is always optional. There is no time limit and no advantage
to signing in in the daily challenge or ranking rules.

## Requirements

- Node.js 22.13 or newer and npm (Node 24 recommended; API tests use Node SQLite).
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
| Build protected hosted and local offline artifacts | `npm run build` |
| Preview the build (http://localhost:4173) | `npm run preview` |
| End-to-end tests (Playwright, Chromium) | `npm run test:e2e` |
| Online API/UI tests against a local Worker and real SQLite/D1 | `npm run test:online` |
| Full acceptance chain, including clean install and logs | `npm run verify` |
| Generate the extended bank | `npm run generate:bank` |
| Generate database migrations | `npm run db:generate` |
| Apply migrations to local D1 | `npm run db:local` |
| Run the built online service (http://127.0.0.1:8787) | `npm run dev:online` |

The full definition-of-done chain:

```sh
npm ci && npm run typecheck && npm run lint && npm test && npm run validate && npm run build && npm run test:e2e
```

`npm run test:e2e` tests the **built offline** file, so run `npm run build` first. It serves `artifacts/offline/` with `vite preview`, also opens `artifacts/offline/index.html` over `file://`, and writes screenshots to `artifacts/screenshots/` (board, a solve panel mid-game, the solved board and the results, each at 390×844 light, 390×844 dark and 1280×800 light). The HTML report goes to `playwright-report/`.

### Protected hosting and the offline artifact

`npm run build` produces the protected hosted client at `dist/index.html`,
the existing Cloudflare Worker at `dist/server/index.js`, and Sites metadata
and migrations. The browser receives only earned clues/feedback; answer checking
uses the Worker. Connection failures retain the saved game and offer retry.
Only `dist/` belongs in the Sites deployment archive.

The self-contained offline game remains at `artifacts/offline/index.html`,
under 400 KB. Open it from disk; only optional fonts use the network.
It necessarily contains its answers and must never be included in the hosted
archive. Use `npm run preview -- --outDir artifacts/offline` to preview it.
See [answer security and publication](docs/ANSWER-SECURITY.md).

For local online development: build, run `npm run db:local`, then
`npm run dev:online`. The public ChatGPT sign-in redirects belong to Sites and
work on the published site; account tests emulate verified dispatch headers
locally rather than inventing an app-owned sign-in flow.

## URL parameters

| Parameter | Effect |
|---|---|
| `?p=N` | Load puzzle number `N` directly (for testing and sharing). Its progress is saved under its own number. The local offline artifact cycles numbers past the bank: `((N-1) % count) + 1`. Hosted future dates are unavailable until the day exists in UTC+14. |
| `?reset=1` | Clear the saved game for the loaded puzzle (today's, or the one chosen with `?p=`), then drop `reset` from the address bar so a reload keeps new progress. Stats are kept. |

Example: `artifacts/offline/index.html?p=4&reset=1` starts puzzle #4 from scratch.

Without `?p=`, the puzzle is chosen by the player's **local** date: puzzle #1 is the `epoch` date in `data/puzzles.json`, #2 the next day, and so on.

## Adding a puzzle

1. Preserve `data/puzzles.json`. Add a reviewed tuple to `data/group-seeds.json`:
   `[difficulty, category, [three cards], answer, rival]`. Cards are 2–8 letters;
   both targets are five letters and their combined letter multiset fits eight
   tiles. Both targets must plausibly fit the category.
2. Run `npm run generate:bank`. It searches filler letters, shuffles wheels to
   avoid giving away targets, validates them, and writes a compact 365-day
   schedule to `data/extended-bank.json`. Existing published daily assignments
   remain frozen in D1 even if this fallback schedule changes in a later release.
3. **Run `npm run validate` before committing.** It checks all original and
   generated puzzles, prints the wheel-word table, and reports expected answer
   reuse separately. Validation checks mechanical rules; a human still reviews
   category meanings and rival plausibility. Report an invalid original in
   `docs/DECISIONS.md` rather than editing it.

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

Timing and the statistics preference also use `src/storage.ts`.
Signed-in progress, profiles, verified runs and shared leaderboards live in D1.
Concurrent cloud saves use revisions; a conflicting device is asked to reload
instead of overwriting another device's progress. `?reset=1` starts a new run;
the account's posted result for that day remains unique.

## Improvement loop and privacy

Anonymous statistics are **off by default**. When enabled, the service stores
bounded counts of completion, guesses, hints, revealed answers and wrong links,
plus optional difficulty feedback. It stores no typed guesses, pointer paths,
email addresses or IP addresses in the improvement tables. Turning sharing off
removes the current run's contribution; a temporary connection failure retries
on subsequent saves or reload. New ranked sessions retain their current game
(including submitted guesses) to enforce accepted moves and freeze completion
on the server. These guesses are never written to improvement tables. Existing
pre-upgrade sessions retain replay verification until a checked move upgrades them.

After at least **20 contributed observations of a group**, the server can choose
among 16 validated future combinations using completion, guessing effort,
help use, wrong links and confusing-link feedback. A prior and capped penalties
bound the adjustment. It freezes the assignment atomically on first request.
Every player loading the same day number gets the same puzzle. No already served
day, original clue, game rule or score changes. This is a measured selection loop,
not autonomous rewriting of puzzles or rules. With no data it uses the baseline.

The site uses only Sites dispatch's verified identity headers. Public leaderboards
show the chosen nickname and member badge; emails are neither saved nor displayed.
Guests use unguessable session tokens. Same-origin checks protect writes. The protected hosted client has no answer bank. New ranked sessions verify moves
against server-held progress. The separate offline artifact and prior releases
contain legacy answers, so this remains a community leaderboard rather than
a prize-bearing or fraud-proof contest. There are no prizes or payments.

## Publication and proof

Source is maintained in the owner's GitHub repository. `.openai/hosting.json`
identifies the ChatGPT Site and its logical D1 binding; it contains no secrets.
Sites applies immutable generated migrations and deploys the built Worker.
`npm run verify` records every command and result under `artifacts/verification/`.
The GitHub workflow repeats checks on Windows and uploads the acceptance screenshots.
See `docs/ACCEPTANCE.md` for the latest inspected release evidence and limits.
