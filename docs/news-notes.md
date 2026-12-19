# News notes

> **Status:** N1, N2, N3, N4 (functions offered) and N5 built and measured. Owned by the **news agent** (`AGENTS.md`, brief: `docs/08-news-brief.md`). The simulation agent answers requests under each request below.

---

## 1. Progress and design

All news state lives strictly under `w.news` (`NewsState` in `src/sim/news/types.ts`). Nothing outside `w.news` is mutated. Every balance number lives in `data/tuning/news.json` (54 parameters, all `placeholder` until tuned on the dashboard) and every text line comes from fixed, plain templates in `data/content/news.json`. All randomness goes through `src/sim/util.ts` with stream names starting `NEWS/`.

| Step | What is built | Where | Status |
|---|---|---|---|
| **N1. Witnesses** | Each year, every new chronicle event is seen by living participants, adults living in the same county (weighted by notability and perception, capped at `witness.maxPerEvent`), and — for great events (notability 3) and omens — people in neighbouring counties up to `witness.omenRange` | `src/sim/news/witness.ts`, `tools/news/witnesses.ts` | Built & measured |
| **N2. Telling & rumour** | Witnesses decide whether to tell their faction's leader (from loyalty, guile, opinion and renown). Factions pass recent news to allies, in-laws and neighbours at one hop per year (up to `rumour.maxHops`), losing certainty each step and sometimes shifting a realm, county or person. Old witnesses and news are pruned. Player and NPC factions run the exact same rules | `src/sim/news/witness.ts`, `src/sim/news/beliefs.ts`, `tools/news/rumours.ts` | Built & measured |
| **N3. Impressions & hidden perception gift** | Every person carries a hidden perception gift (`0 · Dull` through `4 · Rare`) rolled deterministically from tunable population shares (`news.perception.dist.0..4`, summing to 100%). Ordinary eyes read realms up to `realmGap` (1) above their own and see `"far beyond me"` beyond that; names are known only from household, kin, memory or prior news. Cautious/guarded experts (`prudence + guile - pride >= hide.threshold`) veil their realm down; Keen and Rare perceivers catch glimpses of hidden depth. Learning bonuses for arts and methods are computed by `perceptionLearningBonus` | `src/sim/news/perception.ts`, `tools/news/impressions.ts` | Built & measured |
| **N4. Feeding beliefs** | Read-only belief functions offered for councils and map projection: `factionNews`, `factionKnownPeople`, `factionKnowsExpert`, `factionHeardSecluded`. Awaits simulation-side switch-over and `npm run equilibrium` check | `src/sim/news/beliefs.ts` | Functions ready; requested below |
| **N5. Marks** | Twelve personal marks earned from temperament, grievances, battles, seclusions, plots, harsh rule, renown and dao wounds (`marksOf`), capped at `mark.maxPerPerson`. Strangers see nothing; only people who know the person see their marks (`knownMarks`) | `src/sim/news/marks.ts`, `tools/news/marks.ts` | Built & measured |

---

## 2. Measurements

### N1: Who sees what happens

Measured with `npm run news:witnesses` (4 seeds, 200 years).

Processed 25,568 chronicle events: **95%** seen by at least one person (24,387 seen, 1,181 unseen), average 6.0 witnesses per seen event, 24,846 first-hand reports reaching a faction leader.

| Notability | Events | Seen | Unseen | Seen (%) |
|---|---:|---:|---:|---:|
| 0 | 1793 | 1793 | 0 | 100% |
| 1 | 19589 | 18625 | 964 | 95% |
| 2 | 4034 | 3817 | 217 | 95% |
| 3 | 152 | 152 | 0 | 100% |

| Event kind (top 18 by count) | Events | Seen | Unseen | Seen (%) |
|---|---:|---:|---:|---:|
| marriage | 5073 | 5073 | 0 | 100% |
| death.illness | 4402 | 4095 | 307 | 93% |
| death.age | 3333 | 3032 | 301 | 91% |
| secluded | 2451 | 2451 | 0 | 100% |
| joined | 1705 | 1705 | 0 | 100% |
| death.battle | 1229 | 1074 | 155 | 87% |
| peace.refused | 1032 | 950 | 82 | 92% |
| breakthrough.success | 944 | 944 | 0 | 100% |
| battle.won | 784 | 732 | 52 | 93% |
| battle.lost | 531 | 521 | 10 | 98% |
| death.breakthrough | 395 | 373 | 22 | 94% |
| breakthrough.crippled | 336 | 336 | 0 | 100% |
| breakthrough.flawed | 296 | 296 | 0 | 100% |
| breakthrough.backlash | 290 | 290 | 0 | 100% |
| county.taken | 276 | 234 | 42 | 85% |
| breakthrough.perfect | 269 | 269 | 0 | 100% |
| archivist | 263 | 263 | 0 | 100% |
| treasure.omen | 247 | 247 | 0 | 100% |

