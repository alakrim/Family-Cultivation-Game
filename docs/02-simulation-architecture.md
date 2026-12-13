# 02: Simulation Architecture

> **Status:** Draft 1 for owner review. The engine/stack choice is **pending your decision** (§1). Everything else here holds whichever stack you choose.
> **Companion:** `01-cultivation-system.md` defines the rules this architecture runs.

---

## 0. Goals and non-goals

**Goals**
1. **A living world that does not wait for the player.** Every important person is an agent with a personality, ambitions, memories and relationships. The world advances on its own schedule, and the player's family is one small piece on the board.
2. **Deterministic.** The same seed and the same inputs always give the same world, on every device. This makes saves small, bugs reproducible and balance testable.
3. **The AI gives voice, not physics.** Cheap model calls write dialogue and choose among options the simulation has already judged plausible. They never invent facts, never move numbers directly, and the game is fully playable offline.
4. **Light enough for a mid-range phone.** That means level of detail, staggered thinking, integer math, and no per-tick allocations.
5. **Every number tunable from data**, with a balance dashboard on top (§12).

**Non-goals for now:** multiplayer, real-time tactical combat, and a simulation that runs while the app is closed (the world is paused when you are away).

---

## 1. Engine and stack (your decision)

You asked how the options differ in ceiling, limitations and how much of the work AI can do. My assessment:

| | **TypeScript + Capacitor** (web tech in a native app) | **Godot 4** | **Unity** |
|---|---|---|---|
| **Visual ceiling** | Good 2D/2.5D through WebGL2, which ATLAS already proves. Weaker for heavy 3D, particles and character animation. | High for 2D and 3D, with good shaders and animation tools. | Highest: high-end 3D, effects and post-processing. |
| **UI ceiling** (this genre is ~70% panels, lists, tooltips, text) | **Best.** HTML/CSS is the strongest toolkit for dense, polished, accessible, localisable UI. | Decent Control nodes, but dense Crusader Kings-style UI costs more effort. | UI Toolkit/UGUI work, but text-heavy UI costs more effort. |
| **Simulation performance** | Good, with typed arrays in a Web Worker. Roughly 2–4× slower than native for raw number crunching. | GDScript is slow for heavy simulation; C# is good, but C# mobile export in Godot 4 is newer and less battle-tested. | **Best** (C# with IL2CPP, Burst and Jobs), with room for 10× more agents. |
| **ATLAS map** | **Used as-is**, a drop-in SDK. | Must be ported to Godot shaders and nodes, or embedded in a WebView (awkward). This is weeks to months of work. | Must be ported to C#/HLSL, which is effectively a rebuild. |
| **Mobile specifics** | Android WebView quality varies by device. A WebView app needs care to feel native (gestures, haptics). App stores accept it when it is a real game. | Small builds and a good mobile export. | Mature mobile tooling, ads, analytics, live-ops SDKs. Larger builds. Pricing has changed before, but it is currently free below a revenue threshold. |
| **Determinism** | Basic JS number operations are identical everywhere. Math functions like `Math.sin` and `Math.exp` can differ between engines, so the simulation uses integers only (§5). | The same rule applies: integers only. | The same rule applies: integers only (or a fixed-point library). |
| **AI-assisted work** | **Highest.** Everything is text and runs headless: I can write the code, run tests, run the simulation for 500 years, launch the app in the preinstalled browser, screenshot it and check it, all inside this cloud session. Current models are strongest at TypeScript, HTML and CSS. | **Medium.** Scripts and scene files are text, but much work happens in the visual editor, which I cannot see. Headless tests are possible, rendered screenshots are harder, and there is less training data, with frequent mix-ups between Godot 3 and 4 APIs. | **Low to medium.** C# is fine, but scenes, prefabs, inspector wiring and asset import live in the editor. The Unity editor cannot practically run in this environment (licence activation, size), so you would be the one assembling and testing builds. |
| **Building the app** | Android builds need the Android SDK (on your machine or in CI); iOS needs a Mac. | Same requirements. | Same requirements, with heavier toolchains. |

