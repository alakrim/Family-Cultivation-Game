# Dashboard notes

> Owned by the **dashboard agent** (see `AGENTS.md`). Progress, decisions, questions for the owner, and requests to the simulation side go here. The simulation agent answers requests under each one.

## Progress

**Version 1 built** (`docs/07-dashboard-brief.md` §3):

- **Start with one command:** `npm run dashboard` launches a local-only HTTP server on `127.0.0.1` (default port `4173`, with automatic fallback if busy) and prints the browser URL. Zero runtime dependencies; Node 22 built-ins and plain HTML/CSS/JS.
- **Numbers (`src/dashboard/public/app.js`, `src/dashboard/tuning-store.mjs`):**
  - Reads all five tuning files (`sim`, `roots`, `breakthrough`, `laws`, `knowledge` — 466 parameters total), grouped by id prefix.
  - Instant search across ids and labels (automatically spans all five files when typing), plus filters for placeholders, calibrated values, hidden laws and changed values.
  - Placeholders stand out; hidden world laws are marked.
  - Synchronized range slider and whole-number input box held within `min`–`max`, with per-number, per-group, per-file and global reset.
  - Unsaved edits live in browser `localStorage`, never touching files on disk until saved.
- **Experiments, saved against changed (`src/dashboard/runner.mjs`, `src/dashboard/public/markdown.js`):**
  - Built dynamically from `tools/experiments.json`, with fields for every argument (`integer`, `text`, `text-list`) and flag (`--why`, `--level`, etc.).
  - Runs Saved (no overrides) and Changed (temporary overrides file via `CULTIVATION_TUNING_OVERRIDES`, deleted right after completion or cancellation) side by side as separate child processes.
  - Bounded parallel queue capped at `max(1, cores - 1)` workers; every run can be cancelled (kills its child processes).
  - Renders Markdown prose and aligned tables with matching cell-diff highlights between Saved and Changed.
- **One world (`src/dashboard/world-runner.ts`, `src/dashboard/public/charts.js`):**
  - Runs a child-process world sampler reading only the `docs/07` §1.4 surface (`createWorld`, `runYears`, `alive`, `REALM_NAMES`, `w.living`, `w.factions`, `w.counties`, `w.chronicle`, `w.stats`, `w.hashes`).
  - Supports Saved, Changed, and Compare (Saved vs Changed overlaid on the same axes).
  - Streams 10-year snapshots live over SSE into plain 2D SVG charts: realm pyramid (cultivators), mortals apart, factions and families alive, largest faction's share of counties, wars declared and counties taken per decade, and deaths by cause per decade.
  - Shows active factions table, searchable/filterable chronicle (by notability and kind), and final state hash with previous-run hash match verification.
- **Byte-preserving save (`src/dashboard/tuning-store.mjs`):**
  - Review & Save modal previews every `old → new` change with its label before writing.
  - Uses a JSON token-span scanner to replace only the numeric literal of each changed `value` in place; every other byte (formatting, key order, comments/whitespace, trailing newline) stays identical. Unchanged files are never rewritten.
  - Checks whole-number bounds and raw SHA-256 file hashes before writing anything; refuses stale files with `409 Conflict` and offers "Reload disk & keep my edits".
  - Writes through a same-directory temporary file with `fsync` and atomic `rename`. Never runs `git`.

## Decisions

- **JSON span scanner instead of regex or `JSON.stringify`:** The five files use four distinct formatting layouts (`sim.json` multi-line 1-space indent, `roots`/`breakthrough`/`laws` single-line with spaces, `knowledge.json` single-line without spaces inside braces). Walking JSON tokens directly locates exact character spans for `params[id].value` without risk of matching text inside labels or altering any surrounding byte.
- **Counties taken per decade:** Counts `county.taken`, `peace.county` and `revolt` chronicle events in each 10-year window, matching `tools/equilibrium.ts` §`taken`.
- **Deaths by cause per decade:** Computed from per-decade deltas of `w.stats['death.<cause>']` so all deaths (including non-chronicled ones) and any newly added death causes appear automatically.
- **Compare mode on One World:** Added alongside Saved and Changed modes so the owner can watch Saved (dashed) and Changed (solid) realm pyramids move on the same seed in a single run.
- **Offline-only assets:** No external fonts, CDNs or third-party scripts; everything is served locally from `127.0.0.1`.

## Requests to the simulation side

(None for version 1. Everything in `tools/tuning-overrides.mjs`, `tools/experiments.json` and the `docs/07` §1.4 surface worked directly.)

## Questions for the owner

1. **Computer vs phone (`docs/07` §7 Q1):** Confirmed you have Node.js on your computer, so version 1 runs locally via `npm run dashboard`. Let us know if you ever want a phone/browser-only build later.
2. **Changing `status` when tuning (`docs/07` §7 Q2):** Right now saving only changes `value` numbers and keeps every `status` untouched (`placeholder` / `calibrated`). If you want saved hand-tuned numbers to mark themselves as `tuned` later, confirm with the simulation side first so the schema allows it.
3. **Default world comparison:** In One World, when you have unsaved edits, the mode defaults to "Compare Saved vs Changed" so you can immediately see lines diverge. Tell us if you'd prefer it to default to "Changed" alone for faster runs.
