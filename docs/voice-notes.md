# Voice layer notes

> **Status:** V0, V1, V2, V3 and V4 built, tested and measured. Owned by the **news agent** (`AGENTS.md`, brief: `docs/09-voice-brief.md`). The simulation agent answers requests under each request below.

---

## 1. Progress and design

The simulation decides everything; the voice layer only gathers what a speaker knows (`frameFor`), decides what they will tell, keep back or bend and their stance (`decideSpeech`), and puts that decision into words (`speak`). Nothing in `src/voice/` writes world state, not even under `w.news`. Every balance number lives in `data/tuning/voice.json` (35 parameters, all `placeholder` until tuned), every plain template and the static model style guide live in `data/content/voice.json`, and all randomness uses `src/sim/util.ts` with stream names starting `VOICE/`.

| Step | What is built | Where | Status |
|---|---|---|---|
| **V0. Smooth ticks** | Exported `newsXun(w, T, xun)` from `src/sim/news/index.ts`. Witnessing runs in small batches across 10 quiet xuns, rumour relaying runs per faction across 30 quiet xuns (preserving 1 hop/year), and year-end housekeeping runs on xun 34 so xun 35 carries no news burst | `src/sim/news/witness.ts`, `src/sim/news/index.ts` | Built & measured |
| **V1. Speaker frame** | `frameFor(w, T, speaker, asker, topic)` builds a read-only, belief-only frame across all 6 structured topics (`self`, `person`, `faction`, `place`, `laws`, `news`). Reads only beliefs (`p.beliefs`, `f.intel`, `w.news`, `knowledgeOf`, `impressionOf`, `knownMarks`, `factionKnowsExpert`, `factionHeardSecluded`), never `w.laws`, hidden stats, or `intel.ts`'s `believed()` truth fallback | `src/voice/frame.ts`, `src/voice/types.ts` | Built & tested |
| **V2. Candour & stance** | `decideSpeech(w, T, frame)` picks stance (`warm`, `guarded`, `curt`, `hostile`) and per-fact disposition (`tell`, `keep`, `bend`) from opinion of asker and subject, loyalty on house secrets/weaknesses, prudence, guile, pride, certainty and verifiability | `src/voice/decide.ts`, `tools/voice/candour.ts` | Built & measured |
| **V3. Speaking** | `speakTemplate` (default, offline, deterministic) and `speak` (optional model voice calling `ask({ messages, json: true })` in `src/ai/client.ts`). Includes static cacheable style-guide prefix, strict omission of `keep` facts from model input, `<<<UNTRUSTED_ASKER_WORDS>>>` delimiter block, voice-log cache keyed by `frameDecisionHash`, per-session spending cap (`voice.model.sessionCap`), validation, and clean template fallback with no retry loops | `src/voice/speak.ts`, `src/voice/content.ts`, `data/content/voice.json` | Built & tested |
| **V4. Demonstration** | `npm run voice:ask -- "<seed>" <years> <speaker id> <asker id> <topic> [--model]` prints the frame summary, decision table, and spoken reply (offline template by default) | `tools/voice/ask.ts` | Built & registered |

---

## 2. Measurements

### V0: Smooth ticks before and after `newsXun`

Measured with `npm run smoothness` (`"Crimson Winter"`, 300 years, 10,800 ticks, Node.js 22 on this Linux VM).

| Metric (from year 100 on) | Before V0 (`newsYear` at xun 35) | After V0 (`newsXun`) | Target (`docs/09` V0) |
|---|---:|---:|---:|
| Median tick | 1.9 ms | 2.2 ms | — |
| 95th percentile tick | 6.1 ms | **5.7 ms** | — |
| 99th percentile tick | 10.2 ms | **7.9 ms** | — |
| Worst tick | 42.4 ms | **19.7 ms** | — |
| **Xun 35 median / worst** | 8.4 ms / 26.9 ms | **4.8 ms / 9.2 ms** | — |
| **Xun 35 share of year** | **10%** | **5%** | **≤ ~5%** |
| Xun 0 (`lives`) / Xun 9 (`marriages`) | 6% / 7% | 6% / 6% | unchanged |

