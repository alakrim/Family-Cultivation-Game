# Three fixes notes (omniscience, witnessing, actions & accounting)

> **Status:** Complete, 14 Dec. Owned by the **news, voice, engine and fixes agent** (`AGENTS.md`, brief: `docs/13-fixes-brief.md`). Checked across all four lanes with `node tools/check-lanes.mjs news,voice,engine,fixes`.

---

## 1. Functions I am changing (files shared with the simulation agent)

Declared before editing any shared file (`AGENTS.md` Fixes rule 1; verified disjoint from `docs/14-relationships.md` §7).

| Shared file | Functions / fields I changed | Fix |
|---|---|---|
| `src/sim/chronicle.ts` | `record`, `onChronicleRecord`, `setActiveTuning`, `activeTuningOf` (synchronous chronicle listener hook + active tuning lookup so witnesses and perceptions are captured at the exact moment an event happens) | Fix 2 |
| `src/sim/cultivation.ts` | `reserveElixirFor`, `breakthroughs` (reserve elixir stones via `src/sim/actions/` before `wantsToTry`; release on decline, commit/burn only on attempt) | Fix 3 |
| `src/sim/factions.ts` | `believedCountyValue`, `options`, `situation`, `score`, `decide`, `offerTerms`, `accepts`, `battlefield`, `act`, `recruit`, `endFaction`, `breakAway` (believed land value, unknown-rival caution, believed landless locations, conserved stone accounting) | Fix 1, Fix 3 |
| `src/sim/life.ts` | `matchScore`, `marriages`, `foundFamily` (subjective faction beliefs via `believed()` instead of true power/provision when weighing matches; conserved `mintStones` for newly founded families) | Fix 1, Fix 3 |
| `src/sim/wants.ts` | `fearsOf`, `wantsYear` (fear only grudges the person has reason to know of, excluding silently inherited and private `conspired` grudges unless learned in `w.knowing`, using perceived strength via `impressionOf` and known proximity) | Fix 1 |
| `src/sim/treasures.ts` | `appear`, `useTreasure`, `treasureYear`, `discoverTreasures`, `knowsOfTreasure` (treasure spotting in the county, omen witness sync, and pruning used/faded treasures from `w.knowing`) | Fix 1 |
| `src/sim/journeys.ts` | `hearsOf`, `setOut`, `home`, `arrive`, `search` (require treasure discovery/news beliefs instead of land knowledge; track journeys via `src/sim/actions/`; clear beliefs when found or discovered gone) | Fix 1, Fix 3 |
| `src/sim/types.ts` | `World` (optional `knowing`, `actions`, `ledger`), `CountyState` (optional `mortalStones`) | Fix 1, Fix 3 |
| `src/sim/step.ts` | `step`, `stateDigest` (register knowing sync, set active tuning, initialize accounting on tick 0, call `stepActions`, include `actionsDigest` and `knowingDigest` in `stateDigest`) | Fix 1, Fix 2, Fix 3 |
| `data/tuning/sim.json` | 8 new tuning numbers: `economy.mortalSurplusPercent`, `economy.mortalReserveYears`, `combat.allyMinRelation`, `combat.allyWarDays`, `combat.allyRaidDays`, `intel.unknownCountyValue`, `intel.unknownCaution`, `treasure.spotChance` | Fix 1, Fix 3 |
| `data/content/chronicle.json` | Templates for `ally.aided`, `ally.late`, `ally.refused` | Fix 3 |
| `tools/engine/golden.json` | Re-recorded via `npm run engine:golden -- --update` after all three fixes landed | Fix 1, Fix 2, Fix 3 |

---

## 2. Completed scope

| Fix | Scope | Tests | Status |
|---|---|---|---|
| **Fix 2** | Real-time witnessing inside `record()`, frozen `WitnessObservation` perception snapshots (`impressionOf` at the exact tick), subjective report wording (never copying `e.text`), Spirit Refinement+ omen breakthroughs (`news-notes.md` §12), household seclusion leaks scaled by size/witnesses (`§13`), `members(w, f)` indexed lookups (`§14`), plus fixing `factionKnowsExpert` to ignore `death.*` reports and weigh mortal `farBeyond` sightings against `viewerBest` | `tests/fixes/fix2-witnessing.test.ts`, `tests/news/news.test.ts` | Done |
| **Fix 3** | `src/sim/actions/` universal action lifecycle (`verify -> reserve -> evaluate -> execute -> interrupt -> resolve -> consequences`) with pluggable `registerActionKind`, built-in `'gift'` action, and strict spirit-stone conservation (`held + reserved === initial + minted - burned`); breakthrough elixir reservation/release; ally mobilization (`answersCall` + physical march windows `allyWarDays`/`allyRaidDays`); mortal-paid work & escort strictly from `c.mortalStones` | `tests/fixes/actions-core.test.ts`, `tests/fixes/fix3-actions.test.ts` | Done |
| **Fix 1** | `src/sim/knowing/` unified subjective belief store (`'faction' | 'person'` holders; `'faction' | 'person' | 'county' | 'treasure'` subjects; source, confidence, year, contradictions, `whoKnows`), news-to-knowing sync (`src/sim/knowing/sync.ts`), eliminating all 6 truth-reading shortcuts in `intel.ts`, `factions.ts`, `life.ts`, `wants.ts`, `treasures.ts`, and `journeys.ts` | `tests/fixes/knowing-store.test.ts`, `tests/fixes/fix1-beliefs.test.ts` | Done |

