# 02: Simulation Architecture

> **Status:** Draft 5 for owner review. Read with `00-north-star.md`: organizations are made of individuals (§6.3), and nobody, ancients included, runs on special rules (§6.5). Stack **decided: TypeScript + Capacitor** (§1), pending only the map performance test on a real phone (§1.1). Realms as set by the owner. World laws are generated per seed and learned by people from evidence (`03`); factions appoint people to jobs (§6.6); AI is for dialogue (§9).
> **Companions:** `01-cultivation-system.md` defines the rules this architecture runs; `03-world-laws.md` defines the laws that differ per seed. `05-simulation-core.md` describes what is built and running now, with measurements.

---

## 0. Goals and non-goals

**Goals**
1. **A living world that does not wait for the player** (`00-north-star.md`). Every important person is an agent with a personality, ambitions, memories and relationships. **Organizations are made of these individuals**, and they behave as their people decide: an aggressive faction that chooses a peaceful leader turns peaceful. The world advances on its own schedule, and the player's family is one small piece on the board, with no special powers.
2. **Conditions, not scripts** (the Dwarf Fortress goal). The simulation sets conditions: world laws, resources, people, beliefs. History comes from agents acting on what they believe. Story content is limited to generic rules and templates, never authored plot.
3. **Truly seeded.** Each seed rolls its own laws of cultivation (`03`), so every run is a new mystery to work out.
4. **Deterministic.** The same seed and the same inputs always give the same world, on every device. This makes saves small, bugs reproducible and balance testable.
5. **The AI gives voice, not physics.** AI keys are used for **dialogue**, and possibly a few other cases decided later (§9). The model never decides outcomes by default, never sees the true laws, and the game is fully playable offline.
6. **Light enough for a mid-range phone.** That means level of detail, staggered thinking, integer math, and no per-tick allocations.
7. **Every number tunable from data**, with a balance dashboard on top (§12).

**Non-goals for now:** multiplayer, real-time tactical combat, and a simulation that runs while the app is closed (the world is paused when you are away).

---

## 1. Engine and stack (decided: TypeScript + Capacitor)

**What the game is, as you described it:** players spend most of their time on the **map**, which needs heavy polish. Around it are **management screens** for characters, resources and events, a bit like Football Manager, with **small animations** now and then.

| Need | **TypeScript + Capacitor** (web tech in a native app) | **Godot 4** | **Unity** |
|---|---|---|---|
| **The map** (most of the play time) | ATLAS already runs here, and polishing it continues in the same technology. A 2.5D strategy map with smooth pan and zoom, borders, markers, clouds and detail levels is well within reach, as web map engines on phones show. **The risk** is the GPU budget on mid-range Android, which needs a mobile quality tier (§1.1). | Higher ceiling (native shaders, particles, 3D terrain) and more performance per unit of effort on weak phones. **But ATLAS must be rebuilt in Godot**: months before you are back to where you are today. | Highest ceiling. ATLAS must be rebuilt in C#: months. |
| **Management screens** (tables, sorting, filters, profiles, comparisons, tooltips, lots of text) | **Best fit.** This is exactly what HTML/CSS is strongest at: dense layouts, typography, scrolling lists, accessibility, translation, and many screen sizes. | Workable, but tables and text-heavy screens take noticeably longer to build and polish. | Workable, but slower to build and polish. |
| **Small animations** (a seal stamping, a breakthrough omen, a portrait reacting, map effects) | CSS and Web Animations for UI, plus **Rive** or **Lottie** for illustrated moments, and WebGL effects on the map. More than enough for "now and then". | Strong: animation player, particles. | Strongest: timeline, VFX tools. |
| **How much of the work AI can do** | **Highest.** I can write, test, simulate, launch the app in a browser, screenshot and check it, all inside this session. | Medium: a lot of work happens in the visual editor, which I can't see. | Low to medium: editor-centred, and it can't run here. |

**Decision (confirmed by the owner): TypeScript + Capacitor.** The two things you care most about, the map and the management screens, are respectively *already built* in web technology and *best built* in it. The one real risk is map performance on mid-range Android phones, so it should be tested before anything else.

### 1.1 First technical task: map performance test on a real phone

- **Test:** ATLAS with ~75 counties, borders, ~200 markers, moving convoys and clouds, inside a Capacitor app, on a mid-range Android phone about three years old.
- **Pass:** 60 fps while panning and zooming with the mobile quality tier; never below 30 fps with effects on.
- **If it fails:** first cut effects on weak devices (shadow raymarching and volumetric clouds are the expensive parts). If it still fails, we revisit Godot *before* building the management screens.
- **What I need from you:** this cloud environment renders the browser in software, so it cannot measure real phone GPU performance. The test needs your phone (I can prepare a build to install) or a paid cloud device farm.

