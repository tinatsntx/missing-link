# Decisions log

This log records judgment calls and every deviation from a SHOULD in `SPEC.md`, newest first.

## 2026-10-06: Owner-authorized v2 expansion (Codex)

- The owner's pasted request explicitly adds times, shared leaderboards, a larger
  bank, improvement from play, GitHub and ChatGPT Sites. A follow-up makes the
  game public and adds sign-in perks. These supersede SPEC v1's exclusions;
  `docs/V2.md` records the expanded contract. Core rules and `data/puzzles.json`
  remain unchanged.
- Recovered the seven original commits from `missing-link.bundle` with a mixed
  reset, preserving working files. The builder agent file remains under
  `docs/claude-agent`, as supplied. The bundle remains locally and is ignored.
  Codex already had the correctly attached local project. GitHub source defaults
  to private; the owner explicitly selected a public playable Site.
- Added 47 authored group seeds to the 28 original groups. There are 365 distinct
  daily combinations, not 365 entirely new authored puzzles. Groups recur, with
  no repeat of the same group during the previous five baseline days. The finite
  offline schedule cycles after a year. Generation searches wheels against all
  12,653 words. Answer-reuse warnings are expected and reported in aggregate;
  other warnings still block generation.
- The new `___berry` candidate originally needed nine tiles; its reviewed rival
  became LOGAN before publication. The proposed THUMB/PHOTO wheel made only eight
  dictionary words, so that unpublished seed was replaced with `___ware`. No
  original puzzle was edited or repaired to pass validation.
- Compact group references and a fixed-width packed dictionary keep the offline
  HTML below 400,000 bytes. The dictionary is byte-for-word equivalent after
  parsing. Production additionally emits a Worker and migrations; those files
  are unnecessary for offline play.
- Wall time starts on the first selection and includes breaks, reloads and
  animation time. It stops on the final answer, before the player closes results.
  Online timing uses the server's session and first verified completion. Tiny
  network differences between the visible stopwatch and ranked time are expected.
  The stopwatch hides in narrow solve panels to retain the 360×640 layout.
- Full transcripts are replayed through the existing engine to derive rankings.
  No client-supplied score, duration or assistance flag is accepted. Transcripts
  stay on-device for resume and are sent for verification, but are not retained
  in score or improvement tables. This cannot prevent an inspected offline answer
  or a determined bot; there are no prizes. Sessions outside the 48-hour timing
  window and past/future URL previews are practice. Guests may replay; members
  have a database-enforced unique daily leaderboard entry.
- Both hints and revealed answers count as help for the separate leaderboard.
  Guest and member ranking rules are identical. Members get nickname reservation,
  cloud progress, personal best and recent history, plus a leaderboard member
  badge. Platform SIWC owns sign-in and sign-out. The Worker trusts verified
  dispatch headers and does not store users' email addresses. Local tests emulate
  those headers. Hosted SIWC reached the owner's account picker and passkey
  challenge; the owner must complete that challenge for an authenticated round trip.
- Gameplay stays in the DOM-free engine. Browser adapters handle persistence,
  networking, wall-clock reads and consent. D1 stores shared records; original
  safe local storage still supports file:// play and blocked-storage contexts.
  Cloud progress uses optimistic revisions rather than silently overwriting a
  second device's progress.
- Statistics are opt-in. Counts and optional qualitative feedback guide bounded
  future selection after 20 observations per group. The server chooses among
  validated combinations, then atomically freezes the day. It does not rewrite
  clues, change current puzzles, add unreviewed AI clues or evolve game rules.
  This needs no scheduled job; the first daily request performs the selection.
  Consent writes are serialized so an in-flight contribution cannot overtake a
  withdrawal. Offline withdrawal retries on subsequent activity/reload.
- Account navigation uses links, and statistics consent uses a labeled checkbox;
  these are the appropriate native controls for the added features. Gameplay
  controls retain buttons and accessible announcements. Existing light/dark,
  high-contrast, reduced-motion, keyboard, touch and blocked-storage checks apply.
- Added two optional WebMCP tools: read the visible board and stage three cards.
  Neither submits a guess or exposes hidden answers. An emulated browser registry
  exercises registration, visible state and invalid-input behavior. After version
  1 deployed, the real in-app browser discovered both tools and successfully called
  the visible-board read tool. Live card staging was not exercised.
- End-to-end tests use an isolated port and refuse an unrelated existing server.
  The first attempt picked up another game on 4173; those failures were discarded
  and the correct Missing Link suite was rerun. Windows clean install required
  stopping this project's running previews to release npm's locked files; the
  preview is resumed after installation rather than keeping a broken server alive.
  The acceptance runner uses plain Node (not tsx) so it can reinstall its own
  dependencies without keeping esbuild.exe locked. Screenshot preparation waits
  for hosted startup before inspecting responsive controls.
  Cross-device tests assert restored guesses and member state, since an automatic
  save may replace the temporary startup notice before it can be observed.
  GitHub's slower Windows runner exposed the same async startup race in the
  board-order test: it now waits for all twelve cards before reading their order.
  The hosted help copy says "No time limit" to accurately describe elapsed timing.
