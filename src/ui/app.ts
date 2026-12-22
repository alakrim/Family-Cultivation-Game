// Main Screens UI controller wiring every screen strictly to `GameSession` (read-only views),
// `MenuSceneRenderer`, `ScrollMapView`, `storage.ts`, and `src/voice`.
//
// Zero direct reads of `w.people`, `w.factions`, `w.counties`, or `w.chronicle`.
// Never mutates simulation state; never passes `Math.random()` into the world.

import type { HeardItem, MapEvent } from '../contracts/map.ts';
import type { ActKind, CouncilView, HouseStory, HouseView, Moment, PersonCard, PersonView, TraitName, WorldScroll } from '../contracts/screens.ts';
import type { Topic } from '../voice/types.ts';
import {
  bandWord,
  describeFeelings,
  escapeHtml,
  formatHeardMeta,
  formatPopulation,
  formatProvision,
  formatRealm,
  formatStanding,
  HOUSE_KIND_LABELS,
  houseChop,
  KNOWLEDGE_LABELS,
  OMEN_LABELS,
  RELATION_LABELS,
  ROLE_LABELS,
  SETTLEMENT_LABELS,
  solarTermName,
  SUCCESSION_LABELS,
  TIE_LABELS,
  TRAIT_LABELS,
  wantLabel,
  FEAR_LABELS,
  WIT_LABELS,
} from './format.ts';
import { ScrollMapView } from '../map/map-view.ts';
import { MenuSceneRenderer } from './menu-scene.ts';
import { GameSession, randomSeedText, type SpeakResult } from './session.ts';
import {
  AUTOSAVE_SLOT_ID,
  defaultBrowserStorage,
  deleteSaveSlot,
  getSaveSlotPayload,
  listSaveSlots,
  loadSettings,
  putSaveSlot,
  saveSettings,
  type StorageLike,
} from './storage.ts';
import type {
  AdvanceCondition,
  GameSnapshot,
  ScreenName,
  SeedPreview,
  SimSpeed,
  TabName,
  UiSettings,
} from './types.ts';

const SPEED_INTERVAL_MS: Record<Exclude<SimSpeed, 0>, { ms: number; steps: number }> = {
  1: { ms: 900, steps: 1 },
  2: { ms: 260, steps: 1 },
  3: { ms: 130, steps: 3 },
};

const TRAIT_ORDER: readonly TraitName[] = [
  'ambition',
  'pride',
  'prudence',
  'ruthlessness',
  'loyalty',
  'greed',
  'guile',
  'zeal',
];

function isLandscapeViewport(): boolean {
  return typeof window !== 'undefined' && window.innerWidth >= 860;
}

/** Who set the house's story down, when a model wrote it in the voice of the keeper of its ledgers. */
function storyByline(story: HouseStory | null): string {
  const w = story?.by === 'model' ? story.ledger?.writer : null;
  return w ? `<p class="muted-line" style="font-style:italic;margin:0 0 10px;">From the ledgers of ${escapeHtml(w.name)}, ${escapeHtml(w.role)}</p>` : '';
}

export class CultivationApp {
  private readonly root: HTMLElement;
  private readonly session: GameSession;
  private readonly store: StorageLike;
  private settings: UiSettings;

  private menuScene: MenuSceneRenderer | null = null;
  private mapView: ScrollMapView | null = null;

  private screen: ScreenName = 'menu';
  private tab: TabName = 'map';
  private speed: SimSpeed = 0;
  private timerId: number | null = null;

  // New World picker state
  private seedText: string = randomSeedText();
  private beginning = false;
  private seedPreview: SeedPreview | null = null;

  // In-game selection & filter state
  private activeMapLayerId: string | null = null;
  private selectedCounty: number | null = null;
  private peopleScope: 'ours' | 'known' = 'ours';
  private peopleFilter: 'all' | 'cultivator' | 'away' | 'living' = 'all';
  private peopleSearch = '';
  private selectedPersonId: number | null = null;
  private selectedHouseId: number | null = null;
  private selectedWordId: number | null = null;
  private wordFilter: 'all' | 'seen' | 'rumour' | 'omen' = 'all';
  private lastSeenWordCount = 0;

  // Optional session-only AI keys (never saved to disk or bundled in the app)
  private sessionEnv: Record<string, string | undefined> = {};

  // Active drawer / voice state
  private drawerKind: null | 'person' | 'house' | 'word' | 'voice' | 'saves' | 'settings' | 'until' | 'moment' | 'council' = null;
  /** The speed the clock ran at before a moment stopped it, to go on at after. */
  private resumeSpeed: SimSpeed = 0;
  /** Which moments stop the clock: those that do by default, unless the player turned stopping off. */
  private readonly stops = (m: Moment): boolean => this.settings.pauseAtMoments && m.pause;
  private voiceSpeakerId: number | null = null;
  private voiceTopicKind: Topic['kind'] = 'self';
  private voiceAskerWords = '';
  private voiceBusy = false;
  private voiceLast: SpeakResult | null = null;
  private toastTimer: number | null = null;
  /** The last autosave could not be stored; the player has been told once. */
  private autosaveFailed = false;
  /** Counts autosaves begun, so a slow one never overwrites a newer one. */
  private autosaveSeq = 0;

  constructor(root: HTMLElement, store: StorageLike = defaultBrowserStorage()) {
    this.root = root;
    this.store = store;
    this.session = new GameSession();
    this.settings = loadSettings(store);
  }

  mount(): void {
    this.renderShellMarkup();
    this.applySettingsToDom();
    this.initCanvases();
    this.bindGlobalEvents();
    this.refreshMenuButtons();
    this.goScreen('menu');
  }

  private renderShellMarkup(): void {
    this.root.innerHTML = `
      <div id="app-shell" class="app-shell" data-scroll-theme="${this.settings.theme}">
        <div id="toast" class="toast" role="status" aria-live="polite"></div>

        <!-- SCREEN 1: LIVING SHAN-SHUI MAIN MENU -->
        <section id="screen-menu" class="screen active" aria-label="Main Menu">
          <canvas id="menu-canvas"></canvas>

          <div class="menu-top-bar">
            <button class="pill-icon-btn" id="btn-menu-theme" type="button">
              <span id="menu-theme-icon">☀</span>
              <span id="menu-theme-label">Day Scroll</span>
            </button>
          </div>

          <div class="menu-overlay">
            <div class="menu-brand">
              <div class="menu-title-row">
                <span class="seal-chop menu-chop">道</span>
                <div>
                  <h1 class="menu-title">Chronicle of a<br/>Mortal House</h1>
                  <p class="menu-subtitle">A living world of bloodlines, rumour &amp; unseen heights</p>
                </div>
              </div>
            </div>

            <div class="menu-actions">
              <button class="btn-seal-primary" id="btn-continue" type="button">
                <div>
                  <span class="btn-title" id="continue-title">Begin Chronicle</span>
                  <span class="btn-meta" id="continue-meta">Crimson Winter · Year 0</span>
                </div>
                <span class="seal-chop btn-primary-chop">續</span>
              </button>

              <button class="btn-scroll" id="btn-new-world" type="button">
                <span>Begin New World</span>
                <span class="btn-sub-hint">Choose a Seed →</span>
              </button>

              <div class="btn-row-2">
                <button class="btn-scroll" id="btn-open-saves" type="button">
                  <span>Saves</span>
                  <span class="btn-sub-hint" id="menu-saves-count">0</span>
                </button>
                <button class="btn-scroll" id="btn-open-settings" type="button">
                  <span>Settings</span>
                  <span class="btn-sub-hint">⚙</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        <!-- SCREEN 2: NEW WORLD & HOUSE PICKER -->
        <section id="screen-new" class="screen" aria-label="New World">
          <header class="scroll-header">
            <div class="section-banner-art"></div>
            <button class="icon-back" id="btn-new-back" type="button">← Menu</button>
            <h2>New World</h2>
            <span class="header-spacer"></span>
          </header>

          <div class="scroll-body">
            <div class="section-title">World Seed</div>
            <div class="seed-box">
              <input id="seed-input" class="seed-input" type="text" value="${escapeHtml(this.seedText)}" aria-label="World seed" />
              <button class="icon-back seed-roll-btn" id="btn-roll-seed" type="button">Roll</button>
            </div>
            <p class="seed-note" id="seed-summary">
              Every seed rolls its own geography and hidden laws of cultivation. Your house discovers them only through evidence.
            </p>

            <div class="section-title">Your House</div>
            <p class="seed-note" id="seed-house-note">The world runs a while before you arrive. Then the seed decides which family you are born into, and you hear its story.</p>
          </div>

          <footer class="sticky-footer">
            <button class="btn-seal-primary" id="btn-enter-world" type="button">
              <div>
                <span class="btn-title" id="enter-world-title">Begin</span>
                <span class="btn-meta" id="enter-world-meta">A new world</span>
              </div>
              <span class="seal-chop btn-primary-chop">入</span>
            </button>
          </footer>
        </section>

        <!-- SCREEN 2b: THE HOUSE'S STORY -->
        <section id="screen-story" class="screen" aria-label="Your House">
          <header class="scroll-header">
            <div class="section-banner-art"></div>
            <span class="header-spacer"></span>
            <h2 id="story-title">The World Turns</h2>
            <span class="header-spacer"></span>
          </header>

          <div class="scroll-body">
            <p class="seed-note" id="story-progress">The world turns…</p>
            <div class="story-lines" id="story-lines"></div>
          </div>

          <footer class="sticky-footer">
            <button class="btn-seal-primary" id="btn-story-enter" type="button" disabled>
              <div>
                <span class="btn-title" id="story-enter-title">Please wait</span>
                <span class="btn-meta" id="story-enter-meta"></span>
              </div>
              <span class="seal-chop btn-primary-chop">入</span>
            </button>
          </footer>
        </section>

        <!-- SCREEN 3: LIVE IN-GAME SHELL -->
        <section id="screen-game" class="screen" aria-label="Game World">
          <div class="game-shell">
            <header class="hud-top">
              <div class="hud-left">
                <button class="hud-house-btn" id="btn-hud-house" type="button" title="Open House overview">
                  <span class="seal-chop hud-chop" id="hud-house-chop">道</span>
                  <div class="hud-house-text">
                    <span class="hud-house-name" id="hud-house-name">House</span>
                    <span class="hud-date" id="hud-date">Year 0 · Start of Spring</span>
                  </div>
                </button>
              </div>

              <div class="hud-time">
                <button class="time-btn active" data-speed="0" type="button" title="Pause">❚❚</button>
                <button class="time-btn" data-speed="1" type="button" title="Slow">1×</button>
                <button class="time-btn" data-speed="2" type="button" title="Steady">2×</button>
                <button class="time-btn" data-speed="3" type="button" title="Fast">3×</button>
                <button class="time-btn" id="btn-step-xun" type="button" title="Step 1 xun (10 days)">+1</button>
                <button class="time-btn time-btn-until" id="btn-open-until" type="button">Until…</button>
              </div>

              <div class="hud-right">
                <button class="hud-icon-btn" id="btn-hud-theme" type="button" title="Toggle Day Scroll / Night Lantern">☀</button>
                <button class="hud-icon-btn" id="btn-hud-saves" type="button" title="Save or Load">💾</button>
                <button class="hud-icon-btn" id="btn-hud-menu" type="button" title="Main Menu">☰</button>
              </div>
            </header>

            <!-- LANDSCAPE HORIZONTAL TOP TABS -->
            <nav class="top-tabs" aria-label="Sections">
              <button class="top-tab active" data-tab="map" type="button">Map</button>
              <button class="top-tab" data-tab="house" type="button">House</button>
              <button class="top-tab" data-tab="people" type="button">People</button>
              <button class="top-tab" data-tab="houses" type="button">Houses</button>
              <button class="top-tab" data-tab="word" type="button">Word <span class="tab-dot" id="top-word-dot"></span></button>
            </nav>

            <!-- ENDED HOUSE BANNER (only visible if followed house falls) -->
            <div id="ended-banner" class="ended-banner" hidden></div>

            <main class="game-main">
              <!-- TAB 1: MAP -->
              <div id="tab-map" class="tab-panel active">
                <div class="map-wrap">
                  <canvas id="map-canvas"></canvas>
                  <div class="map-mode-bar" id="map-mode-bar"></div>
                  <div class="map-controls">
                    <button class="map-ctrl-btn" id="btn-map-zin" type="button" title="Zoom in">+</button>
                    <button class="map-ctrl-btn" id="btn-map-zout" type="button" title="Zoom out">−</button>
                    <button class="map-ctrl-btn" id="btn-map-home" type="button" aria-label="Visit family seat" title="Visit family seat">⌂</button>
                    <button class="map-ctrl-btn" id="btn-map-fit" type="button" title="Center on known land">◎</button>
                  </div>
                  <div class="map-legend" id="map-legend" hidden></div>
                  <div class="map-scale-bar" id="map-scale-bar">
                    <div class="scale-ticks" id="map-scale-ticks"><span>0</span><span>60 li</span></div>
                    <div class="scale-line" id="map-scale-line"></div>
                  </div>
                  <div class="county-sheet" id="county-sheet"></div>
                </div>
              </div>

              <!-- TAB 2: HOUSE -->
              <div id="tab-house" class="tab-panel">
                <div class="section-banner">
                  <div class="section-banner-art"></div>
                  <div class="section-banner-title">
                    <h2 id="house-banner-name">House</h2>
                    <span class="section-banner-sub" id="house-banner-sub">Household ledger, stores &amp; lineage</span>
                  </div>
                </div>
                <div class="scroll-body" id="house-body"></div>
              </div>

              <!-- TAB 3: PEOPLE -->
              <div id="tab-people" class="tab-panel">
                <div class="section-banner">
                  <div class="section-banner-art"></div>
                  <div class="section-banner-title">
                    <h2>People &amp; Acquaintances</h2>
                    <span class="section-banner-sub">Our household in full; outsiders only as seen or heard</span>
                  </div>
                </div>
                <div class="seg-bar">
                  <button class="seg-btn active" id="seg-ours" type="button">Our House</button>
                  <button class="seg-btn" id="seg-known" type="button">Known Outsiders</button>
                </div>
                <div class="filter-strip people-toolbar">
                  <button class="chip active" data-pfilter="all" type="button">All</button>
                  <button class="chip" data-pfilter="cultivator" type="button">Cultivators</button>
                  <button class="chip" data-pfilter="away" type="button">Away</button>
                  <button class="chip" data-pfilter="living" type="button">Living</button>
                  <input id="people-search" class="mini-search" type="search" placeholder="Filter by name…" aria-label="Filter people by name" />
                </div>
                <div class="split-body">
                  <div class="split-list" id="people-list"></div>
                  <div class="split-detail" id="people-detail"></div>
                </div>
              </div>

              <!-- TAB 4: HOUSES -->
              <div id="tab-houses" class="tab-panel">
                <div class="section-banner">
                  <div class="section-banner-art"></div>
                  <div class="section-banner-title">
                    <h2>Known Houses</h2>
                    <span class="section-banner-sub">Standing, formal ties, and believed greatest cultivators</span>
                  </div>
                </div>
                <div class="split-body">
                  <div class="split-list" id="houses-list"></div>
                  <div class="split-detail" id="houses-detail"></div>
                </div>
              </div>

              <!-- TAB 5: WORD & RUMOURS -->
              <div id="tab-word" class="tab-panel">
                <div class="section-banner">
                  <div class="section-banner-art"></div>
                  <div class="section-banner-title">
                    <h2>Word &amp; Rumours</h2>
                    <span class="section-banner-sub">Weigh direct sightings against hearsay reaching your hall</span>
                  </div>
                </div>
                <div class="filter-strip">
                  <button class="chip active" data-wfilter="all" type="button">All Word</button>
                  <button class="chip" data-wfilter="seen" type="button">Direct Sightings</button>
                  <button class="chip" data-wfilter="rumour" type="button">Rumours</button>
                  <button class="chip" data-wfilter="omen" type="button">Omens</button>
                </div>
                <div class="split-body">
                  <div class="split-list" id="word-list"></div>
                  <div class="split-detail" id="word-detail"></div>
                </div>
              </div>
            </main>

            <!-- VERTICAL PHONE BOTTOM BAR -->
            <nav class="nav-bar" aria-label="Mobile sections">
              <button class="nav-tab active" data-tab="map" type="button">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6z"/><path d="M9 4v14M15 6v14"/></svg>
                <span>Map</span>
              </button>
              <button class="nav-tab" data-tab="house" type="button">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M3 10l9-6 9 6"/><path d="M5 10v9h14v-9"/><path d="M9 19v-6h6v6"/></svg>
                <span>House</span>
              </button>
              <button class="nav-tab" data-tab="people" type="button">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><circle cx="9" cy="8" r="3.5"/><path d="M3 19c0-3.3 2.7-5 6-5s6 1.7 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14c2.4.3 4.5 1.7 4.5 4.5"/></svg>
                <span>People</span>
              </button>
              <button class="nav-tab" data-tab="houses" type="button">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M12 9v8"/></svg>
                <span>Houses</span>
              </button>
              <button class="nav-tab" data-tab="word" type="button">
                <span class="nav-badge" id="word-badge"></span>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M6 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M8 9h7M8 13h7M8 17h4"/></svg>
                <span>Word</span>
              </button>
            </nav>
          </div>
        </section>

        <!-- SLIDE-OVER DOSSIER / MODAL DRAWER -->
        <div id="drawer-backdrop" class="drawer-backdrop">
          <div class="drawer-sheet" id="drawer-sheet" role="dialog" aria-modal="true"></div>
        </div>
        <input id="import-save-input" type="file" accept=".json,application/json" hidden />
      </div>
    `;
  }