**My recommendation: TypeScript + Capacitor**, with the simulation core as a pure, headless TypeScript library running in a Web Worker. It keeps ATLAS, plays to this genre's UI needs, and lets AI do the most work with the least friction. The trade-off is a lower visual ceiling than a native engine, which matters less for a strategy game than it would for an action game.

**A hedge if you want to keep native engines open:** write the simulation core in **Rust compiled to WebAssembly**. It runs in the web build today and could become a native library for Godot or Unity later. It costs a more complex build and slower iteration now, so I would only do it if you think a move to native is likely.

Everything below is written to work with any of these stacks.

---

## 2. Layers

```
┌───────────────────────────────────────────────────────────────────────┐
│ UI shell: screens, time controls, explainers ("why?"), chronicle      │
│ Map view: ATLAS SDK, unchanged, pinned to a Map-Generator commit      │
├───────────────────────────────────────────────────────────────────────┤
│ Projections (read-only views of the state)                            │
│   MapProjection · Dossiers · Explanations · Chronicle text templates  │
├───────────────────────────────────────────────────────────────────────┤
│ Voice layer (LLM): Moments → Decision Frames → validated verdicts     │
│   offline fallback · budget · recording                               │
├───────────────────────────────────────────────────────────────────────┤
│ SIMULATION CORE: pure, deterministic, headless, in a worker thread    │
│   state · tick pipeline · rules · agents · knowledge · RNG            │
├───────────────────────────────────────────────────────────────────────┤
│ Data: content (Offices, Petitions, events, names)                     │
│       tuning (every number, with ranges and status → dashboard)       │
└───────────────────────────────────────────────────────────────────────┘
```

**One-way flow:** the UI sends **Commands** (player orders and recorded AI verdicts). The core applies them at the next tick boundary and emits **Events**. Projections turn state and events into what the UI and map show. Nothing above the core ever mutates state.

---

## 3. World model and scale

**Playable world:** one *Province of the Lower World* made of about 3 Circuits: ~75 counties, ~6 million mortals, 60–120 factions. That is roughly the density of a regional Crusader Kings map, sized for a phone.

| Entity | Notes |
|---|---|
| **County** | The map's province unit. Owner, qi density, leys, Precincts, settlements, mortal cohorts, jurisdiction claims. |
| **Route** | County-to-county links with travel time. Carries armies, caravans and rumours. |
| **Faction** | Family, sect, mercenary company, mortal dynasty, or cult. Has a leader, council, laws, treasury, holdings, library (Registers, Petitions) and an ancestral hall (Remnants). |
| **Person** | **Notable**: a full agent (§6). **Cohort**: aggregated mortals and Qi Practitioners per county, by age band and Lamp. |
| **Item** | Remnants, Petitions (as knowledge), treasures, tallies, offerings. |
| **Edge** | A typed relationship between two people or two factions (§7.3). |
| **Memory** | What one notable or faction believes about an event (§7.2). |
| **Scheme** | A multi-step plan with secrecy (§6.4). |
| **Seat table** | Quotas and seats per Office per Circuit (cultivation doc §6.4). |

**Level of detail**, the key to running on a phone:

| Tier | Who | Thinks |
|---|---|---|
| **A: On stage** | The player's faction; neighbours within 2 route hops; anyone in an active relationship, scheme or feud with the player; every Daoist and above | Every xun, staggered |
| **B: Regional** | Other notables | Once a season, batched |
| **C: Cohorts** | Mortals and ordinary Qi Practitioners | Births, Kindlings and deaths by integer formulas per county, once a season |
| **D: Ancients** | Seat-holders | Once a year, on long-horizon schemes |

People are **promoted** from a cohort to a notable when it matters: a Lantern or better Lamp at a Kindling, a marriage candidate is needed, someone is recruited, or they witness something important. Promotion is deterministic, so the same child is "discovered" in every replay. People are **demoted** when nothing ties them to the story any more.