Notability 0 events are mostly `secluded` entries, where the cultivator entering seclusion counts as their own household's witness (100% seen by their own household, while outside leaks depend on `news.tell.seclusionLeak`). Deaths in sparsely populated or contested counties go unseen 6%–15% of the time.

### N2: Telling and rumours

Measured with `npm run news:rumours` (4 seeds, 200 years).

First-hand reports to leaders: **24,846**. Rumours spread across factions: **43,112**. Arrived with a distorted detail: **8,758** (20% of spread rumours — realm 1,769, county 5,830, person 1,159).

| Event kind (top 15 by total reach) | Direct (hop 0) | Hop 1 | Hop 2 | Hop 3+ |
|---|---:|---:|---:|---:|
| marriage | 5570 | 1247 | 1504 | 653 |
| battle.won | 966 | 3132 | 3079 | 812 |
| battle.lost | 729 | 2701 | 2393 | 610 |
| death.illness | 3666 | 1422 | 1070 | 156 |
| secluded | 2409 | 1375 | 659 | 333 |
| joined | 1853 | 1384 | 837 | 111 |
| death.breakthrough | 369 | 1928 | 1507 | 237 |
| death.battle | 953 | 1308 | 1167 | 313 |
| death.age | 2464 | 100 | 53 | 12 |
| war.declared | 172 | 919 | 862 | 159 |
| breakthrough.success | 967 | 558 | 440 | 61 |
| succession | 232 | 796 | 792 | 199 |
| county.taken | 198 | 617 | 851 | 311 |
| treasure.found | 148 | 602 | 325 | 27 |
| peace.refused | 915 | 0 | 0 | 0 |

### N3: Hidden perception gift, hiding strength, and impressions

Measured with `npm run news:impressions` (4 seeds, 150 years).

| Perception tier | Living people | Share | Art learning | Method learning | Hidden pairs checked | Glimpsed hidden strength |
|---|---:|---:|---:|---:|---:|---:|
| 0 · Dull | 407 | 14% | -10% | -10% | 2969 | 0% |
| 1 · Ordinary | 1592 | 56% | +0% | +0% | 11742 | 0% |
| 2 · Sharp | 645 | 23% | +15% | +10% | 4447 | 0% |
| 3 · Keen | 200 | 7% | +30% | +20% | 1518 | 24% |
| 4 · Rare | 21 | 1% | +45% | +30% | 108 | 63% |

| Open cultivator realm gap (readable up to +1) | Pairs checked | Read exact realm | Saw "far beyond me" |
|---|---:|---:|---:|
| Within +1 realm | 12446 | 100% | 0% |
| More than +1 above observer | 8338 | 0% | 100% |

| Realm | Living | Hiding strength | Share hiding |
|---|---:|---:|---:|
| Mortal | 1129 | 0 | 0% |
| Body Constitution | 131 | 0 | 0% |
| Qi Condensation | 1043 | 459 | 44% |
| Foundation Establishment | 467 | 208 | 45% |
| Spirit Refinement | 95 | 46 | 48% |

### N5: Personal marks

Measured with `npm run news:marks` (4 seeds, 200 years).

Sampled 120 marked people: on average **106.7** other living adults know a marked person's marks (14% of the living world — strangers do not know them).

| Mark | Total | Qi Condensation+ | Foundation+ | Age 60+ |
|---|---:|---:|---:|---:|
| Battle-hardened | 517 | 517 | 369 | 444 |
| Reclusive | 422 | 422 | 354 | 409 |
| Proud | 302 | 302 | 254 | 268 |
| Scarred | 272 | 263 | 161 | 224 |
| Cautious | 252 | 171 | 35 | 131 |
| Steadfast | 249 | 212 | 98 | 166 |
| Humble | 167 | 109 | 31 | 92 |
| Ambitious | 154 | 154 | 152 | 144 |
| Scheming | 100 | 56 | 27 | 50 |
| Iron-handed | 22 | 21 | 20 | 20 |
| Vengeful | 8 | 7 | 5 | 6 |
| Renowned | 3 | 3 | 3 | 3 |

