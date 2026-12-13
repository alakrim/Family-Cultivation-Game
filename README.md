# Family Cultivation Game

A merciless, deterministic **cultivation sandbox for mobile**. You lead a small family, a small sect or a small mercenary company in a living world that does not revolve around you. Spiritual roots decide what a cultivator can become; breakthroughs decide whether they survive. The true laws of cultivation are hidden, even from the ancients who know them best and scheme for centuries. Most of the game is played on the map, with management screens for people, resources and events.

The project is at the **design stage (M0)**. Nothing here is final; every document ends with questions for the project owner.

## Documents

| Document | What it covers |
|---|---|
| [`docs/01-cultivation-system.md`](docs/01-cultivation-system.md) | What cultivators know versus what is true; the realms; the ten spiritual roots (depth, mixing, harmony, careers, bloodlines); methods, elixirs and spirit veins; why breakthroughs kill, with exact odds and what the player sees instead; doctrines; the hidden laws; heart demons and qi deviation; the ancients; grotto-heavens |
| [`docs/02-simulation-architecture.md`](docs/02-simulation-architecture.md) | Stack choice for a map-first game with management screens (decision pending), layers, world model and level of detail, time controls, determinism, agents, social systems (observer-relative Face, rumours, feuds, marriage), events and cascades, the AI voice layer with a worked marriage-proposal example, what the game needs from the map, saves and testing, the tuning dashboard, the performance budget, the roadmap |

## Tuning

Every balance number lives in `data/tuning/*.json` with a label, an allowed range and a `placeholder`/`calibrated` status, so a balance dashboard can be generated from those files (roadmap M2.5).

```bash
npm run calibrate   # true breakthrough odds for the reference candidates
npm test            # pins the intended lethality so tuning cannot drift silently
```

Requires Node.js 20 or newer. There are no dependencies.

## Map

The world map is rendered by **ATLAS** from the separate `Map-Generator` repository, consumed as a pinned SDK and never modified from here. See §10 of the architecture document.
