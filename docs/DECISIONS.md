# Decisions log

This log records judgment calls and every deviation from a SHOULD in `SPEC.md`, newest first.

## 2026-10-06: Implementation (Claude, model claude-opus-5-5)

Puzzle content was not changed. `npm run validate` passes with 0 errors and 0 warnings.

### Toolchain
- **Versions.** Vite 8, React 19.3, Vitest 5, ESLint 10, typescript-eslint 8.71. TypeScript is **6.0.x, not 7**: typescript-eslint supports TypeScript `<6.1`.
- **Playwright pinned to exactly 1.56.1.** That is the release whose Chromium build (1194) is preinstalled in the cloud container, so no `executablePath` override is needed. On Windows, `npx playwright install chromium` fetches the same build.
- **Validator logic lives in the engine.** It is in `src/engine/validate.ts` (pure and unit-tested). `scripts/validate-puzzles.ts` is a thin CLI run with `tsx`. Beyond SPEC §3.1 it also:
  - errors on a bad `version`, a non-date `epoch`, and an empty `category` or `explain`;
  - warns when a wheel spells a target counter-clockwise;
  - warns on an answer reused inside the same puzzle.
- **Engine purity is enforced by tooling.** `tsconfig.engine.json` compiles `src/engine/` without the DOM library. ESLint forbids React, browser globals and imports from outside the engine.
- **Test layout.** Unit tests sit next to the code (`src/**/*.test.ts`); e2e tests are in `tests/e2e/` as the spec asks. `npm test` runs Vitest; `npm run coverage` adds a 100% coverage gate for `src/engine/` and `src/storage.ts`.
- **Extra modules** beyond the SPEC §4.2 tree:
  - `src/engine/stats.ts` and `src/engine/validate.ts`, because both are game rules;
  - `src/data.ts`, which bundles the JSON and word list;
  - `src/ui/boot.ts`, the one-time startup;
  - `src/ui/messages.ts`, all player-facing wording, unit-tested.
- **Word list bundling.** It is inlined as raw text (about 76 KB of the 371 KB build). If the 400 KB budget ever gets tight, packing it as fixed-width 5-letter chunks saves about 13 KB.
- **`npm audit` findings.** It reports 3 high-severity advisories in `braces`/`micromatch`, pulled in by `vite-plugin-singlefile`. They are build-time only (a DoS from crafted glob patterns, which we never pass). The only "fix" downgrades the plugin to 0.9, so I accepted them.

### Puzzle selection and persistence
- **Keys use the displayed puzzle number.** The storage key and the seeded board order use the displayed number, not the content `id`. Past the last stored puzzle the content cycles, and keying by `id` would make day 8 load day 1's saved game. Within the first cycle the two are equal.
- **Dates before the epoch** show puzzle #1.
- **`?p=`** accepts positive integers up to 6 digits; anything else is ignored.
- **`?reset=1`** also accepts `true`/`yes`. After clearing, it is removed from the address bar with `history.replaceState`, so a reload does not wipe the new progress. Failures there, which happen in some `file://` contexts, are ignored.
- **What gets saved.** The saved state includes the board selection, the in-progress word and the wheel's shuffled display order, so a reload mid-solve restores the identical game state. Saved data is validated against the puzzle on load. Guess statuses are recomputed from the guesses rather than trusted.
- **Stats** are stored as `{ results: { [number]: { clean } } }`, and everything shown is derived from that:
  - "Played" counts completed puzzles.
  - "Completed without assists" means no group was assisted; hints are allowed.
  - The current streak is the run of consecutive puzzle numbers ending today, or yesterday if today isn't done yet.
  - Only the first completion of a number counts, so a replay after `?reset=1` doesn't double count.
- **Extra storage key.** The high-contrast preference is stored under `missing-link:v1:high-contrast`, a fourth key beyond the three in SPEC §4.3.