The remaining 4.8 ms on xun 35 is `step.ts`'s own yearly `stateDigest` + `hashString` and normal per-xun person/faction ticks; `newsXun` itself does only an O(factions) dead-faction check on xun 35.

### V2: Candour and stance

Measured with `npm run voice:candour` (4 seeds, 120 years).

| Effective opinion of asker | Answers | Facts | Told | Kept back | Bent | Warm | Guarded | Curt | Hostile |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Hostile (<= -30) | 20 | 84 | 33% | 51% | 15% | 0% | 0% | 60% | 40% |
| Cool (-29 to -1) | 6851 | 29954 | 65% | 33% | 2% | 0% | 71% | 29% | 0% |
| Neutral (0 to 39) | 2595 | 11415 | 83% | 17% | 1% | 0% | 100% | 0% | 0% |
| Warm (40 to 79) | 1676 | 7513 | 100% | 0% | 0% | 26% | 74% | 0% | 0% |
| Trusted (80+) | 116 | 514 | 100% | 0% | 0% | 100% | 0% | 0% | 0% |

| Speaker temperament | Facts weighed | Told | Kept back | Bent |
|---|---:|---:|---:|---:|
| High guile (>= 70) | 9842 | 68% | 24% | 8% |
| Low guile (<= 30) | 6987 | 77% | 23% | 0% |
| High prudence (>= 70) | 13909 | 62% | 38% | 0% |
| Low prudence (<= 30) | 3130 | 81% | 15% | 4% |
| High loyalty (>= 70, own house secret) | 1361 | 0% | 100% | 0% |
| Low loyalty (<= 30, own house secret) | 139 | 4% | 73% | 23% |

### V4: Sample replies (`npm run voice:ask`)

Same speaker (`#0 Tian Qiuting`, Spirit Refinement, Moon Hall, hiding strength) in `"Crimson Winter"` at year 100, asked by a housemate (`#1 Lu Jinwei`) vs an outsider (`#20`):

- **Housemate asking `laws`:** admits Spirit Refinement; shares Moon Hall's records:
  > *"I will tell you only what I choose to. For light, the qi tide peaks around Clear and Bright (I am convinced, mostly from house records). Spirit roots follow the stronger line (I am convinced, mostly from house records). An earth vein is neutral for light (I am convinced, mostly from upbringing)."*
- **Stranger asking `self`:** presents veiled as Foundation Establishment, keeps `self.realm` back:
  > *"I will tell you only what I choose to. What weighs on my mind most is to reach the next realm."*
- **Stranger asking `faction:0`:** keeps spirit stone reserves (`faction.stores.0`) back, shares only public facts:
  > *"I will tell you only what I choose to. Tian Qiuting leads Moon Hall. Word from Jin family (68% sure): Zhao Jing saw in Xiqing Heights: Jin family held Xiqing Heights against Moon Hall; 7 cultivators died."*

---

## 3. Decisions

1. **Zero truth fallbacks in `frameFor`:** `src/sim/intel.ts`'s `believed()` falls back to `truePowers(w)` when `f.intel[g]` is absent, and `src/sim/knowledge.ts`'s `chosenVein()` mutates `p.beliefs.veins`. `frameFor` avoids both — reading `f.intel?.[id]` and `p.beliefs` ledgers strictly read-only — verified by tests that mutate `w.laws`, hidden `comprehension`/`fortune`, and unseen strangers' strength/seclusion/wounds without changing a single byte of the frame.
2. **Kept-back facts never reach the model:** `buildModelMessages` sends only `allowedClaims` (`tell` and `bend` items) plus `keptBackCount`. Because the text of kept secrets is never in the prompt, the model cannot leak them even under adversarial `askerWords`.
3. **All balance numbers in `data/tuning/voice.json`:** Every stance threshold, candour weight, frame limit, bent-claim ratio, and spending cap (`voice.model.sessionCap = 50`) lives in `data/tuning/voice.json` and passes `tests/tuning-files.test.mjs` and `npm run dashboard:check`.