  private initCanvases(): void {
    const menuCanvas = this.el<HTMLCanvasElement>('#menu-canvas');
    this.menuScene = new MenuSceneRenderer(menuCanvas, './assets');
    this.menuScene.setOptions({ theme: this.settings.theme, reducedMotion: this.settings.reducedMotion, active: true });
    this.menuScene.start();

    const mapCanvas = this.el<HTMLCanvasElement>('#map-canvas');
    this.mapView = new ScrollMapView(mapCanvas, (ev) => this.handleMapEvent(ev));
    this.mapView.setState({ theme: this.settings.theme, reducedMotion: this.settings.reducedMotion });
  }

  private bindGlobalEvents(): void {
    const onResize = () => {
      this.menuScene?.resize();
      this.mapView?.resize();
      this.updateMapScaleBar();
      if (this.screen === 'game') this.renderActiveTab();
    };
    window.addEventListener('resize', onResize);

    // Main menu actions
    this.el('#btn-menu-theme').addEventListener('click', () => this.toggleTheme());
    this.el('#btn-continue').addEventListener('click', () => void this.continueOrQuickStart());
    this.el('#btn-new-world').addEventListener('click', () => {
      this.renderNewWorldScreen();
      this.goScreen('new');
    });
    this.el('#btn-open-saves').addEventListener('click', () => this.openSavesModal());
    this.el('#btn-open-settings').addEventListener('click', () => this.openSettingsModal());

    // New World actions
    this.el('#btn-new-back').addEventListener('click', () => this.goScreen('menu'));
    this.el('#btn-roll-seed').addEventListener('click', () => {
      this.seedText = randomSeedText();
      this.el<HTMLInputElement>('#seed-input').value = this.seedText;
      this.previewCurrentSeed();
    });
    let seedDebounce: number | null = null;
    this.el<HTMLInputElement>('#seed-input').addEventListener('input', (e) => {
      this.seedText = (e.target as HTMLInputElement).value;
      if (seedDebounce !== null) window.clearTimeout(seedDebounce);
      seedDebounce = window.setTimeout(() => this.previewCurrentSeed(), 220);
    });
    this.el('#btn-enter-world').addEventListener('click', () => this.startNewWorld());

    // HUD controls
    this.el('#btn-hud-house').addEventListener('click', () => this.setTab('house'));
    this.el('#btn-hud-theme').addEventListener('click', () => this.toggleTheme());
    this.el('#btn-hud-saves').addEventListener('click', () => this.openSavesModal());
    this.el('#btn-hud-menu').addEventListener('click', () => {
      this.setSpeed(0);
      void this.autosaveNow();
      this.refreshMenuButtons();
      this.goScreen('menu');
    });
    this.el('#btn-step-xun').addEventListener('click', () => {
      this.setSpeed(0);
      const r = this.session.run(1, this.stops);
      this.onWorldAdvanced();
      if (r.stopped) this.openMoment(r.stopped);
    });
    this.el('#btn-open-until').addEventListener('click', () => this.openUntilModal());

    this.root.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((btn) => {
      btn.addEventListener('click', () => this.setSpeed(Number(btn.dataset.speed) as SimSpeed));
    });

    // Tab switches (both phone bottom nav and landscape top tabs)
    this.root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => this.setTab(btn.dataset.tab as TabName));
    });

    // Map zoom/recenter controls
    this.el('#btn-map-zin').addEventListener('click', () => {
      this.mapView?.zoomBy(1.25);
      this.updateMapScaleBar();
    });
    this.el('#btn-map-zout').addEventListener('click', () => {
      this.mapView?.zoomBy(0.8);
      this.updateMapScaleBar();
    });
    this.el('#btn-map-home').addEventListener('click', () => {
      const snap = this.session.snapshot();
      if (snap) this.visitSettlement(this.mapDestination(snap));
    });
    this.el('#btn-map-fit').addEventListener('click', () => {
      this.mapView?.fitToKnown();
      this.updateMapScaleBar();
    });

    // People tab filters
    this.el('#seg-ours').addEventListener('click', () => {
      this.peopleScope = 'ours';
      this.renderPeopleTab();
    });
    this.el('#seg-known').addEventListener('click', () => {
      this.peopleScope = 'known';
      this.renderPeopleTab();
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-pfilter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.peopleFilter = btn.dataset.pfilter as typeof this.peopleFilter;
        this.root.querySelectorAll<HTMLButtonElement>('[data-pfilter]').forEach((b) => b.classList.toggle('active', b === btn));
        this.renderPeopleTab();
      });
    });
    this.el<HTMLInputElement>('#people-search').addEventListener('input', (e) => {
      this.peopleSearch = (e.target as HTMLInputElement).value.trim().toLowerCase();
      this.renderPeopleTab();
    });

    // Word tab filters
    this.root.querySelectorAll<HTMLButtonElement>('[data-wfilter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.wordFilter = btn.dataset.wfilter as typeof this.wordFilter;
        this.root.querySelectorAll<HTMLButtonElement>('[data-wfilter]').forEach((b) => b.classList.toggle('active', b === btn));
        this.renderWordTab();
      });
    });

    // Drawer backdrop dismiss & Escape key
    this.el('#drawer-backdrop').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.closeDrawer();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.drawerKind) this.closeDrawer();
      if (this.screen === 'game' && !this.drawerKind && e.key === ' ' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        this.setSpeed(this.speed === 0 ? 1 : 0);
      }
    });

    // Import save file picker
    this.el<HTMLInputElement>('#import-save-input').addEventListener('change', (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const text = String(reader.result ?? '');
          const snap = await this.session.importSaveAny(text);
          void this.autosaveNow();
          this.closeDrawer();
          this.enterLoadedWorld(snap);
          this.showToast(`Loaded ${snap.ownHouse?.name ?? 'Chronicle'} · Year ${snap.year}`);
        } catch (err) {
          this.showToast(err instanceof Error ? err.message : 'Could not read save file.');
        }
      };
      reader.readAsText(file);
      (e.target as HTMLInputElement).value = '';
    });
  }

  private el<T extends HTMLElement = HTMLElement>(selector: string): T {
    const node = this.root.querySelector<T>(selector);
    if (!node) throw new Error(`Missing required UI element: ${selector}`);
    return node;
  }

  private showToast(msg: string): void {
    const toast = this.el('#toast');
    toast.textContent = msg;
    toast.classList.add('show');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2600);
  }

  private applySettingsToDom(): void {
    const shell = this.el('#app-shell');
    shell.setAttribute('data-scroll-theme', this.settings.theme);
    shell.classList.toggle('reduced-motion', this.settings.reducedMotion);

    const isNight = this.settings.theme === 'night';
    this.el('#menu-theme-icon').textContent = isNight ? '☾' : '☀';
    this.el('#menu-theme-label').textContent = isNight ? 'Night Lantern' : 'Day Scroll';
    this.el('#btn-hud-theme').textContent = isNight ? '☾' : '☀';

    this.menuScene?.setOptions({ theme: this.settings.theme, reducedMotion: this.settings.reducedMotion });
    this.mapView?.setState({ theme: this.settings.theme, reducedMotion: this.settings.reducedMotion });
  }

  private toggleTheme(): void {
    this.settings.theme = this.settings.theme === 'day' ? 'night' : 'day';
    saveSettings(this.settings, this.store);
    this.applySettingsToDom();
  }

  private goScreen(name: ScreenName): void {
    this.screen = name;
    (['menu', 'new', 'story', 'game'] as const).forEach((s) => {
      this.el(`#screen-${s}`).classList.toggle('active', s === name);
    });
    this.menuScene?.setOptions({ active: name === 'menu' });
    if (name === 'menu') {
      this.setSpeed(0);
      this.menuScene?.resize();
      this.refreshMenuButtons();
    } else if (name === 'game') {
      window.setTimeout(() => {
        this.mapView?.resize();
        this.updateMapScaleBar();
      }, 30);
    }
  }

  private refreshMenuButtons(): void {
    const slots = listSaveSlots(this.store);
    this.el('#menu-saves-count').textContent = String(slots.length);
    const latest = slots[0];
    if (latest) {
      this.el('#continue-title').textContent = 'Continue Chronicle';
      this.el('#continue-meta').textContent = `${latest.seedLabel} · Year ${latest.year} · ${latest.houseName}`;
    } else {
      this.el('#continue-title').textContent = 'Begin Chronicle';
      this.el('#continue-meta').textContent = 'A new world · the seed chooses your family';
    }
  }

  private async continueOrQuickStart(): Promise<void> {
    const slots = listSaveSlots(this.store);
    if (slots.length > 0) {
      const payload = getSaveSlotPayload(slots[0].id, this.store);
      if (payload) {
        try {
          const snap = await this.session.importSaveAny(payload);
          this.enterLoadedWorld(snap);
          return;
        } catch {
          this.showToast('Saved scroll was unreadable; starting fresh.');
        }
      }
    }
    void this.beginNew(randomSeedText());
  }

  /** Begin a world the way a game begins: years run, the seed picks the family, its story is told (docs/16). */
  private async beginNew(seed: string): Promise<void> {
    if (this.beginning) return;
    this.beginning = true;
    const enter = this.el<HTMLButtonElement>('#btn-story-enter');
    enter.disabled = true;
    this.el('#story-title').textContent = 'The World Turns';
    this.el('#story-enter-title').textContent = 'Please wait';
    this.el('#story-enter-meta').textContent = `Seed ${seed}`;
    this.el('#story-lines').innerHTML = '';
    this.goScreen('story');
    try {
      const begun = await this.session.beginWorld(seed, (year, of) => {
        this.el('#story-progress').textContent = `The world turns… year ${year} of ${of}`;
      });
      const snap = begun.snap;
      // First the world as the family knows it (docs/17 §2), then the family's own story.
      let scroll = this.session.worldScrollOf();
      let story = begun.story;
      const hasKey = Boolean(this.sessionEnv.OPENROUTER_API_KEY || this.sessionEnv.NANOGPT_API_KEY);
      if (this.settings.voiceMode === 'model' && hasKey) {
        this.el('#story-progress').textContent = 'A scribe sets down the world and your family as they know them…';
        ({ scroll, story } = await this.session.writeWorldWritings({ env: this.sessionEnv }));
      }
      this.renderWorldScroll(scroll, snap.seedLabel);
      enter.disabled = false;
      enter.onclick = () => {
        this.renderStory(story, snap.seedLabel);
        this.root.querySelector('#screen-story .scroll-body')?.scrollTo(0, 0);
        enter.onclick = () => {
          void this.autosaveNow();
          this.enterLoadedWorld(snap);
          this.showToast(`You are of ${snap.ownHouse?.name ?? 'your house'}.`);
        };
      };
    } finally {
      this.beginning = false;
    }
  }

  /** The world scroll: the world as the family knows it, told before its own story. */
  private renderWorldScroll(scroll: WorldScroll | null, seedLabel: string): void {
    this.el('#story-title').textContent = scroll?.text.title ?? 'The World';
    this.el('#story-progress').textContent = `Seed ${seedLabel} · as the ${scroll?.facts.house ?? 'family'} know it`;
    this.el('#story-lines').innerHTML = (scroll?.text.paragraphs ?? []).map((l) => `<p class="story-line">${escapeHtml(l)}</p>`).join('');
    this.el('#story-enter-title').textContent = scroll ? `Read on: the ${scroll.facts.house}` : 'Read on';
    this.el('#story-enter-meta').textContent = scroll ? `Year ${scroll.year}` : '';
  }

  private renderStory(story: HouseStory | null, seedLabel: string): void {
    this.el('#story-title').textContent = story ? (story.title ?? story.name) : 'Your House';
    this.el('#story-progress').textContent = `Seed ${seedLabel}`;
    this.el('#story-lines').innerHTML = storyByline(story) + (story?.lines ?? []).map((l) => `<p class="story-line">${escapeHtml(l)}</p>`).join('');
    this.el('#story-enter-title').textContent = story ? `Enter as ${story.name}` : 'Enter the World';
    this.el('#story-enter-meta').textContent = story ? `Year ${story.year}` : '';
  }

  private previewCurrentSeed(): void {
    this.seedPreview = this.session.previewSeed(this.seedText);
    this.renderNewWorldScreen();
  }

  private renderNewWorldScreen(): void {
    if (!this.seedPreview) this.seedPreview = this.session.previewSeed(this.seedText);
    const prev = this.seedPreview;
    this.el('#seed-summary').textContent =
      `Seed "${prev.seedLabel}" · ${prev.countyCount} counties across ${prev.regionCount} circuits · ${prev.houses.length} houses at the start. Laws of cultivation remain hidden until observed.`;
    this.el('#enter-world-title').textContent = 'Begin';
    this.el('#enter-world-meta').textContent = `Seed ${prev.seedLabel}`;
  }

  private startNewWorld(): void {
    void this.beginNew(this.seedText);
  }

  private enterLoadedWorld(snap: GameSnapshot): void {
    this.setSpeed(0);
    this.activeMapLayerId = null;
    this.selectedCounty = null;
    this.selectedPersonId = snap.roster[0]?.id ?? snap.knownPeople[0]?.id ?? null;
    this.selectedHouseId = snap.knownHouses.find((h) => !h.ours)?.id ?? snap.ownHouse?.id ?? null;
    this.selectedWordId = snap.heard[0]?.id ?? null;
    this.lastSeenWordCount = snap.heard.length;

    this.goScreen('game');
    this.setTab('map');
    this.mapView?.resize();
    this.syncMapState(true);
    this.renderHud();
    this.renderActiveTab();
  }

  private setSpeed(next: SimSpeed): void {
    this.speed = next;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.root.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.speed) === next);
    });
    if (next > 0) {
      const cfg = SPEED_INTERVAL_MS[next];
      this.timerId = window.setInterval(() => {
        if (this.screen !== 'game' || !this.session.hasWorld()) {
          this.setSpeed(0);
          return;
        }
        const r = this.session.run(cfg.steps, this.stops);
        this.onWorldAdvanced();
        if (r.stopped) {
          this.resumeSpeed = next;
          this.setSpeed(0);
          this.openMoment(r.stopped);
        }
      }, cfg.ms);
    }
  }

  private onWorldAdvanced(): void {
    const snap = this.session.snapshot();
    if (!snap) return;
    if (snap.xun === 0) void this.autosaveNow();
    this.renderHud();
    this.syncMapState(false);
    this.renderActiveTab();
    if (this.drawerKind === 'person' && this.selectedPersonId !== null) this.renderPersonDrawer(this.selectedPersonId);
    if (this.drawerKind === 'house' && this.selectedHouseId !== null) this.renderHouseDrawer(this.selectedHouseId);
  }

  private setTab(next: TabName): void {
    this.tab = next;
    this.root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === next);
    });
    (['map', 'house', 'people', 'houses', 'word'] as const).forEach((t) => {
      this.el(`#tab-${t}`).classList.toggle('active', t === next);
    });
    if (next === 'word') {
      const snap = this.session.snapshot();
      if (snap) this.lastSeenWordCount = snap.heard.length;
      this.updateWordBadge();
    }
    this.renderActiveTab();
    if (next === 'map') {
      window.setTimeout(() => {
        this.mapView?.resize();
        this.updateMapScaleBar();
      }, 20);
    }
  }

  private renderHud(): void {
    const snap = this.session.snapshot();
    if (!snap) return;
    const h = snap.ownHouse;
    this.el('#hud-house-chop').textContent = houseChop(h?.name ?? '道');
    if (h?.colour) {
      this.el('#hud-house-chop').style.color = h.colour;
      this.el('#hud-house-chop').style.borderColor = h.colour;
    }
    this.el('#hud-house-name').textContent = h?.name ?? `House ${snap.houseId}`;
    this.el('#hud-date').textContent = `Year ${snap.year} · ${solarTermName(snap.term)}`;
    this.updateWordBadge();

    const endedBanner = this.el('#ended-banner');
    if (h?.ended) {
      this.setSpeed(0);
      const survivors = this.session.getActiveHouses();
      endedBanner.hidden = false;
      endedBanner.innerHTML = `
        <span><strong>${escapeHtml(h.name)}</strong> has ended in Year ${snap.year}.</span>
        ${
          survivors.length > 0
            ? `<button class="inline-link-chip" id="btn-follow-survivor" type="button">Follow ${escapeHtml(survivors[0].name)} →</button>`
            : `<button class="inline-link-chip" id="btn-ended-new" type="button">Begin New World</button>`
        }
      `;
      endedBanner.querySelector('#btn-follow-survivor')?.addEventListener('click', () => {
        this.session.followHouse(survivors[0].id);
        this.enterLoadedWorld(this.session.snapshot()!);
        this.showToast(`Now following ${survivors[0].name}`);
      });
      endedBanner.querySelector('#btn-ended-new')?.addEventListener('click', () => this.goScreen('new'));
    } else {
      endedBanner.hidden = true;
    }
  }

  private updateWordBadge(): void {
    const snap = this.session.snapshot();
    const unread = snap ? Math.max(0, snap.heard.length - this.lastSeenWordCount) : 0;
    const show = unread > 0 && this.tab !== 'word';
    this.el('#word-badge').classList.toggle('show', show);
    this.el('#top-word-dot').classList.toggle('show', show);
  }

  private renderActiveTab(): void {
    if (this.tab === 'map') this.renderMapChrome();
    else if (this.tab === 'house') this.renderHouseTab();
    else if (this.tab === 'people') this.renderPeopleTab();
    else if (this.tab === 'houses') this.renderHousesTab();
    else if (this.tab === 'word') this.renderWordTab();
  }

  // =========================================================================
  // TAB 1: MAP (Driven strictly by Geography + MapProjection -> MapEvent)
  // =========================================================================
  // Some starting houses lost their land during the opening history.
  // Never identify a watched village as a seat in that case.
  private mapDestination(snap: GameSnapshot): number | undefined {
    const seat = snap.ownHouse?.seat;
    if (seat != null && snap.projection.knowledge[seat] >= 2) return seat;
    return snap.projection.settlements.find(s => snap.projection.knowledge[s.county] === 3)?.county;
  }

  private visitSettlement(county?: number): void {
    this.selectedCounty = null;
    this.el('#county-sheet').classList.remove('open');
    this.activeMapLayerId = null;
    this.syncMapState(false);
    this.renderMapChrome();
    this.mapView?.visitSettlement(county);
  }

  private syncMapState(fitCamera: boolean): void {
    const snap = this.session.snapshot();
    const geo = this.session.getGeography();
    if (!snap || !geo || !this.mapView) return;
    const seat = snap.ownHouse?.seat;
    const destination = this.mapDestination(snap);
    const home = this.el('#btn-map-home');
    home.hidden = destination == null;
    home.textContent = destination === seat ? '⌂' : '◉';
    home.title = destination === seat ? 'Visit family seat' : 'View watched settlement';
    home.setAttribute('aria-label', home.title);
    this.mapView.setState({
      geo,
      projection: snap.projection,
      home: snap.ownHouse?.seat ?? null,
      theme: this.settings.theme,
      activeLayerId: this.activeMapLayerId,
      selectedCounty: this.selectedCounty,
    });
    if (fitCamera) this.mapView.fitToKnown();
    this.updateMapScaleBar();
  }

  private updateMapScaleBar(): void {
    if (!this.mapView) return;
    const { totalLi, barPx } = this.mapView.getScaleBarLi();
    const ticks = this.el('#map-scale-ticks');
    const line = this.el('#map-scale-line');
    const half = totalLi / 2;
    ticks.innerHTML = `<span>0</span><span>${half}</span><span>${totalLi} li</span>`;
    line.style.width = `${barPx}px`;
  }

  private renderMapChrome(): void {
    const snap = this.session.snapshot();
    if (!snap) return;
    const modeBar = this.el('#map-mode-bar');
    const modes: { id: string | null; label: string }[] = [
      { id: null, label: 'Terrain' },
      { id: 'political', label: 'Political' },
      ...snap.projection.layers.map((l) => ({ id: l.id, label: l.label })),
    ];
    modeBar.innerHTML = modes
      .map(
        (m) =>
          `<button class="map-mode-pill ${this.activeMapLayerId === m.id ? 'active' : ''}" data-layer="${m.id ?? ''}" type="button">${escapeHtml(m.label)}</button>`,
      )
      .join('');
    modeBar.querySelectorAll<HTMLButtonElement>('[data-layer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.layer || null;
        this.activeMapLayerId = val;
        this.syncMapState(false);
        this.renderMapChrome();
      });
    });

    const legendEl = this.el('#map-legend');
    const activeLayer = this.activeMapLayerId
      ? snap.projection.layers.find((l) => l.id === this.activeMapLayerId) ?? null
      : null;
    if (activeLayer && activeLayer.legend.length > 0) {
      legendEl.hidden = false;
      legendEl.innerHTML = activeLayer.legend
        .slice(0, 6)
        .map((item) => `<span class="legend-chip">${escapeHtml(item.label)}</span>`)
        .join('');
    } else {
      legendEl.hidden = true;
    }

    if (this.selectedCounty !== null) {
      this.renderCountySheet(this.selectedCounty);
    }
  }

  private handleMapEvent(ev: MapEvent): void {
    if (ev.type === 'cameraIdle') {
      this.updateMapScaleBar();
      return;
    }
    if (ev.type === 'countyTap' || ev.type === 'settlementTap') {
      const cid = ev.type === 'countyTap' ? ev.county : ev.settlement;
      this.selectedCounty = cid;
      this.syncMapState(false);
      this.renderCountySheet(cid);
      return;
    }
    if (ev.type === 'moverTap') {
      const pv = this.session.getPersonView(ev.mover);
      if (pv) {
        this.openPerson(ev.mover);
      } else {
        this.showToast('A travelling cultivator passing through watched territory.');
      }
    }
  }

  private renderCountySheet(countyId: number): void {
    const snap = this.session.snapshot();
    if (!snap) return;
    const sheet = this.el('#county-sheet');
    const proj = snap.projection;
    const k = proj.knowledge[countyId] ?? 0;
    const settlement = proj.settlements.find((s) => s.county === countyId) ?? null;
    const ownerId = proj.owners[countyId];
    const owner = ownerId !== null && ownerId !== undefined ? proj.factions.find((f) => f.id === ownerId) ?? null : null;
    const omens = proj.omens.filter((o) => o.county === countyId);
    const movers = proj.movers.filter((m) => m.path.includes(countyId));
    const localHeard = snap.heard.filter((h) => h.county === countyId).slice(0, 2);

    const title = k === 0 ? 'Uncharted Land' : settlement?.name ?? `County ${countyId}`;
    const sub =
      k === 0
        ? KNOWLEDGE_LABELS[0]
        : `${KNOWLEDGE_LABELS[k]}${settlement ? ` · ${SETTLEMENT_LABELS[settlement.kind]} · ~${formatPopulation(settlement.population)} mortals` : ''}`;

    const layerRows =
      k > 0
        ? proj.layers
            .map((layer) => {
              const v = layer.values[countyId];
              if (v === null || v === undefined) return '';
              return `<span class="meta-pill">${escapeHtml(layer.label)}: <strong>${escapeHtml(String(v))}</strong></span>`;
            })
            .filter(Boolean)
            .join('')
        : '';

    sheet.innerHTML = `
      <div class="county-sheet-head">
        <div>
          <div class="serif county-sheet-title">${escapeHtml(title)}</div>
          <div class="county-sheet-sub">${escapeHtml(sub)}</div>
        </div>
        <button class="icon-back close-mini" id="btn-close-county" type="button" aria-label="Close">✕</button>
      </div>
      ${
        k === 0
          ? `<p class="county-note">No one of your house has travelled here or brought back credible word of who holds this land.</p>`
          : `
            <div class="chip-wrap">
              ${owner ? `<button class="inline-link-chip" data-open-house="${owner.id}" type="button">Held by <strong style="color:${escapeHtml(owner.colour)}">${escapeHtml(owner.name)}</strong> →</button>` : `<span class="meta-pill">Unclaimed wilderness</span>`}
              ${k >= 2 && settlement && settlement.population > 0 && settlement.kind !== 'ruin' ? '<button class="inline-link-chip" id="btn-visit-settlement" type="button">View settlement →</button>' : ''}
              ${layerRows}
            </div>
            ${
              omens.length > 0
                ? `<div class="county-omens">${omens.map((o) => `<span class="omen-badge">✦ ${escapeHtml(OMEN_LABELS[o.kind])}</span>`).join('')}</div>`
                : ''
            }
            ${
              movers.length > 0
                ? `<div class="chip-wrap">${movers
                    .map((m) => {
                      const known = this.session.getPersonView(m.id);
                      return known
                        ? `<button class="inline-link-chip" data-open-person="${m.id}" type="button">Traveller: <strong>${escapeHtml(known.name)}</strong> →</button>`
                        : `<span class="meta-pill">Unidentified traveller on the road</span>`;
                    })
                    .join('')}</div>`
                : ''
            }
            ${
              localHeard.length > 0
                ? `<div class="county-heard">${localHeard
                    .map(
                      (h) =>
                        `<button class="mini-heard-row" data-open-word="${h.id}" type="button"><strong>Yr ${h.year}:</strong> ${escapeHtml(h.text)}</button>`,
                    )
                    .join('')}</div>`
                : ''
            }
          `
      }
    `;
    sheet.classList.add('open');

    sheet.querySelector('#btn-visit-settlement')?.addEventListener('click', () => this.visitSettlement(countyId));
    sheet.querySelector('#btn-close-county')?.addEventListener('click', () => {
      this.selectedCounty = null;
      sheet.classList.remove('open');
      this.syncMapState(false);
    });
    this.bindInlineLinks(sheet);
  }

  // =========================================================================
  // TAB 2: HOUSE (Our Followed House)
  // =========================================================================
  private renderHouseTab(): void {
    const snap = this.session.snapshot();
    if (!snap || !snap.ownHouse) return;
    const h = snap.ownHouse;
    this.el('#house-banner-name').textContent = h.name;
    this.el('#house-banner-sub').textContent = `${HOUSE_KIND_LABELS[h.kind]} · Year ${snap.year}`;

    const settlementMap = new Map(snap.projection.settlements.map((s) => [s.county, s.name]));
    const seatName = h.seat !== null ? settlementMap.get(h.seat) ?? `County ${h.seat}` : 'No fixed seat';
    const prov = formatProvision(h.provision ?? 0);
    const strongest = formatRealm(h.strongest);
    const formalTies = snap.knownHouses.filter((o) => !o.ours && o.relation !== null);
    const body = this.el('#house-body');

    body.innerHTML = `
      <div class="info-panel">
        <div class="house-hero-row">
          <span class="seal-chop house-hero-chop" style="color:${escapeHtml(h.colour)};border-color:${escapeHtml(h.colour)};">${escapeHtml(houseChop(h.name))}</span>
          <div class="house-hero-meta">
            <div class="serif house-hero-name">${escapeHtml(h.name)}</div>
            <div class="muted-line">${escapeHtml(HOUSE_KIND_LABELS[h.kind])} · Seat: ${
              h.seat !== null
                ? `<button class="inline-text-link" data-focus-county="${h.seat}" type="button">${escapeHtml(seatName)}</button>`
                : escapeHtml(seatName)
            }</div>
            <div class="muted-line">Succession: <strong>${h.succession ? escapeHtml(SUCCESSION_LABELS[h.succession]) : 'Custom'}</strong></div>
          </div>
        </div>

        <div class="kpi-grid">
          <div class="kpi-cell">
            <div class="kpi-lbl">Members</div>
            <div class="kpi-val">${h.members ?? snap.roster.length}</div>
          </div>
          <div class="kpi-cell">
            <div class="kpi-lbl">Spirit Stones</div>
            <div class="kpi-val">${h.stones ?? 0}</div>
          </div>
          <div class="kpi-cell">
            <div class="kpi-lbl">Counties</div>
            <div class="kpi-val">${h.counties.length}</div>
          </div>
        </div>

        <div class="provision-block">
          <div class="provision-head">
            <span>Provisions &amp; Stores</span>
            <strong>${escapeHtml(prov.label)}</strong>
          </div>
          <div class="provision-track">
            <div class="provision-fill tone-${prov.tone}" style="width:${prov.pct}%"></div>
          </div>
        </div>

        <div class="ink-divider"></div>

        <div class="meta-table">
          <div class="meta-row">
            <span class="meta-key">Greatest Height</span>
            <span><span class="realm-pill ${strongest.badgeClass}">${escapeHtml(strongest.text)}</span></span>
          </div>
          <div class="meta-row">
            <span class="meta-key">Head of House</span>
            <span>${h.head ? `<button class="inline-link-chip" data-open-person="${h.head.id}" type="button">${escapeHtml(h.head.name)} · ${escapeHtml(formatRealm(h.head.realm).short)} →</button>` : '<span class="muted-line">Vacant / Council</span>'}</span>
          </div>
          <div class="meta-row">
            <span class="meta-key">Named Heir</span>
            <span>${h.heir ? `<button class="inline-link-chip" data-open-person="${h.heir.id}" type="button">${escapeHtml(h.heir.name)} →</button>` : '<span class="muted-line">None named</span>'}</span>
          </div>
        </div>
      </div>

      <div class="section-title">Our Story</div>
      <div class="info-panel">
        ${(this.session.storyOfHouse()?.lines ?? []).map((l) => `<p class="story-line">${escapeHtml(l)}</p>`).join('')}
      </div>

      ${this.headOrdersHtml(h)}

      ${(() => {
        const recent = this.session.recentMoments().slice(0, 8);
        return recent.length
          ? `<div class="section-title">Lately in the House</div>
      <div class="info-panel">${recent.map((m) => `<div class="meta-row"><span class="muted-line">Year ${m.year}</span><span>${escapeHtml(m.text)}</span></div>`).join('')}</div>`
          : '';
      })()}

      ${(() => {
        const st = this.session.startingStoryOf();
        return st && st.by === 'model'
          ? `<div class="section-title">How It Began</div>
      <details class="info-panel">
        <summary class="serif" style="cursor:pointer;font-weight:700;">${escapeHtml(st.title ?? st.name)} · Year ${st.year}</summary>
        ${storyByline(st)}${st.lines.map((l) => `<p class="story-line">${escapeHtml(l)}</p>`).join('')}
      </details>`
          : '';
      })()}

      ${(() => {
        const sc = this.session.worldScrollOf();
        return sc
          ? `<div class="section-title">The World Scroll</div>
      <details class="info-panel">
        <summary class="serif" style="cursor:pointer;font-weight:700;">${escapeHtml(sc.text.title)} · Year ${sc.year}</summary>
        ${sc.text.paragraphs.map((l) => `<p class="story-line">${escapeHtml(l)}</p>`).join('')}
      </details>`
          : '';
      })()}

      <div class="section-title">Held Territory (${h.counties.length})</div>
      <div class="info-panel">
        ${
          h.counties.length > 0
            ? `<div class="chip-wrap">${h.counties
                .map((cid) => {
                  const nm = settlementMap.get(cid) ?? `County ${cid}`;
                  const isSeat = cid === h.seat;
                  return `<button class="inline-link-chip" data-focus-county="${cid}" type="button">${isSeat ? '★ ' : ''}${escapeHtml(nm)} →</button>`;
                })
                .join('')}</div>`
            : `<p class="muted-line">This house holds no county seats at present.</p>`
        }
      </div>

      <div class="section-title">Formal Relations (${formalTies.length})</div>
      <div class="info-panel">
        ${
          formalTies.length > 0
            ? `<div class="stack-list">${formalTies
                .map((o) => {
                  const st = formatStanding(o.standing);
                  return `
                    <button class="compact-row" data-open-house="${o.id}" type="button">
                      <span><strong style="color:${escapeHtml(o.colour)}">■</strong> ${escapeHtml(o.name)}</span>
                      <span class="chip-inline-group">
                        <span class="rel-badge rel-${o.relation}">${escapeHtml(RELATION_LABELS[o.relation!])}</span>
                        <span class="muted-line">${escapeHtml(st.text)}</span>
                      </span>
                    </button>
                  `;
                })
                .join('')}</div>`
            : `<p class="muted-line">No formal wars, alliances, truces, or marriages on record right now.</p>`
        }
      </div>

      <div class="observer-note">
        <strong>The Head's Seat:</strong> You decide what the head of <em>${escapeHtml(h.name)}</em> decides: the council's course, the heir, who is kept. Others remember what you choose. When the head dies, you go on as the next.
      </div>
    `;
    this.bindInlineLinks(body);
    this.bindHeadOrders(body);
  }

  // =========================================================================
  // TAB 3: PEOPLE (rosterOf + peopleKnownTo + personView + Voice)
  // =========================================================================
  private renderPeopleTab(): void {
    const snap = this.session.snapshot();
    if (!snap) return;

    this.el('#seg-ours').textContent = `Our House (${snap.roster.length})`;
    this.el('#seg-known').textContent = `Known Outsiders (${snap.knownPeople.length})`;
    this.el('#seg-ours').classList.toggle('active', this.peopleScope === 'ours');
    this.el('#seg-known').classList.toggle('active', this.peopleScope === 'known');

    const houseNames = new Map(snap.knownHouses.map((h) => [h.id, h.name]));
    const sourceList = this.peopleScope === 'ours' ? snap.roster : snap.knownPeople;

    const filtered = sourceList.filter((p) => {
      if (this.peopleFilter === 'cultivator' && !p.realm.farBeyond && (p.realm.realm === null || p.realm.realm < 1)) return false;
      if (this.peopleFilter === 'away' && p.away === null) return false;
      if (this.peopleFilter === 'living' && p.alive === false) return false;
      if (this.peopleSearch && !p.name.toLowerCase().includes(this.peopleSearch)) return false;
      return true;
    });

    const listEl = this.el('#people-list');
    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="empty-state">No people match this filter yet.</div>`;
    } else {
      listEl.innerHTML = filtered
        .map((p) => this.renderPersonCardHtml(p, houseNames))
        .join('');
      listEl.querySelectorAll<HTMLButtonElement>('[data-person-id]').forEach((btn) => {
        btn.addEventListener('click', () => this.openPerson(Number(btn.dataset.personId)));
      });
    }

    // Landscape master-detail auto-selection
    if (isLandscapeViewport()) {
      const targetId =
        this.selectedPersonId !== null && filtered.some((p) => p.id === this.selectedPersonId)
          ? this.selectedPersonId
          : filtered[0]?.id ?? null;
      this.selectedPersonId = targetId;
      this.el('#people-detail').innerHTML = targetId !== null ? this.renderPersonDetailHtml(targetId) : `<div class="empty-state">Select a person to inspect what your house knows of them.</div>`;
      this.bindInlineLinks(this.el('#people-detail'));
    }
  }

  private renderPersonCardHtml(p: PersonCard, houseNames: Map<number, string>): string {
    const realm = formatRealm(p.realm);
    const sel = isLandscapeViewport() && p.id === this.selectedPersonId;
    const roleTag = p.role && p.role !== 'member' ? ROLE_LABELS[p.role] : null;
    const houseLabel = p.ours
      ? roleTag ?? 'House Member'
      : p.houseKnown && p.house !== null
        ? houseNames.get(p.house) ?? `House #${p.house}`
        : p.houseKnown
          ? 'Unaligned'
          : 'House Unknown';
    const lifeTag = p.alive === false ? ' · Deceased' : p.alive === null ? ' · Fate Unknown' : p.age !== null ? ` · Age ${p.age}` : '';
    const awayTag = p.away === 'journey' ? ' · On Road' : p.away === 'secluded' ? ' · Secluded' : '';

    return `
      <button class="person-card ${sel ? 'selected-card' : ''} ${p.alive === false ? 'is-dead' : ''}" data-person-id="${p.id}" type="button">
        <div class="portrait-slot" aria-hidden="true">
          <span class="portrait-glyph">${escapeHtml(houseChop(p.name))}</span>
        </div>
        <div class="person-card-body">
          <div class="person-card-top">
            <span class="person-name">${escapeHtml(p.name)}</span>
            <span class="realm-pill ${realm.badgeClass}">${escapeHtml(realm.short)}</span>
          </div>
          <div class="person-sub">${escapeHtml(houseLabel)}${escapeHtml(lifeTag)}${escapeHtml(awayTag)}</div>
        </div>
      </button>
    `;
  }

  private renderPersonDetailHtml(personId: number): string {
    const pv = this.session.getPersonView(personId);
    const snap = this.session.snapshot();
    if (!pv || !snap) return `<div class="empty-state">Your house holds no record of this person.</div>`;

    const realm = formatRealm(pv.realm);
    const houseNames = new Map(snap.knownHouses.map((h) => [h.id, h.name]));
    const personNames = new Map<number, string>([
      ...snap.roster.map((c) => [c.id, c.name] as [number, string]),
      ...snap.knownPeople.map((c) => [c.id, c.name] as [number, string]),
      ...pv.ties.map((t) => [t.person, t.name] as [number, string]),
    ]);
    const hName = pv.houseKnown && pv.house !== null ? houseNames.get(pv.house) ?? `House #${pv.house}` : pv.houseKnown ? 'Unaligned' : 'Unknown';
    const lifeText = pv.alive === false ? 'Deceased' : pv.alive === null ? 'Fate Unknown' : pv.age !== null ? `Living · Age ${pv.age}` : 'Living · Age Unknown';

    const canSpeak = pv.alive !== false && (snap.ownHouse?.head !== null || snap.roster.length > 0);

    return `
      <div class="dossier-wrap">
        <div class="dossier-header-card">
          <div class="portrait-slot portrait-lg" aria-hidden="true">
            <span class="portrait-glyph">${escapeHtml(houseChop(pv.name))}</span>
            <span class="portrait-caption">Portrait slot</span>
          </div>
          <div class="dossier-head-info">
            <h3 class="serif dossier-name">${escapeHtml(pv.name)}</h3>
            <div class="muted-line">${escapeHtml(lifeText)}${pv.role ? ` · ${escapeHtml(ROLE_LABELS[pv.role])}` : ''}${pv.away ? ` · ${pv.away === 'secluded' ? 'In Seclusion' : 'On a Journey'}` : ''}</div>
            <div class="dossier-house-line">
              ${
                pv.houseKnown && pv.house !== null
                  ? `<button class="inline-link-chip" data-open-house="${pv.house}" type="button">${escapeHtml(hName)} →</button>`
                  : `<span class="meta-pill">${escapeHtml(hName)}</span>`
              }
            </div>
            ${
              pv.marks.length > 0
                ? `<div class="chip-wrap marks-row">${pv.marks.map((m) => `<span class="mark-pill">“${escapeHtml(m.label)}”</span>`).join('')}</div>`
                : ''
            }
          </div>
        </div>

        ${
          canSpeak
            ? `<button class="btn-seal-primary speak-cta" data-speak-person="${pv.id}" type="button">
                <div>
                  <span class="btn-title">Speak with ${escapeHtml(pv.name)}</span>
                  <span class="btn-meta">They answer only from what they know &amp; choose to share</span>
                </div>
                <span class="seal-chop btn-primary-chop">言</span>
              </button>`
            : ''
        }

        ${this.renderActsHtml(pv.id)}

        <div class="info-panel">
          <div class="certainty-head">
            <span class="section-title inline-sec">Cultivation as Known</span>
            <strong>${pv.realm.certainty}% certainty</strong>
          </div>
          <div class="certainty-bar"><div class="certainty-fill" style="width:${pv.realm.certainty}%"></div></div>
          <div class="realm-detail-line">
            <span class="realm-pill ${realm.badgeClass}">${escapeHtml(realm.text)}</span>
            <span class="muted-line">${escapeHtml(realm.sourceLine)}</span>
          </div>
        </div>

        ${this.renderMindHtml(pv)}

        ${
          pv.read?.sure === 'self' && pv.wants && pv.wants.length > 0
            ? `
            <div class="info-panel">
              <div class="section-title">What Moves You</div>
              <ul class="wants-list">
                ${pv.wants.slice(0, 5).map((w) => `<li>${escapeHtml(wantLabel(w.kind))}</li>`).join('')}
              </ul>
            </div>
          `
            : ''
        }

        <div class="info-panel">
          <div class="section-title">${pv.ours ? 'How They Regard Others' : 'How Our House Regards Them'}</div>
          ${
            pv.feelings.length > 0
              ? `<div class="stack-list">${pv.feelings
                  .map((fe) => {
                    const otherId = pv.ours ? fe.to : fe.from;
                    const otherName = personNames.get(otherId) ?? `Person #${otherId}`;
                    const chips = describeFeelings(fe.feelings);
                    return `
                      <div class="feeling-row">
                        <button class="inline-text-link" data-open-person="${otherId}" type="button">${escapeHtml(otherName)}</button>
                        <div class="chip-wrap">${chips.map((c) => `<span class="tone-pill tone-${c.tone}">${escapeHtml(c.label)}</span>`).join('')}</div>
                      </div>
                    `;
                  })
                  .join('')}</div>`
              : `<p class="muted-line">No strong recorded feelings yet.</p>`
          }
        </div>

        <div class="info-panel">
          <div class="section-title">Known Ties (${pv.ties.length})</div>
          ${
            pv.ties.length > 0
              ? `<div class="chip-wrap">${pv.ties
                  .map(
                    (t) =>
                      `<button class="inline-link-chip" data-open-person="${t.person}" type="button"><span class="tie-kind">${escapeHtml(TIE_LABELS[t.kind])}</span> <strong>${escapeHtml(t.name)}</strong>${t.alive === false ? ' (dec.)' : ''} →</button>`,
                  )
                  .join('')}</div>`
              : `<p class="muted-line">No known ties on record.</p>`
          }
        </div>

        ${
          pv.heard.length > 0
            ? `
            <div class="info-panel">
              <div class="section-title">Word Heard of Them (${pv.heard.length})</div>
              <div class="stack-list">
                ${pv.heard
                  .slice(0, 5)
                  .map(
                    (h) =>
                      `<button class="mini-heard-row" data-open-word="${h.id}" type="button"><strong>Yr ${h.year} (${h.certainty}%):</strong> ${escapeHtml(h.text)}</button>`,
                  )
                  .join('')}
              </div>
            </div>
          `
            : ''
        }
      </div>
    `;
  }

  /**
   * What our people believe of this person's mind (docs/15 §3.2): never the truth. Whose belief it
   * is, how sure, their temperament in bands, what they seem to want and fear, how sharp they seem.
   */
  private renderMindHtml(pv: PersonView): string {
    const r = pv.read;
    if (!r) return `<div class="muted-box">No one in your house has taken their measure yet.</div>`;
    const whose =
      r.sure === 'self'
        ? 'You know your own heart.'
        : r.sure === 'one look'
          ? `Your impression at one look. No one of ours has watched them.`
          : `As ${escapeHtml(r.byName)} reads them (${r.sure}, last watched in year ${r.year}).`;
    const seems = [
      r.wit && r.sure !== 'self' ? `<span class="tone-pill tone-neutral">${escapeHtml(WIT_LABELS[r.wit] ?? r.wit)}</span>` : '',
      r.want ? `<span class="tone-pill tone-gold">Wants: ${escapeHtml(wantLabel(r.want))}</span>` : '',
      r.fear ? `<span class="tone-pill tone-seal">Fears: ${escapeHtml(FEAR_LABELS[r.fear] ?? r.fear)}</span>` : '',
    ].join('');
    return `
            <div class="info-panel mind-panel">
              <div class="section-title">${r.sure === 'self' ? 'Your Own Heart' : 'Their Mind, as We Read It'}</div>
              <p class="muted-line">${whose}</p>
              <div class="trait-grid${r.sure === 'one look' || r.sure === 'unsure' ? ' trait-grid-faint' : ''}">
                ${TRAIT_ORDER.map((tr) => {
                  const b = r.temperament[tr];
                  return `
                    <div class="trait-row">
                      <span class="trait-name">${escapeHtml(TRAIT_LABELS[tr])}</span>
                      <div class="trait-pips" aria-label="${escapeHtml(bandWord(b))}">
                        ${[0, 1, 2, 3, 4].map((i) => `<span class="pip ${i <= b ? 'on' : ''}"></span>`).join('')}
                      </div>
                      <span class="trait-word">${escapeHtml(bandWord(b))}</span>
                    </div>
                  `;
                }).join('')}
              </div>
              ${seems ? `<div class="chip-wrap">${seems}</div>` : ''}
              ${r.sure === 'self' ? '' : `<p class="muted-line">A reading, not the truth: the sharper the reader and the plainer the person, the nearer it comes.</p>`}
            </div>`;
  }

  /** What the head may do toward this person (docs/14 §3.5): the same acts anyone may. */
  private renderActsHtml(personId: number): string {
    const v = this.session.actsToward(personId);
    if (!v) return '';
    const sums = [10, 50, 100, 500, 1000, 5000];
    const owing =
      v.theyOwe > 0 || v.weOwe > 0
        ? `<p class="muted-line">${v.theyOwe > 0 ? `They owe you (${v.theyOwe}).` : ''} ${v.weOwe > 0 ? `You owe them (${v.weOwe}).` : ''}</p>`
        : '';
    const button = (kind: ActKind, label: string) => (v.open.includes(kind) ? `<button class="inline-link-chip" data-act="${kind}" data-act-person="${v.person}" type="button">${label}</button>` : '');
    return `
        <div class="info-panel" data-acts-panel>
          <div class="section-title">What the Head May Do</div>
          ${owing}
          <div class="meta-row"><span class="muted-line">Spirit stones to give or ask (the house holds ${v.stones})</span>
            <select data-act-stones>${sums.map((n) => `<option value="${n}">${n}</option>`).join('')}</select></div>
          <div class="chip-wrap">
            ${button('gift', 'Give')}${button('favour', 'Ask a favour')}${button('callIn', 'Call in the debt')}${button('apologise', 'Make amends')}${button('sworn', 'Propose sworn kinship')}
          </div>
          ${
            v.open.includes('marriage')
              ? `<div class="meta-row"><select data-act-ours>${v.matches.map((m) => `<option value="${m.id}">${escapeHtml(m.name)}</option>`).join('')}</select>
            ${button('marriage', 'Propose a marriage')}</div>`
              : ''
          }
          ${
            v.open.includes('against')
              ? `<div class="meta-row"><select data-act-about>${v.about.map((m) => `<option value="${m.id}">${escapeHtml(m.name)}</option>`).join('')}</select>
            ${button('against', 'Speak against')}</div>`
              : ''
          }
          <p class="muted-line">They answer from what they feel for you, what they owe, who they are and what they have. Asking is never free.</p>
        </div>`;
  }

  /** After the head acts: the house, the tabs and the open page show what changed. */
  private refreshAfterAct(): void {
    this.renderHud();
    this.renderActiveTab();
    if (this.drawerKind === 'person' && this.selectedPersonId !== null) this.renderPersonDrawer(this.selectedPersonId);
  }

  private openPerson(personId: number): void {
    this.selectedPersonId = personId;
    if (isLandscapeViewport()) {
      const snap = this.session.snapshot();
      if (snap) {
        const isOurs = snap.roster.some((p) => p.id === personId);
        this.peopleScope = isOurs ? 'ours' : 'known';
      }
      this.closeDrawer();
      this.setTab('people');
    } else {
      this.renderPersonDrawer(personId);
    }
  }

  private renderPersonDrawer(personId: number): void {
    const pv = this.session.getPersonView(personId);
    if (!pv) {
      this.showToast('Your house has no record of this person.');
      return;
    }
    this.openDrawer('person', pv.name, this.renderPersonDetailHtml(personId));
  }

  // =========================================================================
  // TAB 4: HOUSES (housesKnownTo + houseView)
  // =========================================================================
  private renderHousesTab(): void {
    const snap = this.session.snapshot();
    if (!snap) return;

    const listEl = this.el('#houses-list');
    listEl.innerHTML = snap.knownHouses
      .map((h) => {
        const sel = isLandscapeViewport() && h.id === this.selectedHouseId;
        const realm = formatRealm(h.strongest);
        const st = formatStanding(h.standing);
        return `
          <button class="house-card ${sel ? 'selected-card' : ''}" data-house-id="${h.id}" type="button">
            <span class="seal-chop house-list-chop" style="color:${escapeHtml(h.colour)};border-color:${escapeHtml(h.colour)};">${escapeHtml(houseChop(h.name))}</span>
            <div class="house-card-body">
              <div class="person-card-top">
                <span class="person-name">${escapeHtml(h.name)} ${h.ours ? '<span class="ours-tag">Ours</span>' : ''}</span>
                ${h.relation ? `<span class="rel-badge rel-${h.relation}">${escapeHtml(RELATION_LABELS[h.relation])}</span>` : ''}
              </div>
              <div class="person-sub">${escapeHtml(HOUSE_KIND_LABELS[h.kind])} · ${h.counties.length} known ${h.counties.length === 1 ? 'county' : 'counties'}${!h.ours ? ` · ${escapeHtml(st.text)}` : ''}</div>
              <div class="house-card-foot">
                <span class="realm-pill ${realm.badgeClass}">${escapeHtml(realm.short)}</span>
                <span class="muted-line">${escapeHtml(realm.sourceLine)}</span>
              </div>
            </div>
          </button>
        `;
      })
      .join('');

    listEl.querySelectorAll<HTMLButtonElement>('[data-house-id]').forEach((btn) => {
      btn.addEventListener('click', () => this.openHouse(Number(btn.dataset.houseId)));
    });

    if (isLandscapeViewport()) {
      const targetId =
        this.selectedHouseId !== null && snap.knownHouses.some((h) => h.id === this.selectedHouseId)
          ? this.selectedHouseId
          : snap.knownHouses[0]?.id ?? null;
      this.selectedHouseId = targetId;
      this.el('#houses-detail').innerHTML = targetId !== null ? this.renderHouseDetailHtml(targetId) : `<div class="empty-state">Select a house to inspect.</div>`;
      this.bindInlineLinks(this.el('#houses-detail'));
    }
  }

  private renderHouseDetailHtml(houseId: number): string {
    const hv = this.session.getHouseView(houseId);
    const snap = this.session.snapshot();
    if (!hv || !snap) return `<div class="empty-state">Your house has never heard of this house.</div>`;

    const settlementMap = new Map(snap.projection.settlements.map((s) => [s.county, s.name]));
    const realm = formatRealm(hv.strongest);
    const st = formatStanding(hv.standing);
    const seatName = hv.seat !== null ? settlementMap.get(hv.seat) ?? `County ${hv.seat}` : 'Unknown';

    return `
      <div class="dossier-wrap">
        <div class="info-panel">
          <div class="house-hero-row">
            <span class="seal-chop house-hero-chop" style="color:${escapeHtml(hv.colour)};border-color:${escapeHtml(hv.colour)};">${escapeHtml(houseChop(hv.name))}</span>
            <div class="house-hero-meta">
              <div class="serif house-hero-name">${escapeHtml(hv.name)}</div>
              <div class="muted-line">${escapeHtml(HOUSE_KIND_LABELS[hv.kind])}${hv.ended ? ' · Fallen' : ''}${hv.ours ? ' · Followed House' : ''}</div>
              <div class="chip-wrap" style="margin-top:6px;">
                ${hv.relation ? `<span class="rel-badge rel-${hv.relation}">${escapeHtml(RELATION_LABELS[hv.relation])}</span>` : ''}
                ${!hv.ours ? `<span class="tone-pill tone-${st.tone}">${escapeHtml(st.text)}</span>` : ''}
              </div>
            </div>
          </div>

          <div class="ink-divider"></div>

          <div class="meta-table">
            <div class="meta-row">
              <span class="meta-key">Seat</span>
              <span>${hv.seat !== null ? `<button class="inline-text-link" data-focus-county="${hv.seat}" type="button">${escapeHtml(seatName)} →</button>` : '<span class="muted-line">Unknown</span>'}</span>
            </div>
            <div class="meta-row">
              <span class="meta-key">Head</span>
              <span>${hv.head ? `<button class="inline-link-chip" data-open-person="${hv.head.id}" type="button">${escapeHtml(hv.head.name)} · ${escapeHtml(formatRealm(hv.head.realm).short)} →</button>` : '<span class="muted-line">Unknown</span>'}</span>
            </div>
            <div class="meta-row">
              <span class="meta-key">Heir</span>
              <span>${hv.heir ? `<button class="inline-link-chip" data-open-person="${hv.heir.id}" type="button">${escapeHtml(hv.heir.name)} →</button>` : '<span class="muted-line">Unknown / None named</span>'}</span>
            </div>
            ${
              hv.ours
                ? `<div class="meta-row"><span class="meta-key">Stores</span><span><strong>${hv.stones ?? 0}</strong> spirit stones · <strong>${hv.members ?? 0}</strong> members</span></div>`
                : `<div class="meta-row"><span class="meta-key">Stores &amp; Numbers</span><span class="muted-line">Hidden from outsiders</span></div>`
            }
          </div>
        </div>

        <div class="info-panel">
          <div class="certainty-head">
            <span class="section-title inline-sec">Believed Greatest Cultivator</span>
            <strong>${hv.strongest.certainty}% certainty</strong>
          </div>
          <div class="certainty-bar"><div class="certainty-fill" style="width:${hv.strongest.certainty}%"></div></div>
          <div class="realm-detail-line">
            <span class="realm-pill ${realm.badgeClass}">${escapeHtml(realm.text)}</span>
            <span class="muted-line">${escapeHtml(realm.sourceLine)}</span>
          </div>
        </div>

        <div class="info-panel">
          <div class="section-title">Known Held Territory (${hv.counties.length})</div>
          ${
            hv.counties.length > 0
              ? `<div class="chip-wrap">${hv.counties
                  .map((cid) => `<button class="inline-link-chip" data-focus-county="${cid}" type="button">${escapeHtml(settlementMap.get(cid) ?? `County ${cid}`)} →</button>`)
                  .join('')}</div>`
              : `<p class="muted-line">No held counties known to us.</p>`
          }
        </div>

        ${
          !hv.ours && !hv.ended
            ? `<button class="btn-scroll" data-follow-house="${hv.id}" type="button">
                <span>Observe World as ${escapeHtml(hv.name)}</span>
                <span class="btn-sub-hint">Switch Perspective →</span>
              </button>`
            : ''
        }
      </div>
    `;
  }

  private openHouse(houseId: number): void {
    this.selectedHouseId = houseId;
    if (isLandscapeViewport()) {
      this.closeDrawer();
      this.setTab('houses');
    } else {
      this.renderHouseDrawer(houseId);
    }
  }

  private renderHouseDrawer(houseId: number): void {
    const hv = this.session.getHouseView(houseId);
    if (!hv) {
      this.showToast('Your house has no knowledge of this house.');
      return;
    }
    this.openDrawer('house', hv.name, this.renderHouseDetailHtml(houseId));
  }

  // =========================================================================
  // TAB 5: WORD & RUMOURS (heardBy — Certainty % gauge + structured dossier)
  // =========================================================================
  private renderWordTab(): void {
    const snap = this.session.snapshot();
    if (!snap) return;

    const filtered = snap.heard.filter((h) => {
      const m = formatHeardMeta(h);
      if (this.wordFilter === 'seen') return !m.isHearsay;
      if (this.wordFilter === 'rumour') return m.isHearsay;
      if (this.wordFilter === 'omen') return m.isOmen;
      return true;
    });

    const listEl = this.el('#word-list');
    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="empty-state">No reports or rumours have reached your hall yet. Advance time to watch the world stir.</div>`;
    } else {
      listEl.innerHTML = filtered
        .map((h) => {
          const m = formatHeardMeta(h);
          const sel = isLandscapeViewport() && h.id === this.selectedWordId;
          return `
            <button class="dispatch-card ${m.isHearsay ? 'hearsay' : ''} ${m.isOmen ? 'omen' : ''} ${sel ? 'selected-card' : ''}" data-word-id="${h.id}" type="button">
              <div class="dispatch-meta">
                <span>${escapeHtml(m.categoryLabel)} · Yr ${h.year}${h.heard !== h.year ? ` (heard Yr ${h.heard})` : ''}</span>
                <span><strong>${h.certainty}%</strong> · ${h.hops === 0 ? 'Direct' : `${h.hops} hop${h.hops > 1 ? 's' : ''}`}</span>
              </div>
              <div class="dispatch-title">${escapeHtml(m.title)}</div>
              <div class="dispatch-text">${escapeHtml(h.text)}</div>
            </button>
          `;
        })
        .join('');
      listEl.querySelectorAll<HTMLButtonElement>('[data-word-id]').forEach((btn) => {
        btn.addEventListener('click', () => this.openWord(Number(btn.dataset.wordId)));
      });
    }

    if (isLandscapeViewport()) {
      const item = filtered.find((h) => h.id === this.selectedWordId) ?? filtered[0] ?? null;
      this.selectedWordId = item?.id ?? null;
      this.el('#word-detail').innerHTML = item ? this.renderWordDetailHtml(item) : `<div class="empty-state">Select a report or rumour to weigh its source and certainty.</div>`;
      this.bindInlineLinks(this.el('#word-detail'));
    }
  }

  private renderWordDetailHtml(h: HeardItem): string {
    const snap = this.session.snapshot();
    if (!snap) return '';
    const m = formatHeardMeta(h);
    const settlementMap = new Map(snap.projection.settlements.map((s) => [s.county, s.name]));
    const locationName =
      h.county !== null
        ? settlementMap.get(h.county) ?? ((snap.projection.knowledge[h.county] ?? 0) === 0 ? 'Uncharted Land' : `County ${h.county}`)
        : 'Unspecified';
    const person = h.person !== null ? this.session.getPersonView(h.person) : null;
    const house = h.faction !== null ? this.session.getHouseView(h.faction) : null;
    const realm =
      h.farBeyond || h.realm !== null
        ? formatRealm({
            realm: h.realm,
            layer: null,
            farBeyond: h.farBeyond,
            certainty: h.certainty,
            source: h.hops === 0 ? 'seen' : 'heard',
            year: h.year,
          })
        : null;

    return `
      <div class="dossier-wrap">
        <div class="info-panel">
          <div class="certainty-head">
            <span class="serif" style="font-size:16px;font-weight:700;">${escapeHtml(m.title)}</span>
            <span class="certainty-pct">${h.certainty}% Certainty</span>
          </div>
          <div class="certainty-bar"><div class="certainty-fill" style="width:${h.certainty}%"></div></div>
          <p class="dispatch-body-quote">“${escapeHtml(h.text)}”</p>

          <div class="ink-divider"></div>

          <div class="meta-table">
            <div class="meta-row">
              <span class="meta-key">Location</span>
              <span>${
                h.county !== null && (snap.projection.knowledge[h.county] ?? 0) > 0
                  ? `<button class="inline-text-link" data-focus-county="${h.county}" type="button">${escapeHtml(locationName)} →</button>`
                  : escapeHtml(locationName)
              }</span>
            </div>
            <div class="meta-row">
              <span class="meta-key">Source</span>
              <span>${escapeHtml(m.sourceLabel)}</span>
            </div>
            <div class="meta-row">
              <span class="meta-key">When</span>
              <span>Said to happen Year ${h.year} · Reached hall Year ${h.heard}</span>
            </div>
            ${
              realm
                ? `<div class="meta-row"><span class="meta-key">Perceived</span><span><span class="realm-pill ${realm.badgeClass}">${escapeHtml(realm.text)}</span></span></div>`
                : ''
            }
          </div>

          ${
            person || house
              ? `<div class="ink-divider"></div><div class="chip-wrap">
                  ${person ? `<button class="inline-link-chip" data-open-person="${person.id}" type="button">Person: <strong>${escapeHtml(person.name)}</strong> →</button>` : ''}
                  ${house ? `<button class="inline-link-chip" data-open-house="${house.id}" type="button">House: <strong>${escapeHtml(house.name)}</strong> →</button>` : ''}
                </div>`
              : ''
          }
        </div>
      </div>
    `;
  }

  private openWord(wordId: number): void {
    const snap = this.session.snapshot();
    const item = snap?.heard.find((h) => h.id === wordId);
    if (!item) return;
    this.selectedWordId = wordId;
    if (isLandscapeViewport()) {
      this.closeDrawer();
      this.setTab('word');
    } else {
      this.openDrawer('word', formatHeardMeta(item).title, this.renderWordDetailHtml(item));
    }
  }

  // =========================================================================
  // LIVE VOICE DIALOGUE DRAWER (src/voice)
  // =========================================================================
  private openVoiceDrawer(speakerId: number): void {
    this.voiceSpeakerId = speakerId;
    this.voiceTopicKind = 'self';
    this.voiceAskerWords = '';
    this.voiceLast = null;
    this.renderVoiceDrawer();
    void this.runVoiceAsk();
  }

  private async runVoiceAsk(): Promise<void> {
    if (this.voiceSpeakerId === null) return;
    const snap = this.session.snapshot();
    if (!snap) return;

    const pv = this.session.getPersonView(this.voiceSpeakerId);
    const topic = this.buildVoiceTopic(pv, snap);
    this.voiceBusy = true;
    this.renderVoiceDrawer();

    try {
      const res = await this.session.speakWith(this.voiceSpeakerId, topic, {
        mode: this.settings.voiceMode,
        askerWords: this.voiceAskerWords,
        env: this.sessionEnv,
      });
      this.voiceLast = res;
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : 'Could not speak right now.');
    } finally {
      this.voiceBusy = false;
      if (this.drawerKind === 'voice') this.renderVoiceDrawer();
    }
  }

  private buildVoiceTopic(pv: PersonView | null, snap: GameSnapshot): Topic {
    if (this.voiceTopicKind === 'news') return { kind: 'news' };
    if (this.voiceTopicKind === 'laws') return { kind: 'laws' };
    if (this.voiceTopicKind === 'faction') {
      return { kind: 'faction', factionId: pv?.house ?? snap.houseId };
    }
    if (this.voiceTopicKind === 'place') {
      const cid = snap.ownHouse?.seat ?? snap.projection.settlements[0]?.county ?? 0;
      return { kind: 'place', countyId: cid };
    }
    return { kind: 'self' };
  }

  private renderVoiceDrawer(): void {
    if (this.voiceSpeakerId === null) return;
    const pv = this.session.getPersonView(this.voiceSpeakerId);
    const name = pv?.name ?? `Cultivator #${this.voiceSpeakerId}`;
    const res = this.voiceLast;

    const topics: { kind: Topic['kind']; label: string }[] = [
      { kind: 'self', label: 'Themselves' },
      { kind: 'news', label: 'Recent Word' },
      { kind: 'faction', label: 'Their House' },
      { kind: 'place', label: 'The Land' },
      { kind: 'laws', label: 'Cultivation' },
    ];

    const bodyHtml = `
      <div class="voice-drawer-body">
        <div class="voice-speaker-row">
          <div class="portrait-slot"><span class="portrait-glyph">${escapeHtml(houseChop(name))}</span></div>
          <div>
            <div class="serif" style="font-size:16px;font-weight:700;">${escapeHtml(name)}</div>
            <div class="muted-line">${pv ? escapeHtml(formatRealm(pv.realm).text) : ''}</div>
          </div>
        </div>

        <div class="section-title">Ask About</div>
        <div class="chip-wrap">
          ${topics
            .map(
              (t) =>
                `<button class="chip ${this.voiceTopicKind === t.kind ? 'active' : ''}" data-voice-topic="${t.kind}" type="button">${escapeHtml(t.label)}</button>`,
            )
            .join('')}
        </div>

        <div class="voice-reply-card">
          ${
            this.voiceBusy
              ? `<div class="muted-line">Listening…</div>`
              : res
                ? `
                  <div class="voice-reply-meta">
                    <span class="stance-pill stance-${res.reply.tone}">${escapeHtml(res.reply.tone)}</span>
                    <span class="muted-line">${res.reply.source === 'model' ? 'AI Voice' : res.reply.source === 'cache' ? 'Remembered' : 'Offline Template'}${res.reply.fallbackReason ? ` (fallback)` : ''}</span>
                  </div>
                  <blockquote class="voice-quote">“${escapeHtml(res.reply.line)}”</blockquote>
                  <div class="voice-candour">
                    <span>Shared: <strong>${res.decision.toldCount}</strong></span>
                    <span>Kept back: <strong>${res.decision.keptCount}</strong></span>
                    <span>Bent: <strong>${res.decision.bentCount}</strong></span>
                  </div>
                `
                : `<div class="muted-line">Choose a topic above to ask.</div>`
          }
        </div>

        <div class="voice-custom-row">
          <input id="voice-asker-input" class="seed-input" type="text" placeholder="Optional words to address them…" value="${escapeHtml(this.voiceAskerWords)}" />
          <button class="icon-back seed-roll-btn" id="btn-voice-send" type="button">Ask</button>
        </div>
        <p class="muted-line" style="margin:6px 0 0;font-size:11px;">Nothing said alters the simulation. They only know what their own experience and rumours carry.</p>
      </div>
    `;

    this.openDrawer('voice', `Speaking with ${name}`, bodyHtml);
    const sheet = this.el('#drawer-sheet');
    sheet.querySelectorAll<HTMLButtonElement>('[data-voice-topic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.voiceTopicKind = btn.dataset.voiceTopic as Topic['kind'];
        void this.runVoiceAsk();
      });
    });
    sheet.querySelector('#btn-voice-send')?.addEventListener('click', () => {
      this.voiceAskerWords = (sheet.querySelector<HTMLInputElement>('#voice-asker-input')?.value ?? '').trim();
      void this.runVoiceAsk();
    });
  }

  // =========================================================================
  // MODALS: ADVANCE UNTIL, SAVES, SETTINGS
  // =========================================================================
  // =========================================================================
  // MOMENTS AND THE HEAD'S SEAT (docs/17 §3–4)
  // =========================================================================
  /** The head's standing orders, for the House tab. */
  private headOrdersHtml(h: HouseView): string {
    const o = this.session.orders();
    if (!o) return '';
    const snap = this.session.snapshot();
    const council = this.session.council();
    const course = o.course ? council?.options.find((x) => x.kind === o.course!.kind && x.target === o.course!.target)?.label ?? null : null;
    const heirs = h.succession === 'heir' ? this.session.heirCandidates() : [];
    const stored = o.storedTreasures ?? [];
    const rows: string[] = [];
    rows.push(`<div class="meta-row"><span class="meta-key">Next Council</span><span>${council ? `in ${council.meets.inXuns} xun${council.meets.inXuns === 1 ? '' : 's'} · ${course ? `ordered: ${escapeHtml(course)}` : 'no order'}` : '—'} ${council ? '<button class="inline-link-chip" id="btn-open-council" type="button">See the council →</button>' : ''}</span></div>`);
    if (h.kind === 'family') {
      const n = o.mortalsPerCounty ?? o.mortalsByTemperament;
      rows.push(`<div class="meta-row"><span class="meta-key">Mortal Kin Kept</span><span class="chip-inline-group">
        <button class="inline-link-chip" data-mortals="-1" type="button">−</button>
        <strong>${n}</strong> per county ${o.mortalsPerCounty === null ? '<span class="muted-line">(by the head\'s temperament)</span>' : `<button class="inline-link-chip" data-mortals="reset" type="button">As temperament would (${o.mortalsByTemperament})</button>`}
        <button class="inline-link-chip" data-mortals="1" type="button">+</button></span></div>`);
    }
    if (heirs.length) {
      rows.push(`<div class="meta-row"><span class="meta-key">Name an Heir</span><span class="chip-wrap">${heirs
        .map((p) => `<button class="chip${o.heir === p.id ? ' active' : ''}" data-heir="${p.id}" type="button">${escapeHtml(p.name)}</button>`)
        .join('')}${o.heir !== null ? '<button class="chip" data-heir="reset" type="button">Head\'s judgement</button>' : ''}</span></div>`);
    }
    if ((stored.length > 0 || o.treasureTo !== null) && snap && snap.roster.length > 0) {
      const storedLabel = stored.length > 0 ? stored.map((el) => el[0].toUpperCase() + el.slice(1)).join(', ') : 'none in store';
      const choices = snap.roster.filter((p) => p.realm.realm === null || p.realm.realm >= 1);
      const list = choices.length > 0 ? choices : snap.roster;
      rows.push(`<div class="meta-row"><span class="meta-key">Next Treasure</span><span><div class="muted-line" style="margin-bottom:4px;">In store: ${escapeHtml(storedLabel)}</div><span class="chip-wrap">${list
        .map((p) => `<button class="chip${o.treasureTo === p.id ? ' active' : ''}" data-treasure-to="${p.id}" type="button">${escapeHtml(p.name)}</button>`)
        .join('')}${o.treasureTo !== null ? '<button class="chip" data-treasure-to="reset" type="button">Head\'s favour</button>' : ''}</span></span></div>`);
    }
    return `<div class="section-title">The Head's Orders</div><div class="info-panel">${rows.join('')}</div>`;
  }

  private bindHeadOrders(body: HTMLElement): void {
    body.querySelector('#btn-open-council')?.addEventListener('click', () => {
      this.setSpeed(0);
      this.resumeSpeed = 0;
      this.openCouncil();
    });
    body.querySelectorAll<HTMLButtonElement>('[data-mortals]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const o = this.session.orders();
        if (!o) return;
        const v = btn.dataset.mortals!;
        const now = o.mortalsPerCounty ?? o.mortalsByTemperament;
        const ok = this.session.orderMortals(v === 'reset' ? null : Math.max(0, now + Number(v)));
        if (!ok) this.showToast('The head is not at hand to order it.');
        this.renderActiveTab();
      });
    });
    body.querySelectorAll<HTMLButtonElement>('[data-heir]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const v = btn.dataset.heir!;
        const ok = this.session.orderHeir(v === 'reset' ? null : Number(v));
        this.showToast(ok ? (v === 'reset' ? 'The head will judge for themself.' : 'The head will name them heir at the year\'s turn.') : 'The head cannot name them now.');
        this.renderActiveTab();
      });
    });
    body.querySelectorAll<HTMLButtonElement>('[data-treasure-to]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const v = btn.dataset.treasureTo!;
        const ok = this.session.orderTreasure(v === 'reset' ? null : Number(v));
        this.showToast(ok ? (v === 'reset' ? 'The head will bestow treasures by their own favour.' : 'Ordered: the next matching stored treasure goes to them.') : 'The head is not at hand to order it.');
        this.renderActiveTab();
      });
    });
  }

  private openMoment(m: Moment): void {
    if (m.kind === 'council') {
      this.openCouncil();
      return;
    }
    const weight = m.weight === 3 ? 'Grave' : m.weight === 2 ? 'Worth your attention' : 'A note';
    const people = m.people
      .map((id) => this.session.getPersonView(id))
      .filter((p): p is PersonView => !!p)
      .map((p) => `<button class="inline-link-chip" data-open-person="${p.id}" type="button">${escapeHtml(p.name)} →</button>`)
      .join(' ');
    const bodyHtml = `
      <div class="info-panel stack-list">
        <div class="muted-line">Year ${m.year} · ${escapeHtml(weight)}</div>
        <p class="story-line">${escapeHtml(m.text)}</p>
        ${people ? `<div class="chip-wrap">${people}</div>` : ''}
      </div>
      <div class="stack-list" style="margin-top:12px;">
        <button class="btn-scroll" id="btn-moment-go" type="button"><span>${this.resumeSpeed ? 'Go On' : 'Close'}</span><span class="btn-sub-hint">${this.resumeSpeed ? 'The world runs on →' : ''}</span></button>
      </div>
    `;
    this.openDrawer('moment', m.title, bodyHtml);
    this.el('#drawer-sheet').querySelector('#btn-moment-go')?.addEventListener('click', () => this.goOn());
  }

  /** Close what the head was shown and let the clock run again at the speed it ran at. */
  private goOn(): void {
    this.closeDrawer();
    const speed = this.resumeSpeed;
    this.resumeSpeed = 0;
    if (speed) this.setSpeed(speed);
  }

  private openCouncil(): void {
    const v: CouncilView | null = this.session.council();
    if (!v) {
      this.session.councilAnswered();
      this.goOn();
      return;
    }
    const name = (id: number) => v.elders.find((e) => e.person.id === id)?.person.name ?? '';
    const options = v.options
      .map((o, i) => {
        const tags = [
          i === v.wouldChoose ? '<strong>the council leans here</strong>' : '',
          o.favour.length ? `favoured by ${escapeHtml(o.favour.map(name).join(', '))}` : '',
          o.resent.length ? `<span style="color:var(--seal);">${o.resent.length === v.elders.length ? 'every elder' : `${o.resent.length} of ${v.elders.length} elders`} would resent it</span>` : '',
        ].filter(Boolean);
        return v.canOrder
          ? `<button class="btn-scroll" data-order="${i}" type="button"><span>${escapeHtml(o.label[0].toUpperCase() + o.label.slice(1))}${v.ordered === i ? ' · ordered' : ''}</span><span class="btn-sub-hint">${tags.join(' · ') || 'no elder favours it'}</span></button>`
          : `<div class="meta-row"><span>${escapeHtml(o.label)}</span><span class="muted-line">${tags.join(' · ')}</span></div>`;
      })
      .join('');
    const elders = v.elders
      .map((e) => `<div class="meta-row"><span><button class="inline-link-chip" data-open-person="${e.person.id}" type="button">${escapeHtml(e.person.name)} →</button></span><span class="muted-line">${escapeHtml(formatRealm(e.person.realm).short)} · weight ${e.weight} · would ${escapeHtml(v.options[e.choice]?.label ?? '—')}</span></div>`)
      .join('');
    const bodyHtml = `
      <div class="info-panel stack-list">
        <div class="muted-line">Year ${v.meets.year} · ${v.head ? `${escapeHtml(v.head.name)} sits in the head's seat` : 'No one sits in the head\'s seat'}</div>
        <p class="story-line">${
          v.canOrder
            ? 'Order the council\'s course, or let it decide. The head may overrule the elders; those overruled by much remember it.'
            : 'The head is not at hand to order the course. The council decides for itself.'
        }</p>
      </div>
      <div class="section-title">The Elders</div>
      <div class="info-panel">${elders || '<span class="muted-line">No elders sit with the head.</span>'}</div>
      <div class="section-title">Courses</div>
      <div class="stack-list">${options}</div>
      <div class="stack-list" style="margin-top:12px;">
        <button class="btn-scroll" id="btn-council-free" type="button"><span>${v.canOrder ? 'Let the Council Decide' : 'Go On'}</span><span class="btn-sub-hint">Left to itself: ${escapeHtml(v.options[v.wouldChoose]?.label ?? '—')} →</span></button>
      </div>
    `;
    this.openDrawer('council', 'The Council Meets', bodyHtml);
    const sheet = this.el('#drawer-sheet');
    sheet.querySelectorAll<HTMLButtonElement>('[data-order]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const o = v.options[Number(btn.dataset.order)];
        if (!this.session.orderCourse(o)) {
          this.showToast('The council cannot take that course now.');
          return;
        }
        this.session.councilAnswered();
        this.showToast(`You order: ${o.label}.`);
        this.goOn();
      });
    });
    sheet.querySelector('#btn-council-free')?.addEventListener('click', () => {
      if (v.canOrder) this.session.orderCourse(null);
      this.session.councilAnswered();
      this.goOn();
    });
  }

  private openUntilModal(): void {
    this.setSpeed(0);
    const bodyHtml = `
      <div class="stack-list">
        <button class="btn-scroll" data-until="moment" type="button"><span>Until Something Needs the Head</span><span class="btn-sub-hint">Council, death, war, word… up to 5 years →</span></button>
        <button class="btn-scroll" data-until="year" type="button"><span>Advance 1 Full Year</span><span class="btn-sub-hint">36 xuns →</span></button>
        <button class="btn-scroll" data-until="word" type="button"><span>Until Next Word Arrives</span><span class="btn-sub-hint">Report / Rumour →</span></button>
        <button class="btn-scroll" data-until="omen" type="button"><span>Until Next Omen</span><span class="btn-sub-hint">Great Sign / Clash →</span></button>
        <button class="btn-scroll" data-until="breakthrough" type="button"><span>Until Next Breakthrough Heard</span><span class="btn-sub-hint">Up to 5 years →</span></button>
      </div>
    `;
    this.openDrawer('until', 'Advance Time Until…', bodyHtml);
    this.el('#drawer-sheet')
      .querySelectorAll<HTMLButtonElement>('[data-until]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const cond = btn.dataset.until as AdvanceCondition;
          const res = this.session.advanceUntil(cond);
          this.closeDrawer();
          this.onWorldAdvanced();
          if (res.moment) {
            this.resumeSpeed = 0;
            this.openMoment(res.moment);
          } else this.showToast(res.reason);
        });
      });
  }

  private async autosaveNow(): Promise<void> {
    if (!this.session.hasWorld()) return;
    const snap = this.session.snapshot();
    if (!snap) return;
    // Compression finishes later; if a newer autosave began meanwhile, this one is not written.
    const seq = ++this.autosaveSeq;
    try {
      const payload = await this.session.exportSaveCompact(`Autosave · ${snap.ownHouse?.name ?? 'House'}`);
      if (seq !== this.autosaveSeq) return;
      putSaveSlot(
        AUTOSAVE_SLOT_ID,
        {
          label: 'Autosave',
          seedLabel: snap.seedLabel,
          year: snap.year,
          term: snap.term,
          houseId: snap.houseId,
          houseName: snap.ownHouse?.name ?? `House ${snap.houseId}`,
          savedAt: new Date().toISOString(),
          isAuto: true,
        },
        payload,
        this.store,
      );
      this.autosaveFailed = false;
    } catch {
      // Storage is full or unavailable. Say so once, not every year.
      if (!this.autosaveFailed) this.showToast('Autosave failed: no room left to save. Delete an old save.');
      this.autosaveFailed = true;
    }
  }

  private openSavesModal(): void {
    this.setSpeed(0);
    const slots = listSaveSlots(this.store);
    const canSave = this.session.hasWorld();
    const snap = this.session.snapshot();

    const bodyHtml = `
      <div class="dossier-wrap">
        ${
          canSave && snap
            ? `
            <div class="info-panel">
              <div class="section-title">Save Current Chronicle</div>
              <div class="seed-box" style="margin-bottom:8px;">
                <input id="save-label-input" class="seed-input" type="text" value="${escapeHtml(`${snap.ownHouse?.name ?? 'House'} · Year ${snap.year}`)}" />
                <button class="icon-back seed-roll-btn" id="btn-save-now" type="button">Save</button>
              </div>
              <button class="btn-scroll" id="btn-export-json" type="button">
                <span>Export Save File (.json)</span>
                <span class="btn-sub-hint">Download ↓</span>
              </button>
            </div>
          `
            : ''
        }

        <div class="info-panel">
          <div class="section-title">Saved Scrolls (${slots.length})</div>
          ${
            slots.length === 0
              ? `<p class="muted-line">No saved chronicles on this device yet.</p>`
              : `<div class="stack-list">${slots
                  .map(
                    (s) => `
                  <div class="save-slot-row">
                    <div>
                      <div class="serif" style="font-weight:700;">${escapeHtml(s.label)}</div>
                      <div class="muted-line">${escapeHtml(s.seedLabel)} · Year ${s.year} · ${escapeHtml(s.houseName)}</div>
                    </div>
                    <div class="save-slot-actions">
                      <button class="inline-link-chip" data-load-slot="${escapeHtml(s.id)}" type="button">Load</button>
                      ${!s.isAuto ? `<button class="inline-link-chip danger-chip" data-del-slot="${escapeHtml(s.id)}" type="button">✕</button>` : ''}
                    </div>
                  </div>
                `,
                  )
                  .join('')}</div>`
          }
          <div class="ink-divider"></div>
          <button class="btn-scroll" id="btn-import-json" type="button">
            <span>Import Save File (.json)</span>
            <span class="btn-sub-hint">Choose File ↑</span>
          </button>
        </div>
      </div>
    `;

    this.openDrawer('saves', 'Saves & Chronicles', bodyHtml);
    const sheet = this.el('#drawer-sheet');

    sheet.querySelector('#btn-save-now')?.addEventListener('click', async () => {
      if (!snap) return;
      const lbl = sheet.querySelector<HTMLInputElement>('#save-label-input')?.value.trim() || `Year ${snap.year}`;
      const id = `slot-${Date.now()}`;
      try {
        const payload = await this.session.exportSaveCompact(lbl);
        putSaveSlot(
          id,
          {
            label: lbl,
            seedLabel: snap.seedLabel,
            year: snap.year,
            term: snap.term,
            houseId: snap.houseId,
            houseName: snap.ownHouse?.name ?? `House ${snap.houseId}`,
            savedAt: new Date().toISOString(),
          },
          payload,
          this.store,
        );
      } catch {
        // Storage is full or unavailable: nothing was saved, and the player must know.
        this.showToast('Could not save: no room left. Delete an old save, or export this one to a file.');
        return;
      }
      this.refreshMenuButtons();
      this.showToast(`Saved "${lbl}"`);
      this.openSavesModal();
    });

    sheet.querySelector('#btn-export-json')?.addEventListener('click', () => {
      try {
        const text = this.session.exportSave();
        const blob = new Blob([text], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `chronicle-${snap?.seedLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-') ?? 'world'}-yr${snap?.year ?? 0}.json`;
        a.click();
        URL.revokeObjectURL(url);
        this.showToast('Exported save file.');
      } catch {
        this.showToast('Could not export save file.');
      }
    });

    sheet.querySelector('#btn-import-json')?.addEventListener('click', () => {
      this.el<HTMLInputElement>('#import-save-input').click();
    });

    sheet.querySelectorAll<HTMLButtonElement>('[data-load-slot]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.loadSlot!;
        const payload = getSaveSlotPayload(id, this.store);
        if (!payload) return;
        try {
          const loaded = await this.session.importSaveAny(payload);
          this.closeDrawer();
          this.enterLoadedWorld(loaded);
          this.showToast(`Loaded ${loaded.ownHouse?.name ?? 'Chronicle'} · Year ${loaded.year}`);
        } catch (err) {
          this.showToast(err instanceof Error ? err.message : 'Save could not be loaded.');
        }
      });
    });

    sheet.querySelectorAll<HTMLButtonElement>('[data-del-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        deleteSaveSlot(btn.dataset.delSlot!, this.store);
        this.refreshMenuButtons();
        this.openSavesModal();
      });
    });
  }

  private openSettingsModal(): void {
    const isNight = this.settings.theme === 'night';
    const hasKey = Boolean(this.sessionEnv.OPENROUTER_API_KEY || this.sessionEnv.NANOGPT_API_KEY);
    const bodyHtml = `
      <div class="dossier-wrap">
        <div class="info-panel stack-list">
          <div class="setting-row">
            <div>
              <div class="serif" style="font-weight:700;">Scroll Appearance</div>
              <div class="muted-line">${isNight ? 'Night Lantern — deep ink-slate & champagne gold' : 'Day Scroll — warm aged xuan paper & vermilion'}</div>
            </div>
            <button class="icon-back seed-roll-btn" id="btn-set-theme" type="button">${isNight ? '☾ Night' : '☀ Day'}</button>
          </div>

          <div class="ink-divider"></div>

          <div class="setting-row">
            <div>
              <div class="serif" style="font-weight:700;">Reduced Motion</div>
              <div class="muted-line">Holds menu trees, robes, lantern &amp; mist calm and still</div>
            </div>
            <button class="icon-back seed-roll-btn" id="btn-set-motion" type="button">${this.settings.reducedMotion ? 'On' : 'Off'}</button>
          </div>

          <div class="ink-divider"></div>

          <div class="setting-row">
            <div>
              <div class="serif" style="font-weight:700;">Stop at Moments</div>
              <div class="muted-line">The clock stops when the council meets, someone dies, war comes, or word of a strong stranger arrives</div>
            </div>
            <button class="icon-back seed-roll-btn" id="btn-set-pause" type="button">${this.settings.pauseAtMoments ? 'On' : 'Off'}</button>
          </div>

          <div class="ink-divider"></div>

          <div class="setting-row">
            <div>
              <div class="serif" style="font-weight:700;">Character Voice</div>
              <div class="muted-line">Offline templates by default; AI voice only words simulation decisions</div>
            </div>
            <button class="icon-back seed-roll-btn" id="btn-set-voice" type="button">${this.settings.voiceMode === 'model' ? 'AI Voice' : 'Offline'}</button>
          </div>

          ${
            this.settings.voiceMode === 'model'
              ? `
              <div class="key-box">
                <div class="muted-line" style="margin-bottom:6px;">Optional session-only API key (kept strictly in memory, never saved or committed). Falls back to Offline Templates if blank or offline.</div>
                <input id="input-or-key" class="seed-input" type="password" placeholder="OpenRouter API Key (optional)" value="${escapeHtml(this.sessionEnv.OPENROUTER_API_KEY ?? '')}" />
                <input id="input-ng-key" class="seed-input" type="password" placeholder="NanoGPT API Key (optional)" value="${escapeHtml(this.sessionEnv.NANOGPT_API_KEY ?? '')}" style="margin-top:6px;" />
                <div class="muted-line" style="margin-top:6px;">Status: <strong>${hasKey ? 'Key set for this session' : 'No key set (using Offline Templates)'}</strong></div>
              </div>
            `
              : ''
          }
        </div>
      </div>
    `;

    this.openDrawer('settings', 'Settings', bodyHtml);
    const sheet = this.el('#drawer-sheet');
    sheet.querySelector('#btn-set-theme')?.addEventListener('click', () => {
      this.toggleTheme();
      this.openSettingsModal();
    });
    sheet.querySelector('#btn-set-motion')?.addEventListener('click', () => {
      this.settings.reducedMotion = !this.settings.reducedMotion;
      saveSettings(this.settings, this.store);
      this.applySettingsToDom();
      this.openSettingsModal();
    });
    sheet.querySelector('#btn-set-pause')?.addEventListener('click', () => {
      this.settings.pauseAtMoments = !this.settings.pauseAtMoments;
      saveSettings(this.settings, this.store);
      this.openSettingsModal();
    });
    sheet.querySelector('#btn-set-voice')?.addEventListener('click', () => {
      this.settings.voiceMode = this.settings.voiceMode === 'template' ? 'model' : 'template';
      saveSettings(this.settings, this.store);
      this.openSettingsModal();
    });
    sheet.querySelector<HTMLInputElement>('#input-or-key')?.addEventListener('change', (e) => {
      const v = (e.target as HTMLInputElement).value.trim();
      this.sessionEnv.OPENROUTER_API_KEY = v || undefined;
    });
    sheet.querySelector<HTMLInputElement>('#input-ng-key')?.addEventListener('change', (e) => {
      const v = (e.target as HTMLInputElement).value.trim();
      this.sessionEnv.NANOGPT_API_KEY = v || undefined;
    });
  }

  // =========================================================================
  // DRAWER INFRASTRUCTURE & INLINE CROSS-LINK BINDING
  // =========================================================================
  private openDrawer(kind: NonNullable<CultivationApp['drawerKind']>, title: string, bodyHtml: string): void {
    this.drawerKind = kind;
    const sheet = this.el('#drawer-sheet');
    sheet.innerHTML = `
      <div class="drawer-header">
        <div class="section-banner-art"></div>
        <h3 class="serif drawer-title">${escapeHtml(title)}</h3>
        <button class="icon-back close-mini" id="btn-drawer-close" type="button" aria-label="Close">✕</button>
      </div>
      <div class="drawer-body">${bodyHtml}</div>
    `;
    this.el('#drawer-backdrop').classList.add('open');
    sheet.querySelector('#btn-drawer-close')?.addEventListener('click', () => this.closeDrawer());
    this.bindInlineLinks(sheet);
  }

  private closeDrawer(): void {
    this.drawerKind = null;
    this.el('#drawer-backdrop').classList.remove('open');
  }

  private bindInlineLinks(container: HTMLElement): void {
    container.querySelectorAll<HTMLElement>('[data-open-person]').forEach((el) => {
      el.addEventListener('click', () => this.openPerson(Number(el.dataset.openPerson)));
    });
    container.querySelectorAll<HTMLElement>('[data-open-house]').forEach((el) => {
      el.addEventListener('click', () => this.openHouse(Number(el.dataset.openHouse)));
    });
    container.querySelectorAll<HTMLElement>('[data-open-word]').forEach((el) => {
      el.addEventListener('click', () => this.openWord(Number(el.dataset.openWord)));
    });
    container.querySelectorAll<HTMLElement>('[data-act]').forEach((el) => {
      el.addEventListener('click', () => {
        const panel = el.closest<HTMLElement>('[data-acts-panel]');
        const stones = Number(panel?.querySelector<HTMLSelectElement>('[data-act-stones]')?.value ?? 0);
        const ours = panel?.querySelector<HTMLSelectElement>('[data-act-ours]')?.value;
        const about = panel?.querySelector<HTMLSelectElement>('[data-act-about]')?.value;
        const r = this.session.act(el.dataset.act as ActKind, Number(el.dataset.actPerson), {
          stones,
          ours: ours !== undefined ? Number(ours) : undefined,
          about: about !== undefined ? Number(about) : undefined,
        });
        this.showToast(r ? r.text : 'The head cannot do that now.');
        this.refreshAfterAct();
      });
    });
    container.querySelectorAll<HTMLElement>('[data-speak-person]').forEach((el) => {
      el.addEventListener('click', () => this.openVoiceDrawer(Number(el.dataset.speakPerson)));
    });
    container.querySelectorAll<HTMLElement>('[data-focus-county]').forEach((el) => {
      el.addEventListener('click', () => {
        const cid = Number(el.dataset.focusCounty);
        this.closeDrawer();
        this.selectedCounty = cid;
        this.setTab('map');
        window.setTimeout(() => {
          this.mapView?.focusCounty(cid);
          this.syncMapState(false);
          this.renderCountySheet(cid);
        }, 40);
      });
    });
    container.querySelectorAll<HTMLElement>('[data-follow-house]').forEach((el) => {
      el.addEventListener('click', () => {
        const hid = Number(el.dataset.followHouse);
        const snap = this.session.followHouse(hid);
        if (snap) {
          this.closeDrawer();
          this.enterLoadedWorld(snap);
          this.showToast(`Now following ${snap.ownHouse?.name ?? 'House'}`);
        }
      });
    });
  }
}
