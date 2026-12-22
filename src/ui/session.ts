// Strict read-only boundary between Screens and the live simulation (docs/16-screens-brief.md).
//
// Rules enforced here:
// - Never reads `w.people`, `w.factions`, `w.counties`, `w.chronicle`, `w.laws`, or `w.treasures`.
// - All people, house, map and rumour data come strictly from `src/sim/views.ts` and `src/sim/projection.ts`.
// - Never mutates world state directly; stepping goes through `step()`, persistence through `saveWorld`/`loadWorld`.
// - The player acts only as their house's head, through `src/sim/head.ts` (docs/17 §3): orders a
//   head may give, carried out by the simulation's own rules. `isPlayer` is left untouched.
// - Moments that concern the house come from `src/sim/moments.ts` (docs/17 §4).

import type { Geography } from '../contracts/map.ts';
import type { ActKind, ActOutcome, ActsView, CouncilOption, CouncilView, HeadOrders, HouseStory, HouseView, Moment, PersonCard, PersonView, WorldScroll } from '../contracts/screens.ts';
import { houseStory, prehistory, startingHouse, startYears } from '../sim/start.ts';
import { worldScroll } from '../sim/scroll.ts';
import { writeScroll } from '../ai/scroll.ts';
import { writeStory } from '../ai/story.ts';
import { actsView, councilView, headAct, headOrders, heirCandidates, orderCourse, orderHeir, orderMortals, orderNoSchemes, orderTreasure } from '../sim/head.ts';
import { councilMoment, markNow, momentsSince, type MomentMark } from '../sim/moments.ts';
import { createMapWorld } from '../map/adapter.ts';
import { step, XUN_PER_YEAR } from '../sim/step.ts';
import { DEFAULT_SIM_TUNING, type Tuning } from '../sim/tuning.ts';
import type { World } from '../sim/types.ts';
import { houseView, housesKnownTo, peopleKnownTo, personView, rosterOf } from '../sim/views.ts';
import { heardBy, projectFor } from '../sim/projection.ts';
import { base64ToBytes, bytesToBase64, loadCompressed, loadWorld, saveCompressed, saveWorld } from '../engine/save.ts';
import { createVoiceSession, decideSpeech, frameFor, speak } from '../voice/index.ts';
import type { SpeakerFrame, SpeechDecision, Topic, VoiceReply, VoiceSession } from '../voice/types.ts';
import { parseSaveText } from './storage.ts';
import type { AdvanceCondition, AdvanceResult, GameSnapshot, SeedPreview, UiSaveEnvelope, VoiceMode } from './types.ts';

export const PRESET_SEEDS: readonly string[] = [
  'Crimson Winter',
  'Jade Moon',
  'Ashen Peak',
  'Rain Over North Gorge',
  'Silent Pine',
  'Mist of Red Cliff',
  'Cold Dew Valley',
  'Autumn Lantern',
  'Broken Reed Pass',
  'Gilded Crane',
];

/** A fresh seed for a new world: chosen outside the simulation, which is deterministic given it. */
export function randomSeedText(): string {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return String(100000 + (buf[0] % 900000));
}

/** Safely call `houseView(w, id, id)` without throwing when `id` is past the last house. */
function safeOwnHouseView(w: World, id: number, T: Tuning): HouseView | null {
  try {
    return houseView(w, id, id, T);
  } catch {
    return null;
  }
}

/**
 * List every living house in a world strictly through `houseView(w, id, id)` —
 * never reading `w.factions` directly.
 */
export function listActiveHouses(w: World, T: Tuning = DEFAULT_SIM_TUNING): HouseView[] {
  const out: HouseView[] = [];
  for (let id = 0; ; id++) {
    const view = safeOwnHouseView(w, id, T);
    if (!view) break;
    if (!view.ended) out.push(view);
  }
  return out;
}

export interface SpeakResult {
  frame: SpeakerFrame;
  decision: SpeechDecision;
  reply: VoiceReply;
}

