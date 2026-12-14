# Family Cultivation Game

> [!IMPORTANT]
> **North star: a truly simulated world.** Organizations exist, but they are made of individuals with their own ideas, as in Dwarf Fortress. An aggressive faction can become peaceful if a peaceful leader is chosen. Things change, and they are nuanced. We build **conditions, not scripts**: no rule says what a kind of person or faction does; people act on their personality, goals, history and beliefs. The player has no special powers, and there is no free lunch.
>
> **Read [`docs/00-north-star.md`](docs/00-north-star.md) first.** Every design and code change is checked against it.

A merciless, deterministic **cultivation sandbox for mobile**. You lead a small family, a small sect or a small mercenary company in a living world that does not revolve around you. Spiritual roots decide what a cultivator can become; breakthroughs decide whether they survive. The true laws of cultivation are hidden, and **every world seed rolls its own**: each run is a new mystery the player works out from evidence, alongside NPC factions learning the same way. The goal is Dwarf Fortress-style emergence: the simulation sets conditions and history follows, with very little scripted. Most of the game is played on the map, with management screens for people, resources and events.

The project is between design and its first playable core. **The simulation core runs**: people are born, marry, cultivate, break through and die; factions decide by council and change course when their leaders change; three centuries of a province run in a few seconds (`docs/05`). Nothing here is final; every document ends with questions for the project owner.

## Documents