### Rules and input (judgment calls)
- **"Already guessed".** Repeating a guess within a group shows "Already guessed" and uses no guess. SPEC §2.2 lists three pre-checks; I added this fourth because a repeat gives no new information.
- **Words are capped at 5 letters** for swipe, tap and keyboard alike. A swipe cannot run past 5 tiles. The engine still keeps the "Needs 5 letters" length check.
- **Tap semantics.** Tapping the last selected tile removes it, mirroring the swipe backtrack. Tapping an earlier used tile does nothing. A swipe may start on the last tapped letter and continues the word.
- **Swipe vs. tap on invalid words.** A swipe that ends on an invalid word ("Not in word list") is discarded, like a short swipe. With tap or keyboard the letters stay, so they can be edited, as in Wordle.
- **Keyboard tile choice.** A typed letter uses the earliest unused matching tile in the current display order. A letter whose tiles are all used shakes like a letter that isn't on the wheel, and is announced as "No unused X on the wheel".
- **Enter during the flip.** Enter is ignored for the ~0.9 s while a row flips, as in Wordle. Typing letters is allowed.
- **Solved panel.** It returns to the board by itself 1.9 s after the flip, and a "Back to board" button skips the wait. A solved panel restored by a reload waits for the button. The assisted case waits for Continue, as specified. Before the final group, the button reads "On to the last group".
- **Auto-link timing.** The final group links itself when the third finished panel closes. Its panel notes that the three linked themselves.
- **Disabled controls stay reachable.** Link and Deselect all use `aria-disabled` instead of `disabled`, so keyboard and screen-reader users can still reach them; pressing them when unavailable does nothing. Other buttons that change state mid-reveal are guarded, never disabled, so focus never drops to `<body>`.

### Layout and visual design
- **Visual direction.** A printed puzzle page with physical pieces: newsprint paper `#EFE6D0`, blue-black press ink `#1F2433`, card-stock word cards and maple-wood letter tiles with hard offset bevels. There is no accent color; all color comes from game meaning (difficulty and feedback). In the dark theme the wood tiles stay wood. The motif is the chain link: the logo's last link is dashed, and in the solve panel a link hangs from the three words into the empty slot.
- **Fonts.** Rokkitt, a condensed wood-type slab, is the display face; it keeps FOXTROT legible on a 360 px card. Atkinson Hyperlegible Next is the body face, designed for low-vision readers. Both come from Google Fonts without blocking render (`media="print"` swap), with fallbacks Rockwell / Roboto Slab / Charter and system-ui.
- **Fonts in e2e tests.** The cloud container cannot reach Google, so e2e tests answer the Google Fonts requests from local `@fontsource` copies (dev dependency only). Screenshots therefore show the real typefaces, deterministically. The production file does not embed fonts, to stay within the size budget.
- **Card text is measured, not estimated** (`useFitText`). All words share one base size and only words too wide for it shrink, each just enough. A per-letter estimate clipped SNOW and DOWN at 360 px.
- **Board reflow.** 12 cards use a 4 × 3 grid. After the first link the remaining 9 or 6 cards reflow to 3 columns instead of leaving a 4 + 4 + 1 grid.
- **Desktop layout** (≥ 960 px) is a two-page spread: board on the left, and on the right "Links tried", the solve panel, or the results. The board stays visible but inert while solving. On mobile the panel or results replace the board view.
- **"Links tried"** is a small addition beyond the spec: a list of attempted trios. It sits beside the board on desktop and below the controls on mobile.
- **Feedback has a second, non-color cue.** A small filled pip means right spot and a ring means wrong spot. This is on top of the per-tile `aria-label`s and the high-contrast palette (orange/blue with dark text).
- **Toasts float over the masthead,** which isn't needed mid-play. They never cover the board or the words being solved, and never shift the layout.
- **Results headline.** "Flawless chain" (4 solved without help, no wrong links), "Unbroken chain" (4 without help) or "Chain complete".
- **Same view at desktop size.** The 1280 × 800 "solved board" and "results" screenshots show the same view, because desktop puts the finished board and the results side by side.
- **Countdown rollover.** If the local date changes while the results are open, the countdown becomes a "Today's puzzle is ready" link.

### Share
- **Native share first.** `navigator.share` is used whenever the browser has it, desktop included, as specified. A cancel (`AbortError`) does nothing. Any other failure falls back to `navigator.clipboard`, then `execCommand('copy')`. If everything fails, the preview text is selected and the player is told to copy it.

## 2026-10-06: Design handoff (Claude)
- The core design is Codex's "Missing Link" concept. One change came out of review: every wheel spells **2–3 plausible answers**, so the Wordle-style colors decide between them instead of being decoration.
- Seven puzzles ship in `data/puzzles.json` with `epoch` 2026-10-06. Their wheels were searched against `data/words5.txt` (12,653 words from `an-array-of-english-words`). Commonness was checked with `wordfreq`.
- Answers and rivals are always valid guesses, even when they are missing from the word list (APRIL, for example).
