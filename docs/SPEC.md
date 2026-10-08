# Missing Link — Build Spec v1

> **Owner-authorized answer-protection fix (2026-10-08):** Hosted solutions must
> remain on the existing server. The local offline artifact remains available
> separately; it must not be published with the hosted game. Hosted checks now
> require connectivity and future previews are gated by the latest local date
> anywhere on Earth. Preserve original puzzle content, saved progress, timing
> semantics and ranking rules. See `docs/ANSWER-SECURITY.md` and the dated
> decision record for the security boundary and publication requirements.


> **Owner-authorized v2 expansion (2026-10-06):** The original gameplay and
> seven puzzles remain unchanged. The owner now requests a larger validated
> puzzle bank, elapsed times, a shared leaderboard, optional anonymous play
> statistics, ongoing improvement of future daily puzzles, GitHub, and ChatGPT
> Sites publication. `docs/V2.md` is part of this build contract and supersedes
> the v1 exclusions for these features. All other v1 requirements still apply.

*Find what connects three words. Build the missing fourth.*

A daily word puzzle that combines three games:

- **Connections**: spot three words that share a hidden link.
- **Wordscapes**: swipe letters on a wheel to build a word.
- **Wordle**: colored feedback tells you how close each guess is.

All three point at one target, the group's **missing fourth word**.

Throughout this spec, **MUST** marks a requirement and **SHOULD** marks a strong default you can deviate from for a good reason. If you deviate, record the reason in `docs/DECISIONS.md`.

---

## 1. The core loop

1. The board shows **12 word cards**. They form **4 hidden groups of 3**. Each group is also missing a fourth member, which is always a **5-letter word**.
2. The player selects 3 cards and taps **Link**.
   - **Correct trio**: the three cards lock together and the **solve panel** opens. The category name stays hidden.
   - **Wrong trio**: the cards shake and the mistake counter goes up. If exactly 2 of the 3 cards belong together, show **"One away…"**.
3. In the solve panel the player builds 5-letter guesses from an **8-tile letter wheel**. Each guess gets Wordle-style feedback. The player has **6 guesses** to find the missing word.
4. **Solved**: the group flips to its difficulty color and shows the category, all four words, and a one-line explanation. The player returns to the board.
   **Out of guesses**: the answer is revealed and the group is marked **assisted**. The game continues.
5. When 3 groups are solved, the last 3 cards are **linked automatically** because no other choice is possible. Its solve panel then opens.
6. After all 4 groups are done, show the **results screen** with a spoiler-free share card.

A good session takes 5–10 minutes. There is no timer. No outcome ends the game early.

### Why the wheel matters (design intent, don't break this)

Each wheel is built so it can spell **two or three plausible answers**. For example, the "things you can cast" wheel spells both DOUBT and STONE. Knowing the meaning narrows things to a few candidates, and the colors pick the right one. If a change would leave a wheel with only one sensible answer, it removes the Wordle half of the game. The puzzle data and validator protect this.

---

## 2. Rules in detail

### 2.1 Board and linking
- 12 cards in a **4-column × 3-row** grid. Words are uppercase and can be 2–8 letters long. Long words like FOXTROT must fit at 360 px viewport width without wrapping. Shrink the font size if needed.
- The initial card order MUST be a **deterministic seeded shuffle** keyed on the puzzle id, so a refresh shows the same order. Cards from the same group should not all sit in one row.
- Controls: **Shuffle** (random reorder of unlinked cards), **Deselect all**, and **Link** (enabled only when exactly 3 cards are selected).
- Tapping a selected card deselects it. A 4th card cannot be selected.
- Wrong link:
  - Mistakes are counted with **no limit**.
  - Submitting the same wrong trio again (in any order) shows **"Already tried"** and does **not** count.
  - "One away…" appears when exactly 2 of the 3 selected cards share a group.
- Solved and linked groups move to the top of the board as full-width rows. Unsolved cards stay below.
- While a solve panel is open, the board is **not** interactive. Play is sequential: link one group, solve it, then link the next.

