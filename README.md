# Family Cultivation Game (working title: *The Vacant Court*)

A merciless, deterministic **cultivation sandbox for mobile**. You lead a small family, a small sect or a small mercenary company in a living world that does not revolve around you. Ancient, half-dissolved Sovereigns scheme for centuries, every realm breakthrough is an examination by a dead heavenly bureaucracy, and the posts at the top are finite.

The project is at the **design stage (M0)**. Nothing here is final; every document ends with questions for the project owner.

## Documents

| Document | What it covers |
|---|---|
| [`docs/01-cultivation-system.md`](docs/01-cultivation-system.md) | Cosmology (the Vacant Court), energy (qi, mandate, Precincts, Remnants), the realms, the Six Ministries and Eighteen Offices, why breakthroughs kill (the Heavenly Examination, with exact lethality tables), Conduct, Dissonance and Hollow Officials, the ancients, talent and bloodlines, pocket realms, seeded mysteries |
| [`docs/02-simulation-architecture.md`](docs/02-simulation-architecture.md) | Stack comparison (decision pending), layers, world model and level of detail, time controls, determinism, agents, social systems (observer-relative Face, rumours, feuds, marriage), events and cascades, the AI voice layer with a worked marriage-proposal example, map integration with ATLAS, saves and testing, the tuning dashboard, the performance budget, the roadmap |

## Tuning

Every balance number lives in `data/tuning/*.json` with a label, an allowed range and a `placeholder`/`calibrated` status, so a balance dashboard can be generated from those files (roadmap M2.5).

```bash
npm run calibrate   # exact breakthrough odds for the reference candidates
npm test            # pins the intended lethality so tuning cannot drift silently
```

Requires Node.js 20 or newer. There are no dependencies.

## Map

The world map is rendered by **ATLAS** from the separate `Map-Generator` repository, consumed as a pinned SDK and never modified from here. See §10 of the architecture document.
