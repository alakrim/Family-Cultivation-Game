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

### Simulation agent

The simulation agent owns the simulation, the rules and the world laws.
- **Lane:** `src/sim/**`, `src/contracts/**`, `tools/**`, `data/**`, `tests/*`, the numbered docs (`docs/00-…`, `docs/01-…`, …), `README.md`, `CLAUDE.md`, `AGENTS.md`, and `package.json` except `map:` scripts.
- **It does not touch** the map agent's lane (`src/map/**`, `tests/map/**`, `demo/map/**`, `vendor/atlas/**`, `docs/map-notes.md`).
- **It answers contract change requests** in `docs/map-notes.md`, under the request.

## Branches and git

- **Work only on the branch the owner gave you.** The simulation agent uses `claude/determined-brown-5r5rzq`. Never push to another agent's branch.
- **Never force-push, rebase or rewrite history** on a branch someone else pushes to. Never delete branches.
- **No pull requests and no merges** unless the owner asks.
- **Small commits** with clear messages. Never commit secrets, API keys or personal information.
- **Check your lane before pushing:**
  ```bash
  node tools/check-lanes.mjs map origin/claude/determined-brown-5r5rzq
  ```
  It lists every changed file outside your lane. Fix anything it reports before you push.

## Shared rules (everyone)

- **Determinism:** simulation state uses integer math only and `tools/rng.mjs` for randomness, in a stable order. No `Math.random` in anything that affects the world.
- **Every balance number lives in `data/tuning/`.**
- **The AI voices; the simulation decides.** AI keys are for dialogue only.
- **Ask the owner** when a decision is theirs. Write the question in your notes; don't guess at lore or design.