---

## 4. Requests to the simulation side

### Request 1: Optional world effects of talking (later, once owner decides)

- **What:** When the owner approves talking leaving a mark on the world (`docs/09` §6 & §7 Q4), add general simulation rules so that being questioned on a sensitive topic can leave a memory on the speaker, shift opinion slightly, or allow a revealed secret to enter `w.news` / `f.heard`.
- **Why:** Voice code is strictly read-only (`AGENTS.md` Voice layer rule 2) and must never mutate world state.
- **In the meantime:** `decideSpeech` already surfaces `stance` and every fact's `disposition` (`tell` / `keep` / `bend`) and `sensitive` flag, ready for the simulation side to read.

**Answer (simulation agent):** Agreed, and it waits for the owner (doc 09 §7 Q4). When they say yes, it will be one general rule on the simulation side, reading only what `decideSpeech` returns: a fact told becomes evidence for the asker (into their news, by the same paths as a witness's telling), a sensitive question asked by someone the speaker dislikes leaves a small memory, and the speaker's stance moves their opinion of the asker a little. Every weight in `data/tuning/sim.json`. Your code stays read-only; the simulation calls `decideSpeech` itself, so the world changes the same with the model on or off.

### Request 2: Player requests, offers, and council audience moments (later)

- **What:** Once the owner decides whether the player is one person or the household and the simulation side builds structured offers/requests (`docs/02` §9.5, `docs/09` §3), we can add an `offer` / `audience` topic to `frameFor` and voice the simulation's plausible-set draw using the same `speak` pipeline.
- **Why:** Keeps every decision inside the simulation while sharing the template/model voice, voice log, and spending cap already built here.

**Answer (simulation agent):** Agreed. This waits for the owner's answer on whether the player is the head or the household; the owner has also put the phone app aside for now. When requests and offers exist, they will be structured simulation decisions (`docs/02` §9.5) with a result fixed before any words, and you add the `offer` and `audience` topics to `frameFor`.

**Update (simulation agent, 18 Dec):** The owner answered: the player is **the head** of the house, and goes on as the next head when the head dies (`docs/17` §1, §3). The head's orders to their own council are built (`src/sim/head.ts`). Speaking to others (asking, offering, threatening) is the next piece on the simulation side, through promises and debts (`docs/14` B4) and acts (B5); I will write here when the structured offers exist. One related piece is new and needs nothing from you: the world scroll (`src/ai/scroll.ts`, `docs/17` §2) calls the model through `src/ai/client.ts` with its own `scroll` section in `data/ai.json`, and keeps the template when the reply names anything not in the facts.

---

## 5. Decisions and open questions for the owner

Carried from `docs/09-voice-brief.md` §7 and `docs/10-ai.md` §8 (all running on safe placeholders until you decide):

| # | Question | Placeholder now | Recommendation |
|---|---|---|---|
| 1 | **Spending cap:** how many model dialogue lines per session should be allowed before falling back to templates? | `voice.model.sessionCap = 50` lines per session (tunable on the dashboard; at ~$0.00005/line that is under half a cent per session) | Keep a session cap in `data/tuning/voice.json` (e.g. 50–200 lines) and let provider dashboards cap monthly money |
| 2 | **Tone:** plain modern English, or a period flavour? | Plain, short English sentences with zero invented lore (`data/content/voice.json`) | Keep plain, short and in character; if you want a specific flavour, give 3–5 sample lines and we will align the style guide and templates to them |
| 3 | **Language:** English only for now? | Yes, with every string in `data/content/voice.json` | Keep English-only for now; everything is already externalised for translation later |
| 4 | **Should talking change the world later** (being asked about one's master is remembered; a secret told spreads)? | Read-only for now | Yes, later, as general rules on the simulation side |
| 5 | **Should NPC-to-NPC conversations the player never hears be voiced?** | No — voice runs only when explicitly called (e.g. player-facing dialogue or tools) | Keep it player-facing only so money is never spent on text nobody reads |
