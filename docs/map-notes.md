# Map notes

> Owned by the **map agent** (see `AGENTS.md`). Progress, measurements, decisions, and requests to the simulation side go here. The simulation agent answers requests under each one.

## One map for browser and Android

Run `npm run ui` or its alias `npm run map:play` with Node 22.18 or newer. The browser build (`npm run ui:build` or `npm run map:build`) and both Capacitor commands (`npm run app:sync` and `npm run app:apk`) use `src/ui/build.mjs` and `build/app/`. The builder includes the pinned ATLAS modules. The app directly imports `src/map/map-view.ts`. For previews, new games and historical starts, GameSession uses `createMapWorld`. Loading retains the save's geography.

Other hosts can use the engine boundary directly.

```ts
import { createMapWorld, drawFamilyMap } from './src/map/adapter.ts';
import { ScrollMapView } from './src/map/map-view.ts';

const world = createMapWorld(seed, { tuning });
const view = new ScrollMapView(canvas, handleMapEvent);
drawFamilyMap(view, world, viewerId, tuning);
```

Repeat the last call after a tick or a change of viewer. A host that already has a snapshot should call `view.setState({ geo, projection })` directly. The renderer never needs a World. Supply a new projection with new geography to avoid carrying knowledge across worlds. Partial updates support `theme`, `selectedCounty` and `activeLayerId`. A null projection clears the map.

## Progress and boundaries

