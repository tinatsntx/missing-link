# Hosted answer-protection handoff

The source leak is closed in the candidate on `fix/hosted-answer-exposure`.
The owner approved pushing and deploying the fix on 2026-10-08; publication status
must be verified from the Sites deployment result.

## Publication

1. Review the branch and its acceptance evidence. Any PR must remain draft.
   The owner authorized push and deployment; merging GitHub main is not requested.
2. Push the approved source commit to the private repository
   https://github.com/tinatsntx/missing-link and build from that exact commit.
3. Package **only `dist/`** for the existing Sites project
   `appgprj_6ac55af5f14081918e6e9ca10d9ce967`. It contains the protected HTML,
   Worker, hosting manifest, and generated migrations. Never include
   `artifacts/offline/`, repository source, maps, or old single-file builds.
4. Use the existing Sites save/deploy flow, applying additive migration
   `0002_jittery_serpent_society.sql`. Preserve the existing public audience,
   logical D1 binding `DB`, and all stored records.
5. Confirm the deployment reaches success and that anonymous hosted HTML and
   `/api/puzzle` no longer expose private fields; distant future requests and
   raw server/data paths must be 404. Check a fresh guest game and a resumed old
   game in the user's browser. Never infer publication from local test results.

Live URL: https://missing-link-daily.tinatsntx.chatgpt.site

## Player-visible differences and limits

Hosted checks need a connection. Offline self-contained play is still available
as a local artifact but cannot also protect its embedded answers. Hosted future
previews are closed until the date exists in UTC+14; normal puzzle selection
remains the player's local date. Guess limits, hints, assisted reveals, shuffle,
score divisions, streaks, saved games, and leaderboard uniqueness remain intact.
If a saved member run needs authentication again, the startup screen links to
the existing ChatGPT sign-in flow without modifying the saved game, token or timer.

Old published answers cannot be made secret again. New ranked runs now use
server-accepted moves, but this is still a community game, not a bot-proof or
prize-bearing contest. Previously unpublished future content is a separate
follow-on; preserve frozen history and existing progress when scheduling it.

Checks and screenshots are recorded under `artifacts/verification/` and
`artifacts/screenshots/`. See `docs/ACCEPTANCE.md` for the final candidate results.
