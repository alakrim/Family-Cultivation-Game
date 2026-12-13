# 03: World Laws: a new mystery in every seed

> **Status:** Draft 1 for owner review. This replaces the fixed list of hidden laws in `01` §7 (H1–H6).
> **Code:** `tools/laws.mjs` (generator and effects), `tools/rng.mjs` (seeded randomness), `data/tuning/laws.json` (every number), `tests/laws.test.mjs`.
> Try it: `npm run laws` prints three sample worlds; `npm run laws -- "Your Seed"` prints any seed.

---

## 0. The idea in one paragraph

Every world rolls **its own laws of cultivation**. The grammar stays the same everywhere: realms, roots, the five phases, the breakthrough roll. The truths vary per seed:
- when each element really peaks;
- what spirit veins really do;
- where a dead cultivator's power goes;
- which parent a child's roots come from;
- which elixir recipes really work;
- what feeds heart demons;
- how much room there is at the top;
- what keeps the ancients themselves.

Nobody in the world is told. The player and every NPC learn the same way: by watching what happens, keeping records and drawing conclusions, sometimes wrong ones. Each law changes what is worth doing, so different laws grow different societies. No story is scripted.

---

## 1. Goals

1. **Truly seeded.** A new seed is a world with different truths, not a world with different names.
2. **Discovery is the long game.** Working out *this* world's rules is what a run is about, generation after generation.
3. **Conditions, not scripts** (the Dwarf Fortress goal). Laws only set conditions. Agents act on what they *believe*, and history follows from that.
4. **Fair.** Every law leaves evidence. Fast laws show within the first years; slow ones take generations. Nothing is unknowable.
5. **Same rules for everyone.** NPC factions learn from the same kinds of evidence with the same arithmetic as the player's archive.
6. **Deterministic and cheap.** Integer parameters, counter-based randomness, about 0.04 ms to generate a world.
7. **No AI in the laws.** Laws, evidence, learning and doctrine are plain deterministic code. The AI only voices characters (§11).

---

## 2. What is fixed and what varies

| Fixed in every world (the grammar) | Varies per seed (the laws) |
|---|---|
| Realms, layers and titles | When each element peaks in the year |
| The ten elements; root counts; testing at age six | Whether the five-phase vein teaching holds |
| The five-phase cycles *as taught* | How much crowding thins the qi |
| The breakthrough roll: margin = modifiers + 3d20 − difficulty, and its outcome bands | Which parent passes on roots; hybrid roots; dormant roots |
| That heart demons, qi deviation and ancients exist | Where a dead cultivator's essence goes; what relic bones carry; whether ghosts exist |
| | What raises heart demons; whether some sorrows help |
| | The true elixir recipes and the best harvest times |
| | Room at the top; what anchors an ancient |
| | Comets, great tides, the power of death-soaked ground, the effect of company, the fate of five-phase roots, Void–Light harmony |

The left column is a stable language for forming hypotheses: *"Fire breakthroughs go better at the Summer Solstice."* The right column decides whether that sentence is true here.

---

## 3. The law library (v1: 22 templates)

Each template has seeded **parameters**, the **folk teaching** that everyone believes, and a **signal speed**: how fast evidence piles up.

| Speed | Meaning |
|---|---|
| **fast** | Visible in cultivation speed every season, for everyone. Learnable in the first years. |
| **medium** | Visible over decades: in births, deaths, breakthroughs, crafts. |
| **slow** | Visible over generations. |
| **rare** | Visible in history, in legends, and in how the ancients behave. |

### 3.1 Core laws (in every world)

