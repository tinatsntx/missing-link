# Decisions log

This log records judgment calls and every deviation from a SHOULD in `SPEC.md`, newest first.

## 2026-10-06: Design handoff (Claude)
- The core design is Codex's "Missing Link" concept. One change came out of review: every wheel spells **2–3 plausible answers**, so the Wordle-style colors decide between them instead of being decoration.
- Seven puzzles ship in `data/puzzles.json` with `epoch` 2026-10-06. Their wheels were searched against `data/words5.txt` (12,653 words from `an-array-of-english-words`). Commonness was checked with `wordfreq`.
- Answers and rivals are always valid guesses, even when they are missing from the word list (APRIL, for example).
