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
- `src/map/map-view.ts` renders the ATLAS map in the browser and Capacitor from the same family projection.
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

### Changes the simulation agent made here, at the owner's request (16 Dec)

An independent review of commit 9169e8e found bugs, and the owner asked me to fix them. Commit c46b145; tests in `tests/sim-review-fixes.test.ts`.
- `src/ai/client.ts` now loads `data/ai.json` with a JSON import, so the AI voice no longer throws in the app. Your shim in `src/ui/build.mjs` for `client.ts` now finds nothing to replace and can go.
- `src/ui/format.ts`: `WANT_LABELS` now has one label per want the simulation holds (`realm`, `treasure`, `standing`, `revenge`, `heirs`, `stones`, `bond`, `safety`). The old keys were never produced. A test checks that every want has a label.
- `src/ui/app.ts`: "Save now" catches a storage error and says the save was not made. A failed autosave says so once, not every year.
- `src/ui/storage.ts`: `putSaveSlot` deletes the saves of slots that fall off the 16-slot list (before, they stayed in storage, unseen). If the list cannot be written, the new save is taken back out.

**Why saves fail today.** The game starts after 100 years, and a save is then about 3.7 million characters; at year 200 it is about 7 million (`Crimson Winter`, measured with `saveWorld`). A browser keeps about 5 million characters per site. So the autosave plus one manual save already overflow at the start, and the autosave alone overflows within roughly another century. Compressed saves (E5 in `docs/11`, the engine lane) fix this. The owner decided on them; they are not built yet.

### Requests from the simulation side (16 Dec)

1. **The preview world.** The New World screen builds a whole world for its preview at start-up and after each pause in typing (`previewSeed`, about 0.1–0.16 s each on a desktop; slower on a phone). The preview only shows the county and circuit counts now, since the house picker is gone. Consider previewing from `generateGeography(seed)` alone, or not at all.
2. **Android 15+ edge to edge** (from the review; not checked on a phone): with target SDK 36 the app draws behind the system bars. Please check on a device that the HUD and tab bar keep clear of the status and navigation bars.

### Compressed saves in the app (16 Dec, at the owner's request)

The owner asked me to build compressed saves (`docs/11` E5) and put them in the app. What changed here:
- `src/ui/session.ts`: `exportSaveCompact(label)` (an envelope with `uiSaveVersion: 2` and `simSaveGz`, the engine's gzip save as base64) and `importSaveAny(text)`, which loads version 2, version 1 and raw `saveWorld` text. `exportSave` and `importSave` are unchanged (plain text), and `importSave` refuses a version 2 save with a clear message.
- `src/ui/app.ts`: the autosave and "Save now" store the compact form; Continue, Load and Import read any form. An autosave that finishes after a newer one began is not written. "Export save file" still writes plain text.
- `src/ui/storage.ts`: `parseSaveText` reads version 2. `src/ui/types.ts`: `UiSaveEnvelope` allows both.
- Tests: `tests/app-saves.test.ts`. Checked in Chromium: begin, autosave, Save now, reload, Continue, no errors; each save at year 100 is about 495,000 characters.

**Still a limit:** a browser keeps about 5 million characters per site. At year 100 that is about ten saves; at year 300 (1.4 million each) about three. Moving saves to IndexedDB (no new dependency) or the phone's files (a Capacitor plugin) would lift it; that is an owner question (`docs/99` Q28).

### The gameplay loop in the app (18 Dec, at the owner's request)

The owner asked for a gameplay loop and answered that the player is the head, the scroll is written by the model with the template as fallback, and the world runs and stops at moments (`docs/17`). Commits 86559da, 0ee43dc and 99f7987. What changed here:
- `src/ui/session.ts`: `beginWorld` also returns the world scroll and keeps it in the save (`w.writings`); `worldScrollOf()`, `writeWorldScroll()`. Moments: `run(count, stops)` stops before the council's xun and after a stopping moment; `recentMoments()`, `councilAnswered()`; `advanceUntil('moment')`. The head's seat: `council()`, `orders()`, `orderCourse`, `orderHeir`, `orderTreasure`, `orderMortals`, `heirCandidates()`.
- `src/ui/app.ts`: after Begin, the world scroll (written by the model when model voice and a key are set; "A scribe sets down the world…" while it waits), then the house's story. The speed timer and "+1" go through `session.run` and open a moment drawer when the clock stops. A council drawer: elders and their leanings, each course with who favours it and how many elders would resent it; order a course or leave it to the council. The House tab: "The World Scroll" (folded), "Lately in the House", "The Head's Orders" (next council, mortal kin, heir). The Until modal: "Until Something Needs the Head". Settings: "Stop at Moments".
- `src/ui/types.ts`: `AdvanceCondition` has `'moment'`, `AdvanceResult.moment`, `UiSettings.pauseAtMoments`. `src/ui/storage.ts`: `pauseAtMoments` defaults to on.
- `src/ui/build.mjs`: also compiles `src/ai/scroll.ts`.
- `tests/ui/ui.test.ts`: the settings expectations include `pauseAtMoments`.
- Checked in Chromium: scroll, story, entering the world; the clock stopping at a death and at the council; the council drawer; the House tab's orders. No console errors.

**19 Dec, at the owner's request (the house's story by the model, `docs/17` §2.4):** `src/ui/session.ts`: `beginWorld` keeps the house's story with the world (`w.writings.story`); `writeWorldWritings()` writes the scroll and the story side by side (it replaces `writeWorldScroll`); `startingStoryOf()`. `src/ui/app.ts`: Begin waits for both; the story screen uses the model's title if it gave one; the House tab has a folded "How It Began" when the model wrote it. `src/ui/build.mjs` also compiles `src/ai/story.ts` and `src/ai/writing.ts`. A question for the owner is open on whether the key should be remembered on the device (today it is kept in memory only, so it is entered again at each launch).