| Law | What the seed decides | Folk teaching | Speed |
|---|---|---|---|
| **Tides** | Each element's peak solar term. 0–3 elements are off by 2–6 terms from the almanac. Strength ±2–4 at breakthroughs, ±16–32% cultivation speed. | The almanac | fast |
| **Veins** | 0–2 relations of the five-phase vein teaching are reversed (a "feeding" vein starves, or a "starving" one feeds). | Five-phase cycles | fast |
| **Crowding** | None, gentle or harsh thinning of qi where cultivators crowd. | It thins | fast |
| **Inheritance** | Roots pass from the father, the mother, the parent with more roots, alternately by birth order, or skip to the grandparents. | Father's line | medium |
| **Essence** | 30–70% of a dead cultivator's essence goes to the nearest vein, to the killer, to the closest kin, or back to heaven. | To heaven | medium |
| **Relics** | Relic bones carry the dead's will, skills or memories, or are pure essence. | Pure essence | medium |
| **Heart triggers** | Besides kin-killing and betrayal, 2–3 triggers from a list (broken oaths, killing mortals, eating beast flesh, abandoning a disciple, refusing a challenge, long idleness). | Broken oaths and killing mortals | medium |
| **Elixirs** | The true three-herb recipe for each crossing, drawn from 18 herbs. Each classic recipe has a 50% chance of being wrong by one herb. | The classics | medium |
| **Capacity** | Room at the top: 1–4 Yang Spirit and 0–2 Return-to-the-Void cultivators per region, shared or per element. | Nothing; "jealous regions" | rare |
| **Anchors** | What keeps an ancient themselves: bloodline, worship, territory, a chosen vessel, or consuming relic bones. | Nothing | rare |

### 3.2 Optional laws (each world draws 4–7)

| Law | What the seed decides | Folk teaching | Speed |
|---|---|---|---|
| **Great tide** | A 60–240-year qi cycle and the world's current phase. | Golden ages are legends | slow |
| **Comet** | Every 7–40 years: breakthroughs blessed or cursed, dormant roots wake, beasts riot, or the dead walk. | The broom star brings misfortune | medium |
| **Hybrids** | 1–3 pairs of parent elements can produce a variant root (Wind, Thunder, Ice, Void or Light) 5–15% of the time. | Nothing | medium |
| **Birth season** | Being born at an element's peak helps, does nothing, or works in reverse. | It helps | medium |
| **Dormant roots** | Some rootless people wake a root after a secret trigger (near-death above a vein, deep grief…). | Roots are fixed | slow |
| **Five phases** | Five-phase roots are worthless, ignore room at the top, are the only path to Union with the Dao, or never deviate. | Worthless | rare |
| **Void and Light** | They always clash, are strong when balanced, or never clash. | Always clash | slow |
| **Ghosts** | Ghosts rise from grudge deaths, the unburied, or deaths above Void veins. | Stories for children | medium |
| **Inversion** | 1–2 heart demons help a matching element (Ice in grief, Fire in rage, Void in despair, Thunder in vengeance, Metal in shame). | Heart demons always harm | slow |
| **Bonds** | Kin nearby helps; *any* company hurts; twin breakthroughs help; or a protector of the generating element helps greatly. | A protector helps | slow |
| **Harvest** | The herb almanac is wrong about 2–5 herbs. | The herb almanac | medium |
| **Graves** | Ground soaked in death favours two elements and harms two. | Cursed for everyone | medium |

Adding a template later is cheap: write its generator, folk teaching, contradiction test and description, then tell the simulation what it touches.

---

## 4. Generation

- `generateLaws(seed)` draws each law from **its own random stream**, `rand(seed, 'LAWS', lawId, attempt, …)`. Retuning one law never reshuffles the others (tested).
- **Constraints** (tunable in `laws.json`) keep every world playable and discoverable:
  1. At least 3 laws contradict the folk teaching.
  2. The tides or the veins must contradict it, so there is always something to discover in the first years.
  3. 4–7 optional laws.

  If a draw breaks a constraint, the set is redrawn with the next attempt number. That is still deterministic.
- **Across 2,000 seeds:** a world has 15.5 laws on average. Of those, 9.4 contradict the folk teaching, and 1.7 of the contradictions are fast ones. About 1 seed in 12 needs a redraw. The classic Foundation recipe is wrong in 49% of worlds.

### 4.1 Three sample worlds (from `npm run laws`), and what will probably grow from them

These predictions are **not scripted**. They are what agents acting on their beliefs are likely to produce, and the world-run tool will check them later.