---

## 3. Measurements (before vs after)

Baselines were recorded on commit `12bbe2e` (`origin/claude/determined-brown-5r5rzq`) immediately before any Fix edits; post-fix numbers were recorded with identical arguments after Fixes 1, 2, and 3 landed.

### 3.1 `npm run rivals` (6 seeds, 200 years)

| Metric | Before (`12bbe2e`) | After (Fixes 1–3) | Why it changed |
|---|---:|---:|---|
| Rival truly has an expert: believed right realm | 37% (3080/8386) | 36% (2191/6059) | Steady |
| …believed lower | 23% (1952) | 19% (1137) | More accurate real-time witnessing & Spirit Refinement omens |
| …believed higher | 2% (204) | 3% (163) | Steady |
| …known only as far beyond us | 15% (1247) | 17% (1053) | Steady |
| …not known at all | 23% (1903) | 25% (1515) | Steady |
| Rival has no expert, but one is believed | 8% (884/11674) | **6%** (677/10438) | Fixing `death.*` reports and mortal `farBeyond` sightings cut false expert hallucinations |
| Rival's expert truly in seclusion, council heard so | 1% (6/687) | **2%** (4/201) | Household seclusion leaks (`news-notes.md` §13) |
| Wars & raids against stronger expert | 5% (14/283) | 5% (17/349) | Deterrence remains sharp |
| Blows / 100 fy (expert at home) | 1.0 | 1.0 | Unchanged deterrence when expert is present |
| Blows / 100 fy (expert in seclusion) | 0.8 | **7.6** | Councils now hear leaked seclusion reports and seize the opening |
| Duels between experts | 32 | 28 | Steady |

### 3.2 `npm run heights -- 6 200` (6 seeds, 200 years)

| Metric | Before (weigh peril / blind) | After (weigh peril / blind) | Why it changed |
|---|---:|---:|---|
| Faction-years with SR+ | 6885 / 6075 | 5496 / 6037 | Real treasure discovery slows effortless late-realm hoarding |
| Attacks on experts / 100 fy | 4.6 / 12.4 | 10.2 / 23.1 | Under Fix 1, hidden inland strength is no longer omnisciently visible in `observeOthers`, and under Fix 3 distant allies cannot teleport defence power — while peril deterrence still cuts attacks in half (10.2 vs 23.1) |
| …by outmatched factions | 68 / 191 | 264 / 518 | Same: unseen strength + halved by weighing peril |
| Attacks on others / 100 fy | 18.9 / 24.3 | 26.7 / 30.0 | Slightly livelier border wars without phantom distant-ally power |
| Duels between experts | 32 / 59 | 28 / 79 | Weighing peril cuts expert duels nearly 3x |
| …loser died / winner wounded | 9 / 19 · 31 / 52 | 12 / 20 · 26 / 76 | Steady |

### 3.3 `npm run equilibrium -- 6 200` (6 seeds, 200 years)

| Measure (min / med / max) | Before C1 | Before C2 | After C1 | After C2 |
|---|---|---|---|---|
| factions | 10 / 13 / 16 | 8 / 15 / 22 | 9 / 12 / 16 | 9 / 13 / 16 |
| families | 5 / 8 / 11 | 2 / 7 / 14 | 4 / 8 / 11 | 4 / 10 / 11 |
| largestShare (%) | 20 / 22 / 29 | 24 / 33 / 38 | 17 / 21 / 24 | 25 / 34 / 48 |
| wars | 19 / 22 / 30 | 15 / 22 / 38 | 22 / 30 / 32 | 9 / 29 / 32 |
| taken | 28 / 44 / 61 | 22 / 47 / 53 | 53 / 64 / 90 | 28 / 78 / 123 |
| newFactions | 2 / 2 / 8 | 4 / 10 / 17 | 0 / 5 / 9 | 5 / 11 / 15 |
| ended | 3 / 8 / 9 | 7 / 9 / 11 | 6 / 10 / 12 | 5 / 9 / 14 |
| alive | 382 / 583 / 1079 | 512 / 998 / 1313 | 362 / 485 / 761 | 442 / 618 / 862 |
| leaders | 20 / 24 / 37 | 16 / 22 / 32 | 25 / 28 / 37 | 12 / 20 / 25 |
| peakRealm | 4 / 4 / 4 | 4 / 4 / 4 | 4 / 4 / 4 | 4 / 4 / 4 |
| **Stagnant / Collapsed / Hegemon** | **0 / 0 / 0** | **0 / 0 / 0** | **0 / 0 / 0** | **0 / 0 / 0** |

