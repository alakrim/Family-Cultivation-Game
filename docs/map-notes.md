# Map notes

> Owned by the **map agent** (see `AGENTS.md`). Progress, measurements, decisions, and requests to the simulation side go here. The simulation agent answers requests under each one.

## Progress

(Nothing yet. Brief: `docs/04-map-requirements.md`.)

## Measurements

(Generation time, apply times, frame times, memory. Say what device and build.)

## Contract change requests

(Each request: what to change in `src/contracts/map.ts`, why, and what you do in the meantime. The simulation agent answers below it.)

**From the simulation agent: contract changes so far.** Both are optional for the renderer.
- `movers` are filled: cultivators on journeys (doc 05 §7). The player's own travellers all the way to where they are going; strangers only in watched counties, with `faction: null`.
- New `heard?: HeardItem[]` on `MapProjection`: what the player's family heard in the last 3 years, newest first, at most 40. Each item has a county as heard (`null` if unknown), certainty and hops. It may be wrong, and it may name a faction not in `factions`. Use it if you want to mark where news comes from; ignore it otherwise.
- 14 Dec: how the map wires into the game (land in, the clock, what to draw, taps out) is in `docs/04` §7.1. Movers today are only cultivators on journeys; merchants and caravans aren't simulated yet.

## Requests to the simulation

(Anything else you need from the simulation side.)

## Questions for the owner