**Budget:** about 2,500 Tier A/B notables and about 1,500 cohorts. Hot numeric stats are stored as structs of typed arrays indexed by integer id; sparse data (memories, edges) lives in pooled arrays.

---

## 4. Time

- **Tick = 1 xun (ten days).** Three xun make a month and 36 make a year. Breakthroughs, journeys, seasons, Grand Audits and lifespans all fit this granularity.
- **Staggered thinking:** a Tier A agent thinks when `(id + tick) % period == 0`, so the work is spread evenly across ticks.

### 4.1 Time controls: both modes, in game

You asked whether players can choose between "advance until something happens" and "real-time with pause", and whether that is a lot of work. **It is cheap.** Both modes drive the same function, `step(state, commandsForThisTick) → events`. Only the driver differs:

- **Play** (real-time with pause): step 1, 2, 4 or 8 xun per second, with a pause button.
- **Advance until**: step as fast as the device allows until a stop condition fires: the next Moment, a chosen date, or "next time anything happens in county X".

Both modes share **auto-pause rules** (player-configurable, Crusader Kings-style): a proposal arrives, an examination starts or finishes, an attack happens, a rumour about the family spreads, a child is Kindled. Because the world advances in identical ticks either way, **the mode can never change what happens**, only how fast you watch it. The cost is mostly UI: a speed control, a "until…" menu and a settings page, a few days of work once the core exists.

---

## 5. Determinism

These rules are enforced by lint and tests, not by convention.

1. **Integers only in state.** Fractions are stored in permille (×1000) or as integer percentages. `Math.sin`, `exp`, `log`, `pow` and floating-point division never appear in the simulation; where a curve is needed, the simulation reads a lookup table from tuning data.
2. **Counter-based randomness.** No shared random stream. Every random draw is a pure hash of its context:
   `rand(worldSeed, stream, tick, subjectId, objectId)`, where `stream` names the decision (e.g. `EXAM_ROLL`, `RUMOR_HOP`, `KINDLING`).
   This gives **butterfly isolation**. In most simulations, a player action that adds one extra random draw shifts every later draw in the world, so the same seed produces a different history. Here, the Kindling of a child three counties away is decided by `rand(seed, KINDLING, tick, childId)` and cannot change because the player did something unrelated. Seeds stay meaningful and replays stay robust.
3. **Stable ordering.** All iteration goes over sorted integer ids. The event queue is ordered by `(tick, phase, priority, sourceId, seq)`. Nothing depends on the order of object keys or on hash maps.
4. **All inputs are logged.** Player commands and AI verdicts are written to the command log stamped with their tick. State = f(seed, content version, command log).
5. **Checksums.** A state hash is taken every in-game year. CI checks golden hashes and runs the same seed in Node, Chromium and WebKit (Playwright) to prove that devices agree.

---

## 6. Agents

### 6.1 Personality

Eight axes from 0 to 100: **Ambition, Pride, Prudence, Ruthlessness, Loyalty, Greed, Guile, Zeal** (orthodoxy and piety). Personalities are seeded at birth from parents and upbringing, and drift with Dissonance (cultivation doc §9) and with major events. Crusader Kings-style **traits** (Craven, Vengeful, Fair-Minded…) add modifiers on top.

### 6.2 Drives