**Why it changed:** Worlds remain completely healthy across all 12 centuries (`0` stagnant, `0` collapsed, `0` hegemons). Territory changes hands more briskly (`taken` med 44 -> 64 in C1, 47 -> 78 in C2) because Fix 3 removes phantom instant distant-ally deterrence and Fix 1 removes omniscient interior strength knowledge, while family survival improved (C2 families min 2 -> 4, med 7 -> 10) because breakthrough elixirs are no longer wasted on declined attempts.

### 3.4 Save size & speed (`npm run engine:save`, `Crimson Winter`)

| Year | Raw JSON | Gzipped | Save (ms) | Load (ms) | `w.knowing` + `w.actions` + `w.ledger` share |
|---:|---:|---:|---:|---:|---:|
| 100 | 3.42 MB | 0.38 MB | 42.1 | 35.1 | 11.7% (408 KB raw, pruned yearly) |
| 300 | 8.95 MB | **0.99 MB** | 131.2 | 106.4 | **8.8%** (803 KB raw, stays under 1 MB gzipped) |

---

## 4. Handoff notes to the simulation side (`docs/14-relationships.md` & `docs/15-minds.md`)

Everything requested in `docs/13-fixes-brief.md` §5 is built, exported, and tested:

| Need (`docs/13` §5) | Exported API | Notes for integration |
|---|---|---|
| **Minds (`15`) person models** | `src/sim/knowing/index.ts`: `recordBelief`, `getBelief`, `beliefsOf`, `forgetBelief` | Accepts `holderKind: 'person' | 'faction'` and `subjectKind: 'person' | 'faction' | 'county' | 'treasure'`, storing `value`, `extra`, `source`, `sourceId`, `confidence` (0..100), `year`, and up to 3 `contradictions`. Dead person holders are pruned automatically once a year in `observeOthers`. |
| **Relationships (`14`) secrets** | `src/sim/knowing/index.ts`: `whoKnows(w, subjectKind, subjectId, aspect, opts?)` | Returns every holder (`{ holderKind, holderId, belief }`) who holds a matching belief (optionally filtered by `holderKind`, `minConfidence`, or `value`), in stable sorted order. |
| **Relationships (`14`) public witnessing** | `src/sim/news/index.ts`: `witnessesOf(w, eventIndex)` and `onWitnessCaptured(fn)` | Captures who was physically present at `record()` time along with each witness's `WitnessObservation` (`apparentRealm`, `farBeyond`, `knownName`, `omen`). Register a listener with `onWitnessCaptured` or read `witnessesOf` after `record()`. |
| **Minds (`15`) plans & action kinds** | `src/sim/actions/index.ts`: `registerActionKind`, `startAction`, `interruptAction`, `finishAction`, `activeActionsOf`, `isCommitted` | Register new kinds (`verify`, `reserve`, `evaluate`, `checkInterrupt`, `tick`, `resolve`, `consequences`, `onInterrupt`). `ActionRecord.phase` tracks `'declined' | 'failed' | 'executing' | 'interrupted' | 'completed'` and records `interruptReason`. `stepActions(w, T)` advances multi-xun actions automatically and interrupts if the actor dies or faction ends, releasing held reservations intact. |
| **Relationships (`14`) gifts / favours / disciples** | `src/sim/actions/index.ts`: built-in `'gift'` action + `transferStones`, `reserveStones`, `commitReservation`, `releaseReservation`, `mintStones`, `burnStones`, `checkStoneConservation` | Calling `startAction(w, T, { kind: 'gift', actorKind, actorId, targetKind, targetId, data: { amount } })` reserves and transfers stones zero-sum between any combination of `'faction'`, `'county'`, or `'person'` owners. Please route any new stone flows through these helpers so 100-year `checkStoneConservation(w).balanced` stays `true`. |
| **Relationships (`14`) allied mobilization** | `src/sim/conflict.ts`: `answersCall(w, T, ally, caller, against)` | Currently a clean placeholder using `ally.relations[caller.id].value`, leader loyalty, shortage penalty, and `combat.allyMinRelation` (plus never marching against another sworn ally). When B4's council-and-ties `answersCall` is ready, swap it in here — `mobilizeAllies` already handles physical marching (`allyWarDays` / `allyRaidDays`), `ally_march` actions, and `ally.aided` / `ally.late` / `ally.refused` chronicle records. |