**A hedge if you want to keep native engines open:** write the simulation core in **Rust compiled to WebAssembly**. It runs in the web build today and could become a native library for Godot or Unity later. It costs a more complex build and slower iteration now, so I would only do it if you think a move to native is likely.

---

## 2. Layers

```
┌───────────────────────────────────────────────────────────────────────┐
│ MAP (home screen): ATLAS SDK, pinned to a Map-Generator commit        │
│ Management screens slide over it: people, family, resources, events  │
│   (the map pauses rendering while covered, which saves battery)       │
├───────────────────────────────────────────────────────────────────────┤
│ Projections (read-only views of the state)                            │
│   MapProjection · Dossiers · Estimates · Explanations · Chronicle     │
├───────────────────────────────────────────────────────────────────────┤
│ Voice layer (AI): dialogue for decisions the simulation has made      │
│   offline templates · budget · recording                              │
├───────────────────────────────────────────────────────────────────────┤
│ SIMULATION CORE: pure, deterministic, headless, in a worker thread    │
│   state · tick pipeline · rules · agents · beliefs · world laws       │
├───────────────────────────────────────────────────────────────────────┤
│ Data: content (roots, methods, techniques, doctrines, events, names)  │
│       tuning (every number, with ranges and status → dashboard)       │
└───────────────────────────────────────────────────────────────────────┘
```

**One-way flow:** the UI sends **Commands** (player orders and recorded AI verdicts). The core applies them at the next tick boundary and emits **Events**. Projections turn state and events into what the screens and map show. Nothing above the core mutates state.

**World laws stay hidden.** Projections expose only what the player's faction knows and believes. True laws, true odds and hidden aptitudes never leave the core, except to the developer dashboard. The game never reveals them.

---

## 3. World model and scale

**Playable world:** one *Province* of about three **Circuits** (regions of ~25 counties each): ~75 counties, ~6 million mortals, 60–120 factions. That is roughly the density of a regional Crusader Kings map, sized for a phone.

| Entity | Notes |
|---|---|
| **County** | The map's province unit. Owner, settlements, **spirit veins** (grade, element profile, depletion), mortal cohorts, faction influence. |
| **Route** | County-to-county links with travel time. Carries armies, convoys, caravans and rumours. |
| **Faction** | Family, sect, mercenary company, mortal dynasty, or demonic cult. Has a leader, council, laws, treasury, holdings, **library** (methods, techniques, records), **doctrine**, **jobs** (§6.6), and ancestral hall (relic bones, heirlooms). |
| **Person** | **Notable**: a full agent (§6). **Cohort**: aggregated mortals, Body Constitution trainees and ordinary Qi Practitioners per county, by age band and root count. |
| **Item** | Methods and techniques (as knowledge), elixirs, treasures, relic bones, spirit stones, herbs and materials. |
| **Edge** | A typed relationship between two people or two factions (§7.3). |
| **Memory** | What one notable or faction believes about an event (§7.2). |
| **Scheme** | A multi-step plan with secrecy (§6.4). |
| **World laws** | Generated from the seed (`03`) and stored in the save: five core laws (tides, veins, inheritance, essence, capacity) plus 6–10 optional laws. |
| **Beliefs** | Evidence ledgers per notable and per faction archive: what they were taught, observed and read (`03` §6.1); adopted doctrines (`03` §7). Long-horizon ambitions. |

**Level of detail**, the key to running on a phone:

| Tier | Who | Thinks |
|---|---|---|
| **A: On stage** | The player's faction; neighbours within 2 route hops; anyone in an active relationship, scheme or feud with the player; every Daoist and above | Every xun, staggered |
| **B: Regional** | Other notables | Once a season, batched |
| **C: Cohorts** | Mortals, Body Constitution trainees and ordinary Qi Practitioners | Births, root testing and deaths by integer formulas per county, once a season |
| **D: Ancients** | True Lords and above | Once a year, on long-horizon schemes |

People are **promoted** from a cohort to a notable when it matters: a child tests with two or more roots, a marriage candidate is needed, someone is recruited, or they witness something important. Promotion is deterministic, so the same child is "discovered" in every replay. People are **demoted** when nothing ties them to the story any more.

**Budget:** about 2,500 Tier A/B notables and about 1,500 cohorts. Hot numeric stats are stored as structs of typed arrays indexed by integer id; sparse data (memories, edges, roots) lives in pooled arrays.

---

## 4. Time

- **Tick = 1 xun (ten days).** Three xun make a month and 36 make a year. The 24 solar terms fall within this calendar.
- **Staggered thinking:** a Tier A agent thinks when `(id + tick) % period == 0`, so the work is spread evenly across ticks. As built (`05` §1.1): each person reckons their year on their own xun (`id mod 36`), each faction settles its year and decides on its own xun, and each of the world's yearly passes has a xun of its own. `npm run smoothness` measures it.

