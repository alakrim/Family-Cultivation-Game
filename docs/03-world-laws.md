# 03: World Laws: a new mystery in every seed

> **Status:** Draft 2 for owner review. Owner decisions applied:
> - five core laws, with the rest varying per world;
> - Hidden is the only mode, but knowledge exists in the world; each person learns it from their situation (what they were taught, what they observed, what records they could read), and realm only sharpens the senses;
> - the laws are never revealed;
> - no automatic insights: records start basic and grow as the player appoints people to jobs;
> - the library stays grounded.
>
> This replaces the fixed list of hidden laws in `01` §7 (H1–H6).
> **Code:**
> - `tools/laws.mjs`: generator and breakthrough effects;
> - `tools/knowledge.mjs`: how people learn from evidence;
> - `tools/rng.mjs`: seeded randomness;
> - `data/tuning/laws.json` and `data/tuning/knowledge.json`: every number;
> - `tests/laws.test.mjs` and `tests/knowledge.test.mjs`.
>
> **Try it:** `npm run laws -- "Any Seed"` prints a world's laws. `npm run knowledge` prints what seven people in different situations believe in a sample world.

---

## 0. The idea in one paragraph

Every world rolls **its own laws of cultivation**. The grammar is the same everywhere: realms, roots, the five phases, the breakthrough roll. The truths behind it differ per seed:
- when each element really peaks;
- what spirit veins really do;
- which parent a child's roots come from;
- where a dead cultivator's power goes;
- how much room there is at the top;
- a varying set of other laws.

Nobody is told. Knowledge exists in the world: in people, in records, in doctrines. Who holds it depends on their situation: what they were taught, what they have observed, which archives they could read. Higher realms sense qi more sharply, but nobody, at any realm, is handed the truth. Each law changes what is worth doing, so different laws grow different societies. No story is scripted.

---

## 1. Goals

1. **Truly seeded.** A new seed is a world with different truths, not a world with different names.
2. **Discovery is the long game.** Working out *this* world's rules is what a run is about, generation after generation.
3. **Conditions, not scripts** (the Dwarf Fortress goal). Laws only set conditions. Agents act on what they *believe*, and history follows from that.
4. **Fair.** Every law leaves evidence. Fast laws show within the first years; slow ones take generations.
5. **Same rules for everyone.** NPC factions learn from the same kinds of evidence, with the same arithmetic and the same senses, as the player's family.
6. **Deterministic and cheap.** Integer parameters, counter-based randomness, about 0.04 ms to generate a world.
7. **No AI in the laws.** Laws, perception, records and doctrine are plain deterministic code. The AI only voices characters (§11).

---

## 2. What is fixed and what varies

| Fixed in every world (the grammar) | Varies per seed (the laws) |
|---|---|
| Realms, layers and titles | When each element peaks in the year |
| The ten elements; root counts; testing at age six | Whether the five-phase vein teaching holds |
| The five-phase cycles *as taught* | Which parent passes on roots |
| The breakthrough roll: margin = modifiers + 3d20 − difficulty, and its outcome bands | Where a dead cultivator's essence goes |
| That heart demons, qi deviation and ancients exist | Room at the top |
| How sharply each realm senses qi (§6.1) | 6–10 optional laws (§3.2) |

The left column is a stable language for forming hypotheses: *"Fire breakthroughs go better at the Summer Solstice."* The right column decides whether that sentence is true here.

---

## 3. The law library (v1: 22 templates)

Each template has seeded **parameters**, the **folk teaching** everyone believes, and a **signal speed**: how fast evidence piles up.

| Speed | Meaning |
|---|---|
| **fast** | Visible in cultivation speed every season, for everyone. Learnable in the first years. |
| **medium** | Visible over decades: in births, deaths, breakthroughs, crafts. |
| **slow** | Visible over generations. |
| **rare** | Visible in history, in legends, and in how the ancients behave. |

### 3.1 Core laws: five questions every world answers

