# Dashboard notes

> Owned by the **dashboard agent** (see `AGENTS.md`). Progress, decisions, questions for the owner, and requests to the simulation side go here. The simulation agent answers requests under each one.

## Progress

**Version 1 built** (`docs/07-dashboard-brief.md` §3):

- **Easy one-click start and browser auto-open:**
  - `npm run dashboard` launches a local-only HTTP server on `127.0.0.1` (default port `4173`, with automatic fallback if busy) and opens the user's browser automatically (unless `--no-open`, `NO_OPEN=1`, CI, or tests are active).
  - Double-clickable launchers live in `src/dashboard/` for non-technical use: `Open-Tuning-Dashboard.bat` (Windows), `Open-Tuning-Dashboard.command` (macOS), and `Open-Tuning-Dashboard.sh` (Linux). Each checks Node 22.18+ with plain-language messages and starts the dashboard.
- **Numbers (`src/dashboard/public/app.js`, `src/dashboard/tuning-store.mjs`):**
  - Reads all five tuning files (`sim`, `roots`, `breakthrough`, `laws`, `knowledge` — 466 parameters total), grouped by id prefix.
  - Instant search across ids and labels (automatically spans all five files when typing), plus filter chips for **Placeholders**, **Tuned**, **Calibrated**, **Hidden laws**, and **Changed**.
  - Distinct color coding with a compact legend: warm amber for untouched **Placeholders**, cool teal for **Tuned** numbers (both `status: "tuned"` on disk and numbers saved through this dashboard), green for **Calibrated**, deep blue for **Hidden laws**, and red bar for **Unsaved edits**.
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
  - Review & Save modal previews every `old → new` change with its label before writing, and includes a **Copy changes list** button for sharing edits without git.
  - Uses a JSON token-span scanner to replace only the numeric literal of each changed `value` in place; every other byte (formatting, key order, whitespace, trailing newline) stays identical. Unchanged files are never rewritten.
  - Checks whole-number bounds and raw SHA-256 file hashes before writing anything; refuses stale files with `409 Conflict` and offers "Reload disk & keep my edits".
  - Writes through a same-directory temporary file with `fsync` and atomic `rename`. Never runs `git`.

## Decisions

- **JSON span scanner instead of regex or `JSON.stringify`:** The five files use four distinct formatting layouts (`sim.json` multi-line 1-space indent, `roots`/`breakthrough`/`laws` single-line with spaces, `knowledge.json` single-line without spaces inside braces). Walking JSON tokens directly locates exact character spans for `params[id].value` without risk of matching text inside labels or altering any surrounding byte.
- **Immediate "Tuned" highlighting without modifying `status` on disk yet:** Per `docs/07` §3.4 & §7 Q2, the dashboard must only write `value` integers until the simulation side adds `"tuned"` to the schema. In the meantime, the dashboard already renders `status: "tuned"` from disk AND remembers parameters the owner saves in `localStorage` so they immediately turn teal (`Tuned`) and move out of the `Placeholders` filter into the `Tuned` filter.
- **Counties taken per decade:** Counts `county.taken`, `peace.county` and `revolt` chronicle events in each 10-year window, matching `tools/equilibrium.ts` §`taken`.
- **Deaths by cause per decade:** Computed from per-decade deltas of `w.stats['death.<cause>']` so all deaths (including non-chronicled ones) and any newly added death causes appear automatically.
- **Compare mode on One World:** Added alongside Saved and Changed modes so the owner can watch Saved (dashed) and Changed (solid) realm pyramids move on the same seed in a single run.
- **Offline-only assets:** No external fonts, CDNs or third-party scripts; everything is served locally from `127.0.0.1`.

## Requests to the simulation side

### 1. Allow `"status": "tuned"` in `data/tuning/*.json` (for `docs/07` §7 Q2)

- **Owner decision:** The owner confirmed they want hand-tuned numbers marked as `tuned` (and visually distinct from untouched placeholders) so they can easily tell what they have already adjusted.
- **What we need:** Please add `"tuned"` as an accepted parameter `status` alongside `"placeholder"` and `"calibrated"` in the simulation docs/schema/tests, and confirm in this section when the dashboard may update `"status": "placeholder"` → `"status": "tuned"` in place on save (leaving `"status": "calibrated"` as `"calibrated"` or updating it per your guidance).
- **In the meantime:** The dashboard still writes **only** `value` numbers on disk (strictly honoring `docs/07` §3.4), already recognizes `"status": "tuned"` when reading files, and tracks saved parameters locally in the browser with a distinct teal **Tuned** badge and filter chip.

## Questions for the owner

1. **Computer vs phone (`docs/07` §7 Q1):** Answered — runs locally on your computer with Node 22 via double-click launchers or `npm run dashboard`.
2. **Changing `status` when tuning (`docs/07` §7 Q2):** Answered — requested `"status": "tuned"` from the simulation side above, and enabled immediate teal **Tuned** highlighting and filtering in the dashboard today.
3. **Default world comparison:** In One World, when you have unsaved edits, the mode defaults to "Compare Saved vs Changed" so you can immediately see lines diverge. Tell us if you'd prefer it to default to "Changed" alone for faster runs.