### 2.2 The solve panel
- Shows the three linked words, an empty slot for the missing word (`BASS · PERCH · SOLE · _ _ _ _ _`), the 6-row guess grid, the wheel, and controls.
- **Wheel**: 8 letter tiles arranged in a circle. Display order comes from the puzzle data's `wheel` string, clockwise from 12 o'clock. A **Shuffle** button in the center reorders the tiles (visual only).
- **Building a word**. There are three input methods, and all MUST work:
  1. **Swipe**: press on a tile and drag across others. A line traces the path. Each tile can be used once per word. Dragging back onto the previous tile un-selects it. On release, a 5-letter word is submitted. A shorter word is discarded with a gentle "Needs 5 letters" hint.
  2. **Tap**: tapping tiles appends letters. **Enter** submits and **Delete** removes the last letter.
  3. **Physical keyboard**: typing a letter uses an unused tile with that letter. Backspace and Enter work. Letters not on the wheel are ignored, with a subtle shake.
- **Validation**. These checks happen before a guess is consumed:
  - Not exactly 5 letters → "Needs 5 letters".
  - Not formable from the wheel (impossible via swipe or tap, but keep the check) → "Use the wheel's letters".
  - Not in the word list → "Not in word list". The tiles shake and **no guess is used**.
- **Feedback** follows standard Wordle scoring with correct duplicate-letter handling (see §5):
  - `correct`: right letter, right spot.
  - `present`: in the word, wrong spot.
  - `absent`: not in the word.
  - Tiles flip in sequence.
- The **wheel tiles** take the best known state for their letter, in the order correct > present > absent > unknown, like Wordle's keyboard. Absent tiles dim but remain usable.
- **Rival guess**: when a guess is one of the group's `rivals`, show the normal colors plus the toast **"{WORD} fits the link — but it's not the missing word."**
- **Reveal the link** is a hint button. It shows the category name in the panel and marks the group as **hinted**. It can be used at any point during solving.
- **Solved**: celebrate briefly, honoring reduced-motion settings. Reveal the category, the four words, and `explain`, then return to the board.
- **6 misses**: reveal the answer in the slot and mark the group **assisted**, then return to the board after the player taps Continue.

### 2.3 Results
- Show these items:
  - Groups solved without help (0–4).
  - Total word guesses.
  - Wrong links.
  - Hints used.
  - Time to the next puzzle as a live countdown to local midnight.
  - The share card preview.
  - A **Share** button. It uses `navigator.share` when available and otherwise copies to the clipboard with a "Copied" confirmation. Both MUST fail gracefully.
- Stats are stored locally: played, completed without assists, current streak, max streak. The streak counts consecutive puzzle days completed.

### 2.4 Share card (spoiler-free)
```
Missing Link #001
🔗❌🔗🔗
🟨 2/6
🟪 1/6 💡
🟦 3/6
🟩 X/6
```
- Line 2 has one emoji per **player-made** link attempt in order: 🔗 for correct and ❌ for wrong. The automatic final link is not included.
- Each following line is one group, in the order solved. It shows the difficulty square (1🟨 2🟩 3🟦 4🟪) and `guesses/6`, or `X/6` if assisted. Append ` 💡` if the group was hinted.
- The puzzle number is zero-padded to 3 digits.

### 2.5 Puzzle of the day
- `data/puzzles.json` has an `epoch` date. Puzzle #1 is the epoch date, #2 the next day, and so on, using the player's **local** date. Past the last puzzle, cycle with `((n-1) % count) + 1` while the displayed number keeps counting up.
- `?p=N` loads puzzle N directly for testing and sharing. Its state saves under its own id.
- `?reset=1` clears saved state for the loaded puzzle.

### 2.6 First run
- A **How to play** modal opens automatically on the first visit and from a `?` button. It covers the loop in 3 short steps with a tiny visual of a feedback row. It MUST take under 20 seconds to read.

---

## 3. Puzzle data

`data/puzzles.json` is the source of truth. Do not hand-edit the puzzles. Their wheels were searched and checked against the word list. If a puzzle fails validation, report it instead of "fixing" the content.

```jsonc
{
  "version": 1,
  "epoch": "2026-10-06",            // local date of puzzle #1
  "puzzles": [{
    "id": 1,
    "groups": [{
      "category": "Things you can cast",
      "difficulty": 3,               // 1 yellow (easiest) … 4 purple (trickiest)
      "cards": ["VOTE", "SHADOW", "SPELL"],
      "answer": "DOUBT",             // always 5 letters
      "rivals": ["STONE"],           // other plausible members the wheel can spell
      "wheel": "SOBNUDTE",           // 8 letters, display order, clockwise from top
      "explain": "Cast a vote, cast a shadow, cast a spell, cast doubt."
    }],
    "designNotes": ["…"]             // red herrings, for authors only; never shown
  }]
}
```