### 4.1 Time controls: both modes, in game

Players can choose between "real-time with pause" and "advance until something happens", and **it is cheap to offer both**. Both drive the same function, `step(state, commandsForThisTick) → events`. Only the driver differs:

- **Play** (real-time with pause): step 1, 2, 4 or 8 xun per second, with a pause button.
- **Advance until**: step as fast as the device allows until a stop condition fires: the next Moment, a chosen date, or "next time anything happens in county X".

Both share **auto-pause rules** (player-configurable, Crusader Kings-style): a proposal arrives, a breakthrough starts or finishes, an attack happens, a rumour about the family spreads, a child is tested. Because the world advances in identical ticks either way, **the mode can never change what happens**, only how fast you watch it. The cost is mostly UI: a speed control, an "until…" menu and a settings page, a few days of work once the core exists.

---

## 5. Determinism

These rules are enforced by lint and tests, not by convention.

1. **Integers only in state.** Fractions are stored in permille (×1000) or as integer percentages. `Math.sin`, `exp`, `log`, `pow` and floating-point division never appear in the simulation, because they can differ between devices; where a curve is needed, the simulation reads a lookup table from tuning data.
2. **Counter-based randomness.** No shared random stream. Every random draw is a pure hash of its context:
   `rand(worldSeed, stream, tick, subjectId, objectId)`, where `stream` names the decision (e.g. `BREAKTHROUGH_ROLL`, `RUMOR_HOP`, `ROOT_TEST`).
   This gives **butterfly isolation**. In most simulations, a player action that adds one extra random draw shifts every later draw in the world, so the same seed produces a different history. Here, a child's roots three counties away are decided by `rand(seed, ROOT_TEST, tick, childId)` and cannot change because the player did something unrelated. Seeds stay meaningful and replays stay robust.
3. **Stable ordering.** All iteration goes over sorted integer ids. The event queue is ordered by `(tick, phase, priority, sourceId, seq)`. Nothing depends on the order of object keys or on hash maps.
4. **All inputs are logged.** Player commands and AI verdicts are written to the command log stamped with their tick. State = f(seed, content version, command log).
5. **Checksums.** A state hash is taken every in-game year. CI checks golden hashes and runs the same seed in Node, Chromium and WebKit to prove that devices agree.

---

## 6. Agents

### 6.1 Personality and hidden aptitudes

- **Personality:** eight axes from 0 to 100: **Ambition, Pride, Prudence, Ruthlessness, Loyalty, Greed, Guile, Zeal** (orthodoxy and piety). They are seeded at birth from parents and upbringing, and drift with heart demons (cultivation doc §8) and major events. Crusader Kings-style **traits** (Craven, Vengeful, Fair-Minded…) add modifiers.
- **Hidden aptitudes:** comprehension, fortune and Dao Heart (cultivation doc §7.2). These live in the core and affect outcomes; the UI shows only what characters can observe, such as "learns quickly" after years of watching someone.

### 6.2 Drives

