# Rules for AI agents working in this repository

Several AI agents work in this repository at the same time. Each has a **lane**: the files it may change. Everything outside your lane is **read-only for you**. If you need something outside your lane, write a request (below) and leave it to the agent who owns it, or to the owner.

**Everyone reads `docs/00-north-star.md` first.** The goal is a truly simulated world: organizations made of individuals, behaviour that comes from people's personalities, goals and beliefs, and history that emerges from conditions, never from scripts.

## Lanes

### Map agent

The map agent makes the world visible: it integrates the ATLAS renderer and provides the geography. Your brief is `docs/04-map-requirements.md`. Your contract is `src/contracts/map.ts`.

**You may create and change only:**
- `src/map/**`: the integration layer: the geography generator adapter, the renderer glue and map modes.
- `tests/map/**`: your tests. Name them `*.test.mjs` or `*.test.ts` so `npm test` runs them.
- `demo/map/**`: demo pages.
- `vendor/atlas/**`: a pinned build of the ATLAS SDK from Map-Generator, with a `VERSION` file naming the commit. Keep it to the files you need.
- `docs/map-notes.md`: your progress notes, measurements, decisions, and requests to the simulation side.
- In `package.json`: only scripts whose names start with `map:`.

**Read-only for you:**
- `src/contracts/**`: if the contract must change, write a request in `docs/map-notes.md` under "Contract change requests". Explain the change and why, and keep working against the current contract.
- `src/sim/**`, `tools/**`, `data/**`, `tests/*` (files directly in `tests/`), the numbered docs (`docs/00-…`, `docs/01-…`, …), `README.md`, `CLAUDE.md`, `AGENTS.md`.

**Rules of the lane:**
1. **The map is a view, not a mind.** Never write simulation state, never decide anything the simulation decides (movement, combat, travel time beyond the geography's `days`, who owns what). Report what the player touched as `MapEvent`s.
2. **Only the `Geography` flows into the simulation**, once per world. It must be integer-only, deterministic on every device, and runnable headless in Node (`docs/04` §2.5).
3. **Never invent** factions, people, relations, events or lore. Placeholder names from a seeded generator are fine; mark them as placeholders.
4. **Never show what the player's family does not know**, and never try to get the true world laws. The projection you receive is already filtered.
5. **No network calls and no AI calls** from map code. The game is offline.
6. **No new runtime dependencies** without the owner's approval. Dev-only tools are fine if you write the reason in `docs/map-notes.md`. Never commit files over 2 MB, except the pinned ATLAS build.
7. **`npm test` must stay green.** Don't edit, skip or loosen anyone else's tests. Fix your own.
8. **Do not modify the `Map-Generator` repository from here.** If the owner has also asked you to work in Map-Generator, that work happens in that repository and arrives here only as a new pinned build in `vendor/atlas/`.

### Dashboard agent

The dashboard agent builds the tuning dashboard: a developer web page, run locally, where the owner reads and changes every balance number, runs the measurements with the changed numbers next to the saved ones, watches one world unfold, and saves the numbers back. Your brief is `docs/07-dashboard-brief.md`.

**You may create and change only:**
- `src/dashboard/**`: the local server, the runners and the page.
- `tests/dashboard/**`: your tests. Name them `*.test.mjs` or `*.test.ts` so `npm test` runs them.
- `docs/dashboard-notes.md`: your progress notes, decisions, questions for the owner, and requests to the simulation side.
- In `package.json`: only the script `dashboard` and scripts whose names start with `dashboard:`.

**Read-only for you:** everything else, including `data/tuning/**`, `tools/**` (you run the scripts there, and read `tools/experiments.json` and `tools/tuning-overrides.mjs`), `src/sim/**` and `src/contracts/**`.

**Rules of the lane:**
1. **A view and a runner, never a mind.** Never change how the simulation behaves, and never decide anything the simulation decides.
2. **The dashboard writes only tuning values the owner chose to save**, on the owner's machine, and only the `value` numbers, with every other byte of the file left as it was (`docs/07` §3.4). You never commit changes to `data/tuning/`. Tests work on copies.
3. **Unsaved numbers reach a run only through `CULTIVATION_TUNING_OVERRIDES`** (`docs/07` §1.2): every run is a child process.
4. **Local only:** listen on `127.0.0.1`; no network calls, no AI calls.
5. **No dependencies** without the owner's approval: Node built-ins and a plain HTML, CSS and JavaScript page.
6. **`npm test` must stay green.** Don't edit, skip or loosen anyone else's tests. Tests must not open a browser or leave a port open.
7. **Need something from the simulation?** Write a request in `docs/dashboard-notes.md` under "Requests to the simulation side", and keep working without it.

### Simulation agent

The simulation agent owns the simulation, the rules and the world laws.
- **Lane:** `src/sim/**`, `src/contracts/**`, `tools/**`, `data/**`, `tests/*`, the numbered docs (`docs/00-…`, `docs/01-…`, …), `README.md`, `CLAUDE.md`, `AGENTS.md`, and `package.json` except `map:` and `dashboard` scripts.
- **It does not touch** the map agent's lane (`src/map/**`, `tests/map/**`, `demo/map/**`, `vendor/atlas/**`, `docs/map-notes.md`) or the dashboard agent's (`src/dashboard/**`, `tests/dashboard/**`, `docs/dashboard-notes.md`).
- **It answers requests** in `docs/map-notes.md` and `docs/dashboard-notes.md`, under the request.
- **It keeps `tools/experiments.json` complete:** every new measurement script goes in it (`tests/experiments.test.mjs` checks).

## Branches and git

- **Work only on the branch the owner gave you.** The simulation agent uses `claude/determined-brown-5r5rzq`. Never push to another agent's branch.
- **Never force-push, rebase or rewrite history** on a branch someone else pushes to. Never delete branches.
- **No pull requests and no merges** unless the owner asks.
- **Small commits** with clear messages. Never commit secrets, API keys or personal information.
- **Check your lane before pushing:**
  ```bash
  node tools/check-lanes.mjs <map|dashboard|sim> origin/claude/determined-brown-5r5rzq
  ```
  It lists every changed file outside your lane. Fix anything it reports before you push.

## Shared rules (everyone)

- **Determinism:** simulation state uses integer math only and `tools/rng.mjs` for randomness, in a stable order. No `Math.random` in anything that affects the world.
- **Every balance number lives in `data/tuning/`.**
- **The AI voices; the simulation decides.** AI keys are for dialogue only.
- **Ask the owner** when a decision is theirs. Write the question in your notes; don't guess at lore or design.