### 3.1 Validator (`npm run validate`)
Write `scripts/validate-puzzles.ts`. It exits non-zero on any **error** and prints **warnings** and an info table.

Errors:
1. Ids are sequential starting at 1.
2. Each puzzle has exactly 4 groups whose difficulties are exactly {1,2,3,4}.
3. Each group has exactly 3 cards. Every word is `^[A-Z]+$`. The 12 cards in a puzzle are unique.
4. `answer` matches `^[A-Z]{5}$`. Every rival matches `^[A-Z]{5}$`. The answer and rivals are unique within the group and are not any card in the puzzle.
5. `wheel` matches `^[A-Z]{8}$`.
6. The answer and every rival can be formed from the wheel as a multiset. Each tile is used at most once.
7. The wheel's display order does not spell the answer or any rival as a contiguous run, including wrap-around.
8. Groups with difficulty ≥ 2 have at least one rival.

Warnings:
- A difficulty-1 group with no rivals.
- An answer reused across puzzles.
- A wheel that forms fewer than 10 dictionary words.

Info table, one row per group: puzzle, difficulty, category, answer, rivals, and the count of dictionary words formable from the wheel.

### 3.2 Word list
`data/words5.txt` holds 12,653 lowercase 5-letter words, one per line. It comes from the `an-array-of-english-words` npm package. **Valid guesses = this list ∪ every answer and rival in `puzzles.json`.** That union is needed because, for example, APRIL is a rival but is a proper noun missing from the list. Build the union once at startup and store it as a `Set`. Uppercase everything internally.

---

## 4. Architecture

### 4.1 Stack
- **Vite + React 19 + TypeScript**, with `strict: true`. No UI kit and no state library.
- **`vite-plugin-singlefile`**, so `npm run build` emits a **single self-contained `dist/index.html`** with all JS, CSS, and data inlined. It MUST work when opened directly from disk (`file://`). It is also published as a web page in that form. Target under 400 KB.
- **Vitest** for unit tests. **Playwright (`@playwright/test`)** for end-to-end tests.
- npm scripts MUST be cross-platform. The owner develops on **Windows**, so avoid `rm -rf`, `&&`-chained env vars, and bash-only syntax.

### 4.2 Structure
```
src/
  engine/            # pure TypeScript, no React, no DOM, 100% unit-tested
    types.ts
    scoring.ts       # scoreGuess(guess, answer) → TileState[5]
    wheel.ts         # canForm(word, wheel), letterStates(guesses)
    game.ts          # reducer(state, action) + selectors
    share.ts         # buildShareText(state, puzzle)
    daily.ts         # puzzleNumberForDate(date, epoch), resolvePuzzle(url, date)
    rng.ts           # seeded shuffle (e.g. mulberry32)
    words.ts         # buildValidWords(listText, puzzles)
  storage.ts         # safe localStorage wrapper: every call in try/catch, in-memory fallback
  ui/                # React components
  main.tsx
scripts/validate-puzzles.ts
tests/e2e/
docs/SPEC.md, docs/DECISIONS.md
```
All game rules MUST live in `src/engine/`. UI components dispatch actions and render state. They do not decide outcomes.

### 4.3 State and persistence
- `GameState` is serializable. It holds the card order, link attempts, solved groups (with guesses, hinted, assisted, and solve order), the active group, and the current guess rows.
- Save after every action to `localStorage` under `missing-link:v1:game:<puzzleId>`. Stats go under `missing-link:v1:stats` and the seen-tutorial flag under `missing-link:v1:seen-help`.
- **Storage can be missing or throw**, for example in private mode or inside a sandboxed frame. The game MUST run normally without it, just without persistence.
- Reloading mid-game restores the exact state, including an open solve panel and its guesses.

---

## 5. Scoring algorithm (must match Wordle)
Two passes:
1. Mark every position where `guess[i] === answer[i]` as `correct` and decrement the remaining count of that letter.
2. For each other position, mark `present` if that letter still has a remaining count, and decrement it. Otherwise mark `absent`.

Required unit cases (answer → guess → result, where c = correct, p = present, a = absent):

| Answer | Guess | Result |
|---|---|---|
| SHARK | SKATE | c p c a a |
| DOUBT | STONE | a p p a a |
| ALARM | LLAMA | a c c p p |
| HORSE | HOUSE | c c a c c |
| GRAPH | SCRAP | a a p p p |
| SPEED | EERIE | p p a a a |
| ABBEY | BABES | p p c c a |

---

## 6. Experience and accessibility