| Question | Law | What the seed decides | Folk teaching | Speed |
|---|---|---|---|---|
| When does qi flow? | **Tides** | Each element's peak solar term. 0–3 elements are off by 2–6 terms from the almanac. Strength ±2–4 at breakthroughs, ±16–32% cultivation speed. | The almanac | fast |
| Where does it pool? | **Veins** | 0–2 relations of the five-phase vein teaching are reversed (a "feeding" vein starves, or a "starving" one feeds). | Five-phase cycles | fast |
| How does talent pass on? | **Inheritance** | Roots pass from the father, the mother, the parent with more roots, alternately by birth order, or skip to the grandparents. | Father's line | medium |
| Where does power go at death? | **Essence** | 30–70% of a dead cultivator's essence goes to the nearest vein, to the killer, to the closest kin, or back to heaven. | To heaven | medium |
| How many may stand at the top? | **Capacity** | 1–4 Yang Spirit and 0–2 Return-to-the-Void cultivators per region, shared or per element. | Nothing; "jealous regions" | rare |

A core law can happen to match the teaching (the almanac may be right about Water). Players learn *what* to investigate from one run to the next, never *what is true*.

### 3.2 Optional laws: each world draws 6–10 of 17

**The rule that keeps this simple: when an optional law is absent, the common teaching about it is true.** So an optional law, when present, always differs from what people are taught.

| Law | When present | Folk teaching (true when absent) | Speed |
|---|---|---|---|
| **Crowding** | Crowding doesn't thin the qi at all, or thins it far more than taught | It thins a little | fast |
| **Great tide** | A 60–240-year qi cycle, and the world's current phase | (Golden ages are legends) | slow |
| **Comet** | Every 7–40 years: breakthroughs blessed or cursed, dormant roots wake, beasts riot, or the dead walk | The broom star brings misfortune | medium |
| **Hybrids** | 1–3 pairs of parent elements can produce a variant root (Wind, Thunder, Ice, Void or Light) 5–15% of the time | (Nothing) | medium |
| **Birth season** | Being born at an element's peak does nothing, or works in reverse | It helps | medium |
| **Dormant roots** | Some rootless people wake a root after a secret trigger (near-death above a vein, deep grief…) | Roots are fixed | slow |
| **Five phases** | Five-phase roots ignore room at the top, or are the only path to Union with the Dao, or never deviate | Worthless | rare |
| **Void and Light** | Strong when balanced, or never clash | Always clash | slow |
| **Relics** | Relic bones carry the dead's will, skills or memories | Pure essence | medium |
| **Ghosts** | Ghosts rise from grudge deaths, the unburied, or deaths above Void veins | Stories for children | medium |
| **Heart triggers** | Heart demons rise from a different list (2–3 of: broken oaths, killing mortals, eating beast flesh, abandoning a disciple, refusing a challenge, long idleness) | Broken oaths and killing mortals | medium |
| **Inversion** | 1–2 heart demons help a matching element (Ice in grief, Fire in rage, Void in despair, Thunder in vengeance, Metal in shame) | Heart demons always harm | slow |
| **Bonds** | Kin nearby helps; *any* company hurts; twin breakthroughs help; or a protector of the generating element helps greatly | A protector helps | slow |
| **Elixirs** | 1–4 classic recipes are wrong by one herb | The classics are right | medium |
| **Harvest** | The herb almanac is wrong about 2–5 herbs | The herb almanac | medium |
| **Graves** | Ground soaked in death favours two elements and harms two | Cursed for everyone | medium |
| **Anchors** | What keeps an ancient themselves: bloodline, worship, territory, a chosen vessel, or consuming relic bones | (Nothing) | rare |

The classic recipes themselves are seeded per world (three of 18 named herbs for each crossing), so even "the classics" differ between worlds. Adding a template later is cheap: write its generator, folk teaching, contradiction test and description, then tell the simulation what it touches. **Strange laws** (true names, worship feeding veins, dreams) are **out for now**, by your decision.

---

## 4. Generation

