# Missing Link answer-security acceptance - 2026-10-08

Pre-publication acceptance for the owner-approved push and deployment.
No GitHub main merge or PR is requested; deployment evidence is recorded separately.
Branch: `fix/hosted-answer-exposure`. Base: `d3090fe4db366fe8497fc6f3df565bf04d14790b`.

The final `npm run verify` chain passed from a clean Windows install at
2026-10-08 14:14:51 UTC. The machine-readable command results and full logs
are in `artifacts/verification/results.json` and adjacent log files.

| Check | Result |
|---|---|
| Clean install, typecheck and lint | Passed |
| Unit and real SQLite API tests | 168 passed in 15 files |
| Engine and safe-storage coverage | 100% statements, branches, functions and lines |
| Puzzle validation | 365 combinations / 1,460 groups, zero errors |
| Warnings | 1,390 expected legacy answer-reuse warnings |
| Protected hosted HTML | 308,701 bytes; no private bank import |
| Separate offline artifact | 395,847 bytes; below 400,000 |
| Original game/file-protocol/accessibility/browser checks | 64 passed |
| Built Worker and real local D1 browser checks | 8 passed |
| Original puzzle data | Identical Git blob 87a25653f7d2bcdce4d9ab8f8bfcbe975d062f86 |
| Whitespace/diff validation | Passed |

The API regression first failed against the old implementation on the exposed
SHARK answer, then passed after the fix. Coverage includes masked clue data,
blocked future requests, solved/assisted reveals, guessed-letter feedback,
legacy resume, hints and timer preservation, forged progress rejection, session
ownership and puzzle binding, stale/concurrent revisions, idempotent move/finish
retries, server completion time after a lost response, and separate ranking divisions.

Hosted browser checks inspect the actual built HTML and public endpoints; raw
server/data/map/offline paths return 404. They also exercise guest posting,
member profile/history and cross-context resume, reloads, reset/repeated play
without doubled statistics, connection retry without duplicate guesses, and
six-miss reveal persistence. Identity is emulated in isolated local test contexts.
Tests used the user's browser tooling against local servers and local D1 only.
Sign-out and account-switch recovery preserve saved game/run bytes and restore
the original token, timer and guesses after signing back into the original account.
An in-memory migration check retained every seeded pre-upgrade table record.

Eighteen acceptance images were visually inspected across board, mid-solve,
solved board and results in mobile light/dark and desktop light, plus hosted
board/panel, assisted reveal, leaderboard and profile. Persistent controls and
text remain readable without horizontal clipping. The hosted panel capture
includes the transient rival toast, which clears during play.

The first online reruns failed due to asynchronous panel timing and a local
test-clock initialization error; both harness issues were corrected and the final
full chain above passed. Production ChatGPT authentication, physical-phone testing,
and a production smoke test were not run. No source or production blocker remains
for review; publication requires explicit approval and the additive 0002 migration.

This closes the browser/API leaks and protects newly created ranked sessions.
Legacy published answers cannot be made secret again. Preserve historical
content/scores; schedule new unpublished server-only groups as a separate follow-on.
See `docs/ANSWER-SECURITY.md` for the exact publication boundary and tradeoffs.

---

# Missing Link v2 acceptance — 2026-10-06

The complete `npm run verify` chain passed from a clean install on Windows,
Node 24.12.0 and Chromium build 1194. Machine-readable results and command logs
are in `artifacts/verification/` (generated locally; not committed).

| Check | Result |
|---|---|
| Clean install, typecheck and lint | Passed |
| Unit and real SQLite API tests | 159 passed in 14 files |
| Engine and safe storage coverage | 100% statements, branches, functions and lines |
| Puzzle validation | 365 combinations / 1,460 groups, zero errors |
| Validator warnings | 1,390 expected answer-reuse warnings; no other warnings |
| Single-file offline build | 394,849 bytes, below 400,000 |
| Game browser acceptance | 64 passed |
| Built Worker / local D1 browser acceptance | 3 passed |
| Original puzzle data | Unchanged from the imported handoff |

All 14 generated screenshots were inspected: board, solve panel, solved board
and results at 390×844 in light/dark and 1280×800 in light, plus the online
leaderboard and member profile. Controls and text remain readable; added account
and leaderboard sections scroll below the game. A short-lived game toast appears
in the fast member test capture; it clears during normal play.

Online acceptance exercises server timing and engine replay, reload persistence,
explicit score posting, the helped division, optional statistics and withdrawal,
reserved nicknames, account history and progress restored into a second browser
context. API tests also cover identity isolation, duplicate scores, cross-device
save conflicts, invalid proofs, request-origin checks and frozen adaptive daily
assignments. Account tests emulate Sites' verified dispatch headers; they do not
prove a production ChatGPT authentication round trip.

The 365 combinations use 75 curated groups (47 newly authored). Categories and
answers recur. Optional aggregate counts guide selection after 20 observations
per group; current and previously served daily puzzles remain frozen. This is
bounded selection among validated puzzles, with no automatic rewriting of clues
or rules.

Production version 1 deployed successfully to
`https://missing-link-daily.tinatsntx.chatgpt.site`. The public board and account
entry point were inspected in the browser. ChatGPT sign-in reached the owner's
account picker and passkey challenge; authenticated completion requires the owner
and was not performed. The in-app browser discovered both live WebMCP tools and
successfully called the visible-board read tool. Card staging remains verified
through the emulated registry test.

Physical phone and screen-reader testing remain unperformed.
Production dependencies have zero audit findings; accepted development-tool
advisories and implementation judgments are recorded in `DECISIONS.md`.

GitHub Actions repeats the Windows acceptance checks and uploads screenshots.
Production publication is recorded by the native Sites deployment operation;
local test results alone are not evidence of a successful production deployment.