**"Crimson Winter"**
- *Laws:* Water really peaks at the Start of Spring, not the Winter Solstice, and Wood and Metal peaks are off too. Crowding is harsh. Children take their roots from the parent with more roots. 58% of a dead cultivator's essence flows into the nearest vein. The classic Foundation and Spirit Refinement recipes are wrong. Only 1 Yang Spirit per region. Ancients anchor through a chosen young vessel. A 162-year great tide is at its height. Ghosts rise from deaths above Void veins.
- *Likely history:*
  - Battles enrich the veins they are fought over, so the richest veins are old battlefields, which draws more battles.
  - Harsh crowding scatters cultivators into many small families and branch houses.
  - The region's single True Lord raises one chosen genius and culls every rival.
  - A golden generation is breaking through now. Its grandchildren will live through the decline.

**"Moon Crane"**
- *Laws:* Metal veins *starve* Water cultivators, though every classic says they feed them. 47% of essence flows to the killer. Relic bones carry memories. Ancients stay themselves by consuming relic bones. A comet every 28 years makes the dead walk. Five-phase cultivators ignore room at the top. Kin nearby helps breakthroughs.
- *Likely history:*
  - Killing the strong makes the killer stronger. Whoever believes it hunts the strong, and if they are right, they rise and others copy them.
  - Bones are both power and intelligence, so grave-robbing is espionage.
  - Water families who settle on Metal veins, as the classics advise, wither without knowing why.
  - A neglected five-phase child is the only person who could ever pass the ceiling.

**"Ashen Peak"**
- *Laws:* Roots come from the *mother's* line. 60% of essence flows to the killer. A blessed comet returns every 22 years, next in year 2. Some rootless people carry a dormant root, which can wake (3%) when they witness a breakthrough of that element. The Metal peak is wrong.
- *Likely history:*
  - Families believe in the father's line, so they marry their daughters away, and their root lines leave with them. Over three generations the bride-receiving families rise and the others decline, and nobody knows why.
  - A family that reads its records may start keeping its daughters and taking in grooms, a Face insult that can become a regional custom within a century.
  - The comet in year 2 brings a wave of breakthroughs nobody will forget, and a comet doctrine (a correct one) forms.

---

## 5. The same textbook attempt in different worlds

A double Water root crossing from Qi Condensation 9 to Foundation, done exactly as the classics say:
- at the Winter Solstice, the almanac's Water peak;
- on a Metal vein, since Metal generates Water;
- with the classic elixir recipe;
- with no protector.