| Document | What it covers |
|---|---|
| [`docs/00-north-star.md`](docs/00-north-star.md) | **The goal and the method.** What "truly simulated" means, the checklist every change must pass, and what emergence can and cannot give us |
| [`docs/01-cultivation-system.md`](docs/01-cultivation-system.md) | What cultivators know versus what is true; the realms; the ten spiritual roots (depth, mixing, harmony, careers, bloodlines); methods, elixirs and spirit veins; why breakthroughs kill, with exact odds and what the player sees instead; doctrines; the hidden laws; heart demons and qi deviation; the ancients; grotto-heavens |
| [`docs/02-simulation-architecture.md`](docs/02-simulation-architecture.md) | Stack (TypeScript + Capacitor) for a map-first game with management screens, layers, world model and level of detail, time controls, determinism, agents, social systems (observer-relative Face, rumours, feuds, marriage), events and cascades, the AI voice layer (dialogue only) with a worked marriage-proposal example, what the game needs from the map, saves and testing, the tuning dashboard, the performance budget, the roadmap |
| [`docs/03-world-laws.md`](docs/03-world-laws.md) | Seeded world laws: what is fixed and what varies, the library of 22 laws (5 core), generation and constraints, sample worlds, how people learn the laws from their situation (teaching, senses, records), why powerful lineages are sure more often, who climbs past Foundation and on what beliefs, records that grow with appointed jobs, asking (or attacking) anyone, how NPCs learn, pre-history, emergence |
| [`docs/04-map-requirements.md`](docs/04-map-requirements.md) | What the game needs from the map: the geography contract (counties, edges, regions, landmarks), the per-tick projection, events, look and feel, milestones with acceptance tests, and what the map must never do |
| [`docs/05-simulation-core.md`](docs/05-simulation-core.md) | **The running simulation.** The year, people, cultivation, economy and reach, councils that decide from their members' temperaments, succession, challenges, schisms, conflict and peace terms, what the map sees, whether worlds stay alive (measured), and whether behaviour comes from the people (measured) |
| [`docs/06-cultivators-as-people.md`](docs/06-cultivators-as-people.md) | **People with minds of their own.** What a cultivator is today and whether temperament shapes a life (measured), how experience moves temperament, what people want and fear, why they withdraw into seclusion and set out on journeys (built, measured), then plans, marks, being seen by others, and gifts and invitations between people (proposal) |
| [`docs/07-dashboard-brief.md`](docs/07-dashboard-brief.md) | **Brief for the tuning dashboard**, for the agent who builds it: the tuning files, running with unsaved numbers, the experiments list, the pages, saving as a clean diff, rules, done-when tests |
| [`docs/08-news-brief.md`](docs/08-news-brief.md) | **Brief for the news agent**, a second simulation agent: who sees what happens, what they make of it, how word travels, impressions of strength and hiding it, marks; where its work meets the simulation's |
| [`docs/09-voice-brief.md`](docs/09-voice-brief.md) | **Brief for the voice layer** (the news agent's next task): people answer as themselves. The simulation decides what a person knows and will tell; the model, when the owner switches it on, only words it |
| [`docs/10-ai.md`](docs/10-ai.md) | **The language model:** OpenRouter and NanoGPT, `z-ai/glm-5.3-flash`. How to set a key, check it works, and what it costs |
| [`docs/11-engine-brief.md`](docs/11-engine-brief.md) | **Brief for engine work** (the news agent's next tasks): check the world part by part, run it in a browser, save and load it, and find where the time goes. None of it changes the world |
| [`docs/12-merchants.md`](docs/12-merchants.md) | **Merchants and other institutions (proposal).** Trade as a way of making a living, from a peddler to a house with branches across many counties; goods and prices first. Questions for the owner |
| [`docs/13-fixes-brief.md`](docs/13-fixes-brief.md) | **Brief: three fixes (second simulation agent).** No one knows what they could not know; things are seen when they happen; actions take time, need means and cost something real. Where each shortcut is, and how the fixes meet the additions |
| [`docs/91-research-institutions.md`](docs/91-research-institutions.md) | **Research: institutions in cultivation stories.** Sects, families, rogues, markets, auction houses, crafts' alliances, escorts, information houses, assassins: how each lives. Reference, not design |
| [`docs/14-relationships.md`](docs/14-relationships.md) | **Relationships.** What people feel for each other (affection, trust, respect, fear, resentment, gratitude), from what happened, from living alongside each other and from standing; friends, rivals, masters, debts and promises; acts between people for dialogue |
| [`docs/16-screens-brief.md`](docs/16-screens-brief.md) | **Brief: screens and the app (screens agent).** What a screen can read (what a house knows, the map's view, what it heard), what isn't built yet (player acts, merchants), and the rules that keep the world honest. Sets no style: the owner works on that with the agent |
| [`docs/99-owner-questions.md`](docs/99-owner-questions.md) | **Questions waiting for the owner.** Every open question, where it comes from, and a suggestion |

## Working with several agents

A map agent and a simulation agent work here at the same time, each in its own lane. See [`AGENTS.md`](AGENTS.md).

## Tuning

Every balance number lives in `data/tuning/*.json` with a label, an allowed range and a `placeholder`/`calibrated`/`tuned` status, so a balance dashboard can be generated from those files (roadmap M2.5).

```bash
npm run calibrate                 # true breakthrough odds for the reference candidates
npm run laws                      # the laws of three sample worlds, and one attempt in each
npm run laws -- "Crimson Winter"  # the laws of any seed
npm run knowledge                 # what people in different situations believe in a sample world
npm run ascent                    # who climbs past Foundation, and on what beliefs
npm run world -- "Crimson Winter" 300         # run a world: census, factions, great events
npm run world -- "Crimson Winter" 300 --why   # ...and how each council voted
npm run equilibrium               # do worlds stay alive? (stagnation, collapse, hegemony)
npm run leaders                   # same factions, different leaders: does behaviour follow?
npm run succession                # who comes to lead: blood, heirs, elections
npm run mercy                     # what keeping mortal kin costs a family, and what turning them out costs
npm run standing                  # what victories and defeats do to a leader's own people
npm run heights                   # whether great cultivators deter attack, and what their duels cost
npm run land                      # what holding land costs a faction: time, quarrels, spread, upkeep
npm run treasures                 # rare treasures and seats: who seeks, who fights, who waits
npm run provision                 # what a household's plenty or hunger does to its people
npm run lives                     # whether temperament shapes a cultivator's life
npm run temper                    # how far life moves temperament, and what it changes in the world
npm run wants                     # what people want and fear, by realm, age and temperament
npm run seclusion                 # who withdraws, why, and what it costs their people
npm run journeys                  # who sets out, what they find, who they meet on the way
npm run rivals                    # what councils believe of rival experts, and the blows they strike
npm run smoothness                # how evenly a year's work is spread over its ticks
npm run engine:golden -- --check  # which year and part of the world first differs after a change
npm run engine:browser            # the same world in headless Chromium, hash for hash
npm run ai:check                  # does the language model answer? (a key in .env; docs/10)
npm test                          # pins lethality, determinism, world laws and the simulation core
```

Requires Node.js 22.18 or newer (it runs the TypeScript in `src/` directly). There are no dependencies.

## Map

The world map is rendered by **ATLAS** from the separate `Map-Generator` repository, consumed as a pinned SDK and never modified from here. See §10 of the architecture document.