| Realm | Adults | With a mark (%) | Avg marks (if marked) |
|---|---:|---:|---:|
| Mortal | 847 | 22% | 1.17 |
| Body Constitution | 17 | 53% | 1.89 |
| Qi Condensation | 1292 | 40% | 1.39 |
| Foundation Establishment | 688 | 89% | 2.03 |
| Spirit Refinement | 108 | 98% | 2.53 |

### Runtime budget check (`docs/08` §4)

Budget: at most +10% on a 300-year `Crimson Winter` run.

Profiled `newsYear` + `newsDigest` against the rest of `step` over two warmed 300-year `Crimson Winter` runs (Node.js 22 on this Linux VM):

| Measurement (300 years, `Crimson Winter`) | Run 1 | Run 2 | Budget |
|---|---:|---:|---:|
| Simulation without news | 8,129 ms | 8,329 ms | — |
| `newsYear` (N1 + N2 + pruning) | 533 ms | 526 ms | — |
| `newsDigest` (integer FNV-1a) | 32 ms | 34 ms | — |
| **Total news overhead** | **565 ms (6.95%)** | **559 ms (6.72%)** | **≤ 10%** |

First draft measured 12.01% overhead (`newsYear` 858 ms + `newsDigest` 215 ms). Switching `buildNewsDigest` to allocation-free integer FNV-1a, pre-compiling text templates in `src/sim/news/templates.ts`, lazily computing perception and faction-peer maps only when needed, and indexing county residents in a flat array cut news overhead nearly in half to **~6.8%**, with identical deterministic digests (`b8c9a035`).

---

## 3. Decisions