### 6.1 Visual direction
**Load the `frontend-design` skill before building any UI.** The direction is a tactile printed puzzle, not a SaaS dashboard:
- Warm paper-toned surfaces and ink-dark type.
- Letter tiles that feel like chunky physical game pieces, with a slight bevel and a satisfying press state.
- One distinctive display face for the title and tiles, loaded from Google Fonts with a system fallback, plus a clean body face.
- The four difficulty colors (yellow, green, blue, purple) MUST stay recognizable for players who know Connections, but they can be tuned.

Requirements:
- Light and dark themes via `prefers-color-scheme`.
- Mobile-first: everything fits at 360 × 640 with no horizontal scroll, and it also looks deliberate at desktop width.
- No layout jumps when toasts appear.

### 6.2 Accessibility (non-negotiable)
- Every control is a real `<button>` with an accessible name. Cards use `aria-pressed`. Wheel tiles are buttons in a labeled group.
- The game can be completed with **keyboard only** and with a **screen reader**. Swipe is an enhancement, never the only way.
- A polite `aria-live` region announces link results ("Linked: bass, perch, sole", "One away", "Not a group"). It announces guess feedback in words ("Guess 2 of 6: S correct, H not in word, A correct, R not in word, K in word, wrong spot"), plus rival toasts, solves, and reveals.
- Feedback is never conveyed by color alone. Each feedback tile has an `aria-label`. Provide a **High contrast** toggle that swaps to an orange/blue palette, like Wordle's.
- Visible focus rings, touch targets of at least 44 px, and respect for `prefers-reduced-motion` (no flips, shakes, or confetti; use instant state changes).
- Text contrast is at least WCAG AA in both themes.

---

## 7. Testing and acceptance

### 7.1 Unit (Vitest)
Cover these, aiming for full coverage of `src/engine/`:
- Scoring, including all cases in §5.
- `canForm`, including duplicate letters.
- Link validation: correct, one away, wrong, and already tried.
- The auto-link of the final group.
- Guess validation: length, formable, and dictionary, including the rule that answers and rivals are always valid.
- Assisted after 6 misses.
- Hinted flag.
- Share text for a scripted game: compare exact strings.
- Puzzle number by date, including cycling and `?p=`.
- Seeded shuffle determinism.
- Storage failure fallback.

### 7.2 End-to-end (Playwright, Chromium)
- Chromium is preinstalled. Use `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers` and do **not** run `playwright install`. If needed, set `executablePath: '/opt/pw-browsers/chromium'` or locate the binary under that directory.
- Test against the **built single file**. Serve `dist/` with `vite preview`, and also run at least one test that opens `dist/index.html` via `file://`.

Scenarios:
1. **Full keyboard playthrough of puzzle #1 at 390 × 844.**
   - Link one wrong trio, expecting a mistake count of 1.
   - Link BASS/PERCH/SOLE.
   - Guess SKATE, expecting the rival toast and colors S=correct, K=present, A=correct, T=absent, E=absent.
   - Guess SHARK, which should solve the group.
   - Link the next two groups and solve them, using Reveal the link once.
   - Confirm the final group auto-links, then miss 6 times to get an assisted group.
   - Results show a share text whose emoji lines match the play.
2. **Swipe input**: drag across wheel tiles with mouse events to submit a guess.
3. **Persistence**: reload mid-solve and the state is identical.
4. **Storage blocked**: stub `localStorage` to throw. The game is still playable.
5. **Screenshots** saved to `artifacts/screenshots/`: board, solve panel mid-game, solved board, and results. Capture each at 390 × 844 light, 390 × 844 dark, and 1280 × 800 light.

### 7.3 Definition of done
- `npm ci && npm run typecheck && npm run lint && npm test && npm run validate && npm run build && npm run test:e2e` all pass.
- `dist/index.html` is a single file under 400 KB that plays correctly from `file://`.
- **Look at your screenshots** and fix anything cramped, overlapping, clipped, or off-brand before declaring done.
- `README.md` covers how to run, build, test, add a puzzle (with a validator reminder), and the `?p=` and `?reset=1` params.
- `docs/DECISIONS.md` lists every SHOULD you deviated from, plus any judgment calls.
- A git history of small, meaningful commits.

---

## 8. Out of scope for v1
Accounts, servers, analytics, ads, currencies, extra modes, timers, puzzle editors, leaderboards, sound, and PWA/offline caching. The puzzle itself has to earn the return visit. Keep the code ready for later additions, but do not build them.