| World | Law effects | Vein (true) | Elixir (true) | Advance | **Death** |
|---|---|---|---|---:|---:|
| "Crimson Winter" | great tide +5 (the solstice is *not* Water's peak here) | feeds | lesser (wrong recipe) | 72% | **9%** |
| "Moon Crane" | tide +4 | **starves** | proper | 68% | **10%** |
| "Ashen Peak" | tide +4 | feeds | proper | 86% | **3%** |

Across 400 worlds, the identical attempt kills between **1% and 46%** (median 9%; 80% of worlds fall between 3% and 19%).

**Following the classics is mostly right, sometimes badly wrong, and the only way to know which is to look.** In code, `breakthroughEffects(world, situation)` turns the situation into the world's verdict, and `applyLaws` patches the candidate passed to the breakthrough rule.

---

## 6. How the player discovers the laws

### 6.1 Evidence is everywhere, if someone writes it down

The simulation records facts as they happen:
- breakthroughs, with the solar term, place, vein, recipe, company, ground, emotional state and result;
- cultivation speed per season, per person and per county;
- births, with both parents' roots, the birth term and the child's tested roots;
- deaths, followed by what happened afterwards to the vein, the killer, the kin and the ghosts;
- comet years, herb potency at harvest, and more.

The player's family sees only what it witnesses or hears about. It keeps only what its **Archive** records.

### 6.2 The Archive

The family archive is a Football Manager-style screen of records with filters, sorting and simple charts (for example, Water cultivation speed by solar term). **Keeping records costs something**: a scribe's time, paper, an archive building. A family that records everything for two centuries knows things its neighbours do not.

### 6.3 Experiments

Advancing *within* a realm cannot kill, and it follows the same laws (tides, veins, crowding, company), so **small advances are cheap experiments.** Examples:
- Send two Qi Practitioners to different veins for a season and compare.
- Schedule seclusions in different solar terms.
- Have a child born at a peak.

Lethal laws (recipes, capacity) still demand risk or old records. That is fair: the dangerous truths should be expensive.

### 6.4 The Hypothesis board

The player pins **hypotheses** built from templates in the same grammar as the laws:
- *"[Water] cultivation is strongest at [Start of Spring]."*
- *"Children's roots come from [the mother]."*
- *"[Ember Pepper] belongs in the Foundation elixir."*

For each hypothesis the board shows **only the family's own evidence**: *"For: 14 · Against: 3 · Records: 17 · Confidence: strong."* It never checks the hypothesis against the truth.

### 6.5 Doctrine

Adopting a hypothesis as **family doctrine** makes the family act on it. Elders time breakthroughs by it, matchmakers use it, teachers pass it to disciples, and the elder's estimate (`01` §5.5) uses it. A wrong doctrine costs lives. A right one is a family secret worth more than a treasure, and rivals will try to steal it.

### 6.6 Other sources

| Source | What it gives | Catch |
|---|---|---|
| **Captured or bought archives** | Another family's records | Their records carry their biases and their mistakes |
| **Grotto-heaven inscriptions** | A dead ancient's beliefs | Usually right, sometimes wrong, sometimes **planted** |
| **Divination** (a Water–Light art) | A yes-or-no answer to one hypothesis, with an error rate that falls with skill | Costly, and it can be wrong |
| **Interrogation** | A captive's sect doctrine | It is only what they believe |
| **Rumour** | What others claim to know | Distorted, low credence |
| **An ancient's servant** | Fragments of the rare laws | Dangerous to obtain |

### 6.7 The Revelation

When a run ends (the family dies out or the player retires), the game reveals the world's true laws next to what the family believed and when it learned each one. Seeds can be shared: *"Try Moon Crane: the vein trick got my whole family."*

---

## 7. How NPCs learn: the same evidence, the same arithmetic

- **Count tables.** Each faction's archive keeps small tables of counts for the hypotheses its scholars track. For example: Fire breakthroughs by solar-term bucket (successes and attempts), or children's roots by which parent had them.
- **A yearly update in integer arithmetic.** A faction adopts a hypothesis when its sample reaches a size set by the council's **Prudence** and the effect clears a threshold. It drops a doctrine only on stronger contrary evidence, scaled by **Zeal**.
  - Impulsive factions adopt after three cases. That is how **superstitions** form: a family that lost two Fire elders in autumn bans autumn breakthroughs forever.
  - Prudent factions wait for twenty cases and are usually right.
- **Beliefs travel** the way people do: master to disciple, in method books (authors write their doctrine into the text), with brides (family lore), by conquest (seized archives) and, weakly, by rumour. **Ancients plant false beliefs on purpose.**
- **Behaviour is generic; beliefs condition it.** No code says "demonic sect". There is one routine: choose the action with the best expected value *under your beliefs*.
  - A faction that believes essence flows to the killer values killing strong cultivators.
  - If the belief is right in this world, the faction grows strong, and others notice and copy it.
  - If it is wrong, the faction just makes enemies.

  Either way the history is emergent.
- **Cost:** about 30 hypotheses × a few cells × ~100 factions, updated once a year. Negligible.

---

## 8. Pre-history: worlds arrive with a past

- Before the player arrives, world generation runs **300–500 years at coarse detail** (cohorts and factions, yearly ticks). Factions rise and fall, doctrines form and spread, and legends, relic bones, enriched veins and haunted battlefields pile up.
- **Survivorship bias does the rest.** Factions with accurate beliefs survive more often, so the old sects and the ancients tend to know the most. "The ancients know the laws" **emerges** instead of being scripted. It is not guaranteed: a lucky sect with a wrong doctrine can still be large.
- Pre-history leaves the starting state: doctrines and archives per faction, legends (which become rumours and inscriptions), vault contents, vein grades, grudges.
- **Budget:** ≤ 20 seconds on a mid-range phone, once per new world, stored in the save. To be measured at M2.

---

## 9. Emergence: how laws turn into history

Every arrow below is an ordinary rule acting on an ordinary belief. None of it is a scripted story.

1. **Essence flows to the killer** → believers hunt the strong → the right believers grow strong → others copy them or band together for protection → the hegemon bans "harvesting" → outlaw sects form. *A demonic path appears as a culture, without a demonic-path script.*
2. **Essence flows to the land** → battles enrich veins → old battlefields hold the richest veins → more battles. *The most fought-over valley in the province gets a name in the chronicle.*
3. **Roots follow the mother, but everyone believes the father** → families marry their daughters out → root lines drain toward the families that receive brides → the losers decline without knowing why → one family reads its records and starts taking in grooms → a regional custom changes over a century.
4. **Room for one Yang Spirit** → the region's True Lord culls every promising Spirit Refinement cultivator → the ambitious emigrate. *A region with a glass ceiling.*
5. **Harsh crowding** → great sects cannot keep disciples in one county → sects become networks of branch temples → more distance, more schisms.
6. **Company hurts breakthroughs** → sects that use protectors lose more people than lone cultivators → the lone-cultivator tradition prospers, and sect elders argue about it for a century.

---

## 10. Difficulty modes

| Mode | What changes |
|---|---|
| **Hidden** (proposed default) | Nothing is told. |
| **Hinted** | The family starts with an ancestor's notebook: three family sayings, two true and one wrong, and the player does not know which. |
| **Known** | The true laws are shown from the start and estimates become exact. For players who want only the society simulation. |
| **Heretic** | At least six laws contradict the folk teaching, and pre-history spreads more wrong doctrine. |

Seeds are shareable in every mode. Because the law library can grow, a shared seed names its content version (*"Moon Crane · v1"*). Saves store their laws, so old saves never change.

---

## 11. The AI's place

**The AI never generates, sees or interprets the true laws.** Laws, evidence, learning and doctrine are deterministic code. Following your direction, AI keys are used **for dialogue**, plus a few cases to be decided later (`02` §9). When an NPC talks about doctrine, the model receives *that NPC's beliefs*, never the truth, so a priest of a wrong doctrine argues for it with full conviction.

---

## 12. Determinism and performance

- Laws are generated once per world (about 0.04 ms) and stored in the save. They are also re-derivable from the seed and the content version.
- Every parameter is an integer or a string (tested), and every draw comes from `tools/rng.mjs`. `rand` and `str32` are pinned by tests, because changing them would change every seed.
- Breakthrough effects are a handful of integer additions.
- NPC learning is one small update per faction per year.

---

## 13. Tuning and the dashboard

Every number lives in `data/tuning/laws.json`:
- how many optional laws a world draws;
- the minimum number of contradictions;
- the ranges for tides, veins, essence, capacity, hybrids, dormant roots, the great tide and the comet;
- the effect sizes for comet, company, inversion and graves.

The balance dashboard (`02` §12) will get a **World laws** page. It will roll a seed and show its laws, and show world-run statistics per law variant, such as *"worlds where essence flows to the killer: demonic factions 3× more common."*

---

## 14. What this changes in docs 01 and 02

- **`01` §7:** H1 (hidden talent: comprehension, fortune, Dao Heart) stays as a *personal* hidden factor, the same in every world. H2–H6 became laws in this library:

  | Old law | Library laws now |
  |---|---|
  | H2 | Tides |
  | H3 | Capacity |
  | H4 | Essence and relics |
  | H5 | Anchors |
  | H6 | Dormant roots and five phases |

  The choice between "none, core three, or all six" is replaced by the difficulty modes in §10.
- **`01` §6:** doctrines are no longer a fixed list. They are beliefs factions form from evidence (§7).
- **`02` §9:** narrowed to dialogue. By default, the seeded utility AI makes every decision, including those involving the player.

---

## 15. Questions for you

1. **Core laws:** should the ten core laws appear in every world, so experienced players know *what* to investigate but not *what is true*? Or should even the core set vary?
2. **Default mode:** Hidden or Hinted (§10)?
3. **Revelation:** reveal every law when a run ends, or keep some hidden so a seed can be replayed?
4. **Scholar suggestions:** should a family scholar (an NPC with the Archive skill) point out patterns in the records? They would use the same small-sample arithmetic as everyone else, so they could be confidently wrong.
5. **Strangeness:** the library is fairly grounded (calendars, blood, death, herbs). Do you also want a few stranger laws, such as true names having power, mortal worship feeding veins, or the dead speaking in dreams?
