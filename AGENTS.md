# Missing Link: instructions for coding agents

**`docs/SPEC.md` is the source of truth. Read all of it before writing code.** If the spec and this file ever disagree, the spec wins.

## Ground rules
- **Do not change puzzle content** in `data/puzzles.json`. The wheels were searched against the word list so that each one spells 2–3 plausible answers. If validation fails, report it in `docs/DECISIONS.md` instead of editing the data.
- All game rules live in `src/engine/`, which is pure TypeScript with no React or DOM. The UI only dispatches actions and renders state.
- The owner develops on **Windows**. npm scripts must be cross-platform: no `rm -rf`, no bash-only syntax, and no inline `VAR=x cmd` env assignments (use `cross-env` if you need them).
- `localStorage` can throw. Always go through `src/storage.ts`.
- Accessibility requirements (SPEC §6.2) are part of done, not polish.

## Commands (once scaffolded)
| Task | Command |
|---|---|
| Dev server | `npm run dev` |
| Type check | `npm run typecheck` |
| Lint | `npm run lint` |
| Unit tests | `npm test` |
| Validate puzzles | `npm run validate` |
| Build single-file `dist/index.html` | `npm run build` |
| End-to-end tests | `npm run test:e2e` |

## Environment notes
- **Cloud container**: Chromium is preinstalled at `/opt/pw-browsers` and `PLAYWRIGHT_BROWSERS_PATH` is already set. Never run `playwright install`.
- **Owner's Windows machine**: it needs a one-time `npx playwright install chromium` before running e2e tests.

## Workflow
- Make small commits with clear messages.
- Before declaring done, run the full Definition of Done chain in SPEC §7.3 and **look at the screenshots** it produces.
- Record every judgment call and every deviation from a SHOULD in `docs/DECISIONS.md`.