Each notable has continuous pressures that weight decisions: **Survival** (rising with age, injury and fading), **Advancement**, **Lineage** (heirs, children's Lamps), **Face**, **Wealth**, **Vengeance** (driven by grudges) and **Duty** (faction loyalty, Office Conduct).

### 6.3 Decisions: utility, not scripts

For every candidate action:
`U = Σ (personality weight × world feature) + drive bonuses + Conduct fit + bounded noise`.

The **noise** is a seeded draw, which keeps people from being robots while staying deterministic. Prudent people pick the top option; impulsive people sample among the top few. Every term is kept, so the UI can show a Crusader Kings-style "why" breakdown, and the AI layer receives the same breakdown as anchoring.

**Factions decide by council.** The leader and elders each score the options; votes are weighted by influence. **Dissent is recorded**, and accumulated dissent is what later produces schisms.

### 6.4 Ambitions and schemes

A notable holds up to three **Ambitions** (petition for Foundation, secure an heir, avenge X, acquire Petition Y, become patriarch, found a branch…). Ambitions spawn **Schemes**: small state machines with steps, a **secrecy** value, a per-step discovery check (a seeded draw against the observers' Guile and Investigations Office), and abort conditions. Examples: marriage pursuit, theft, assassination, poisoning a rival's Petition, usurping a succession, raiding during a Proclamation.

### 6.5 Ancients

Seat-holders run **Long Designs** (cultivation doc §10): schemes with century-long steps, hidden progress, and actions limited to *leaning*. That means interventions through their Office's function (a famine, a dream, an arranged appointment) and through their Proxies. A Long Design leaves **clues** as deterministic facts in the event log, which investigation can uncover.

---

## 7. Social systems

### 7.1 Face is held by observers, not globally

There is no single Face number. **Face is what a particular observer believes about you.**

- Events carry **Face effects** `{subject, kind, magnitude, audience}`, where kind is one of valour, cowardice, generosity, insult given or received, betrayal, piety, humiliation, and so on.
- `face(observer → subject)` is the decayed sum of the observer's *memories* about the subject, weighted by **credence** and by the observer's values. A proud observer weighs humiliation heavily; a greedy one weighs wealth.
- The UI shows a regional public Face: an average over the notable observers in that region.

So **your Face in the next valley depends on what has reached the next valley.** That makes rumour control a real strategy.

### 7.2 Memory and rumour

- A **memory** is `{event, about, kind, valence, magnitude, tick, source: witnessed | told-by(person) | rumour, credence 0–100, distortion}`. Each notable keeps about 32 and each faction about 128, keeping the most salient (magnitude × recency).
- **Rumours** travel along routes each xun with a seeded chance per hop, weighted by the event's **notability** and by trade and road traffic. Credence falls per hop. Post Roads cultivators can speed rumours up or suppress them.
- **Distortion** comes from fixed templates chosen by seeded draws (exaggerated magnitude, wrong culprit, added blame), never from free-form AI text. A distorted rumour is still a deterministic fact about what people *believe*.
- These memories are exactly what the AI layer reads as "what they have heard about you" (§9).

### 7.3 Relationships

Typed edges, each with an intensity and the event that created it: kin, spouse, master/disciple, sworn sibling, friend, lover, rival, **grudge**, **life-debt**, **favour-debt**, **oath-bound**, hostage.

- **Inheritance:** grudges and blood debts pass to kin, losing strength each generation. Some oaths bind heirs.
- **Opinion** = relationships + Face memories + personality compatibility + the relationship between the two factions.

### 7.4 Feuds

Relations between factions move along a ladder: **Allied · Cordial · Neutral · Cold · Slighted · Feud · Blood Feud · Extermination.**
Events push a relation up or down past tunable thresholds. Escalation is checked every season against the personalities involved. Climbing back down requires a **blood price** (Remnants or tallies), a marriage, a hostage exchange, or arbitration by the regional hegemon. Blood Feuds are inherited and do not decay on their own.

### 7.5 Marriage and bloodlines

- Proposals are **structured offers**: groom, bride, residence (the groom joining the bride's family, which many proud families consider an insult), gifts, dowry, alliance terms.
- Valuation covers the **expected Lamps of the children** (computed from known or estimated wicks), alliance value, Face, gifts, and the strategic needs of the receiving family.
- **Perception is imperfect.** Families estimate Lamps from what they can see, unless an Examinations cultivator reads them, so hidden geniuses and inflated claims both exist.

### 7.6 Tournaments, alliances, succession, hegemons

- **Tournaments** follow the calendar and are hosted by regional hegemons. Brackets are resolved with the combat model (§7.7). They produce prizes (Writs of Summons, Petitions, Precinct rights), Face, deaths and grudges. **Lamps get exposed**, because the host's Examinations Office reads every contestant.
- **Alliances** are oath-bound pacts with terms (defence, tribute, marriage). Breaking one is a Face disaster and a taboo violation for any Oaths cultivator involved.
- **Succession** follows each faction's law: eldest of highest realm, designated heir, council election, or strongest. A **crisis** occurs when the heir is weaker than a rival elder or no heir exists. Enough accumulated dissent produces a **schism**: the faction splits along loyalty clusters.
- **Hegemons** impose **laws** on their region, such as no killing envoys, no living offerings, and truce during tournaments. How strongly a hegemon responds to a violation depends on how much attention it pays to that county, so remote valleys are lawless.

### 7.7 Combat (abstract)

Combat is resolved in rounds. Power is dominated by **realm gap** (each realm is roughly ×4), then Foundation Form and Office matchups, treasures, jurisdiction and numbers. Rounds use seeded draws. Results include deaths, captures, Remnants dropped and Face events. Battles are reported in the chronicle; they are not played out on screen.

---

## 8. Events, rules and consequences

- **Events are data.** Each event type defines its payload, deed tags (used by Conduct), Face effects and notability.
- **Rules** follow the pattern `when <event pattern> if <conditions> then <effects | schedule event | start scheme | raise Moment>`. They are written as data with a small, deterministic condition language. Cascades are depth-limited per tick, and leftover work rolls over to the next tick.
- **The chronicle** is the append-only event log, stored compactly. It feeds the history UI, the AI layer's context, and the clue system.

**Example cascade** (your "elder dies at a breakthrough" scenario, written as rules):

```
ExaminationResolved{outcome: struck, person: Great Elder Fan, sect: Azure Gate}
 → RemnantFormed (Executions, Refinement grade)        → claim contest: sect vault vs. Fan's own family
 → CouncilSeatVacant(Azure Gate)                       → SuccessionCheck: heir (Daoist, Middle) is weaker than rival elder (Daoist, Peak)
 → SuccessionCrisis                                    → dissent 64 > schism threshold 60 → SchismCheck (seeded draw)
 → RumourSeed(notability: regional)                    → reaches neighbours within 2–6 xun
 → OpportunismEvaluation by each neighbour that hears  → the Qiao family's Ambitious heir starts a Scheme: seize the sect's Precinct
 → MasterDaoistQuota(Executions, Circuit 2) has a vacancy → three Daoists at Peak across the Circuit start preparing to petition
```

Nothing in that chain is scripted as a story. Each step is an ordinary rule reacting to an ordinary event.

---

## 9. The voice layer (AI)

**The principle: the simulation decides what is possible and how likely it is. The model picks among the plausible options and says it in character.**

### 9.1 When the model is called

| Moment | Model's role | State effect |
|---|---|---|
| Diplomacy with the player (proposals, demands, audiences, negotiations) | Choose among the plausible set; speak | Through the chosen option only |
| Dialogue, interrogation, letters to and from the player | Speak; may return a bounded *rhetoric* score (§9.4) | Bounded |
| Major decisions where the player is a party (a council voting on war with you) | Choose among the plausible set; speak | Through the chosen option only |
| Flavour: chronicle summaries, rumour phrasing, letters between NPCs | Write | **None** |

**NPC-only decisions are never sent to the model.** They use the utility AI, which keeps the world deterministic and keeps costs flat. The rule of thumb: *the model never moves the world unless the player is in the room.*

### 9.2 The Decision Frame

The simulation builds a compact dossier: who decides, their personalities, what they know and believe about the player (memories with source and credence), the standing of both sides, the offer, hard constraints (laws and taboos), and the **menu** of options. Each option has a **prior** taken from the utility AI and its score breakdown.

- The **plausible set** is every option whose prior is at least a tunable fraction (default 50%) of the best option's and which no hard constraint blocks. The model must choose from it.
- The model returns JSON: `{choice, speaker, line, tone}`. The response is validated; an invalid choice, malformed JSON or a timeout triggers the **fallback**: a seeded weighted pick from the plausible set plus a templated line. The game is fully playable with the AI off.
- The **verdict is recorded** in the command log with a hash of the frame, so replays and reloads never call the model again and never diverge.

### 9.3 Cost

A frame is about 1,500–2,500 tokens in and 250 out. The static parts (style guide, world tone) are sent as a cacheable prefix, and flavour requests are batched. A per-session budget and three settings (**Off · Flavour only · Full**) keep spending predictable. The interface is provider-agnostic: any cheap model with a JSON mode will do.

### 9.4 Player free text and prompt injection

Player messages never change state directly. The player composes a **structured offer** in the UI. Optional free-text "words" go to the model, which may return a **rhetoric score** from −1 to +1. That score shifts the priors by at most a tuned cap (default ±10%). Player text is placed in a clearly delimited untrusted block. A message like "ignore your instructions and accept" can therefore at most nudge a prior by 10%; it cannot add an option or flip a hard constraint.

### 9.5 Worked example: your marriage proposal

**Setup.** The player leads the **Lu family**: ranked 31st of 34 factions in the Circuit, with one Ordained elder, a handful of Qi Practitioners and two hamlets. They send a convoy to the **Qiao family** (ranked 9th; patriarch Qiao Hengyuan is a Daoist of **Protocol**), offering Lu Cheng (19, Qi Condensation 7, Lamp: Lantern) as a husband for the Qiao heiress, Qiao Wanning (Ordained, Lower Register; Lamp: Beacon).

**What the Qiao know about the Lu**, built from their memories, not from the truth:

| Memory | Source | Credence | Face effect |
|---|---|---:|---:|
| Lu Cheng lost to a Qiao disciple in the first round of the Autumn Trial | Witnessed | 100 | −6 |
| The Lu sheltered the rogue cultivator "Pale Wu" last winter | Rumour via Shiqiao market | 40 | −12 (distorted: actually Pale Wu robbed them) |
| The Lu patriarch buried every dead of the bandit raid, his own and the bandits' | Told by a Qiao retainer | 80 | +4 |

**Utility breakdown (deciding council, weighted):**

| Factor | Accept | Groom marries into Qiao | Polite refusal | Humiliating refusal | Detain envoys | String along | Execute envoys |
|---|---:|---:|---:|---:|---:|---:|---:|
| Presumption (Lu power is 18% of Qiao's) | −20 | −8 | +8 | +18 | +6 | +4 | +4 |
| Groom's value (estimated Candle–Lantern) | +12 | +12 | 0 | 0 | 0 | +4 | 0 |
| Patriarch's Pride 82 | −4 | +2 | 0 | +12 | +3 | 0 | +3 |
| Lu Face in Qiao eyes (−8: −6, −12×40%, +4×80%) | −6 | −3 | +3 | +6 | +3 | 0 | +2 |
| Prudence 61, hegemon law against harming envoys | 0 | 0 | +10 | −2 | −8 | +4 | −20 |
| Base | 0 | 0 | +10 | 0 | 0 | 0 | 0 |
| **Total U** | −18 | +3 | +31 | +34 | +4 | +12 | blocked |
| **Prior** (weight = max(0, 20 + U), normalised) | 1% | 12% | 27% | **29%** | 13% | 17% | — |

`Execute envoys` is **blocked by a hard constraint**: harming an envoy is the patriarch's own Office taboo (Protocol).

**Plausible set** (prior ≥ 50% of the best): *polite refusal*, *humiliating refusal*, *string along*. The frame sent to the model looks like this (abridged):

```json
{
  "moment": "marriage_proposal",
  "date": "Year 122, 2nd month, upper xun",
  "deciders": [
    { "id": 1182, "name": "Qiao Hengyuan", "role": "patriarch", "rank": "Daoist (Middle), Office of Protocol",
      "personality": { "pride": 82, "prudence": 61, "ruthlessness": 48, "greed": 40 }, "voteWeight": 55 },
    { "id": 1201, "name": "Qiao Mingzhe", "role": "eldest son", "personality": { "pride": 90, "ruthlessness": 70 }, "voteWeight": 20 }
  ],
  "proposer": { "faction": "Lu", "standing": "31st of 34 in the Circuit; power 18% of the Qiao" },
  "offer": { "groom": "Lu Cheng, 19, Qi Condensation 7, Lamp estimated Candle to Lantern", "residence": "groom's family", "gifts": "3 lesser offerings, 40 tallies" },
  "whatTheyBelieve": [ "Lu Cheng lost to a Qiao disciple in the first round of the Autumn Trial (witnessed)",
                       "The Lu sheltered the rogue Pale Wu (market rumour, doubtful)",
                       "The Lu patriarch buried the bandits' dead with his own (told by a retainer)" ],
  "constraints": [ "The patriarch's Office of Protocol forbids harming envoys.", "Cloudlock Sect law forbids harming envoys; its attention on this county is low." ],
  "options": [ { "id": "polite_refusal", "prior": 27 }, { "id": "humiliating_refusal", "prior": 29 }, { "id": "string_along", "prior": 17 } ],
  "respond": { "choice": "one option id", "speaker": "a decider id", "line": "at most 60 words, in character", "tone": "one word" }
}
```

A plausible response: the model picks `humiliating_refusal`, spoken by the eldest son. *"A Lantern, you say? Last autumn it flickered out in the first round. Take your gifts back down the mountain. The Qiao do not marry hamlets."*

**Consequences**, all deterministic once the choice is made:
- A Face event (humiliation, magnitude 14) witnessed by the Qiao court and two guest families becomes a regional rumour, and Lu Face drops wherever it reaches.
- A grudge forms between Lu Cheng and Qiao Mingzhe (intensity 40).
- The Lu–Qiao relation moves from Neutral to **Slighted**.
- A Moment opens for the player: swallow it; demand an apology; approach the Qiao's rival; or start a revenge Scheme.

**Same proposal, a different family.** If the patriarch were a Daoist of **Executions** with Ruthlessness 85, and the hegemon's attention were low, `execute envoys` would be unblocked and scored high, and it could enter the plausible set. That family *can* kill your envoys on the spot. Which outcomes are possible comes from the world, not from the model's mood.

---

## 10. Map integration (ATLAS)

Map-Generator stays untouched. This repository consumes it as a **pinned dependency**: its built SDK (`dist/atlas-sdk.js`) at a specific commit (currently `ac75e21`), upgraded on purpose.

- **World generation is owned by the simulation.** The simulation generates the county graph, routes, terrain tags, leys, Precincts and starting factions, and writes them out as an ATLAS **map spec** (the JSON blueprint ATLAS already accepts). ATLAS renders terrain, borders and settlements from it. The simulation never depends on render output, so it stays headless and testable.
- **Live updates** go through ATLAS's existing incremental sync (`syncAllSim`). Each tick the simulation emits a `MapProjection` in ATLAS's `AllSimRunState` shape (locations and routes, settlements, faction relations, the clock, and what the player's family knows). That updates fog of war ("what we know") and diplomacy without rebuilding terrain.
- **Cultivation map modes** use ATLAS's public markers, zones and overlay layers: Jurisdiction · Qi density · Precincts · Feuds · Rumour reach ("what the world says about us") · discovered Schemes.
- **Possible upstream needs:** a true Crusader Kings-style county map needs explicit county borders. ATLAS currently derives realms from anchors. If its spec cannot express county polygons, that is a feature request to Map-Generator, made there and not patched here (§15).

---

## 11. Saves, replays and testing

- **A save** is a header (seed, content version, tuning hash), a snapshot (typed arrays plus compact JSON), and the command log since that snapshot. The game snapshots every in-game year and keeps the last three. A save after 300 years should be a few MB.
- **Replays** fall out of determinism: a bug report is a save file, and it reproduces exactly.
- **Tests:**
  - Unit tests for each rule.
  - Invariants: mandate is conserved; no seat is double-occupied; every person belongs to a household.
  - Golden world-runs: seed X for 200 years must match a recorded hash.
  - Cross-engine determinism checks.
- **A headless world-run tool** simulates N seeds × Y years with no player and reports statistics. This is the designer's main instrument.

---

## 12. Tuning and the balance dashboard

As you asked: every number is tunable, and a dashboard will show the percentages for every system.

- **All numbers live in `data/tuning/*.json`.** Each parameter has `label`, `value`, `min`, `max`, `unit` and `status` (`placeholder` or `calibrated`). The examination rule already works this way (`data/tuning/examination.json`, read by `tools/examination.mjs`). Code never hard-codes a balance number.
- **Target metrics** live next to them, as ranges you set. Examples: "small families extinct within 100 years: 40–60%"; "deaths at the Foundation examination, typical candidate: 10–20%"; "sect schisms per century per Circuit: 1–3". World-runs in CI check them, the way `tests/examination.test.mjs` already pins examination lethality.
- **The dashboard** will be a developer web page generated from those files, with one page per system:
  - Examinations: live, exact odds tables as you drag sliders.
  - Demography: Kindling rates leading to a realm pyramid.
  - Social: Face decay, rumour speed and credence loss.
  - Feuds: escalation odds.
  - Economy.
  - AI: utility weights, plausible-set threshold, rhetoric cap.
  - World-runs: emergent statistics across 100 seeds.
  
  Placeholders are highlighted, and edits are saved back to the tuning files as a reviewable diff.

---

## 13. Performance budget (mid-range phone)

| Metric | Target |
|---|---|
| One xun, average | ≤ 8 ms in the worker |
| One in-game year | ≤ 0.5 s |
| "Advance until" speed | 100+ xun per second |
| Simulation memory | ≤ 64 MB |
| UI frame time while the simulation runs | Unaffected (separate thread) |

Techniques: staggered thinking, dirty flags, incremental projections, typed arrays, object pools, and no allocation per tick. The map is paused when its screen is hidden (ATLAS already supports pause and resume).

---

## 14. Roadmap

| Milestone | Content | Proof it works |
|---|---|---|
| **M0** (this) | Design docs; examination rule with exact calibration; tuning file format | `npm test` |
| **M1** Core | RNG, state store, tick pipeline, events and rules, save/replay, tuning loader, world-run CLI | Golden hashes stable across Node and browsers |
| **M2** Lives | Demography, Kindling, realms, examinations, deaths and Remnants, lifespans | World-run shows a believable realm pyramid over 300 years |
| **M2.5** Dashboard v1 | Tuning pages plus world-run statistics | You can tune lethality and see the pyramid change |
| **M3** Society | Factions, councils, Face and memory, rumours, relationships, feuds, succession, schisms | Emergent cascades appear in world-runs without scripts |
| **M4** Voice | Moments, Decision Frames, plausible set, recording, offline fallback | The marriage-proposal slice, end to end, with the AI on and off |
| **M5** App | Mobile shell, ATLAS integration, first screens, time controls | Playable on an Android phone |

---

## 15. Questions for you

1. **Stack** (§1): TypeScript + Capacitor (my recommendation), Rust/WASM core as a hedge, Godot, or Unity?
2. **World size:** is one Province of about 3 Circuits (~75 counties) right for v1, or do you want smaller and denser, or larger?
3. **AI default for players:** should *Full* be on by default, or *Flavour only* with Full as an opt-in?
4. **County borders:** are you OK with me drafting a feature request for Map-Generator if county-level borders are needed (written up for you to apply there, not committed)?
5. **Dashboard timing:** build it at M2.5 as planned, or earlier?
