# Three fixes notes (omniscience, witnessing, actions & accounting)

> **Status:** In progress, 14 Dec. Owned by the **news, voice, engine and fixes agent** (`AGENTS.md`, brief: `docs/13-fixes-brief.md`). Check all four lanes with `node tools/check-lanes.mjs news,voice,engine,fixes`.

---

## 1. Functions I am changing (files shared with the simulation agent)

Declared before editing any shared file (`AGENTS.md` Fixes rule 1; verified disjoint from `docs/14-relationships.md` §7).

| Shared file | Functions / fields I am changing | Fix |
|---|---|---|
| `src/sim/chronicle.ts` | `record` (add chronicle listener hook + active tuning lookup so witnesses and perceptions are captured at the exact moment an event happens) | Fix 2 |
| `src/sim/cultivation.ts` | `elixirFor`, `breakthroughs` (reserve elixir stones before `wantsToTry`; commit on attempt, release on decline via `src/sim/actions/`) | Fix 3 |
| `src/sim/factions.ts` | `countyValue` / `believedCountyValue`, `options`, `situation`, `score`, `offerTerms`, `battlefield`, `act`, `recruit`, `endFaction`, `breakAway` (believed land value, unknown-rival caution, believed landless locations, conserved stone accounting) | Fix 1, Fix 3 |
| `src/sim/life.ts` | `powers`, `matchScore`, `marriages`, `foundFamily` (subjective faction beliefs in matches; conserved `mintStones` for newly founded families) | Fix 1, Fix 3 |
| `src/sim/wants.ts` | `fearsOf` (fear only grudges the person has reason to know of, using believed strength/proximity instead of omniscient `grudgesAgainst`) | Fix 1 |
| `src/sim/treasures.ts` | `appear`, `treasureYear`, `knowsOfTreasure` (treasure discovery by people in the county and omen witnesses recorded in `w.knowing`) | Fix 1 |
| `src/sim/journeys.ts` | `hearsOf`, `setOut`, `turnHome`, `home`, `journeys` (require treasure discovery/news beliefs instead of land knowledge; register journey actions in `src/sim/actions/`) | Fix 1, Fix 3 |
| `src/sim/types.ts` | `World` (add optional `knowing`, `actions`, `ledger`), `CountyState` (add optional `mortalStones`) | Fix 1, Fix 3 |
| `src/sim/step.ts` | `step`, `stateDigest` (set active tuning for real-time witnessing, initialize accounting, tick action lifecycle, include `knowing`/`actions` in digest) | Fix 1, Fix 2, Fix 3 |
| `data/tuning/sim.json` | New tuning numbers for ally march windows, mortal surplus pool, county/faction belief confidence & staleness, treasure spotting | Fix 1, Fix 3 |
| `data/content/chronicle.json` | Templates for ally aid / refusal / late arrival | Fix 3 |
| `tools/engine/golden.json` | Re-recorded via `npm run engine:golden -- --update` once fixes land | Fix 1, Fix 2, Fix 3 |

---

## 2. Progress

| Fix | Scope | Status |
|---|---|---|
| **Fix 2** | Real-time witnessing at `record()`, historical perception snapshots, subjective report composition, Spirit Refinement+ omen breakthroughs (`news-notes.md` §12), seclusion leaks (`§13`), `members(w, f)` speed-up (`§14`) | Done |
| **Fix 3** | `src/sim/actions/` universal lifecycle + conserved stone accounting (`reserveElixirFor` reservation, allied marching with decision/distance/time, mortal-paid work & escort, 100-year stone conservation) | Done |
| **Fix 1** | `src/sim/knowing/` unified subjective belief store (factions & people; source, confidence, date, contradictions, `whoKnows`), eliminating all 6 omniscience shortcuts | In progress |

---

## 3. Measurements (before vs after)

*(Baselines currently recording via `npm run rivals`, `npm run heights`, `npm run equilibrium`; will be filled in alongside post-fix results.)*

---

## 4. Requests and handoff notes to the simulation side

*(Will record integration notes for `docs/14-relationships.md` and `docs/15-minds.md` once each fix lands.)*

---

## 5. Decisions and open questions for the owner

Carried forward from `docs/13-fixes-brief.md` §6:

| # | Question | Suggestion |
|---|---|---|
| 1 | Should recruits and rogues come out of the mortals of a county (who are then fewer), rather than appear? | Yes, if mortal numbers matter to the economy |
| 2 | When a faction knows nothing of another, should its council still fear it a little (it does today for unseen experts, by prudence)? | Yes: not knowing is a reason for caution, by temperament |