export class GameSession {
  private world: World | null = null;
  private viewerHouseId = 0;
  private cachedSnapshot: GameSnapshot | null = null;
  private voiceSession: VoiceSession;
  private readonly tuning: Tuning;
  /** Where the moments were last read to. */
  private mark: MomentMark | null = null;
  /** The tick on which the head was last asked about the council: it is not asked twice. */
  private councilAsked = -1;
  /** What concerned the house lately, newest last (kept for the screens; not saved). */
  private recent: Moment[] = [];

  constructor(T: Tuning = DEFAULT_SIM_TUNING) {
    this.tuning = T;
    this.voiceSession = createVoiceSession(T);
  }

  hasWorld(): boolean {
    return this.world !== null;
  }

  /** Deterministically preview starting houses for a seed on the New World screen. */
  previewSeed(seedText: string): SeedPreview {
    const clean = seedText.trim() || PRESET_SEEDS[0];
    const w = createMapWorld(clean, { tuning: this.tuning });
    const houses = listActiveHouses(w, this.tuning);
    return {
      seedLabel: w.seedText,
      houses,
      countyCount: w.geo.counties.length,
      regionCount: w.geo.regions.length,
    };
  }

  /** Create a fresh world from `seedText` and follow `houseId` without enabling `isPlayer`. */
  newWorld(seedText: string, houseId = 0): GameSnapshot {
    const clean = seedText.trim() || PRESET_SEEDS[0];
    const w = createMapWorld(clean, { tuning: this.tuning });
    const houses = listActiveHouses(w, this.tuning);
    const chosen = houses.find((h) => h.id === houseId) ?? houses[0];
    this.world = w;
    this.resetMoments();
    this.viewerHouseId = chosen ? chosen.id : 0;
    this.takeSeat();
    this.voiceSession = createVoiceSession(this.tuning);
    this.cachedSnapshot = null;
    return this.snapshot()!;
  }