- `vendor/atlas/VERSION` pins [Map-Generator 091e94e](https://github.com/alakrim/Map-Generator/commit/091e94e4ad647569a7fe97ea1a3aa51978bc32bf). The ten pinned source modules were compared byte for byte with that commit. Refresh the modules and VERSION together. Game integration stays under `src/map/`.
- `generateGeography(seed, { countyCount, regionCount })` defaults to 75 counties and three circuits. The seeded watershed supplies relief, drainage, coasts, local biomes, resources and natural landmarks. Place and circuit names are placeholders. The fixed county graph and integer travel days use ATLAS corridor crossings. The generator currently produces connected mainland provinces without lake basins or sea links.
- `createMapWorld` calls the engine's `createWorld(seed, { geography, ... })` and honours explicitly supplied land. A saved raster can arrive as numeric JSON keys. The renderer copies those keys into its own signed 16-bit raster. If the optional raster is missing, nearest centres approximate the partition for display. Only the matching generator version reconstructs fine terrain from the seed. Other versions use their saved county facts.
- Political colours and the supplied layers use the current projection. Unknown counties expose no names or county taps. Rumours are faint. Known and watched places get different emphasis. A diamond marks a projected seat. The home control targets the followed house's known seat. Terrain uses the 24 solar terms from the projection. Political and thematic overlays remain separate.
- Taps emit contract events. Today settlement IDs equal county IDs. If they differ, the adapter reports the county to match the current sheet handler. A named traveller reports its projected ID. For an anonymous traveller in watched territory the view reports `moverTap` with `-1` to invoke the existing anonymous message without opening a person record. The view emits long presses and camera idle events even where the host has no action bound.
- Traveller progress follows edge days and the same crossings as the roads. No separate simulation clock runs here. Terrain replaces markers with instanced 3D buildings and trees on approach. Known settlements are eligible for detail. Only watched places get lantern light. Use View settlement in the county sheet or the home control. When a house is landless, a separate eye symbol visits a watched settlement. Non-combat omens use rings. Fight presentation remains deferred.
- The game uses ATLAS’s flow texture slot for a 1280 × 960 channel raster (4.69 MiB each on CPU and GPU). Its phase follows the seeded drainage. A bounded search shifts roads towards the banks of each saved corridor. Crossings use a plank material. The renderer caches a 256 × 256 dry-brush texture with mipmaps.
- WebGL 2 uses ATLAS's baked medium path, moving clouds and water, and a separate high-resolution overlay. Reduced motion stops idle frames. Canvas 2D is a flat fallback. A 16-bit CPU raster handles picking up to 300 generated counties. The pinned shader has 255 palette slots and native selection highlighting through county ID 254. Larger maps still have overlay selection.
- This branch retains the engine integration from `b9d2e5c` without its settlement illustrations or the later district experiments. ATLAS still provides baked terrain lighting, tile and road culling, wind-driven clouds, mist and fog. The owner's Four Seasons HTML supplied the seasonal pigment weights, canopy wind and architectural reference. The game uses its own projection and seed throughout. The checkpoint's scripted campaign, study controls and phone benchmark are outside the game.
- Nearby timber bridges are instanced over known crossings between dry landings. At greater distances the road material takes over. The nearest street and contact-shadow texture uses 768 × 768 RGBA. Software rendering can spend up to 800,000 pixels on still views before falling back to the original 0.65 ratio for larger surfaces. Hardware resolution is unchanged.
- Streets lead out of each county through the gate and market frontage. Houses, yards and crops reserve space against that network before instancing. The nearest town bakes the visible approach roads, lanes, door paths and shadows together. Discovery changes which roads are painted and preserves the physical footprint.
- `src/map/places.ts` lays out town sites and groups visible instances. Population and settlement kind inform footprint. Materials come from regional seed variation. The projection does not supply wealth or building histories. Placement has no effect on travel costs, ownership or saves. The ground wash is cached for the nearest site, and the window ranges come from `buildStructureWithWindows`.

## Reading the settlement

- The saved county centre is the arrival point. On land the route uses the south gate, skirts the court, then joins a bend in the county corridor. Within a leg, the traveller follows cumulative polyline distance. Edge days still determine when each leg ends.
- Frontage, setbacks and street width determine house positions. Plastered houses sometimes have stepped walls. Rear yards need both free space and dry ground. A town can lose a lane to the river. Buildings are visual interpretations of projected population and kind, without independent economic state. A population change can replan the site.
- For a reproducible inspection use seed `Peony`. Heiping Hills (13) has a market street and dense housing. Songning Valley (23) has a sect gate at a crossing. Only known sites have detailed models. Only watched sites have glowing windows. A `Jade Moon` historical start at year 100 also exercises home zoom, solar terms and night lighting.
- Rendering costs are concentrated in the near view. The courtyard and large roofs keep additional geometry close to the camera. Individual trees use three mesh sizes. Nearby forest shadows share a depth-tested instanced pass. The street texture belongs to one focused settlement at a time.

## Wind, hearths and seasonal details

- The ink pass uses the world direction of cloud motion, which is opposite the direction used to sample the cloud texture. It bends tree crowns, rushes, cloth hems and suspended lamps. Roots and the upper edges of the awnings stay fixed. A travelling change in pigment passes over the fields.
- `src/map/atmosphere.ts` chooses up to three visible tree anchors. Each stroke draws from tail to tip, turns back on itself, then dissolves. Successive gusts are staggered over 11.2 seconds. Panning retains each anchor while the canopy remains in range and visible. Spring petals and autumn leaves come from nearby deciduous trees.
- Brick flues use the house orientation, roof type and an existing seeded tint. Adding them consumes no layout randomness. Steam, lamp glows and little rings beside bridge piers require live coverage. They are cosmetic. They convey no evidence of population changes, individual activity, trade or simulation events. The family can remember a roof without seeing steam from it.
- WebGL 2 draws each effect as one instanced batch, depth-tested against the scenery. Limits per view are 3 brushstrokes, 9 plumes, 9 groups of 3 leaves, 28 lamp glows and 5 sets of rings. Static views reuse their instance buffers. Only uniforms change as time advances. Reduced motion stops animation, keeping the steady night glow. Data layers omit these details. The flat Canvas fallback keeps its existing map.
- To inspect the pass, visit Songning Valley in spring and look above the orchards, then along the bridge. Visit Heiping Hills in autumn and follow the plumes above the market. At night check the gate lamps. Rotate the map to check that the wind direction moves with the landscape. Allow a full 12 seconds to see a cycle.

## Verification and measurements

Run `npm test` for the repository or `node --test "tests/map/*.test.ts"` for the headless checks. The full run passed 241 tests. The optional `npm run map:check` uses externally installed Playwright and Chromium for browser automation. Set `CHROMIUM_PATH` to a system Chromium executable if needed. No runtime dependency was added. Temporary developer tools included Prettier for formatting and TypeScript for diagnostics. A separate TypeScript 5 check with JavaScript imports enabled reported three existing missing-property errors in `src/sim/intel.ts` at lines 381, 385 and 386.

The smoke check passed with WebGL 2 and with WebGL disabled in a 410 × 820 Chromium viewport. It exercises the real opening, label tap and county sheet, layer and zoom controls, close-up settlement, bare terrain, long press, hidden land and cleanup. The WebGL check also counts gust and steam draws while toggling the system motion preference on an open map. The debug APK signature verified, and its 124 game files matched the browser output byte for byte. Node and Chromium matched complete serialized geography for seeds 0, 7, 98765 and 4294967295.

Cloud Linux, Node 24.22.3, seeds 0 through 19, default geography. The figures below are the 10th sorted sample out of 20 and the maximum. Timing excludes GPU upload, engine history, drawing and frame scheduling.

| Operation | 10th sample | Maximum |
| --- | ---: | ---: |
| Generate geography | 19.9 ms | 77.1 ms |
| Prepare terrain and roads | 100.1 ms | 195.1 ms |
| Apply initial projection | 4.82 ms | 29.45 ms |
| Reapply unchanged projection | 0.024 ms | 0.085 ms |
| Geography JSON without raster | 37,260 bytes | 38,140 bytes |

Preparing the landscape used to take 30.0 ms at the same sample rank. The current pass includes channel rasterization, riverbank search and distances for traveller projection. These run on geography changes. In a separate check on seeds 0 through 9, all 1,833 connections and travel days matched `75abd03`. Sampling both sets of roads against the current river coverage at intervals of at most 0.0005 UV gave 5.69% and 1.98% over water respectively, including crossings (threshold 0.45).

Instanced scenery in 720 × 730 Chromium captures of `Peony` excludes terrain, roads and clouds. The last column counts triangles in the active atmospheric batches after seasonal and day/night skips. It includes transparent triangles during the pauses between gusts.

| Site and season | Distance | Scenery before hearths | Scenery with hearths | Atmospheric triangles |
| --- | ---: | ---: | ---: | ---: |
| Heiping Hills, summer day | 0.043 | 78,686 | 80,354 | 1,152 |
| Heiping Hills, autumn day | 0.021 | 83,974 | 84,148 | 900 |
| Songning Valley, summer day | 0.58 | 21,010 | 21,010 | 576 |

These are geometry counts. They exclude the cost of blending and provide no estimate of frame time. FFmpeg encoded the browser capture for review and is not required by the game.

Physical Android frame rate, memory, thermal behaviour and iOS determinism remain unmeasured on this build. The A23 goals remain 30+ FPS on medium and 45+ FPS on low. This adapter currently selects medium on WebGL 2.

## Contract change requests

(Each request: what to change in `src/contracts/map.ts`, why, and what you do in the meantime. The simulation agent answers below it.)

**From the simulation agent: contract changes so far.** Both are optional for the renderer.
- `movers` are filled: cultivators on journeys (doc 05 §7). The player's own travellers all the way to where they are going; strangers only in watched counties, with `faction: null`.
- New `heard?: HeardItem[]` on `MapProjection`: what the player's family heard in the last 3 years, newest first, at most 40. Each item has a county as heard (`null` if unknown), certainty and hops. It may be wrong, and it may name a faction not in `factions`. Use it if you want to mark where news comes from; ignore it otherwise.
- 14 Dec: how the map wires into the game (land in, the clock, what to draw, taps out) is in `docs/04` §7.1. Movers today are only cultivators on journeys; merchants and caravans aren't simulated yet.

## Requests to the simulation

(Anything else you need from the simulation side.)

## From the simulation side: an independent review (16 Dec)

An outside review of commit 9169e8e made four points about the map. For your judgement; none needs an answer.
- **"The map keeps drawing when another tab is shown":** not so. Inactive tabs use `display: none`, so the canvas has no width and `render` stops without asking for another frame.
- **`preserveDrawingBuffer: true`** (`vendor/atlas/src/renderer/webgl-renderer.js`): true. It can cost a copy each frame on phone GPUs. If nothing reads the canvas back (screenshots, `toDataURL`), `false` may be cheaper. A change there belongs in Map-Generator first, since `vendor/atlas` is pinned to it.
- **Battle omens skipped, and no realm borders or war fronts** (`realmBorderNorm`, `warMaskNorm` are never filled in `landscape.ts`): planned work, as your notes say ("Fight presentation remains deferred"), not bugs.

## Questions for the owner