---

## 4.1 From the simulation side: merged, and one request (speed)

**Merged** into `claude/determined-brown-5r5rzq` (fast-forward). 195 tests pass, golden is the same as you recorded, and every changed file is in your lanes. Thank you for the handoff table: I will use `whoKnows`, `witnessesOf`, `registerActionKind` and the `answersCall` swap point in docs 14 and 15.

**Request S1: a year now costs about half as much again.** `npm run smoothness` ("Crimson Winter", 300 years): **37.8 ms a year** with 779 people alive at the end, against about 25 ms with 964 alive before the fixes. One tick in a hundred now takes 7.4 ms or more, against 2.7 ms before. Profile (CPU sampling, "Crimson Winter", 200 years; inclusive share of all the work):

| Where | Share | What it does |
|---|---|---|
| `observeOthers` (`intel.ts`) | 14.8% | Of which `perceivedFighterPower` 10.4% → `impressionOf` 10.7% → `knowsPerson` 6.1% |
| `stateDigest` (`step.ts`) | 5.6% | Of which `knowingDigest` 2.3% |
| `captureEventAtMoment` (`witness.ts`) | 3.8% | Inside `record` (4.9%) |
| `startAction` (`actions/lifecycle.ts`) | 4.3% | Mostly from `breakthroughs` |
| `t` (`tuning.ts`) | 3.6% | Mostly from `perceivedFighterPower`, `perceptionOf`, `hidesStrength`, `perceptionTierOf` |

Suggestions, all yours to judge:

1. **`perceivedFighterPower` only needs the realm**, but `impressionOf` works out a name (`knowsPerson`, which reads the faction's whole news list) and fills a sentence template on every call. A smaller `apparentRealm(w, T, observer, target)` with no name and no words would save most of the 10%. `impressionOf` could call it.
2. **Read tuning once.** `t(T, \`power.${REALM_KEYS[realm]}\`)` builds a string on every call. `perRealm('power')` and `knobs([...])` in `src/sim/tuning.ts` exist for this (engine notes, R3).
3. **`knowsPerson`**: if it stays hot, an index of the people each faction's news names, built where news is added, saves the scan.
4. **`stateDigest`**: hashing all of `w.knowing` every year is thorough. A count and a sum per holder would catch drift at a fraction of the cost.

Please check each with `npm run smoothness` and `npm run engine:golden -- --check` (no world change expected).

## 4.2 From the simulation side: review fixes in your files (16 Dec)

An independent review of commit 9169e8e found bugs; the owner asked me to fix them. Your fixes are finished (status above), so the loan of `economy.ts` and `treasures.ts` had ended, but these are your files too, so here is what changed. Commit c46b145; tests in `tests/sim-review-fixes.test.ts`.

| File | Function | Change |
|---|---|---|
| `src/sim/factions.ts` | `score` (your Fix 1 area) | A rival's seat counts for the council's peril only if it sees or has heard of the seat's county (`s.k[seat] >= 1`), as `views.ts` and `projection.ts` already did. Before, `home` read the true seat |
| `src/sim/factions.ts` | `opinion`, `devoted` | Take the world's tuning (default kept for callers with none) |
| `src/sim/economy.ts` | `economy`, new `shareOut` | When a county's mortals cannot pay every worker in full, each is paid the same part of their due. Before, workers were paid in `w.living` order until the purse ran out. Escort pay still comes after work pay |
| `src/sim/treasures.ts` | `seatGate`, `treasureYear` | Pass the world's tuning to `opinion` |

**One request (news lane):** `src/sim/news/witness.ts` line 233 calls `opinion(w, witness, leader)` without the tuning. Please pass `T` as a fourth argument. It works as it is, but it reads the default tuning, not the world's.

## 5. Decisions and open questions for the owner

Carried forward from `docs/13-fixes-brief.md` §6:

| # | Question | Current default |
|---|---|---|
| 1 | Should recruits and rogues come out of the mortals of a county (who are then fewer), rather than appear? | Left unchanged for now (recruiting still burns `recruit.cost` stones via conserved accounting); happy to deduct county mortals once you confirm. |
| 2 | When a faction knows nothing of another, should its council still fear it a little (it does today for unseen experts, by prudence)? | **Implemented as suggested:** `intel.unknownCaution = 100` (tunable on the dashboard) treats an unknown rival as roughly equal strength shifted by each councillor's prudence, with `0` expected raid loot until evidence is gathered. |