  /**
   * Begin a world the way a game begins (docs/16): it runs its years before the player arrives,
   * then the seed decides which family they belong to, and that family's story is told.
   * Yields to the screen between years so it can show progress.
   */
  async beginWorld(seedText: string, onYear?: (year: number, of: number) => void): Promise<{ snap: GameSnapshot; story: HouseStory | null; scroll: WorldScroll | null }> {
    const clean = seedText.trim() || randomSeedText();
    const w = createMapWorld(clean, { tuning: this.tuning });
    const of = startYears(this.tuning);
    onYear?.(w.year, of);
    for (const year of prehistory(w, this.tuning)) {
      onYear?.(year, of);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    const house = startingHouse(w, this.tuning);
    this.world = w;
    this.resetMoments();
    this.viewerHouseId = house >= 0 ? house : 0;
    this.takeSeat();
    this.voiceSession = createVoiceSession(this.tuning);
    this.cachedSnapshot = null;
    const scroll = worldScroll(w, this.viewerHouseId, this.tuning);
    const story = houseStory(w, this.viewerHouseId, this.tuning);
    w.writings = { ...w.writings, ...(scroll ? { scroll } : {}), ...(story ? { story } : {}) };
    return { snap: this.snapshot()!, story, scroll };
  }

  /** The world scroll kept with this world (docs/17 §2): written at its start, or, for an older save, the template's words now. */
  worldScrollOf(): WorldScroll | null {
    if (!this.world) return null;
    return this.world.writings?.scroll ?? worldScroll(this.world, this.viewerHouseId, this.tuning);
  }

  /** The house's story as told at the start of this world (docs/17 §2.4), if it was kept. */
  startingStoryOf(): HouseStory | null {
    return this.world?.writings?.story ?? null;
  }

  /**
   * Have a language model write the world scroll and the house's story from their facts, once per
   * world, side by side (data/ai.json "writing"). Keeps the model's words with the world where
   * they keep to the facts; otherwise the template's words stay, with the reason.
   */
  async writeWorldWritings(opts: { env?: Record<string, string | undefined>; fetch?: typeof fetch } = {}): Promise<{ scroll: WorldScroll | null; story: HouseStory | null }> {
    const w = this.world;
    const scroll = this.worldScrollOf();
    const story = this.startingStoryOf();
    if (!w) return { scroll, story };
    const [s2, t2] = await Promise.all([
      scroll && scroll.by !== 'model' ? writeScroll(scroll, { env: opts.env, fetch: opts.fetch }) : Promise.resolve(scroll),
      story && story.by !== 'model' ? writeStory(story, { env: opts.env, fetch: opts.fetch }) : Promise.resolve(story),
    ]);
    if (this.world !== w) return { scroll: s2, story: t2 }; // another world was loaded meanwhile
    w.writings = { ...w.writings, ...(s2 ? { scroll: s2 } : {}), ...(t2 ? { story: t2 } : {}) };
    return { scroll: s2, story: t2 };
  }

  /** The followed house's story as it knows it, today. */
  storyOfHouse(): HouseStory | null {
    return this.world ? houseStory(this.world, this.viewerHouseId, this.tuning) : null;
  }

  /** Switch which house's eyes the UI views the world through, moving the head's seat cleanly. */
  followHouse(houseId: number): GameSnapshot | null {
    if (!this.world) return null;
    const target = safeOwnHouseView(this.world, houseId, this.tuning);
    if (!target) return null;
    if (houseId !== this.viewerHouseId) {
      orderNoSchemes(this.world, this.viewerHouseId, false);
      this.viewerHouseId = houseId;
      this.resetMoments();
      this.takeSeat();
    }
    this.cachedSnapshot = null;
    return this.snapshot();
  }

  /**
   * The player is the head's will (docs/17 §3): the head of the house played starts no scheme of
   * their own (schemes.ts). Routed through `src/sim/head.ts` so UI never writes world fields.
   */
  private takeSeat(): void {
    if (this.world) orderNoSchemes(this.world, this.viewerHouseId, true);
  }

  private resetMoments(): void {
    this.mark = this.world ? markNow(this.world) : null;
    this.councilAsked = -1;
    this.recent = [];
  }

  /** What concerned the house lately, newest first. */
  recentMoments(): Moment[] {
    return [...this.recent].reverse();
  }

  /**
   * Run up to `count` xuns, stopping at the first moment that `stops` (by default, those that stop
   * the clock). The council's moment comes before its xun is run, so the head can order its course;
   * once asked (`councilAnswered`), the next run goes on through it. Everything else comes after
   * the xun in which it happened.
   */
  run(count: number, stops: (m: Moment) => boolean = (m) => m.pause): { snap: GameSnapshot | null; moments: Moment[]; stopped: Moment | null; ticks: number } {
    const w = this.world;
    if (!w) return { snap: null, moments: [], stopped: null, ticks: 0 };
    this.mark ??= markNow(w);
    const seen: Moment[] = [];
    let ticks = 0;
    for (let i = 0; i < Math.max(0, Math.floor(count)); i++) {
      if (this.councilAsked !== w.tick) {
        const c = councilMoment(w, this.viewerHouseId, this.tuning);
        if (c && stops(c)) {
          this.cachedSnapshot = null;
          return { snap: this.snapshot(), moments: seen, stopped: c, ticks };
        }
      }
      step(w, this.tuning);
      ticks++;
      const now = momentsSince(w, this.viewerHouseId, this.mark, this.tuning);
      this.mark = markNow(w);
      if (now.length) {
        seen.push(...now);
        this.recent.push(...now);
        if (this.recent.length > 60) this.recent.splice(0, this.recent.length - 60);
        const stop = now.find(stops);
        if (stop) {
          this.cachedSnapshot = null;
          return { snap: this.snapshot(), moments: seen, stopped: stop, ticks };
        }
      }
    }
    this.cachedSnapshot = null;
    return { snap: this.snapshot(), moments: seen, stopped: null, ticks };
  }

  /** The head has been asked about this council: the next run goes on through it. */
  councilAnswered(): void {
    if (this.world) this.councilAsked = this.world.tick;
  }

  // ------------------------------------------------------------ the head's seat (docs/17 §3)

  /** Our council as its head sees it before it meets. */
  council(): CouncilView | null {
    return this.world ? councilView(this.world, this.viewerHouseId, this.tuning) : null;
  }

  /** The head's orders as they stand. */
  orders(): HeadOrders | null {
    return this.world ? headOrders(this.world, this.viewerHouseId, this.tuning) : null;
  }

  /** Order the next council's course (one of its options), or null to let it decide. */
  orderCourse(option: Pick<CouncilOption, 'kind' | 'target'> | null): boolean {
    return !!this.world && orderCourse(this.world, this.viewerHouseId, option ? { kind: option.kind, target: option.target } : null, this.tuning);
  }

  orderHeir(person: number | null): boolean {
    const ok = !!this.world && orderHeir(this.world, this.viewerHouseId, person, this.tuning);
    if (ok) this.cachedSnapshot = null;
    return ok;
  }

  orderTreasure(person: number | null): boolean {
    return !!this.world && orderTreasure(this.world, this.viewerHouseId, person);
  }

  orderMortals(perCounty: number | null): boolean {
    return !!this.world && orderMortals(this.world, this.viewerHouseId, perCounty, this.tuning);
  }

  /** What our head may do toward `person` now (gift, favour, call in a debt, amends, marriage, oath, ill words); null if nothing. */
  actsToward(person: number): ActsView | null {
    return this.world ? actsView(this.world, this.viewerHouseId, person, this.tuning) : null;
  }

  /** Our head acts toward `person`; answered by the same rules as anyone's act (docs/14 §3.5). */
  act(kind: ActKind, person: number, opts: { stones?: number; ours?: number; about?: number } = {}): ActOutcome | null {
    const r = this.world ? headAct(this.world, this.viewerHouseId, kind, person, opts, this.tuning) : null;
    if (r) this.cachedSnapshot = null;
    return r;
  }

  /** Our people the head could name heir now. */
  heirCandidates(): PersonCard[] {
    if (!this.world) return [];
    const ids = new Set(heirCandidates(this.world, this.viewerHouseId, this.tuning));
    return rosterOf(this.world, this.viewerHouseId, this.tuning).filter((c) => ids.has(c.id));
  }

  /** Advance the simulation by one deterministic xun (10 days). */
  stepOne(): GameSnapshot | null {
    if (!this.world) return null;
    step(this.world, this.tuning);
    this.cachedSnapshot = null;
    return this.snapshot();
  }

  /** Advance by `count` xuns deterministically. */
  stepMany(count: number): GameSnapshot | null {
    if (!this.world) return null;
    const n = Math.max(0, Math.floor(count));
    for (let i = 0; i < n; i++) step(this.world, this.tuning);
    this.cachedSnapshot = null;
    return this.snapshot();
  }

  /**
   * Step xun-by-xun until `cond` occurs in what our followed house observes,
   * bounded by `maxTicks` so the UI never freezes.
   */
  advanceUntil(cond: AdvanceCondition, maxTicks = XUN_PER_YEAR * 5): AdvanceResult {
    if (!this.world) return { ticksAdvanced: 0, matched: false, reason: 'No active world.' };
    if (cond === 'xun') {
      this.stepOne();
      return { ticksAdvanced: 1, matched: true, reason: 'Advanced 1 xun.' };
    }
    if (cond === 'moment') {
      const r = this.run(Math.max(1, maxTicks));
      return { ticksAdvanced: r.ticks, matched: !!r.stopped, reason: r.stopped ? r.stopped.text : `Advanced ${r.ticks} xuns; nothing called for the head.`, moment: r.stopped ?? undefined };
    }

    const startSnap = this.snapshot()!;
    const startYear = startSnap.year;
    const seenHeardIds = new Set(startSnap.heard.map((h) => h.id));
    const startOmenKey = startSnap.projection.omens.map((o) => `${o.county}:${o.kind}:${o.intensity}`).join('|');

    let ticks = 0;
    const limit = cond === 'year' ? XUN_PER_YEAR : Math.max(1, maxTicks);

    while (ticks < limit) {
      step(this.world, this.tuning);
      ticks++;
      this.cachedSnapshot = null;

      if (cond === 'year') {
        if (this.world.year > startYear) {
          return { ticksAdvanced: ticks, matched: true, reason: `Reached Year ${this.world.year}.` };
        }
        continue;
      }

      // Check only what our house knows / hears — never hidden truth!
      const heard = heardBy(this.world, this.viewerHouseId, this.tuning);
      const newItems = heard.filter((h) => !seenHeardIds.has(h.id));

      if (cond === 'word' && newItems.length > 0) {
        return { ticksAdvanced: ticks, matched: true, reason: newItems[0].text };
      }

      if (cond === 'breakthrough') {
        const bt = newItems.find((h) => h.kind.startsWith('breakthrough'));
        if (bt) return { ticksAdvanced: ticks, matched: true, reason: bt.text };
      }

      if (cond === 'omen') {
        const proj = projectFor(this.world, this.viewerHouseId, this.tuning);
        const key = proj.omens.map((o) => `${o.county}:${o.kind}:${o.intensity}`).join('|');
        if (proj.omens.length > 0 && key !== startOmenKey) {
          return { ticksAdvanced: ticks, matched: true, reason: `Omen sighted in Year ${proj.year}.` };
        }
      }
    }

    return {
      ticksAdvanced: ticks,
      matched: false,
      reason: `Advanced ${ticks} xun${ticks === 1 ? '' : 's'} with no matching report.`,
    };
  }

  /** Read-only snapshot strictly from `views.ts` and `projection.ts`. */
  snapshot(): GameSnapshot | null {
    if (!this.world) return null;
    if (this.cachedSnapshot) return this.cachedSnapshot;

    const w = this.world;
    const v = this.viewerHouseId;
    const ownHouse = houseView(w, v, v, this.tuning);
    const roster = rosterOf(w, v, this.tuning);
    const knownPeople = peopleKnownTo(w, v, this.tuning);
    const knownHouses = housesKnownTo(w, v, this.tuning);
    const projection = projectFor(w, v, this.tuning);
    const heard = projection.heard ?? heardBy(w, v, this.tuning);

    this.cachedSnapshot = {
      seedLabel: w.seedText,
      seedNumber: w.seed,
      year: w.year,
      tick: w.tick,
      xun: w.tick % XUN_PER_YEAR,
      term: projection.term,
      houseId: v,
      ownHouse,
      roster,
      knownPeople,
      knownHouses,
      projection,
      heard,
    };
    return this.cachedSnapshot;
  }

  getGeography(): Geography | null {
    return this.world ? this.world.geo : null;
  }

  getPersonView(personId: number): PersonView | null {
    if (!this.world) return null;
    return personView(this.world, this.viewerHouseId, personId, this.tuning);
  }

  getHouseView(targetHouseId: number): HouseView | null {
    if (!this.world) return null;
    return houseView(this.world, this.viewerHouseId, targetHouseId, this.tuning);
  }

  /** List all currently living houses (used only when a followed house has ended so the viewer can follow another). */
  getActiveHouses(): HouseView[] {
    if (!this.world) return [];
    return listActiveHouses(this.world, this.tuning);
  }

  /**
   * Ask someone a question via `src/voice`: the simulation decides what they know,
   * keep back or bend; template voice runs offline by default, optional AI voice only if enabled.
   */
  async speakWith(
    speakerId: number,
    topic: Topic,
    opts: {
      mode?: VoiceMode;
      askerWords?: string;
      env?: Record<string, string | undefined>;
      fetch?: typeof fetch;
    } = {},
  ): Promise<SpeakResult | null> {
    if (!this.world) return null;
    const snap = this.snapshot();
    if (!snap) return null;

    // Verify through views that our house actually knows this speaker and pick our asker from views.
    const knownSpeaker = personView(this.world, this.viewerHouseId, speakerId, this.tuning);
    if (!knownSpeaker || knownSpeaker.alive === false) return null;
    const askerId = snap.ownHouse?.head?.id ?? snap.roster[0]?.id;
    if (askerId === undefined) return null;

    // Resolve Person references solely to hand into `src/voice` (never read onto any screen).
    const speakerRef = this.world.people[speakerId];
    const askerRef = this.world.people[askerId];
    if (!speakerRef || !askerRef) return null;

    const frame = frameFor(this.world, this.tuning, speakerRef, askerRef, topic);
    const decision = decideSpeech(this.world, this.tuning, frame);
    const reply = await speak(
      frame,
      decision,
      {
        mode: opts.mode ?? 'template',
        session: this.voiceSession,
        askerWords: opts.askerWords,
        ai: {
          env: opts.env,
          fetch: opts.fetch,
        },
      },
      this.tuning,
    );
    return { frame, decision, reply };
  }

  /** Export the live world wrapped with UI metadata (using `src/engine/save.ts`). */
  exportSave(label?: string): string {
    if (!this.world) throw new Error('No active world to save.');
    const envelope: UiSaveEnvelope = { ...this.saveHead(label), uiSaveVersion: 1, simSave: saveWorld(this.world) };
    return JSON.stringify(envelope);
  }

  /** What a save says of itself, without the world. */
  private saveHead(label?: string): Omit<UiSaveEnvelope, 'uiSaveVersion' | 'simSave' | 'simSaveGz'> {
    const snap = this.snapshot()!;
    const houseName = snap.ownHouse?.name ?? `House ${this.viewerHouseId}`;
    return {
      seedLabel: snap.seedLabel,
      houseId: this.viewerHouseId,
      houseName,
      label: label?.trim() || `${houseName} · Year ${snap.year}`,
      savedAt: new Date().toISOString(),
    };
  }

  /**
   * A save for the app's own storage: the engine's compressed save (docs/11 E5) in a small envelope,
   * about a seventh of `exportSave`. The world is read when this is called, before anything is awaited.
   */
  async exportSaveCompact(label?: string): Promise<string> {
    if (!this.world) throw new Error('No active world to save.');
    const head = this.saveHead(label);
    const bytes = await saveCompressed(this.world);
    const envelope: UiSaveEnvelope = { ...head, uiSaveVersion: 2, simSaveGz: bytesToBase64(bytes) };
    return JSON.stringify(envelope);
  }

  /** Load any save this app has written: compressed (version 2), plain (version 1), or the engine's raw text. */
  async importSaveAny(text: string): Promise<GameSnapshot> {
    const parsed = parseSaveText(text);
    if (parsed.simSaveGz === undefined) return this.importSave(text);
    return this.adoptLoaded(await loadCompressed(base64ToBytes(parsed.simSaveGz)), parsed.houseId);
  }

  /** Replace the active world completely from either a UI save envelope or a raw `saveWorld` JSON string. */
  importSave(text: string): GameSnapshot {
    const parsed = parseSaveText(text);
    if (parsed.simSave === undefined) throw new Error('This save is compressed: load it with importSaveAny.');
    return this.adoptLoaded(loadWorld(parsed.simSave), parsed.houseId);
  }

  private adoptLoaded(loaded: World, savedHouse: number | undefined): GameSnapshot {
    const active = listActiveHouses(loaded, this.tuning);
    let houseId = savedHouse;
    if (houseId === undefined || !safeOwnHouseView(loaded, houseId, this.tuning)) {
      houseId = active[0]?.id ?? 0;
    }
    this.world = loaded;
    this.resetMoments();
    this.viewerHouseId = houseId;
    this.takeSeat();
    this.voiceSession = createVoiceSession(this.tuning);
    this.cachedSnapshot = null;
    return this.snapshot()!;
  }
}
