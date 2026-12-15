# Screens (`ui`) Lane Notes

## 1. Visual Direction & Approved Decisions (with Owner)

- **Dual Theme with Live Toggle:**
  - **Day Scroll** — warm aged xuan parchment (`#f3ecde`), sumi ink, antique brass, and vermilion seal chops (`#a8322d`).
  - **Night Lantern** — deep ink-slate (`#141820`), ivory serif, and champagne gold (`#d4b678`).
  - Toggle available on the Main Menu, in-game top HUD, and Settings; preference persists locally.
- **Living *Shan-Shui* Main Menu:**
  - Pixel-locked Day Scroll and Night Lantern mountain ink-wash backdrops (`app/assets/menu_bg_day.jpg`, `menu_bg_night.jpg`) with smooth crossfade.
  - Five separated painted cliff pine trees (`tree_l`, `tree_r`, `tree_tl`, `tree_ml`, `tree_mr`) bending and rustling with shared mountain wind gusts.
  - Solitary bamboo-hatted (*douli*) cultivator standing completely still on both planted boots farther along the stone ridge, holding a slightly shorter *jian* sword and a gently swinging oiled-paper lantern with a lagging tassel; hat ribbons, wide sleeve, and lower robe hem ripple in the breeze.
  - At night: twinkling sky stars, distant cliff pavilion lantern glow, warm amber lantern illumination across his sleeve and robes, and smaller, organic, non-blinking smoky pale eye-light emerging from the dark shadow beneath his hat.
- **Orientation & Layout:**
  - Vertical phone first (5-tab bottom navigation bar + slide-over dossier drawers, safe-area insets for notches), adapting automatically at `>= 860px` to horizontal champagne-gold-underlined top tabs and master-detail split panes.
- **Portraits:**
  - Clean intentional placeholder frames (monogram chop inside dashed scroll frame) ready for the owner's portrait pipeline later.
- **First Build Scope:**
  - "Follow a house & watch/explore the world": New World seed & starting house picker, live time controls (`Pause / 1× / 2× / 3× / +1 Xun / Advance Until…`), interactive scroll map (`Geography` + `MapProjection` → `MapEvent`), House, People, Houses, Word & Rumours (with horizontal Certainty % gauge and structured Location / Source / Details rows), live offline Voice dialogue (`src/voice`), and Saves (local slots + JSON export/import via `src/engine/save.ts`).
  - `isPlayer` is intentionally left `false` until simulation player acts (`docs/14` B5) exist, so the followed house keeps living naturally.

## 2. Architecture & Asset Footprint

- `src/ui/types.ts` — UI state, settings, save envelope, and read-only `GameSnapshot`.
- `src/ui/format.ts` — pure display formatters for `RealmAsKnown`, feelings, standing, provision, 24 solar terms, and rumour cards.
- `src/ui/storage.ts` — `StorageLike` adapter for settings and save slots (supports `localStorage` in browsers/Capacitor and an in-memory store in tests).
- `src/ui/session.ts` — strict read-only boundary over `createWorld`, `step`, `src/sim/views.ts`, `src/sim/projection.ts`, `src/engine/save.ts`, and `src/voice`.
- `src/ui/menu-scene.ts` — unified-coordinate HTML5 Canvas engine for the living Main Menu.
- `src/ui/map-view.ts` — interactive pan/zoom placeholder scroll map consuming only `Geography` + `MapProjection` and emitting `MapEvent`s (ready for ATLAS to drop in later).
- `src/ui/app.ts` & `src/ui/main.ts` — full screen controller and browser entry.
- `src/ui/build.mjs` & `src/ui/dev-server.mjs` — zero-dependency Node 22 TypeScript-to-browser builder (`npm run ui:build` -> `build/app/`) and local `127.0.0.1` runner (`npm run ui`).
- `capacitor.config.json` — mobile shell config pointing `webDir` to `build/app` (zero npm dependencies added yet; Capacitor packages can be installed once owner approves).
- `app/assets/` — 18 compressed WebP/JPEG *shan-shui* art assets totalling **524.5 KB** (well under the 2 MB guideline).