**19 Dec, at the owner's request (the house's story in the voice of its keeper of records, `docs/17` §2.4):** `src/ui/app.ts`: a `storyByline()` helper shows "From the ledgers of {name}, {role}" above the house's story on the story screen and in "How It Began", when the model wrote it (`story.by === 'model'` and `story.ledger.writer`). Nothing else on screen changed. Checked in Chromium (no key: the plain record, no byline; no console errors).

**19 Dec, at the owner's request (acts between people, `docs/14` §4.4):** `src/ui/session.ts`: `actsToward(person)` (an `ActsView`: what is open, what is owed both ways, our members who may marry them) and `act(kind, person, { stones, ours })` (an `ActOutcome` with a plain sentence). `src/ui/app.ts`: a "What the Head May Do" panel on a person's page, under "Speak with": a stones choice, Give, Ask a favour, Call in the debt (when they owe us), Make amends, Propose sworn kinship, and Propose a marriage with a choice of our own; the answer shows as a toast and the page redraws (`refreshAfterAct`). New moment kind `faith` ("Faith broken", stops the clock) for a debt broken between houses; gifts and favours between heads are `bond` moments. Checked in Chromium: a favour refused, a gift taken, no console errors. Yours to restyle as you like.

Not done on screen yet, if you want them (`docs/17` §5): the treasure order (`session.orderTreasure` works; nothing shows it), and choosing stops kind by kind (`data/content/moments.json` has each kind's default).

## 4. Open Items / Next Steps

- **Capacitor Android native shell (`android/`):** `capacitor.config.json` is ready and `npm run ui:build` produces the complete offline web root in `build/app/`. Adding `@capacitor/core`, `@capacitor/cli`, and `@capacitor/android` to `package.json` awaits owner approval for new dependencies (`AGENTS.md`).
- **Player acts (`docs/14` B5):** Once simulation acts exist, House/People/Map action buttons will call simulation acts directly and enable `isPlayer` on the chosen house.

## Edits by the simulation lead (22 Dec)

- `src/ui/session.ts`: the played house gets `policy.noSchemes` when a world begins or loads (`takeSeat`); `act` takes `about`.
- `src/ui/app.ts`: the person page's temperament panel is now "Their Mind, as We Read It" (`renderMindHtml`), from `PersonView.read` (contract version unchanged; new field): whose reading, how sure, bands, seeming want, fear and wit. Faint pips when unsure or at one look. The acts panel has "Speak against" with an `about` select.
- `src/ui/format.ts`: `FEAR_LABELS`, `WIT_LABELS`.
- `app/styles.css`: `.trait-grid-faint`, `.mind-panel .chip-wrap`.