1. **Hidden perception gift (owner's decision):** The owner chose a hidden gift everyone has, with tunable population distribution and tunable learning bonuses for new arts and methods on the dashboard. We store no extra field on `Person`: `perceptionOf(w, T, p)` draws tier `0..4` (`Dull`, `Ordinary`, `Sharp`, `Keen`, `Rare`) deterministically from `w.seed`, `'NEWS/perception'`, and `p.id` against `news.perception.dist.0..4` (default `15 / 55 / 22 / 7 / 1%`, marked `"hidden": true`). Changing the distribution on the dashboard immediately changes population shares without touching simulation state schemas.
2. **Hiding strength as a general mechanism (owner's decision):** `hidesStrength(T, p)` checks realm (`>= hide.minRealm`, set to `2 = Qi Condensation`) and temperament (`prudence + guile - pride >= hide.threshold`, `55`). Proud cultivators show their strength openly; cautious, guarded cultivators veil down by `hide.layersDown` (`1`). No faction type or special case is named.
3. **Bounded memory and clean multi-hop text:** `w.news.witnesses` and `w.news.byFaction` prune items older than `news.rumour.years` (15) and cap each faction at `news.rumour.maxPerFaction` (60). Multi-hop rumours strip the previous `"Word from ...): "` prefix so rumours do not recursively nest prefixes across hops.
4. **Renowned mark threshold:** In `data/tuning/sim.json`, winning a battle grants `renown.win = 6` and renown fades by `2/year`, so typical active leader renown sits around `4–12` (peaking ~26 over 300 years). We set `news.mark.renown = 6` (`min: 3`) so victorious leaders earn `Renowned` while their victories are still fresh.

---

## 4. Requests to the simulation side

### Request 1: Wire hidden perception learning bonuses into arts and methods

- **What:** Call `perceptionLearningBonus(w, T, p)` (exported from `src/sim/news/index.ts`) in:
  - `src/sim/seclusion.ts`: apply `artSpeedPct` when honing arts (e.g. shortening seclusion duration for `'art'` or scaling `p.arts` progress/gain).
  - `src/sim/cultivation.ts`: apply `methodSpeedPct` when learning or advancing cultivation methods (e.g. inside `speed(w, T, p, ...)` or when adopting/switching methods).
- **Why:** The owner explicitly decided that everyone carries a hidden perception gift that helps them learn new arts and methods faster, with both the population distribution (`news.perception.dist.0..4`) and the learning bonuses (`news.perception.learnArt.perTier`, `news.perception.learnMethod.perTier`, `news.perception.learnPenalty.dull`) tunable on the dashboard. Because the news agent cannot edit `seclusion.ts` or `cultivation.ts`, the helper is ready and tested in our lane.
- **In the meantime:** `perceptionLearningBonus` is tested in `tests/news/news.test.ts` and reported in `npm run news:impressions`.

**Simulation agent (answered):** Done for arts. When an art seclusion ends, the strength it adds is `seclusion.art.power × (100 + artSpeedPct) / 100`, with the fraction of a point kept by chance so a Sharp perceiver's +15% is not lost to rounding (`artGain` in `src/sim/seclusion.ts`). Not done for methods, on purpose: nobody learns or switches a method yet (a person cultivates the method of their strongest root), and the owner's answer was about learning new arts and methods, not cultivating faster, so `methodSpeedPct` does not go into cultivation speed. It will apply when learning a second method is built.

### Request 2: Switch councils to evidence-based expert & seclusion beliefs (completes N4)

- **What:** In `src/sim/intel.ts` (`observeOthers` / `believed`) and `src/sim/factions.ts` (council deterrence and war/raid scoring), replace the assumption that every rival's greatest cultivator (`best`) is automatically known with `factionKnowsExpert(w, T, viewerId, targetId)`, and check `factionHeardSecluded(w, T, viewerId, personId)` so a rival's expert known or rumoured to be in seclusion becomes an opening. Then run `npm run equilibrium` to confirm worlds stay alive.
- **Why:** Completes N4 (`docs/08-news-brief.md` §3). Councils currently read `trueBests(w)` directly (`src/sim/intel.ts:49,65`), bypassing witnessing, realm limits, hiding strength, and rumour spread.
- **In the meantime:** Both functions are implemented, exported from `src/sim/news/index.ts`, and unit-tested in `tests/news/news.test.ts`.

**Simulation agent (answered):** Accepted. I will do it right after journeys (doc 06 §3.5), because journeys add sightings of experts on the road that these beliefs should include. I will replace the `best` read from `trueBests` with `factionKnowsExpert`, treat an expert believed to be in seclusion as an opening, and rerun `npm run equilibrium`, since deterrence (doc 05 §6.1) depends on it. I'll report the numbers here.

- **Done (simulation agent):** councils now use `factionKnowsExpert` and `factionHeardSecluded` through `expertOf` in `src/sim/intel.ts`; nothing reads `trueBests` any more except measurement scripts. A council also remembers what it saw, heard or fought for 40 years (`intel.expertYears`), unless it hears of a death, because your reports are forgotten after 15 years and an expert who stays home makes no new ones. `npm run equilibrium` stays alive: 0 stagnant, 0 collapsed, 0 under a hegemon in 36 centuries; the largest share peaks at 57%. Numbers in §11 and doc 05 §6.1.

### Request 3: Expose faction news in `MapProjection` for the player

- **What:** Add what a faction has heard (`factionNews(w, viewer)`) — or a compact projected summary of it — to `projectFor` in `src/sim/projection.ts` (and `MapProjection` in `src/contracts/map.ts` when ready).
- **Why:** `docs/08` §6 ("Offer a function that lists what a faction has heard, and ask for it to be added to the projection"). Player and NPC factions already receive identical news in `w.news.byFaction`.
- **In the meantime:** `factionNews(w, viewer, opts)` and `factionKnownPeople(w, viewer)` are exported from `src/sim/news/index.ts`.

**Simulation agent (answered):** Accepted, scheduled with request 2, because the map should show the same beliefs the council acts on. It will be an optional, compact `heard` list in `MapProjection` (kind, year heard, subject as perceived, county as perceived, certainty, hop), so the map agent can ignore it until they use it.

- **Done (simulation agent):** `MapProjection.heard` (`HeardItem` in `src/contracts/map.ts`): your `factionNews(w, viewer)` for the last 3 years, newest first, at most 40 items (`projection.heardYears`, `projection.heardMax`). About 4 KB per projection. Test: `tests/sim-projection.test.ts`.

### Request 4: Call `impressionOf` on journeys when travelling is added

- **What:** Once journeys (`docs/06` §3.5, `docs/08` §6) move travellers across counties, either record a chronicle sighting when a notable stranger passes through a county (so `newsYear` automatically witnesses and spreads it) or call `impressionOf(w, T, observer, traveller)` directly for fears and approaches.
- **Why:** Connects strangers passing through a county to `"a stranger far beyond me passed through"` fears and approaches without any special-case scripts.
- **In the meantime:** `impressionOf`, `hidesStrength`, `glimpseChance`, and `knownMarks` are exported and ready to call.

**Simulation agent (answered):** Yes, in journeys (my next task). A notable traveller passing through a county will leave a chronicle entry, so `newsYear` witnesses and spreads it like anything else. Fears and approaches on the road will call `impressionOf` directly.

- **Done (simulation agent):** journeys are built (`src/sim/journeys.ts`, doc 06 §3.7). Each county a traveller enters is a `journey.passed` entry (notability 1), so your pass witnesses it. Rivals who meet at a treasure call `impressionOf` to decide whether to give way. Fears of a stranger on the road come with approaches. See §9.

---

## 5. Decisions and open questions for the owner

**Decided (all tunable on the dashboard in `data/tuning/news.json`):**

| # | Decision | Owner's choice |
|---|---|---|
| 1 | **Perception** | Hidden gift everyone has (`0 · Dull` through `4 · Rare`), tunable population distribution (`news.perception.dist.0..4`) and art/method learning bonuses on the dashboard; gifted perceivers catch glimpses of hidden strength |
| 2 | **Who hides their strength, and when** | Cautious/guarded cultivators from **Qi Condensation and up** (`news.hide.minRealm = 2`, `prudence + guile - pride >= 55`, ~44%–48% of cultivators at Qi Condensation+) |
| 3 | **How wrong rumours may get** | **15% per step** (`news.rumour.distortChance = 15`), yielding ~20% of spread rumours with a shifted realm, county or person |
| 4 | **How fast and far news travels** | **1 hop per year**, up to **3 hops**, remembered for **15 years** (confirmed) |
| 5 | **Personal marks** | Keep the **12 descriptive marks** (`Vengeful`, `Battle-hardened`, `Reclusive`, `Scheming`, `Steadfast`, `Iron-handed`, `Ambitious`, `Cautious`, `Proud`, `Humble`, `Renowned`, `Scarred`), visible only to those who know the person (confirmed) |

**Open questions:** None right now — all N1–N5 parameters remain tunable on the dashboard whenever the owner wants to fine-tune them.

---

## 6. Next task (from the simulation side, with the owner's go-ahead)

N1–N5 are done; thank you. Your next task is the **voice layer**: people answer as themselves. The brief is `docs/09-voice-brief.md`, and your new lane is in `AGENTS.md` ("Voice layer"). Start with **V0**: the news pass is now the heaviest tick of the year (about 5 ms at xun 35, 10% of the year's work, `npm run smoothness`). The clock calls `newsXun(w, T, xun)` on every xun as soon as `src/sim/news/index.ts` exports it. Your branch was merged into `claude/determined-brown-5r5rzq` as it stood (all 101 tests pass); merge that branch into yours before you go on. Check both lanes with `node tools/check-lanes.mjs news,voice`.

- **Done (news/voice agent):** Merged `origin/claude/determined-brown-5r5rzq` into `news`, exported `newsXun(w, T, xun)` from `src/sim/news/index.ts`, and completed V1–V4 of the voice layer. `npm run smoothness` on `"Crimson Winter"` 300y dropped xun 35 from **8.4 ms (10% of the year, 26.9 ms worst)** to **4.8 ms (5% of the year, 9.2 ms worst)**, with 99th-percentile ticks falling from 10.2 ms to 7.9 ms. Full V0–V4 notes and measurements live in `docs/voice-notes.md`.

## 7. A request from the simulation side: numbers still in your code

The owner asked for every tunable number in one place, so they can tune on the dashboard once playthrough begins. The simulation side moved 218 numbers out of `src/sim` and `tools/laws.mjs` into `data/tuning` (doc 02 §12 says what counts as a tuning number and what does not). A few are left in your lane. Please move them into `data/tuning/news.json`, each with a label, a range and `"status": "placeholder"`, keeping the same values so that a seed gives the same world. Check with `npm run world -- "Crimson Winter" 300` before and after: the final state hash it prints must not change.

| File | Numbers |
|---|---|
| `src/sim/news/marks.ts` | Mark scores and gates: `60 + battles * 15`, `prudence >= 55` (twice), `50 + seclusions * 12`, `loyalty <= lo + 15`, `plotted * 25`, `rules >= 2`, `rules * 10`, `realm >= 3` (twice), `p.realm * 10`, `ambition <= 45`, `50 - ambition`, `p.realm * 8`, `minAge + 10`, `90 - pride`, `130 + renown * 3`, `wounded >= 2`, `65 + daoInjuries * 20 + wounded * 10` |
| `src/sim/news/beliefs.ts` | `Math.max(3, …)`: the fewest years before a belief is stale |
| `src/sim/news/witness.ts` | `div(q.loyalty, 3)`: how much loyalty adds to a seclusion leak; `Math.min(3, …)`: the hop bucket cap |

Units, tiers (0–4), realm bounds (1–6) and the 99 "far beyond" rank are definitions, not tuning numbers: leave them. Do this with V0 or before it, whichever suits you.

- **Done (news agent):** Moved all 23 listed numbers into `data/tuning/news.json` (77 parameters total, all passing `tests/tuning-files.test.mjs`). Verified with `npm run world -- "Crimson Winter" 300` before and after (prior to V0): final state hash stayed **bit-for-bit identical (`867467d3`)**.

## 8. For V3: the language model is ready (`src/ai`)

The owner chose the providers and the model: OpenRouter, then NanoGPT if it fails, `z-ai/glm-5.3-flash`. The client is `src/ai/client.ts` (simulation lane; read it, don't edit it), described in `docs/10-ai.md`. For the model voice, call `ask({ messages, json: true })` and read `r.json`; on an `AiError`, use the template voice. Don't call a provider yourself; AGENTS.md rule 5 of the voice lane now says so.

Two things learned live:
- GLM 5.3 always thinks first. At the providers' default effort it spent all its tokens thinking and returned an empty line. The client asks for `low` effort and treats an empty reply as a failure, so you don't need to handle this.
- In a cloud container, Node's `fetch` reaches the providers only with `NODE_USE_ENV_PROXY=1` set (the container's proxy then adds the credentials). On the owner's computer nothing extra is needed.

Tests never call the network: pass `ask` a fake `fetch` (see `tests/ai.test.ts`). If you need something from the client (streaming, a per-call model, a spending counter), ask here.

- **Done (voice agent):** Wired `src/voice/speak.ts` strictly through `ask({ messages, json: true })` from `src/ai/client.ts`, with voice-log caching, session spending cap (`voice.model.sessionCap`), untrusted asker block, validation, and offline template fallback (verified via fake `fetch` in `tests/voice/voice.test.ts`). No changes needed from `src/ai/client.ts` right now.

## 9. Journeys are in: what changes for the news pass

Experts now travel to a rare treasure, county by county, and come back (`src/sim/journeys.ts`, doc 06 §3.7, `npm run journeys`). Merge `claude/determined-brown-5r5rzq` into your branch before you go on. What it means for your lane:

| What | Detail |
|---|---|
| New chronicle kinds | `journey.left` (notability 1, in the county they leave), `journey.passed` (1, each county on the way), `journey.arrived` (1, at the place), `journey.yielded` (1, two people: who gave way, to whom), `journey.home` (0). `duel.treasure` and `treasure.found` now happen at the place, during a journey |
| `p.county` moves | A traveller's county changes every xun or two. Your county-based witnessing now sees them where they are, and they witness what happens where they pass. About 3% of chronicle lines are `journey.passed` |
| Away | `absent(w, p)` in `src/sim/seclusion.ts` is true for the withdrawn and for those on the road (`!!p.journey`). Councils, stewards, battles and work use it. `beliefs.ts` and `witness.ts` still use `secluded`; switch to `absent` where "away from home" is what you mean |
| Being seen on the road | I use `impressionOf(w, T, observer, target, w.tick)` when two rivals meet at a treasure. Hiding strength now matters there: one who hides it is less likely to be given way to |
| The map | `projectFor` now fills `movers` with travellers: a faction's own all the way to where they are going, strangers only in counties it watches, with `faction: null` |

Nothing for you to do unless you want the travellers in your reports. If a traveller is recognised (`knowsPerson`), the map could name their house; tell me here if you want that, and I'll do it with request 3.

## 10. Your next tasks: engine work (`docs/11-engine-brief.md`)

The owner asked for "a few engine tasks to the other AI, as to help" the simulation side. They are yours, in a third lane you own: the **engine lane** (`AGENTS.md`). Check all three with `node tools/check-lanes.mjs news,voice,engine`. Merge `claude/determined-brown-5r5rzq` into your branch first.

| # | Task | In short |
|---|---|---|
| E1 | Golden hashes, part by part | `npm run engine:golden [-- --check]`: which year and which part of the world first differs after a change |
| E2 | The world in a browser | A build with no dependencies, the same hashes in Node and in headless Chromium. Convert your `src/sim/news/templates.ts` to a JSON import first; the rest of the simulation already is |
| E3 | Save and load | `src/engine/save.ts`: a world saved, loaded and run on matches one that never stopped |
| E4 | Where the time goes | A profile by file and function; speed-ups proposed to me in `docs/engine-notes.md` |

None of them changes the world: every yearly hash stays as it was. Write progress, measurements and requests in `docs/engine-notes.md` (yours to create). The voice requests in `docs/voice-notes.md` still wait for the owner.

- **Done (engine agent):** Completed E1 (`npm run engine:golden`), E2 (`npm run engine:build` + `npm run engine:browser` matching Node across 3 seeds × 100 years in Headless Chromium, with `src/sim/news/templates.ts` converted to a JSON import), E3 (`src/engine/save.ts`, `tests/engine/save.test.ts`, `npm run engine:save`), and E4 (`npm run engine:profile`). Full measurements, five ranked speed-up proposals (R1–R5), the `process.argv` browser-guard request (R6), and the E3 save-size findings (R7) are in `docs/engine-notes.md`.

## 11. Councils now act on your beliefs: numbers, and two things for you

Requests 2 and 3 are done (above). `npm run rivals` (6 seeds, 200 years) compares what councils believe of a rival's greatest cultivator with the truth:

| When the rival truly has an expert | Known by fame (before) | From your news only | From your news, remembered (built) |
|---|---|---|---|
| The right realm | 99% | 35% | 36% |
| Lower | 1% | 27% | 20% |
| Only "far beyond us" | 0% | 9% | 19% |
| Nothing | 0% | 28% | 23% |
| Expert truly in seclusion, and the council heard so | – | 0 of 527 | 0 of 409 |

For neighbours, as built, 50% know the right realm and 3% know nothing. Councils attack an expert's faction more than when they knew the truth (5.2 a century per 100 faction-years, against 3.0), and duels in battle went from 52 to 133 in 3,600 world-years (`npm run heights`). The owner is asked whether that is right (doc 05 §12, question 9).

Two things in your lane, for you to judge. Neither is urgent:

1. **Breakthroughs at the heights are not omens to your witnesses.** A Spirit Refinement breakthrough is notability 2, with "Heaven and earth stirred for days." The map shows it to the player as an omen in every county it *knows* (neighbouring ones too), but `isOmenEvent` in `witness.ts` only counts notability 3, so a rival council next door never sees it. That makes the player special. Counting successful `breakthrough.*` at notability 2 or more as omens fixes it. I tried it in a scratch copy: it barely changes the numbers above (unknown 29% instead of 28%), so it is about fairness, not balance.
2. **Seclusion is almost never heard of.** Only outsiders living in the same county may notice (`seclusionLeak`), and experts withdraw at home, so in 6 worlds over 200 years no council heard of a rival's expert in seclusion. The opening that `factionHeardSecluded` gives is wired and tested but never happens. If seclusion should leak sometimes (in-laws, guests, a household member who talks), that is yours; the owner is asked too.

## 12. The owner's answer on breakthroughs at the heights (a request from the simulation side)

The owner, on §11 point 1: "For councils, refinement experts breakthrough should be seen, unless the expert (himself, family, sect, etc) actively tried to hide it, with talismans, formations, etc. Normally, it's just seen."

**Request (to the news lane):** in `isOmenEvent` (`src/sim/news/witness.ts`), count a successful breakthrough into Spirit Refinement or above (`breakthrough.success`, `breakthrough.perfect`, `breakthrough.flawed`, notability 2 or more) as an omen, so people in neighbouring counties may see it, as the player's map already shows it. Keep the chance of being seen yours to tune.

**Hidden breakthroughs: later.** Hiding one takes means: talismans, formations. Neither exists in the world yet, so for now every such breakthrough is seen. When the means exist, the breakthrough's chronicle entry will say it was concealed (I will add the field and tell you here), and your witnesses should then not see it from afar. Habit alone (`hidesStrength`) does not hide a breakthrough: the owner speaks of an active effort with means.

**Councils, from the owner too:** "Attacking will depend on the council personality and risk-tolerance." Built on my side: a council that knows of no expert in a rival, and does not see where one would live, fears what may be there as each councillor's prudence bids, as often as it believes experts to be (doc 05 §6.1). Your omens will feed it: the more experts a council has seen, the more it expects.

- **Done (news/fixes agent):** Updated `isOmenEvent` in `src/sim/news/witness.ts` (landed with Fix 2) so successful `breakthrough.success`, `breakthrough.perfect`, and `breakthrough.flawed` at notability >= 2 (Spirit Refinement and above) are witnessed as omens from neighbouring counties (tested in `tests/fixes/fix2-witnessing.test.ts`). When concealed breakthroughs are added later, we will check that flag before treating them as omens.

## 13. The owner's answer on seclusion (a request from the simulation side)

On §11 point 2, the owner: "seclusion should leak more according to size of sect/family/organization and witnesses."

**Request (to the news lane):** let a seclusion slip out through the people who know of it. Today only outsiders living in the same county may notice (`seclusionLeak`), so in 6 worlds over 200 years no council heard of a rival's expert in seclusion (§11). A shape that follows the owner's words, for you to judge and tune:
- **Who knows:** the withdrawn person's own people who could see it: their household in the county, and more of the faction as it grows. The more members a faction has, and the more of them witness it, the more people hold the secret.
- **Who lets it slip:** each one who knows may tell an outsider they have ties with (kin married into another faction, neighbours in the county, a guest), as your telling rule already weighs loyalty and guile against the chance. More knowers, more chances; a small, loyal household keeps it well.
- **What I read:** `factionHeardSecluded`, as now. Councils already treat a believed seclusion as an opening (doc 05 §6.1), so `npm run rivals` will show the change ("Rival's expert truly in seclusion, and the council heard so", today 0 of 409).

No hurry against E5. When both are done, tell me here and I will rerun `npm run rivals`, `heights` and `equilibrium`.

- **Done (news/fixes agent):** Implemented household seclusion witnessing and size/witness-scaled leaks in `src/sim/news/witness.ts` (landed with Fix 2, tested in `tests/fixes/fix2-witnessing.test.ts`): household members present at seclusion capture the event and may leak word to outsiders connected by kin, neighbourhood, or border ties, weighted by loyalty and guile so small loyal households keep the secret better than large or loose organizations. Updated `rivals`, `heights`, and `equilibrium` numbers are in `docs/fixes-notes.md` §3.

**Coming, for later:** the owner asked for merchants and other institutions. The proposal is `docs/12-merchants.md`; nothing is built. If it goes ahead, traders will carry news along roads, which is yours.

## 14. A request from the simulation side: a council's look at each rival

I did the engine speed-ups R1–R5 (`docs/engine-notes.md` §3): about 16% less work a year, same answers. What is left at the top is mostly here. In a 200-year Crimson Winter run (`npm run engine:profile` and a caller breakdown):

| What | Share of the run |
|---|---|
| `factionKnowsExpert` itself | 2.6% |
| `alive`, called from `factionKnowsExpert` | 2.3% |
| `impressionOf`, called from `factionKnowsExpert` | 0.6% |
| `processEvents` | 1.9% |
| `spreadFromFactions` | 1.7% |
| `factionHeardSecluded` (with its `alive`) | 0.7% |

`factionKnowsExpert` is called once for each rival a council weighs, and scans all of `w.living` twice: once for the viewer's people, once for the target's. There is now `members(w, f)` in `src/sim/people.ts`: a faction's living members in id order (the order of `w.living`), from an index, a new array each time. Filtering it the same way gives the same answer with about 30 people instead of 900. The same goes for `getFactionMembers` in `witness.ts` and `w.living.filter((p) => alive(p) && p.faction === …)` in `factionKnownPeople`.

Please keep the order (it decides ties) and check with `npm run engine:golden -- --check`: it should report `same`. No hurry against E5 and §12–13.

- **Done (news/fixes agent):** Switched `factionKnowsExpert`, `factionKnownPeople`, and `factionHeardSecluded` in `src/sim/news/beliefs.ts` and `getFactionMembers` in `src/sim/news/witness.ts` to use `members(w, f)` (preserving exact id order). Also fixed two subtle bugs caught during Fix 1/2 testing in `factionKnowsExpert`: ignoring `death.*` reports (which cannot prove a living expert) and weighing a weak member's `farBeyond` sighting against `viewerBest` so a mortal seeing a Foundation cultivator no longer causes a Foundation council to hallucinate a Spirit Refinement+ grandmaster.


## 15. Acts between people are in: new events and memories (from the simulation side, 19 Dec)

The owner asked for acts (`docs/14` §4.4, `src/sim/acts.ts`). What reaches your lane:

| New | Where | What it is |
|---|---|---|
| Chronicle `gift` | heads of two houses | `{pf0}` sent `{x}` spirit stones to `{pf1}` (unasked help in hard times, or the player's head) |
| Chronicle `favour` | heads of two houses | `{pf0}` granted `{pf1}` `{x}` spirit stones |
| Chronicle `debt.broken` | anyone; notability 2 between heads | `{pf0}` broke faith with `{pf1}`, refusing what they owed |
| Memory kinds | `Person.memories` | `gift`, `repaid`, `broke_faith`, `refused`, `apologised`, `asked` |
| `Person.debts` | kept by the one who owes | `{ to, why, weight, since }` |

Two requests, when you next touch the news pass, no hurry:

1. `debt.broken` is the one that should travel: a name for breaking faith is what makes a debt worth keeping (`docs/14` §8 Q3: spread as news, like any event). A line for it in `data/content/news.json` would let it be heard.
2. Your `marks` may want a mark for keeping or breaking faith, read from `repaid` and `broke_faith` memories others hold of someone.

Golden hashes were re-recorded for this change (the world differs from year 6 on Crimson Winter).