- `generateLaws(seed)` draws each law from **its own random stream**, `rand(seed, 'LAWS', lawId, attempt, …)`. Retuning one law never reshuffles the others (tested).
- **Constraints** (tunable in `laws.json`):
  1. At least 3 laws contradict the folk teaching.
  2. The tides or the veins must contradict it, so the fastest evidence always has something to show.
  3. 6–10 optional laws.

  If a draw breaks a constraint, the set is redrawn with the next attempt number. That is still deterministic.
- **Across 2,000 seeds:** a world has 13 laws on average. Of those, 9 contradict the folk teaching, and 2 of the contradictions are fast ones. About 1 seed in 12 needs a redraw. The classic Foundation recipe is wrong in 26% of worlds.

### 4.1 Three sample worlds (from `npm run laws`), and what will probably grow from them

These predictions are **not scripted**. They are what agents acting on their beliefs are likely to produce, and the world-run tool will check them later.

**"Crimson Winter"**
- *Laws:*
  - Water really peaks at the Start of Spring, not the Winter Solstice; the Wood and Metal peaks are off too.
  - Children take their roots from the parent with more roots.
  - 58% of a dead cultivator's essence flows into the nearest vein.
  - Room for one Yang Spirit.
  - Three of the four classic recipes are wrong.
  - Ancients stay themselves through a chosen young vessel.
  - Five-phase cultivators ignore room at the top.
  - Death-soaked ground favours Thunder and Wind cultivators.
- *Likely history:*
  - Battles enrich the veins they are fought over, so the richest veins are old battlefields. That draws more battles, on ground where Thunder and Wind cultivators thrive.
  - Breakthroughs fail more often than the classics promise. Alchemists who experiment become precious, and a family with a working recipe guards it like a treasure.
  - The region's single True Lord raises one chosen vessel and culls every rival. A neglected five-phase child is the only person who could ever stand beside them.

**"Moon Crane"**
- *Laws:*
  - Wood really peaks at the Winter Solstice.
  - Metal veins *starve* Water cultivators, though every classic says they feed them.
  - 47% of essence flows to the killer.
  - Room for two Yang Spirits of each element, and none at Return to the Void.
  - Three classic recipes are wrong.
  - Ancients stay themselves by consuming relic bones.
  - A 61-year great tide is at its height.
  - Breakthroughs go better with kin nearby.
- *Likely history:*
  - Killing the strong makes the killer stronger. Whoever believes it hunts the strong; here they are right, so they rise and others copy them.
  - Nobody can ever reach Return to the Void, so the ancients are stuck at the top and feed on the strong below them.
  - Water families who settle on Metal veins, as the classics advise, wither without knowing why.
  - Clans that break through together in their ancestral halls do better than scattered ones, and "the family seclusion hall" becomes a doctrine.

**"Ashen Peak"**
- *Laws:*
  - Roots come from the *mother's* line.
  - 60% of essence flows to the killer.
  - Relic bones carry the dead's skills.
  - Heart demons rise from refusing a challenge, and breaking an oath does no harm.
  - Ancients consume relic bones.
  - Room for one Yang Spirit.
  - Some rootless people wake a root (3%) when they witness a breakthrough of its element.
  - Twin breakthroughs help.
- *Likely history:*
  - Families believe in the father's line, so they marry their daughters away, and their root lines leave with them. Over three generations the bride-receiving families rise and the others decline without knowing why. A family that reads its records may start keeping its daughters and taking in grooms, a Face insult that can become a regional custom within a century.
  - Refusing a challenge breeds heart demons, and killing the challenger pays, so **duels become the weapon of the strong**. A self-reinforcing duel culture appears with no duel script.
  - Bones carry skills, so relic bones are traded and stolen for the techniques inside them.
  - Oath-breaking costs Face but not the heart. Families that notice this become dangerous allies.

---

## 5. The same textbook attempt in different worlds

A double Water root crossing from Qi Condensation 9 to Foundation, done exactly as the classics say:
- at the Winter Solstice, the almanac's Water peak;
- on a Metal vein, since Metal generates Water;
- with the classic elixir recipe;
- with no protector.

