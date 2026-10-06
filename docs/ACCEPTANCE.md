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