- Node's built-in SQLite enables real database API tests without a native addon.
  Minimum Node is 22.13 (24 recommended). All project npm scripts remain portable.
  Local D1 setup and production schema use generated, schema-only migrations;
  applied migrations are retained and additions append new migrations.
- Sites archive validation requires the logical binding as `"d1": "DB"`, not
  an object. The rejected first archive never deployed. The bundled packager on
  Windows uses Git Bash and process-local `TAR_OPTIONS=--force-local` so tar treats
  the drive-letter output path as a local file. No plugin files were modified.
- Production dependency audit reports zero vulnerabilities. Development tooling
  has ten advisories (four moderate, six high), including the inherited singlefile
  glob chain, Drizzle's legacy loader and local Wrangler image tools. No affected
  tooling is shipped to players. No forced dependency downgrades were applied.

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
## 2026-10-08: Close hosted answer exposure (pending publication)

- Confirmed two leaks: the single-file hosted HTML embedded the whole private bank,
  and unauthenticated GET /api/puzzle serialized full answer-bearing puzzles,
  including future previews. Repository visibility was already private.
- The hosted browser entry imports no bank or dictionary. Vite rejects private
  data imports in that build. `dist/index.html` is the protected client;
  `artifacts/offline/index.html` is the original self-contained local game.
  Offline artifacts must never enter the Sites archive. The Worker serves only
  the protected HTML and its explicit API routes; raw source/server paths are 404.
- Hosted play requires a connection to check links, guesses, hints and panel
  transitions. Typing, selecting, wheel input and shuffling stay responsive locally.
  A failed request retains the move and saved game; retries reuse a move identity.
  Startup errors offer Retry and leave local saves intact. Authentication failures
  also offer a top-level ChatGPT sign-in link to recover the original account
  without clearing or replacing the saved game, session token or timer. This intentionally
  supersedes the old hosted offline fallback, which exposed every solution.
- Server views reveal no unlinked group membership, category, answer, explanation,
  rivals or author notes. A linked group receives its wheel; hints reveal its
  category; completed groups reveal their answer/explanation. Guess feedback comes
  from the same pure engine. Six distinct legal misses still reveal an assist.
- New ranked sessions store their accepted game in existing D1 session records.
  Conditional revisions reject concurrent/stale writes, and the last move makes
  retries idempotent. Finish and cloud-save checks use that game, so a fabricated
  transcript or edited hinted/assisted flag cannot promote a new ranked run.
  Completion time freezes on the server's first accepted completion, including
  when the final response is lost. Ranking rules and minimum/maximum timing
  windows remain unchanged.
- Additive generated migration 0002 adds nullable play_state/last_move and a
  default-zero play_revision. It preserves all prior sessions, scores, profiles,
  frozen daily assignments and progress. Pre-upgrade sessions keep their old
  replay-verification path until a checked move upgrades them. Already finished
  times remain idempotent; no leaderboard entries are removed.
- Existing local/cloud game, run, statistics and preference keys are retained.
  The server validates legacy guesses before returning a view. Cached answers
  for the resumed day are removed only after a successful restore. A started
  baseline/offline puzzle can resume against that same baseline if a later frozen
  daily assignment differs. A stale ranked save resumes server-held progress.
- The server releases a day when it exists anywhere on Earth (UTC+14), independent
  of host timezone. Players still select their daily puzzle by local date.
  More distant hosted previews now return 404 before assignment/storage. Offline
  local-file testing retains ?p=N previews.
- Server-held run state contains submitted guesses solely to enforce gameplay.
  Opt-in improvement tables still receive bounded counts only; no typed guesses
  are added to telemetry. No new credentials, services or paid infrastructure.
- This closes delivery leaks, not all cheating. The previous bank has already
  been published and saved copies cannot be revoked. Repeated legacy groups and
  automated legitimate play remain possible. Future secrecy requires separately
  reviewed, previously unpublished groups stored only on the server, assigned
  only to unserved future days. Do not rewrite original data, frozen assignments,
  historical scores or Git history for that follow-on.
- Browser/API acceptance uses isolated local storage and D1. Online tests anchor
  a moving clock to day one in a local wrapper only, avoiding date-dependent
  practice/ranked failures. No production requests write scores or progress.
- Screenshot materialization returned HTTP 403 on its initial call and one
  refreshed retry; no local pixels were available here. The parent independently
  inspected it as a chat reporting answer-bank exposure; source tests independently
  reproduced the leak. No claim of a screenshot showing in-game spoilers is made.