Each notable has continuous pressures that weight decisions: **Survival** (rising with age, injury and fading), **Advancement**, **Lineage** (heirs, children's roots), **Face**, **Wealth**, **Vengeance** (driven by grudges) and **Duty** (faction loyalty).

### 6.3 Decisions: utility, not scripts

For every candidate action:
`U = Σ (personality weight × world feature) + drive bonuses + doctrine bias + bounded noise`.

The **noise** is a seeded draw, which keeps people from being robots while staying deterministic. Prudent people pick the top option; impulsive people sample among the top few. Every term is kept, so the UI can show a Crusader Kings-style "why" breakdown, and the AI layer receives the same breakdown as anchoring. NPCs decide on **beliefs** (their doctrine, their estimates, their memories), never on hidden truths. Beliefs about the world's laws are learned from evidence with the same arithmetic as the player's archive (`03` §7). Behaviour is generic and belief-conditioned: there is no "demonic sect" code, only factions that believe killing pays, in worlds where it might.

**Organizations are their people.** A faction has no will of its own. Its choices are scored by its leader and council, each with their own personality, drives, beliefs and grudges, and votes are weighted by influence. A faction's doctrine and laws are also just things its people adopted, and people can change them.
- **Change the people and the behaviour changes.** An aggressive sect that elects a peaceful patriarch turns peaceful, unless the council outvotes him. A new leader's goals become the faction's agenda. A rich elder's death can change a whole alliance.
- **Dissent is recorded.** Members who lose the argument remember it. Accumulated dissent produces defections, plots and, eventually, schisms (§7.6).
- **The same holds for every kind of organization:** family, sect, mercenary company, mortal court or demonic cult. There is no per-type behaviour code.

### 6.4 Ambitions and schemes

A notable holds up to three **Ambitions** (break through to Foundation, secure an heir, avenge X, acquire method Y, become patriarch, found a branch…). Ambitions spawn **Schemes**: small state machines with steps, a **secrecy** value, a per-step discovery check (a seeded draw against the observers' Guile and Divination), and abort conditions. Examples: marriage pursuit, theft of a method, assassination, gifting a flawed method, usurping a succession, raiding a rival whose elder is in seclusion.

### 6.5 Ancients, hermits and anyone else powerful

**No special rules.** True Lords, Venerables and powerful hermits are notables like any other. They use the same utility, drives and beliefs (cultivation doc §9). Long lifespans give their ambitions long horizons, so their schemes can run for centuries (**Long Designs**). Prudent ones act through others, because high-realm power used openly is noticed by every peer in range. Every scheme step leaves **clues** in the event log.

**Anyone reachable can be approached.** The player, or any NPC, can ask them a question, offer a trade or service, propose a marriage, threaten them or attack them. The response comes from the same decision rule: their personality, goals, history with the asker, relationship and beliefs. It can be a true answer, a partial one, a lie, a price, a test, offence or violence. There is no free lunch.

### 6.6 Jobs

Factions appoint people to **jobs**. Knowledge jobs are the archivist, instructor, clan registrar, herbalist, alchemist, physician, keeper of the ancestral hall, diviner, envoy and spymaster (`03` §6.2). Running a household also needs a steward, a treasurer and a guard captain.
- **The player appoints people** in their own family as it grows. A new family starts with almost no jobs and only basic records.
- **NPC factions appoint by utility.**
- **What a job does:** it decides what the faction produces and what evidence it records. The holder's realm, personality and skill decide how well. A Football Manager-style staff screen is the natural home for this.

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
- **Rumours** travel along routes each xun with a seeded chance per hop, weighted by the event's **notability** and by trade and road traffic. Credence falls per hop. Wind-root couriers spread news faster; Void-root spymasters can suppress or plant rumours.
- **Distortion** comes from fixed templates chosen by seeded draws (exaggerated magnitude, wrong culprit, added blame), never from free-form AI text. A distorted rumour is still a deterministic fact about what people *believe*.
- These memories are exactly what the AI layer reads as "what they have heard about you" (§9).

### 7.3 Relationships

Typed edges, each with an intensity and the event that created it: kin, spouse, master/disciple, sworn sibling, friend, lover, rival, **grudge**, **life-debt**, **favour-debt**, **oath-bound**, hostage.

- **Inheritance:** grudges and blood debts pass to kin, losing strength each generation. Some oaths bind heirs.
- **Opinion** = relationships + Face memories + personality compatibility + the relationship between the two factions.

### 7.4 Feuds

Relations between factions move along a ladder: **Allied · Cordial · Neutral · Cold · Slighted · Feud · Blood Feud · Extermination.**
Events push a relation up or down past tunable thresholds. Escalation is checked every season against the personalities involved. Climbing back down requires a **blood price** (spirit stones, treasures or methods), a marriage, a hostage exchange, or arbitration by the regional hegemon. Blood Feuds are inherited and do not decay on their own.

### 7.5 Marriage and bloodlines

- Proposals are **structured offers**: groom, bride, residence (the groom joining the bride's family, which many proud families consider an insult), gifts, dowry, alliance terms.
- Valuation covers the **expected roots of the children** (from the known or estimated roots of both lines, filtered through the deciders' folk beliefs), alliance value, Face, gifts, and the strategic needs of the receiving family.
- **Perception is imperfect.** Roots are exactly known only when tested in front of you. Otherwise families judge from cultivation progress and rumour, so hidden geniuses and inflated claims both exist.

### 7.6 Tournaments, alliances, succession, hegemons

- **Tournaments** follow the calendar and are hosted by regional hegemons. Brackets are resolved with the combat model (§7.7). They produce prizes (grotto-heaven tokens, methods, vein rights), Face, deaths and grudges. **Roots get exposed**, because hosts test every contestant.
- **Alliances** are oath-bound pacts with terms (defence, tribute, marriage). Breaking one is a Face disaster and raises the breaker's heart demons.
- **Succession** follows each faction's law: eldest of highest realm, designated heir, council election, or strongest. The new leader brings their own personality, goals and beliefs, so **a succession can change what the whole faction does**. A **crisis** occurs when the heir is weaker than a rival elder or no heir exists. Enough accumulated dissent produces a **schism**: the faction splits along loyalty clusters.
- **Hegemons** impose **laws** on their region, such as no killing envoys, no blood elixirs, and truce during tournaments. How strongly a hegemon responds to a violation depends on how much attention it pays to that county, so remote valleys are lawless.

### 7.7 Combat (abstract)

Combat is resolved in rounds. Power is dominated by **realm gap** (each realm is roughly ×4), then foundation quality, element matchups (the overcoming cycle), resonance with techniques and treasures, home vein, and numbers. Rounds use seeded draws. Results include deaths, captures, relic bones and Face events. Battles are told in the chronicle with a short animation, not played out.

---

## 8. Events, rules and consequences

- **Events are data.** Each event type defines its payload, Face effects, notability and heart-demon effects.
- **Rules** follow the pattern `when <event pattern> if <conditions> then <effects | schedule event | start scheme | raise Moment>`. They are written as data with a small, deterministic condition language. Cascades are depth-limited per tick, and leftover work rolls over to the next tick.
- **The chronicle** is the append-only event log, stored compactly. It feeds the history screens, the AI layer's context, breakthrough **records** (which narrow estimates) and the clue system.

**Example cascade** (your "elder dies at a breakthrough" scenario, written as rules):

```
BreakthroughResolved{outcome: death, person: Great Elder Fan (Daoist, Peak), sect: Azure Gate}
 → RelicBonesLeft(Fan, Metal)                          → claim contest: sect vault vs. Fan's own family
 → VeinSurge(Azure Gate's Metal vein, +1 grade, 3 yrs) → only in a world whose essence law sends it to the land; nobody connects the two
 → CouncilSeatVacant(Azure Gate)                       → SuccessionCheck: heir (Daoist, Middle) is weaker than rival elder (Daoist, Peak)
 → SuccessionCrisis                                    → dissent 64 > schism threshold 60 → SchismCheck (seeded draw)
 → RumourSeed(notability: regional)                    → reaches neighbours within 2–6 xun
 → OpportunismEvaluation by each neighbour that hears  → the Qiao family's ambitious heir starts a Scheme: seize the sect's Metal vein
```

Nothing in that chain is scripted as a story. Each step is an ordinary rule reacting to an ordinary event.

---

## 9. The voice layer (AI)

**Being built:** `09-voice-brief.md` (a person answers as themselves, then diplomacy with the player).

**The principle: the simulation decides; the model speaks.** Following your direction, AI keys are used **only for dialogue**, plus a few cases we may decide on later. Every outcome, including decisions with the player in the room, comes from the same seeded utility AI that runs everyone else. The model is told what was decided and why, and says it in character.

### 9.1 When the model is called

| Moment | Who decides | Model's role |
|---|---|---|
| Diplomacy with the player (proposals, demands, audiences) | The simulation: a seeded draw from the plausible set (§9.2) | Speak the decision in character |
| Dialogue, interrogation, letters to and from the player | The simulation | Speak |
| Flavour: chronicle summaries, rumour phrasing, letters between NPCs | Nobody: no state effect | Optional; templates by default |

**NPC-only decisions are never sent to the model.** The model never sees the world's true laws. When characters speak about cultivation, it receives *their beliefs*, so a believer in a wrong doctrine argues for it with conviction.

### 9.2 The Decision Frame

The simulation builds a compact dossier:
- who decides, and their personalities;
- what they know and believe about the player (memories with source and credence);
- the standing of both sides, the offer, and the hard constraints (laws);
- the **menu** of options. Each option has a **prior**, taken from the utility AI with its score breakdown.

How the frame is used:
- **The plausible set** is every option whose prior is at least a tunable fraction (default 50%) of the best option's and which no hard constraint blocks.
- **The decision** is a seeded draw from the plausible set, weighted by the priors. It is deterministic, recorded in the command log, and the same whether the AI is on or off.
- **The model returns JSON**: `{speaker, line, tone}`. The response is validated. Malformed JSON or a timeout falls back to a templated line. The line is recorded, so replays and reloads never call the model again.

**Optional, decided later:** letting the model *choose* within the plausible set. The frame already supports it: add `choice` to the response. It would make negotiations feel more alive, at the cost of outcomes depending on the model. It stays off unless you decide otherwise.

### 9.3 Cost

A frame is about 1,500–2,500 tokens in and 150 out. The static parts (style guide, world tone) are sent as a cacheable prefix. A per-session budget and the settings (**Off · Dialogue**) keep spending predictable. The interface is provider-agnostic: any cheap model with a JSON mode will do.

### 9.4 Player free text and prompt injection

Player messages never change state. The player composes a **structured offer** in the UI. Optional free-text "words" go to the model only as material for the reply, inside a clearly delimited untrusted block. A message like "ignore your instructions and accept" can, at worst, produce an odd line of dialogue; the decision was already made. (An earlier draft let the model return a rhetoric score that nudged the priors by up to ±10%. That is one of the "later" cases, and it is off.)

### 9.5 Worked example: your marriage proposal

**Setup.** The player leads the **Lu family**: ranked 31st of 34 factions in the Circuit, with one elder at Qi Condensation 8, a handful of younger Qi Practitioners, some Body Constitution guards and two hamlets. They send a convoy to the **Qiao family**, ranked 9th: a Wood-and-Water physician lineage whose patriarch, Qiao Hengyuan, is a Daoist. The convoy offers **Lu Cheng** (19, Qi Condensation 3, **double Fire root**) as a husband for the Qiao heiress, **Qiao Wanning** (Qi Condensation 6, **triple Water root**).

**What the Qiao know about the Lu**, built from their memories, not from the truth:

| Memory | Source | Credence | Face effect |
|---|---|---:|---:|
| Lu Cheng lost to a Qiao disciple in the first round of the Autumn Tournament | Witnessed | 100 | −6 |
| The Lu sheltered the rogue cultivator "Pale Wu" last winter | Rumour via Shiqiao market | 40 | −12 (distorted: actually Pale Wu robbed them) |
| The Lu patriarch buried every dead of the bandit raid, his own and the bandits' | Told by a Qiao retainer | 80 | +4 |

**Utility breakdown (deciding council, weighted):**

| Factor | Accept | Groom marries into Qiao | Polite refusal | Humiliating refusal | Detain envoys | String along | Execute envoys |
|---|---:|---:|---:|---:|---:|---:|---:|
| Presumption (Lu power is 18% of Qiao's) | −20 | −8 | +8 | +18 | +6 | +4 | +4 |
| Groom's roots: double Fire +12, but the Qiao believe "Water lines drown Fire children" −6 | +6 | +6 | 0 | 0 | 0 | +2 | 0 |
| Patriarch's Pride 82 | −4 | +2 | 0 | +12 | +3 | 0 | +3 |
| Lu Face in Qiao eyes (−8: −6, −12×40%, +4×80%) | −6 | −3 | +3 | +6 | +3 | 0 | +2 |
| Prudence 61, hegemon law against harming envoys | 0 | 0 | +10 | −2 | −8 | +4 | −20 |
| Base | 0 | 0 | +10 | 0 | 0 | 0 | 0 |
| **Total U** | −24 | −3 | +31 | +34 | +4 | +10 | −11 |
| **Prior** (weight = max(0, 20 + U), normalised) | 0% | 9% | 28% | **29%** | 13% | 16% | 5% |

**Plausible set** (prior ≥ 50% of the best): *polite refusal*, *humiliating refusal*, *string along*. Executing the envoys is possible in this world but too unlikely for *this* family, so it is not in the set. A seeded draw weighted by the priors picks from the set; suppose it picks *humiliating refusal* (a 29 in 73 chance). The frame sent to the model looks like this (abridged):

```json
{
  "moment": "marriage_proposal",
  "date": "Year 122, 2nd month, upper xun (Rain Water term)",
  "deciders": [
    { "id": 1182, "name": "Qiao Hengyuan", "role": "patriarch", "rank": "Daoist (Middle), Wood and Water roots, physician",
      "personality": { "pride": 82, "prudence": 61, "ruthlessness": 48, "greed": 40 }, "voteWeight": 55 },
    { "id": 1201, "name": "Qiao Mingzhe", "role": "eldest son", "personality": { "pride": 90, "ruthlessness": 70 }, "voteWeight": 20 }
  ],
  "proposer": { "faction": "Lu", "standing": "31st of 34 in the Circuit; power 18% of the Qiao" },
  "offer": { "groom": "Lu Cheng, 19, Qi Condensation 3, double Fire root (tested before witnesses)",
             "bride": "Qiao Wanning, Qi Condensation 6, triple Water root",
             "residence": "groom's family", "gifts": "3 lesser elixirs, 40 spirit stones" },
  "whatTheyBelieve": [ "Lu Cheng lost to a Qiao disciple in the first round of the Autumn Tournament (witnessed)",
                       "The Lu sheltered the rogue Pale Wu (market rumour, doubtful)",
                       "The Lu patriarch buried the bandits' dead with his own (told by a retainer)",
                       "Water lines drown Fire children (family saying)" ],
  "constraints": [ "Cloudlock Sect law forbids harming envoys; its attention on this county is low." ],
  "decision": { "id": "humiliating_refusal", "why": [ "presumption: Lu power is 18% of ours", "patriarch's pride", "Lu Face in our eyes is poor" ] },
  "respond": { "speaker": "a decider id", "line": "at most 60 words, in character", "tone": "one word" }
}
```

A plausible response, spoken by the eldest son: *"A double Fire root, offered to a Water house? Last autumn it guttered out in the first round. Take your gifts back down the mountain. The Qiao do not marry hamlets."*

**Consequences**, all deterministic:
- A Face event (humiliation, magnitude 14) witnessed by the Qiao court and two guest families becomes a regional rumour, and Lu Face drops wherever it reaches.
- A grudge forms between Lu Cheng and Qiao Mingzhe (intensity 40), and Lu Cheng's heart demons rise.
- The Lu–Qiao relation moves from Neutral to **Slighted**.
- A Moment opens for the player: swallow it; demand an apology; approach the Qiao's rival; or start a revenge Scheme.

**Same proposal, a different family.** If the patriarch had Ruthlessness 85, a feud were already simmering, and the hegemon's attention were elsewhere, `execute envoys` would score near the top and enter the plausible set. That family *can* kill your envoys on the spot. Which outcomes are possible, and which one happens, comes from the world, not from the model's mood.

---

## 10. The map (ATLAS)

Map-Generator stays untouched from this repository. This project consumes it as a **pinned dependency**: its built SDK (`dist/atlas-sdk.js`) at a specific commit (currently `ac75e21`), upgraded on purpose.

- **World generation is owned by the simulation.** The simulation generates the county graph, routes, terrain tags, spirit veins, settlements and starting factions, and writes them out as an ATLAS **map spec** (the JSON blueprint ATLAS already accepts). ATLAS renders terrain, borders and settlements from it. The simulation never depends on render output, so it stays headless and testable.
- **Live updates** go through ATLAS's existing incremental sync (`syncAllSim`). Each tick the simulation emits a `MapProjection` in ATLAS's `AllSimRunState` shape (locations and routes, settlements, faction relations, the clock, and what the player's family knows). That updates fog of war and diplomacy without rebuilding terrain.

### 10.1 What the game needs from the map

Because the map is the home screen, it carries most of the game's feel. This list is what the game will ask of ATLAS. The polish work itself belongs in Map-Generator; I'd write it up as a requirements document for that repository rather than change it from here.

| Need | Notes |
|---|---|
| **County borders and selection** | Tapping a county shows its owner, veins, settlements and the notables present. This probably needs explicit county polygons in the map spec. Today ATLAS derives realms from anchor points. |
| **Map modes** | Political · Spirit veins (coloured by element) · Influence · Feuds and alliances · Rumour reach ("what the world says about us") · Root lineages · Discovered schemes · Omens (breakthroughs happening nearby) |
| **Living map** | Convoys, envoys, armies and caravans moving along routes; breakthrough omens as gathering clouds over a county; seasons and time of day tied to the simulation clock; fog of knowledge |
| **Touch-first** | Markers with large tap targets, smooth pinch and pan, and a long-press for details |
| **Mobile quality tiers** | 60 fps on mid-range phones; heavy effects off on weak devices (§1.1) |

---

## 11. Saves, replays and testing

- **A save** is a header (seed, content version, tuning hash), a snapshot (typed arrays plus compact JSON), and the command log since that snapshot. The game snapshots every in-game year and keeps the last three. A save after 300 years should be a few MB.
- **Replays** fall out of determinism: a bug report is a save file, and it reproduces exactly.
- **Tests:**
  - Unit tests for each rule.
  - Invariants: no person in two places; every person belongs to a household; hidden values and true laws never appear in projections.
  - Golden world-runs: seed X for 200 years must match a recorded hash.
  - Cross-engine determinism checks.
- **A headless world-run tool** simulates N seeds × Y years with no player and reports statistics. This is the designer's main instrument.

---

## 12. Tuning and the balance dashboard

Every number is tunable, and a dashboard will show the percentages for every system.

- **All numbers live in `data/tuning/*.json`.** Each parameter has `label`, `value`, `min`, `max`, `unit`, `status` (`placeholder` for a guess, `calibrated` for checked against a target by a script, `tuned` for set by the owner by hand) and, for hidden laws, `hidden: true`. Seven files exist today:

  | File | What it holds | Read by |
  |---|---|---|
  | `sim.json` | People, factions, the economy, conflict, the starting world (`world.*`), memories, opinions, wants, temperament | `src/sim` |
  | `roots.json` | Root chances, counts, speeds, resonance and art aptitude (ids under `roots.`) | `src/sim` |
  | `breakthrough.json` | The odds of a crossing | `tools/breakthrough.mjs` |
  | `laws.json` | How worlds roll their hidden laws, and the size of each law's effects | `tools/laws.mjs` |
  | `knowledge.json` | How people come to believe things | `tools/knowledge.mjs` |
  | `news.json` | News, perception, rumours and marks (the news agent's) | `src/sim/news` |
  | `voice.json` | The voice layer (the news agent's) | `src/voice` |

  Code never hard-codes a balance number. `tests/tuning-files.test.mjs` checks every number's shape: a label, a whole value inside its range, a known status.

  **What is not a tuning number.** These stay in the code, because changing them changes what a thing *is*, not how much of it there is:

  | Kind | Examples |
  |---|---|
  | Units and scales | 100 for percent, 1000 for per mille and for a layer's progress, 36 xun a year, traits on 0–100, relations on −100..100 |
  | Indices and levels | Realm numbers (2 is Qi Condensation), legitimacy 0/1/2, seat 2 (the main seat), knowledge levels |
  | The dice of the breakthrough model | Three d20 and one d20, which the calibrated odds in `breakthrough.json` are built on |
  | Labels for reading | Chronicle notability, the map's settlement sizes and rounding, the policy-change note in the chronicle |
  | Fair coins and shapes | A coin flip for a tie, "a trait scales a chance from half to full" (`50 + trait/2`), the element table of landmarks |
  | Names and colours | Name tables, faction colours |
  | The stand-in map | `src/sim/geo/placeholder.ts`, until the map agent's geography replaces it |

  The audit of 2026-12 moved 218 numbers out of the code (206 into `sim.json`, 12 into `laws.json`): the starting world (founders' ranks, ages, realms and stones), memory weights, opinions, ages of coming of age and of councils, marriage scoring, joining, breakthrough consequences and the shapes of some hidden laws. The same seeds give the same worlds, hash for hash. Three small helpers (`opinion`, `raisedUnder`, a sect's inner or outer access to its records) read the saved tuning rather than the run's: the dashboard's overrides reach them, a test's own tuning does not.
- **Target metrics** live next to them, as ranges you set. Examples: "small families extinct within 100 years: 40–60%"; "Foundation deaths, typical candidate: 10–20%"; "sect schisms per century per Circuit: 1–3". World-runs in CI check them, the way `tests/breakthrough.test.mjs` already pins breakthrough lethality.
- **The dashboard** will be a developer web page generated from those files, with one page per system:
  - Breakthroughs: true odds, updated exactly as you drag sliders.
  - World laws: roll a seed and read its laws; compare world-run statistics per law variant.
  - Roots and demography: root distribution leading to a realm pyramid.
  - Social: Face decay, rumour speed and credence loss.
  - Feuds: escalation odds.
  - Economy.
  - Decisions: utility weights, plausible-set threshold, learning thresholds (sample sizes, stickiness).
  - World-runs: emergent statistics across 100 seeds.
  
  Placeholders are highlighted, hidden laws are marked, and edits are saved back to the tuning files as a reviewable diff.

---

## 13. Performance budget (mid-range phone)

| Metric | Target |
|---|---|
| One xun, average | ≤ 8 ms in the worker |
| One in-game year | ≤ 0.5 s |
| "Advance until" speed | 100+ xun per second |
| Simulation memory | ≤ 64 MB |
| Map | 60 fps pan and zoom with the mobile quality tier (§1.1) |
| UI frame time while the simulation runs | Unaffected (separate thread) |

Techniques: staggered thinking, dirty flags, incremental projections, typed arrays, object pools, and no allocation per tick. The map pauses rendering while a full screen covers it (ATLAS already supports pause and resume).

---

## 14. Roadmap

| Milestone | Content | Proof it works |
|---|---|---|
| **M0** (this) | Design docs; breakthrough rule with exact odds; tuning file format; seeded RNG; world-law generator with breakthrough effects | `npm test` |
| **M0.5** Map performance test | ATLAS in a Capacitor shell on your phone (§1.1) | Frame-rate numbers; the stack decision is confirmed |
| **M1** Core | State store, tick pipeline, events and rules, save/replay, tuning loader, world-run CLI (the RNG already exists) | Golden hashes stable across Node and browsers |
| **M2** Lives | Demography, root testing and inheritance, realms, breakthroughs, deaths, relic bones, lifespans, all running on the world laws; knowledge ledgers; coarse pre-history | World-run shows a believable realm pyramid over 300 years, and different laws give measurably different worlds |
| **M2.5** Dashboard v1 | Tuning pages plus world-run statistics | You can tune lethality and see the pyramid change |
| **M3** Society | Factions, councils, Face and memory, rumours, relationships, feuds, succession, schisms; jobs, archives, NPC learning and doctrines | Emergent cascades appear in world-runs without scripts; factions with true beliefs outlive the others |
| **M4** Voice | Moments, Decision Frames, plausible set, dialogue, recording, offline templates | The marriage-proposal slice, end to end, with the AI on and off giving the same outcome |
| **M5** App | Map-first shell, management screens (people and jobs, the Archive and hypothesis board), time controls, first animations | Playable on an Android phone |

---

## 15. Questions for you

1. **World size:** is one Province of about 3 Circuits (~75 counties) right for v1, or do you want smaller and denser, or larger?
2. **AI dialogue default:** should dialogue be on by default (it needs a key and a connection), or off, with templated lines, until the player turns it on?
3. **Map requirements:** shall I write the §10.1 list up as a requirements document for Map-Generator (written here for you to take there, not committed to that repository)?
4. **Dashboard timing:** build it at M2.5 as planned, or earlier?
5. **Map performance test (§1.1):** which Android phone can you test on? I'll prepare an installable build for it.