| World | Law effects | Vein (true) | Elixir (true) | Advance | **Death** |
|---|---|---|---|---:|---:|
| "Crimson Winter" | none (the solstice is *not* Water's peak here) | feeds | lesser (wrong recipe) | 54% | **19%** |
| "Moon Crane" | tide +4, great tide +4 | **starves** | lesser (wrong recipe) | 61% | **14%** |
| "Ashen Peak" | tide +4 | feeds | proper | 86% | **3%** |

Across 400 worlds, the identical attempt kills between **under 1% and 35%** (median 5%; 80% of worlds fall between 3% and 19%). Following the classics is mostly right, sometimes badly wrong, and the only way to know which is to look.

---

## 6. Knowledge: who knows what

**Hidden is the only mode.** No screen ever shows a true law, and the game never suggests a pattern. Knowledge exists *in the world*: in people, in records and in doctrines.

### 6.1 Knowledge is evidence, and evidence comes from your situation

Nobody is handed the truth, at any realm. Every notable, and every faction archive, holds a **ledger** for each question they have met, such as *"When does Water peak?"* or *"Which parent passes on roots?"*. A ledger is a set of weights over the possible answers. Evidence adds weight (`tools/knowledge.mjs`, placeholders in `knowledge.json`):

| Source | Examples | Weight |
|---|---|---|
| **Taught** | The almanac everyone grows up with; a sect's lecture; a master's word | 100 for the folk teaching; 150 for a sect's or master's stated answer |
| **Observed** | One year of cultivating (the season it went best, as the cultivator perceived it); a birth they witnessed | 10 each |
| **Records** | An archive they are allowed to read: a share of all the evidence it holds | Up to 600 |

From that, everything else follows:
- **Realm sharpens the senses and nothing more.** Higher realms perceive their own cultivation with less noise, so each year teaches them more. Realm gates nothing and grants nothing: a True Lord who never paid attention still believes the almanac (tested).
- **Access matters as much as realm.** Lectures pass on a sect's conclusions. The archive passes on its evidence. An inner disciple allowed to read a careful sect's archive knows more than a rogue Foundation cultivator who learned alone.
- **Zeal discounts contrary evidence**, by Zeal² percent. The prudent change their minds; zealous sects stay confidently wrong for centuries.
- **Feeling sure is not being right.** How sure someone feels is how strongly their best answer beats its rival. The game also tracks where their evidence mostly came from (taught, observed or records). Both appear in their profile.
- **Big lies are found by anyone; small ones need many eyes.** If the almanac is six solar terms off, a lone cultivator notices within years. If it is two off, only an archive pooling hundreds of observations sees it.

**Example** (`npm run knowledge`): seven people with Water roots in "Crimson Winter", where Water truly peaks at the Start of Spring, three terms before the almanac's Winter Solstice, and roots pass through the parent with more roots. Azure Gate and Red Lotus Temple are both 300-year sects with archives; Red Lotus is zealous.

| Person | Realm | Water peaks at | How sure · mostly from | Roots pass through | How sure · mostly from |
|---|---|---|---|---|---|
| Village youth | Body Constitution | Winter Solstice | convinced · taught | father | convinced · taught |
| Rogue cultivator, 40 years alone | Foundation | Minor Cold | fairly sure · observed | father | fairly sure · observed |
| Elder of a small family (basic records) | Foundation | Minor Cold | a hunch · observed | father | a hunch · observed |
| Outer disciple, Azure Gate (hears lectures) | Qi Condensation | Rain Water | a hunch · taught | stronger | a hunch · taught |
| Inner disciple, Azure Gate (lectures and archive) | Qi Condensation | Major Cold | fairly sure · records | stronger | a hunch · records |
| Inner disciple, Red Lotus Temple (zealous) | Qi Condensation | Winter Solstice | convinced · records | stronger | a hunch · records |
| Hermit True Lord, 700 years alone | Yang Spirit | Start of Spring | fairly sure · observed | stronger | a hunch · observed |
| *Truth (never shown)* | | *Start of Spring* | | *stronger* | |

- The youth repeats the almanac. The rogue, after 40 years alone, is fairly sure of a season two terms off.
- Azure Gate's disciples are within one solar term of the truth, which is close enough for the tide to help them, even at Qi Condensation.
- Red Lotus is convinced of the almanac, yet right about inheritance. Zeal only blocks evidence that contradicts, and most births fit several rules.
- The hermit is right, because he has watched for 700 years, and he still only feels fairly sure.

**Across 99 worlds** where an element's almanac peak is wrong, and 106 worlds where roots don't follow the father:

| Person | Within one term of the true peak | Right about inheritance |
|---|---:|---:|
| Village youth | 8% | 0% |
| Rogue Foundation cultivator, alone | 16% | 0% |
| Elder of a small family (20 births known) | 22% | 41% |
| Outer disciple of a careful sect | 95% | 100% |
| Inner disciple of a careful sect | 96% | 100% |
| Inner disciple of a zealous sect | 4% | 100% |
| Hermit True Lord, 700 years | 100% | 97% |

What this means in play:
- **Knowledge travels with people.** An inner disciple who defects, marries into your family or is captured brings their sect's knowledge, and their sect's mistakes.
- **Asking the right person is a strategy,** and so is giving the right person access to your records.
- **People act on what they believe.** A Foundation elder who is fairly sure the Water disciples should break through in Major Cold schedules them then, whether or not anyone "knows".
- **The same machinery covers every law.** Each law defines what one observation of it looks like (a season's cultivation, a birth, a death and what followed, a recipe's result). Tides and inheritance are the reference implementations.
- **Deterministic.** Every observation is a draw keyed to the person, the question and the year.

### 6.2 Records start basic; jobs make them rich

At the start, the family's records are **basic**:
- the family tree;
- each member's tested roots and realm;
- past breakthroughs as *who, which crossing, which year, lived or died*. No solar terms, places, recipes or company.

As the family grows (if it grows), **the player appoints people to jobs**. Each job records its own kind of evidence. The quality depends on the person doing it: their realm (a Foundation archivist notes how the vein felt), their Prudence (careless keepers leave gaps) and their skill.

| Job | What it records | Laws it bears on |
|---|---|---|
| **Archivist** | Breakthroughs in detail: solar term, place, vein, elixir, company, ground, state of mind | Tides, veins, recipes, company, ground, sorrow, comet |
| **Instructor** | Disciples' cultivation speed by season and place | Tides, veins, crowding, great tide |
| **Clan registrar** | Births: both parents' roots, the birth term, the child's tested roots | Inheritance, birth season, hybrids, dormant roots |
| **Herbalist** | Herb potency at each harvest | Harvest |
| **Alchemist** | Which recipes worked, and how well | Elixirs |
| **Physician** | Heart demons and deviations, and what preceded them | Heart triggers, inversion |
| **Keeper of the ancestral hall** | Deaths and what followed: veins, relic bones, hauntings | Essence, relics, ghosts |
| **Diviner** (a Water–Light art) | Answers to one question at a time, sometimes wrong | Any |
| **Envoy, spymaster** | Other factions' doctrines and records | Second-hand evidence |

Without the job, that evidence is not recorded. People remember anecdotes, but anecdotes are not tables. NPC factions appoint jobs too, by the same utility rules, so a careless sect keeps poor records and stays superstitious.

### 6.3 Experiments

Advancing *within* a realm cannot kill, and it follows the same laws (tides, veins, crowding, company), so **small advances are cheap experiments** once an Instructor is recording them. Examples:
- Send two Qi Practitioners to different veins for a season and compare.
- Schedule seclusions in different solar terms.

The lethal laws (recipes, capacity) still demand risk or old records. That is fair: the dangerous truths should be expensive.

### 6.4 The hypothesis board

In the Archive, the player can pin **hypotheses** built from templates in the same grammar as the laws:
- *"[Water] cultivation is strongest at [Start of Spring]."*
- *"Children's roots come from [the mother]."*

The board **tallies the family's records** for and against, and nothing more: *"For: 14 · Against: 3."* It never judges, never suggests, and never checks against the truth. A tally is only as good as the records: with no Archivist, there are no solar terms to count.

### 6.5 Doctrine

Adopting a hypothesis as **family doctrine** makes the family act on it. Elders time breakthroughs by it, matchmakers use it, teachers pass it to disciples, and the elder's estimate (`01` §5.5) uses it. A wrong doctrine costs lives. A right one is a family secret worth more than a treasure, and rivals will try to steal it.

### 6.6 Other sources

| Source | What it gives | Catch |
|---|---|---|
| **Captured or bought archives** | Another family's records | Their records carry their biases and their mistakes |
| **Grotto-heaven inscriptions** | A dead ancient's beliefs | Usually right, sometimes wrong, sometimes **planted** |
| **Interrogation** | A captive's beliefs and their sect's doctrine | It is only what they believe |
| **Rumour** | What others claim to know | Distorted, low credence |
| **Old masters and ancients** | Centuries of their own observation, usually right | They rarely say, and they lie when it serves them |

### 6.7 No revelation

The game never reveals the true laws, not even when a run ends. What you learned is what your family learned. Replaying a seed means facing the same world again with only what you remember. Only the developer balance dashboard shows the truth.

---

## 7. How NPCs learn: the same evidence, senses and arithmetic

- **The same ledgers.** NPCs and their archives learn exactly as in §6.1. There is no separate NPC rule. A faction's archive is a ledger fed by what its jobs record (§6.2), and its doctrine is what the archive's reading says, once the council feels sure enough.
- **Prudence and Zeal shape the result.** A council adopts a doctrine when its archive's support clears a threshold set by its **Prudence**. **Zeal** discounts evidence against the current doctrine.
  - Impulsive factions adopt after three cases. That is how **superstitions** form: a family that lost two Fire elders in autumn bans autumn breakthroughs forever.
  - Prudent factions wait for twenty cases and are usually right.
- **Beliefs travel** the way people do: master to disciple, in method books (authors write their doctrine into the text), with brides (family lore), by conquest (seized archives) and, weakly, by rumour. **Ancients plant false beliefs on purpose.**
- **Behaviour is generic; beliefs condition it.** No code says "demonic sect". There is one routine: choose the action with the best expected value *under your beliefs*.
  - A faction that believes essence flows to the killer values killing strong cultivators.
  - If the belief is right in this world, the faction grows strong, and others notice and copy it.
  - If it is wrong, the faction just makes enemies.

  Either way the history is emergent.
- **Cost:** about 30 questions × up to 24 cells, for ~100 archives plus the questions each notable has actually met, updated once a year. Negligible.

---

## 8. Pre-history: worlds arrive with a past

- Before the player arrives, world generation runs **300–500 years at coarse detail** (cohorts and factions, yearly ticks). Factions rise and fall, doctrines form and spread, and legends, relic bones, enriched veins and haunted battlefields pile up.
- **Survivorship bias does the rest.** Factions with accurate beliefs survive more often, and the oldest people have watched the longest with the sharpest senses. So "the ancients know the laws" **emerges** instead of being scripted. It is not guaranteed: a lucky sect with a wrong doctrine can still be large.
- Pre-history leaves the starting state: doctrines and archives per faction, legends (which become rumours and inscriptions), vault contents, vein grades, grudges. The player's own family starts small, with basic records (§6.2).
- **Budget:** ≤ 20 seconds on a mid-range phone, once per new world, stored in the save. To be measured at M2.

---

## 9. Emergence: how laws turn into history

Every arrow below is an ordinary rule acting on an ordinary belief. None of it is a scripted story.

1. **Essence flows to the killer** → believers hunt the strong → the right believers grow strong → others copy them or band together for protection → the hegemon bans "harvesting" → outlaw sects form. *A demonic path appears as a culture, without a demonic-path script.*
2. **Essence flows to the land** → battles enrich veins → old battlefields hold the richest veins → more battles. *The most fought-over valley in the province gets a name in the chronicle.*
3. **Roots follow the mother, but everyone believes the father** → families marry their daughters out → root lines drain toward the families that receive brides → the losers decline without knowing why → one family reads its records and starts taking in grooms → a regional custom changes over a century.
4. **Room for one Yang Spirit** → the region's True Lord culls every promising Spirit Refinement cultivator → the ambitious emigrate. *A region with a glass ceiling.*
5. **Refusing a challenge breeds heart demons, and killers take essence** → the strong issue challenges as a weapon → duel culture hardens. *A martial custom with no duel script.*
6. **Company hurts breakthroughs** → sects that use protectors lose more people than lone cultivators → the lone-cultivator tradition prospers, and sect elders argue about it for a century.

---

## 10. Hidden, always

There are no difficulty modes for now. The game is always Hidden, and knowledge lives in people, records and sources (§6). If we want difficulty settings later, the lever already exists in tuning: the minimum number of laws that contradict the teaching.

Seeds are shareable. Because the law library can grow, a shared seed names its content version (*"Moon Crane · v1"*). Saves store their laws, so old saves never change.

---

## 11. The AI's place

**The AI never generates, sees or interprets the true laws.** Laws, perception, records and doctrine are deterministic code. Following your direction, AI keys are used **for dialogue**, plus a few cases to be decided later (`02` §9). When an NPC talks about cultivation, the model receives *that NPC's beliefs and certainty*, never the truth. A Foundation elder who is "fairly sure" sounds fairly sure, and a priest of a wrong doctrine argues for it with full conviction.

---

## 12. Determinism and performance

- Laws are generated once per world (about 0.04 ms) and stored in the save. They are also re-derivable from the seed and the content version.
- Every parameter is an integer or a string (tested), and every draw comes from `tools/rng.mjs`. `rand` and `str32` are pinned by tests, because changing them would change every seed.
- Breakthrough effects are a handful of integer additions.
- Ledgers are small integer arrays, held only by notables and archives, and only for questions they have met. They are updated once a year.
- NPC learning is one small update per faction per year.

---

## 13. Tuning and the dashboard

Every number is in a tuning file:
- **`laws.json`:** optional laws per world, the minimum number of contradictions, the parameter ranges, and the effect sizes for comet, company, sorrow and graves.
- **`knowledge.json`:** perception noise per realm, the weight of teaching, observation and records, how much evidence a birth gives, and the thresholds for feeling a hunch, fairly sure or convinced.

The balance dashboard (`02` §12) will get a **World laws** page. It will roll a seed and show its laws, show what people in different situations come to believe there, and compare world-run statistics per law variant, such as *"worlds where essence flows to the killer: demonic factions 3× more common."*

---

## 14. What this changes in docs 01 and 02

- **`01` §7:** H1 (hidden talent: comprehension, fortune, Dao Heart) stays as a *personal* hidden factor, the same in every world. H2–H6 became laws in this library:

  | Old law | Library laws now |
  |---|---|
  | H2 | Tides (core) |
  | H3 | Capacity (core) |
  | H4 | Essence (core) and relics |
  | H5 | Anchors |
  | H6 | Dormant roots and five phases |
- **`01` §5.5 and §6:** estimates and doctrines draw on what people have learned (§6.1) and on the family's records. Doctrines are no longer a fixed list.
- **`02`:**
  - Factions appoint people to **jobs**.
  - Beliefs are part of the world model.
  - §9 is narrowed to dialogue.

---

## 15. Questions for you

1. **Jobs:** is the list in §6.2 right for knowledge-gathering jobs? Would you add, merge or cut any? Other jobs (steward, guard captain, treasurer) belong to the society design.
2. **Ancients:** should the player ever be able to get an ancient to share what they know, as a patron's gift, at a price, or under duress, knowing they may lie? Or should their knowledge stay out of reach, visible only through what they do?