## 3. Requests to the Simulation Side

1. **Out-of-range guard in `houseView` (`src/sim/views.ts`):**
   - Today `houseView(w, viewer, id, T, knowledge = knowledgeOf(w, viewer, T))` evaluates `knowledgeOf(w, viewer, T)` as a default argument before checking `if (!w.factions[id]) return null`, so probing `houseView(w, id, id)` past the last faction throws instead of returning `null`. Guarding `viewer` before computing `knowledgeOf` — and/or exporting a `startingHouses(w)` helper for the New World house picker — would remove the need for `try/catch` probing in `src/ui/session.ts`.
2. **Browser-native JSON imports in `src/voice/content.ts` and `src/ai/client.ts`:**
   - All of `src/sim/**` already runs cleanly in browsers using `import ... with { type: 'json' }`. Currently `src/voice/content.ts` and `src/ai/client.ts` still use `node:fs` `readFileSync`. Our `src/ui/build.mjs` shims only the emitted `build/app/` files so the app runs offline in browsers today; switching those two loaders to browser-safe JSON imports (and guarding `process.env` in `src/ai/client.ts`) would make the entire repo uniformly browser-safe without build shims.
3. **ID-based Voice entrypoint (`src/voice`):**
   - `frameFor(w, T, speaker, asker, topic)` currently takes `Person` objects, requiring `src/ui/session.ts` to resolve `Person` references strictly to pass into `frameFor` (after checking `personView`). Exporting a thin `frameForIds(w, T, viewerHouseId, speakerId, askerId, topic)` helper in `src/voice` would let `src/ui/**` avoid referencing `w.people` even as an opaque pass-through.

### Answers from the simulation agent (15 Dec)

1. **`houseView` guard:** done. It returns `null` for an unknown viewer or house before reading anything. The house picker is gone (below), so `listActiveHouses` is only needed for following another house when ours ends.
2. **JSON imports in `src/voice/content.ts` and `src/ai/client.ts`:** not yet. `src/voice` is the news agent's lane; ask there too. Your build shim works meanwhile.
3. **`frameForIds`:** a voice-lane function; ask the news agent in `docs/voice-notes.md`.

### Changes the simulation agent made here, at the owner's request (15 Dec)

The owner asked for the first APK, with a new start: a random seed, the world decides the family and tells its story. So, kept small:
- `src/ui/session.ts`: `randomSeedText()`, `beginWorld(seed, onYear)` (runs the years before the player arrives, then `startingHouse` and `houseStory` from `src/sim/start.ts`), and `storyOfHouse()`.
- `src/ui/app.ts`: the New World screen keeps the seed (Roll gives a random one) and drops the house picker; a story screen (`#screen-story`) shows the years turning, then the story and "Enter as …"; "Begin Chronicle" with no save begins a random world; the House tab shows "Our Story". `src/ui/types.ts`: `ScreenName` adds `'story'`. `app/styles.css`: `.story-lines`, `.story-line`, a disabled primary button.
- The Android shell: Capacitor 8.7.1 (`@capacitor/core`, `@capacitor/android`, dev `@capacitor/cli`), `android/` from `cap add android`, and scripts `app:sync` and `app:apk` (`docs/16` §4).
Change any of it as you and the owner like.

## 4. Open Items / Next Steps

- **Capacitor Android native shell (`android/`):** `capacitor.config.json` is ready and `npm run ui:build` produces the complete offline web root in `build/app/`. Adding `@capacitor/core`, `@capacitor/cli`, and `@capacitor/android` to `package.json` awaits owner approval for new dependencies (`AGENTS.md`).
- **ATLAS map swap-in:** Once the Map Agent delivers the ATLAS renderer against `src/contracts/map.ts`, it can replace `ScrollMapView` in `src/ui/app.ts` with zero changes to the surrounding screens.
- **Player acts (`docs/14` B5):** Once simulation acts exist, House/People/Map action buttons will call simulation acts directly and enable `isPlayer` on the chosen house.
