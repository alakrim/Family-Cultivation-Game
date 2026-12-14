# 05: The Simulation Core

> **Status:** Draft 4 for owner review. Since Draft 4 the year's work is spread over its ticks for in-game smoothness: each person and each faction has a xun of its own (§1, §1.1). Draft 4 adds the heights (§6.1): small gaps between experts of one realm, duels that lay the land waste and wound the winner, and councils that fear a rival's great cultivator. It makes pay real (§4): escort work is limited, and the unpaid leave. It makes land a burden and keeps experts to their cultivation (§6.2). It makes the heights need rare treasures and few seats (§6.3). It checks families by what they can provide (§2.2) and lets people work for a living (§4). People now go into seclusion (doc 06 §3.6), and on journeys to a rare treasure (doc 06 §3.7). Draft 3 added, from the owner's answers, blood and roof in families (§5.4), customs of succession in sects (§5.5), the price of mortal kin (§2.1) and a leader's standing: renown, devotion, plots and coups (§5.6). It re-measures everything. Draft 2 added beliefs about other factions (§5.3) and stewards who hold the land (§4, §5.2). This is the first running version of the living world described in `00-north-star.md` and `02-simulation-architecture.md`. It runs 300 years of a 75-county province in about 11 seconds on the development machine, with no tick much heavier than another (§1.1, §10). Every number is a placeholder in `data/tuning/sim.json`. The numbers in this doc come from `npm run world`, `npm run provision`, `npm run equilibrium`, `npm run leaders`, `npm run succession`, `npm run mercy`, `npm run standing`, `npm run heights`, `npm run land`, `npm run treasures` and `npm run smoothness`.
> **Code:** `src/sim/` (see §11 for the file map). **Tests:** `tests/sim-*.test.ts`.

---

## 0. What it is

A world is made of people. Factions are made of those people. Every year, each person lives, marries, cultivates, breaks through or dies. Each faction's leader and elders choose what the faction does, each from their own temperament, grudges and situation. History is what comes out. There are no events written in advance and no rules that name a kind of faction.

Try it:

```bash
npm run world -- "Crimson Winter" 300          # census, factions, great events
npm run world -- "Crimson Winter" 300 --why    # how each council voted last
npm run world -- "Crimson Winter" 300 --level 1 --faction 0   # one faction's whole story
```

## 1. The year

One tick is one *xun* (ten days); 36 make a year (doc 02 §4). The year's work is spread over its ticks so that no tick does much (§1.1).

| When | What happens | Code |
|---|---|---|
| Xun 0 | The dead leave the list of the living; factions at war with the same foe warm to each other; deaths; children grow up; births | `life.ts`, `factions.ts` |
| Xun 9 | Marriages; rogues appear and join or found factions | `life.ts` |
| Xun 18 | Each faction forms its beliefs about the others (§5.3) | `intel.ts` |
| Xun 22 | Rare treasures: the dead's pass on, new ones appear, stores hand them out (§6.3). Seekers go on journeys, on their own xun (doc 06 §3.5) | `treasures.ts` |
| Xun 27 | Harvest, veins, unrest, revolts, upkeep | `economy.ts` |
| Each person's own xun, `id mod 36` | They take in last year (temperament, doc 06 §3.1), their memories fade, they weigh wants and fears (doc 06 §3.3), they withdraw or come out (doc 06 §3.6), cultivate and try to cross | `temper.ts`, `life.ts`, `wants.ts`, `seclusion.ts`, `cultivation.ts` |
| Each faction's own xun, `(id × 7 + 3) mod 36` | It settles its year (succession, archivist, doctrine, stewards, who moves out or deserts, dissent, heirs, challenges, plots, renown), then its council meets and acts | `factions.ts` |
| Xun 35 | What was seen this year spreads (doc 08) | `news/` |
| End of year | The year's state hash is stored | `step.ts` |

### 1.1 Smooth ticks

The owner: what matters is in-game smoothness; a whole run may take up to about 45 s on the development machine. The game steps one tick at a time, up to 8 a second in play and as fast as it can when advancing (doc 02 §4.1). A tick that does a whole year's work at once is a stall the player feels.

Until now, two ticks did most of the year's work: xun 0 (everyone's year, every faction's year) and xun 24 (everyone's cultivation). Now each person and each faction has a xun of its own, and the world's own passes have one each. `npm run smoothness` times every tick of a 300-year run of "Crimson Winter", counting from year 100:

| | Before | Now |
|---|---|---|
| Median tick | 0.0 ms | 1.1 ms |
| 95th percentile | 5.8 ms | 3.1 ms |
| 99th percentile | 9.3 ms | 4.6 ms |
| Worst tick | 18.2 ms | 10.8 ms |
| The heaviest xun's share of the year's work | 42% (xun 0), then 36% (xun 24) | 7% (xun 9) |
| Ordinary ticks' share of the year's work | 18% | 72% |
| Average year | 18.7 ms | 37.8 ms |

The worst tick is mostly a garbage-collection pause, which lands on any tick. The scheduled heavy ticks are now marriages (xun 9), births and deaths (xun 0) and beliefs about others (xun 18), each about 2–3 ms. Under the new clock "Crimson Winter" took a different course: 1,108 people alive at the end, against 893, and 26 factions against 11, so its average year costs more. Over many seeds the worlds are the same size (below).

**Does the order change the world?** A person now cultivates and faces their year on their own xun, and a faction settles its year just before it decides. That changes each seed's history, as any change does. It does not change the kind of world:

| Over 24 new seeds, first century (mean) | Before | Now |
|---|---|---|
| People alive | 539 | 537 |
| Wars declared | 23.0 | 24.2 |
| Counties changing hands | 46.6 | 48.2 |
| Factions alive | 10.4 | 10.6 |
| Factions ended | 9.9 | 9.6 |
| Changes of leader | 24.5 | 24.4 |

Over 12 seeds and 300 years the measures stay in the same ranges (§8). The whole of `npm run equilibrium` takes about 100 s against 79 s, about a quarter more: going over the living once per xun costs more than once a year, and the worlds of these 12 seeds came out a little larger.

**Same answers, less work.** Some of the time was saved without changing any outcome (the state hashes are the same before and after):
- a council looks up what it believes of each neighbour once, not once per councillor and option;
- a faction with no estimate of another counts only that faction's strength, not the whole world's;
- beliefs about others find where each faction's people are in one pass, not one per faction;
- a marriage judge reads their house's doctrine once, not once per candidate;
- the random number helper keeps the hashes of the strings it sees again and again.

The rule for later work: anything done once a year for everyone goes on each person's or faction's own xun; anything done once a year for the world gets a xun of its own, away from the others. Nothing the simulation decides with is kept between ticks outside the saved state, so a save taken mid-year carries on exactly.

## 2. People

- **Birth.** Children's roots follow the world's **true** inheritance law (doc 03). Families arrange marriages on what they **believe** that law is.
- **Rootless children.** A family keeps its rootless children as mortal kin, because they carry the bloodline: their children may be rooted. How many grown mortal kin it keeps is the head's choice, and each costs the household's stores (§2.1). The rest, furthest from the head's line, move out among the commoners. In sects and companies a rootless child grows up among the commoners, counted but not followed.
- **Marriage.** Each faction's head judges matches by roots, realm, standing with the other side and their own pride. The couple's household follows each family's doctrine on inheritance. If the two sides cannot agree, there is no match. A leader never marries out of the faction they lead.
- **Death.** People die of age, illness, failed breakthroughs, battle and duels.
- **Memory.** Kin remember who killed their own. Children inherit grievances at half strength. Every memory fades by 2 a year.

### 2.1 What mercy costs

The owner's answer: keeping many mortal kin is the head's choice, and a merciful head pays for it.

| Rule | What it does |
|---|---|
| The head's choice | Each year the head decides how many grown mortal kin to keep per county held: up to 16, times their mercy, which is 100 − (ruthlessness + greed) ÷ 2. A head of mercy 50 keeps 8 |
| The stores run short | Then a head keeps fewer, as far as they are prudent. A head who cannot see the cost keeps feeding everyone |
| The price of mercy | Each grown mortal kin costs 6 spirit stones a year, five times a Qi Condensation cultivator's needs. A household short of stones cultivates at 55% speed and buys lesser elixirs or none |
| The price of hardness | Whoever is turned out, and their close kin who stay, hold it against the head (−25 opinion, fading by 2 a year). Fewer mortal kin also means fewer children, and so fewer rooted ones |
| The player | Sets the number outright, as a standing choice. No adjustment for shortage: the player decides |

`npm run mercy` takes 8 worlds at year 30, sets every family head to one choice, and counts the next 60 years for the families alive at year 30:

| | Keep none | As their temperament has it | Keep the most (16 a county) |
|---|---|---|---|
| Families surviving | 28 of 57 | 29 of 57 | 28 of 57 |
| Stones per surviving family | 2242 | 1574 | 1516 |
| Cultivators (Qi and up) | 110 | 235 | 251 |
| Grown mortal kin | 2 | 221 | 470 |
| Rooted children born | 76 | 137 | 154 |
| Mortal kin turned out | 104 | 105 | 40 |
| Members holding it against the head that kin were turned out | 44 | 77 | 71 |
| Family-years short of stones | 785 | 1291 | 1360 |

Each choice has a price:
- **Hard heads** end richest, with half again as many stones, but have half the cultivators: their bloodline thins.
- **Merciful heads** have the most cultivators and rooted children, but are short of stones more often than anyone.
- **Heads who follow their temperament** trim kin when the stores run short, and are resented most for it.

Survival hardly differs over 60 years.

One more thing this shows: about a third of all family-years are short of stones, while the rich hold thousands with nothing to spend them on. Scarcity is real for the poor and absent for the rich. That is the owner's point 1 (§12).

### 2.2 What a household can provide (owner's answer)

The owner: a family's growth is checked by its ability to provide for its members. "A prosperous family should both feel happier and a bit careful with marriage, as their name is now something important to upkeep, and a family in very tough times should be an easier thing for their members to go elsewhere: actively seek sect enrolment, marry into a different family or simply leave."

**Provision** is how well a household has provided of late, from −100 (hard times) to 100 (prosperous). Every faction has one:
- A year short of stones lowers it by 25.
- A year that ends with three years' upkeep in the stores raises it by 10.
- Any other year it drifts 5 toward nothing.

| Effect | Rule |
|---|---|
| **Content or sour** | Members think better of a leader whose house provides: up to +20 when prosperous, −20 in the hardest times |
| **Careful with marriage** | A prosperous house asks up to 15 more of a match, and lets its people wed commoners up to 30% less often. Suitors are drawn to a prosperous house and shy from a hungry one |
| **No room for another mouth** | In the hardest times, a family weds its people to commoners up to half as often |
| **Going elsewhere** | In a family whose provision is below zero, each grown member weighs going, as far as hunger pushes them (up to 60) and ambition outweighs loyalty. Blood holds them (−40); the devoted never go; the head, the heir and the head's spouse stay. 15% of that lean is the chance to go in a year. **Where:** an unwed cultivator seeks a sect that will take them (the rule rogues use); others unwed mean to marry into another household; a married couple leaves with their young children only if both are pushed hard (50 or more) |

`npm run provision -- 6 300` follows every family every year, grouped by provision, and compares worlds where provision has no effect on marriage or leaving:

| How well the family has provided | Family-years | Births per 100 members a year | Married in, per 100 a year | Left, per 100 a year | What grown members think of the head |
|---|---|---|---|---|---|
| Prosperous (50 or more) | 3,055 | 3.0 | 2.0 | 1.0 | 61 |
| Comfortable (0 to 49) | 1,701 | 3.4 | 1.7 | 2.0 | 31 |
| Lean (−1 to −49) | 451 | 3.2 | 1.7 | 3.1 | 20 |
| Hard times (−50 or less) | 6,431 | 2.7 | 1.2 | 2.8 | 6 |

| At year 300, 6 seeds | Families | Their members | Everyone alive |
|---|---|---|---|
| As tuned | 22 | 609 | 5,072 |
| No effect on marriage or leaving | 48 | 3,145 | 8,395 |

What it does:
- **Growth is checked.** Without it, families keep growing in peace: 3,145 members by year 300. With it, 609.
- **Poor houses fade.** More than half of all family-years are hard times. Most of them belong to landless families, remnants of conquest with no income but work (§4). Their people marry out, enrol in sects or leave, and the family ends. 22 families are left at year 300, against 48.
- **People feel it.** Members of a prosperous family think 61 of their head on average; in hard times, 6.

**How it was tuned.** The first version emptied families: 37 members in 15 families at year 300. Two things drove it: a whole household walked out when one in-law wanted to, and a family in the hardest times could not marry at all. Now a couple leaves only if both would, and hunger halves commoner matches at most.

## 3. Cultivation

People cultivate on their beliefs and are judged by the true laws (doc 01, doc 03 §6.8):
- They try a breakthrough at the term they believe is best, on the vein they believe suits them.
- Speed comes from root depth, the true vein relation, the faction's stones and comprehension.
- Whether to try at all comes from their own prudence and ambition, and from how desperate they are as their lifespan runs out.

## 4. Economy and reach

| Flow | Rule |
|---|---|
| Mortals | Grow toward the county's carrying capacity; raids cut them |
| Tax | Grain from mortals, sold for stones |
| Veins | Stones by grade² |
| Upkeep | Every cultivator at Qi Condensation or above draws stones, and so does every grown mortal kin a family keeps (§2.1); war adds 40% per war. Short factions cultivate slower and turn rogues away |
| **Work** | While a household's provision is below 50, its grown people up to Foundation work for stones where they live: 2 a year for a mortal, 3 at Body Constitution, 4 at Qi Condensation, 10 at Foundation. Work is one job per 2,000 mortals in the county, shared by everyone working there; more hands than jobs earn nothing more. A cultivator who works loses 30% of their cultivation time. Leaders, stewards and experts do not work; companies earn by escort instead. Without it, a family with no land had no income at all |
| Escort work | A company earns 3 stones per job a year. Jobs come from the mortals where it works: its counties and wherever its people are, one job per 5,000 mortals. Swords beyond the jobs earn nothing |
| **The unpaid leave** | After a year short of stones, each grown cultivator of a sect or company who is not devoted to the leader may leave, as far as greed outruns loyalty (30% of greed − loyalty + 10, per year). Spouse and young children go too. They wander as rogues and join whoever can pay. A family's people stay: it is their house |
| **Reach** | Rule thins with travel time from the seat: beyond 15 days, each day costs 2% of the county's income and adds unrest |
| **Stewards** | Every county beyond the seat needs a member to hold it, chosen by the leader (§5.2) and living there. A steward calms the county by 3 a year; a county no one holds gains 8 unrest a year |
| **Revolt** | A county at 90 unrest may throw off its ruler (never the seat) |

Keeping to itself for a year calms a faction's lands. So conquest has a cost that falls hardest on those who conquer most.

**Why pay had to become real.** Companies used to earn 3 stones per member, however many they had. While wars kept numbers down, nobody noticed. Once great cultivators deterred attack (§6.1), one company in one seed grew to 593 Qi Condensation members. With limited escort work and desertion, the same company has 148.

## 5. Factions are their people

### 5.1 The council

Each year a faction's **council** meets once:
- the leader, with weight 3 in a family, 2 in a sect, 4 in a mercenary company;
- up to 4 elders: the strongest grown members, each with weight 1.

Every councillor scores every option from **their own** personality, memories and the faction's situation. The weighted sum of scores decides. The chronicle says who wanted what.

| Option | What raises a councillor's score | What lowers it |
|---|---|---|
| Keep to itself | Prudence; recent losses; restless lands | |
| Claim an empty county | Ambition, greed; the county's worth | Prudence |
| Raid a neighbour | Greed, ruthlessness, grudges, being short of stones; loot in reach × chance of success | Prudence, good relations |
| Make or press war | Ambition, ruthlessness, pride, grudges; the best enemy county in reach × chance of winning | Prudence, good relations |
| Seek peace | Prudence; losses; years at war; being short of stones | Pride, ruthlessness, grudges |
| Seek an alliance | Prudence, loyalty, good relations, a threatening neighbour | Pride |
| Take in disciples (sects, companies) | Ambition; too few cultivators | Lack of stones |

- **Strength is a means, not a reason.** Being stronger adds to the wish to fight only up to a cap. Being weaker counts in full. A war needs a prize, a raid needs loot, or someone needs a grudge.
- **Strength as believed.** Councils weigh others' strength and stones as they believe them (§5.3), never as they are.
- **The weaker side can buy peace.** It offers the county the other wants most, or a share of its stones. The other council weighs the offer against fighting on.
- **Coalitions.** Factions at war with the same enemy warm to each other each year, which opens alliances. An ally sends half its strength when a member is attacked.

### 5.2 Leaders change, and so does the faction

| Mechanism | Rule |
|---|---|
| Succession | Families pass by blood first (§5.4), then to the head's children, grandchildren, siblings and nephews, then the strongest. Sects follow their own custom (§5.5). Companies go to the strongest |
| Challenge | Only where the custom is that the strongest leads: a member stronger than the leader may challenge them. It takes ambition of at least 60, loyalty below 50 and a poor opinion of the leader. The duel is decided by strength, and 40% are to the death |
| Stewards | The leader gives each county beyond the seat to the member they trust most: their own opinion of them (kin, like minds, old debts) plus a weight for realm. So leaders favour their kin and friends without a rule saying so |
| Dissent | Elders overruled by a wide margin hold it against the leader. Strong members left out of the council grow restless as far as their ambition outruns their loyalty; a steward more than 15 days from the seat, twice as fast. Anyone who thinks poorly of the leader grows restless in proportion (§5.6). Dissent fades and resets with a new leader |
| Schism | Comes out of a plot (§5.6). Followers are the plotters, those who think more of the rebel than of the leader, and the rebel's household. **The rebels take the counties they hold as stewards.** The new faction copies the old records and starts with a quarter of the stones and a feud |
| Course change | When a new leader's first ten years differ sharply from the last leader's (40% or more of decisions aggressive against 10% or fewer, or the reverse), the chronicle notes it |

A real example, from seed "Jade River" (`npm run world -- "Jade River" 200 --faction 25 --level 1`):

> **Year 162.** Gu Xin, captain of Gu's Company (ambition 80, prudence 20), declares war on the Liu family; 2 of his 4 elders would rather have done something else. He refuses the Liu family's offers of peace each year.
> **Year 166.** Cao Feiling (ruthlessness 75) succeeds him and refuses peace for twelve years running. In year 176 the chronicle notes that under Cao Feiling the company turned from peace to war.
> **Year 178.** Xu Dan (prudence 42, ruthlessness 41) succeeds. His council still refuses peace that year; in year 179 it accepts the Liu family's offer.
> **Years 179–196.** Xu Dan keeps to the company's own affairs most years. In year 188 the chronicle notes the turn from war to peace.
> **Year 197.** Xu Dan declares a new war, on the River Sword Sect. Peaceful is not the same as harmless.

Nothing in the rules says "Gu's Company is warlike" or "peaceful". Its leaders were, each in their own way.

### 5.3 What councils know of others

A council weighs war, raids and peace terms on what its faction **believes** about the others (`intel.ts`). Only the battle itself uses the truth.

| Evidence | Error in judging strength and stones |
|---|---|
| A battle with them | None: each side sees what the other really fielded |
| Their land or people where ours are (watched) | ± 10% |
| Their land next to ours, or our allies' (known) | ± 30% |
| Rumour only | ± 60%, and only if we have nothing better from the last 10 years |

Each faction forms its estimates once a year and keeps them until better evidence comes. So they go stale: a quiet neighbour can grow strong without anyone noticing, and a council can start a war it should not have.

### 5.4 Blood and roof (families)

The owner's rule: a family led by someone who married in has been annexed softly. That is taboo. A child of the blood who grew up under another roof leading it should feel somewhat off.

How fit a member is to head a family:

| Level | Who |
|---|---|
| 2 | Descends from the founder **and** came of age (16) in this family |
| 1 | Descends from the founder, but came of age elsewhere: say, the child of a daughter who married out, who later came back |
| 0 | Married in, or joined from outside |

| Rule | What it does |
|---|---|
| Succession | The highest level wins. Within a level, cultivators come first if there are any; then the old head's children, grandchildren, siblings and nephews; then the strongest. A mortal of the blood comes before a cultivator who married in. Someone who married in leads only when no grown member of the blood is left |
| Opinion | Members of the blood think 40 less of a head who married in and 15 less of one raised elsewhere. Low opinion feeds dissent, challenges and schisms through the rules of §5.2, so the taboo has consequences without a rule of its own |
| Regency | If a child of the blood is at home, the one who married in holds the family as **regent** for them, and the blood think only 10 less of them |
| Handing back | A head below level 2 hands the family to a more fit heir once one is grown, **if** their loyalty is at least their ambition. Otherwise they keep it, and the blood keep thinking less of them. A regent who will not hand over is a regent no longer: the full taboo falls on them |
| Kin across lines | Each close relative (parent, child, sibling, spouse) a councillor has in another faction makes them 20 less keen to raid or war on it, and 20 keener on peace or alliance with it. So marriages bind factions without a rule that says "allies by marriage" |

The chronicle marks each case: "…who married into the Hou family, now leads it. Its own blood call it a disgrace." If the in-law came from another faction: "Its own blood whisper that the Wei family is swallowing them."

`npm run succession` (12 seeds, 300 years):

| Changes of head | To a regent, for a child of the blood | Regents who would not hand over | To one who married in, with no child of the blood at home | …of them from another faction | To blood raised elsewhere | Handed back to the blood |
|---|---|---|---|---|---|---|
| 365 | 35 | 9 | 59 | 7 | 6 | 12 |

Rule by one who married in, with no child of the blood to hold it for, happens in about one change of head in six. It happens only when the blood has no grown member at home: they died, married out or broke away. Seven times in twelve worlds the in-law came from another faction: the soft annexation the owner described.

### 5.5 Customs of succession (sects)

The owner's answer: usually the strongest leads, but doctrine plays a role, and a few sects are led by a chosen heir or some other arrangement. Each sect has a **custom**. A starting sect's custom comes from its past (rolled: 20% a named heir, 15% an election, the rest the strongest). A sect that breaks away keeps the custom it grew up with.

| Custom | Who leads next | What it does to the sect |
|---|---|---|
| The strongest | The strongest member | Anyone who outgrows the leader may challenge them (§5.2) |
| A named heir | Whom the master names. Each year the master weighs every grown cultivator by their **own** opinion of them (kin, friends, debts), their realm and their youth, and names the best. They change their mind only for someone clearly better. A named heir, like a leader, does not marry out | No challenges. A member **stronger** than the heir resents the master each year, as far as their ambition outruns their loyalty. That feeds schisms |
| An election | The strongest grown cultivators each vote: for themself if their ambition outruns their loyalty, otherwise for whom they think best, by their own opinion and the candidate's realm. Most votes win; a tie goes to the stronger | No challenges. A well-liked elder can beat a stronger one |

`npm run succession` (12 seeds, 300 years; sects and companies):

| Custom | Factions | Changes of leader | New leader not the strongest | Challenges | Schisms from them |
|---|---|---|---|---|---|
| The strongest | 90 | 305 | 66 (22%) | 10 | 51 |
| A named heir | 32 | 96 | 43 (45%) | 0 | 21 |
| An election | 17 | 53 | 18 (34%) | 0 | 7 |

"Not the strongest" is checked a year after each change, so even "the strongest" shows 22% from breakthroughs, deaths and coups in that year. Against that floor, heirs and elections pick someone else half again to twice as often. Where the strongest leads, there are still challenges; elsewhere there are none.

A real line of named heirs, from seed "Equilibrium 2": the old master of Star Gate names Han Yu in year 0; Han Yu succeeds three years later and names Hua Haoheng; Hua Haoheng succeeds in year 19 and names Lei Ming, then changes his mind for Yu Jinrong in year 34; Yu Jinrong succeeds in year 65 and names Ning Xingning, who succeeds in year 112. Five masters in 112 years, each chosen by the one before. One member, Lan Xi, broke away along the way, in year 96.

`tests/sim-succession.test.ts` checks that a named heir succeeds, that a named heir stays home, that elders can elect a well-liked member over the strongest, and that challenges happen only where the strongest leads.

### 5.6 A leader's standing: renown, devotion, plots

The owner's answer: victories and a rising name should make the young look up to the leader, almost to worship. A leader with many defeats and little affection from the elders can be betrayed with very little warning. Family elders are usually of the blood, so they start closer. The same rules hold for every leader, the player included.

| Rule | What it does |
|---|---|
| Renown | The leader's record, from −100 to 100. A battle won adds to it and a battle lost takes from it, **measured against the odds**: beating a stronger foe is glorious, crushing a weak one adds almost nothing, losing when favoured is shameful. Each of one's own dead, a county lost, a revolt, or peace bought with land or stones takes from it. It fades by 2 a year and dies with the leader |
| Admiration | Each member's opinion of the leader moves with renown, by 40% plus a point for every year they are under 60, plus half their zeal. The young and the zealous feel it most |
| Of one blood | Members of a family's blood think 15 better of each other, so a family's elders start closer to its head |
| Devotion | A member whose opinion of the leader reaches 100 is devoted. The devoted never start or join a plot, always tell the leader of one, and stand between the leader and a blade. When most of the young are devoted, the chronicle says so: "The young of the Hou family speak of Hou Wen with awe." |
| Contempt | A member who thinks poorly of the leader grows restless each year, by a fifth of how poorly |
| Plots | A restless, ambitious, strong member who is not devoted may start a plot, at most one a year in a faction. The plotter sounds out two members a year, those they judge to favour them over the leader, and judges as well as they are cunning. Those who do favour the plotter join. Those who do not may tell the leader, the more likely the more loyal they are |
| The leader's eye | Each year a leader may notice a plot, the likelier the more cunning they are and the more who know |
| Coming to light | A leader of ruthlessness 60 or more has the plotter put to death; a gentler one casts them out, and does not take them back |
| Breakaway | A plotter who could not lead in the leader's place (in a family, one not of the blood raised there) plans to leave. Once a year has passed and someone has joined, they go, with all who favour them (§5.2) |
| Coup | A plotter who could lead, and is ruthless, plans to kill the leader. Only the leader and the devoted stand in the way; the rest wait to see who wins. They strike when stronger than those guards, or after 6 years regardless. Strength decides, with luck. The killer leads; the dead leader's kin remember it |
| Clues | The owner: a leader hears only what spies and devoted members report. When a plotter wins someone over, one of the faction's grown people where they met sees it half the time (less if the plotter is cunning: down to a quarter). The one who saw keeps quiet unless they think 80 or more of the leader (owner); then they tell the leader in private. One who thinks 95 or more of the leader is livid: the plotters they know of become their personal enemies (a grievance of 60). The same holds for one asked to join who refuses, who may also tell as far as they are loyal. The leader then has heard: "Tao Lan says Ning Qingxin and He Yingzhu have been seen together more than usual." Each whisper heard makes the leader likelier to see through the plot, as far as they are cunning. No one else hears it. Spies are not in the game yet |
| What a leader has heard | Each faction keeps what its leader was told in the last 10 years, with who told it (`reports.ts`). It is not proof. For the player's faction, this is what the player reads; the same rule holds for every leader |

`npm run standing -- 12 30` takes 12 worlds at year 30, gives every leader one record, and counts what their own people do over the next 30 years:

| | Great victories (renown 100) | As they are | Bitter defeats (renown −100) |
|---|---|---|---|
| Members devoted to the leader at once (%) | 86 | 1 | 0 |
| The young holding the leader in awe (chronicle) | 94 | 0 | 0 |
| Whispers of plots reported to the leader | 0 | 0 | 0 |
| Plots told to the leader by one asked to join | 7 | 8 | 1 |
| Plots the leader uncovered | 0 | 0 | 7 |
| …of them after hearing whispers | 0 | 0 | 0 |
| Plots that struck with no whisper heard | 4 | 6 | 38 |
| Members who told the leader in private (opinion 80+) | 3 | 0 | 0 |
| Plotters made personal enemies (opinion 95+) | 1 | 0 | 0 |
| Breakaways | 1 | 3 | 18 |
| Coups | 2 | 2 | 8 |
| Coups that failed | 1 | 1 | 11 |
| Leaders still leading at the end | 99 of 176 | 98 of 176 | 92 of 176 |

After victories, most members are devoted. Few plot, and those asked to join tell. After defeats, nobody tells, and there are about six times as many breakaways and coups as under leaders left as they are (37 against 6).

**Whispers are rare, and that comes from the people.** Over 6 worlds of 300 years, plotters won someone over 412 times; someone saw it 107 times. Most who saw favoured the plotter, because plots grow where the leader is disliked. With the owner's bar of 80, 2 whispers reached a leader. In ordinary worlds few think that well of their leader: 64% of members are between 0 and 24, and about 1% at 75 or more (scratch measure over the same worlds). A loved leader is warned; a disliked one hears almost nothing, and only spies could change that (not in yet).

A real betrayal, from seed "Jade River":

> **Year 121.** Grey Lanterns give Taigu Ford to Mist Peak for peace.
> **Year 122.** Ning Qingxin and He Yingzhu of Grey Lanterns have been seen together more than usual.
> **Year 123.** Ning Qingxin rises against Ye Xianjing with 4 others, kills them, and now leads Grey Lanterns.

Ye Xianjing had taken Grey Lanterns the same way, seventy years before. In seed "Crimson Winter", Stone Abode's masters are killed by their own in years 168, 174 and 194; each time the dead master's kin remember who did it. Nothing in the rules says "Stone Abode is treacherous".

`tests/sim-standing.test.ts` checks that the young feel renown more than the old, and that defeats bring more breakaways and coups than victories while victories bring devotion.

## 6. Conflict

- **Power.** Each realm is worth about four times the one below. Within a realm each layer adds a little (§6.1). A wounded cultivator fights at half strength. Counties add levies from their mortals, and defenders get a home bonus of 25%.
- **Battles.** A single roll weighted by power decides the winner. Deaths fall on both sides; higher realms are shielded from lower ones and exposed to higher ones. The defender's fighters remember who came for them.
- **Raids** carry off a fifth of the defender's stones.
- **Wars** are declared and then fought each year the council presses them. Winning a battle takes the county fought over. A landless enemy is fought where its people are.
- **Ending.** A faction with no land and no fighters is destroyed. One with no one able to cultivate ends.

### 6.1 The heights (owner's answer 1)

The owner asked for three things that need no new lore:
- battles past Foundation are very serious;
- a Spirit Refinement expert deters even a faction whose own expert is stronger, because the gaps inside that realm are small;
- a fight between two experts lays waste to the land and wounds the winner unless one clearly outclasses the other.

**Small gaps.** Each layer adds a share of the realm's power:

| Realm | Layers | Each layer adds | Top layer against the first |
|---|---|---|---|
| Body Constitution | 5 | 10% | 1.40× |
| Qi Condensation | 9 | 8% | 1.64× |
| Foundation | 5 | 10% | 1.40× |
| Spirit Refinement and above | 6 / 3 / 3 | 3% | 1.15× (Spirit Refinement) |

**Duels.** When both sides of a battle field someone at Spirit Refinement or above, their best fight each other first:
- The odds follow their power.
- An advantage is **clear** when one has at least 1.5 times the other's power. Between two healthy experts of one realm, it never is. A wound or a whole realm makes it clear.
- The loser dies (70% if the advantage was clear, 30% if not) or flees badly hurt.
- If the advantage was not clear, **the winner is wounded too**: a dao injury and half strength for 10 years.
- **The land pays.** The county loses half its mortals and each neighbour a fifth. Unrest rises by 30 there and 12 next door. Each vein in the county above grade 1 may lose a grade (30%).
- The battle goes on without the loser.

**Deterrence.** A council knows a rival's greatest cultivator by fame; a great name travels further than any count of swords. Before a raid or war on a faction with an expert, each councillor weighs the peril:
- **Outmatched** (their best is of a higher realm than ours): a large peril, larger for the prudent.
- **Matched** (same realm): a smaller one, plus more for the councillor who would have to fight. The prize of war counts for half, since the land would be ruined.
- **We outclass them:** no peril.
- **Where:** experts keep to their cultivation and defend only where they live (§6.2), and everyone knows a great one lives at the seat. A blow anywhere else carries a quarter of the peril, and no ruin.

Peril is weighed against everything else: greed, a grudge, an ongoing war. So experts still fight when the reasons are strong enough.

`npm run heights -- 6 300` runs 6 seeds for 300 years twice: once as tuned and once with councils blind to the peril.

| | Councils weigh the peril | Councils blind to it |
|---|---|---|
| Faction-years with a Spirit Refinement cultivator or greater | 11,336 | 9,709 |
| Attacks on such factions, per 100 of their years | 2.4 | 8.4 |
| …of them by a faction with no one of that realm | 119 | 281 |
| Attacks on other factions, per 100 of their years | 14.6 | 17.0 |
| Duels between experts in battle | 9 | 63 |
| …in which the loser died | 2 | 24 |
| …in which the winner was wounded | 6 | 49 |

A faction with an expert is attacked about 3.5 times less often than if no one feared its expert. It is still raided at its borders, where its expert does not come out. Duels in battle are rare (9 in 1,800 world-years), and most leave the winner wounded. Experts fight each other far more often over treasures (§6.3).

**How many experts.** In "Crimson Winter" (`npm run world`), 37 people are at Spirit Refinement at year 300, among about 840 cultivators. The owner judged that rare enough: Spirit Refinement is not to be thinned out. What the heights need (rare items, few seats) is to give experts something to want and fight over, not to cut their number.

### 6.2 Land is a burden; experts keep to their cultivation (owner's answers 2 and 3)

The owner: land costs "time spent ruling it, time spent resolving local conflicts, diffusion of talent, resources spent on its upkeep". And: "the world of Foundation and below should feel more chaotic. Spirit Refinement experts and above should feel rare, and usually occupied."

| Cost | Rule |
|---|---|
| **Time spent ruling** | A leader spends 10% of their time ruling the seat, and 3% more per county held beyond it. A steward spends 25% holding their county. Time spent ruling is taken off cultivation speed. At most 75% |
| **Local quarrels** | Each county's unrest takes time to settle: 20% of a person's time per 100 unrest. A steward settles their own county's; the leader settles the seat's and those of counties no one holds |
| **Talent spread thin** | A battle is fought by those who can be there. Defenders who live within 6 days of it rally; attackers march from up to 30 days away, but stewards stay to hold their counties. Levies come only from the side's counties within 6 days |
| **Upkeep** | Each county beyond the seat costs 5 stones a year, and up to 10 more when restless |
| **Experts keep to their cultivation** | A cultivator at Spirit Refinement or above holds no county. They defend only the county they live in, and march only to a fight they voted for |

`npm run land -- 6 300` samples every faction every 10 years, grouped by the counties it holds. The second arm makes land free: no ruling time, no county upkeep, everyone at every battle.

| Counties held | Leader's time spent ruling | Strength that can defend a county (% of the whole) | Short of stones | Led by an expert |
|---|---|---|---|---|
| 1 | 11% | 93% | 61% | 35% |
| 2–5 | 17% | 56% | 39% | 50% |
| 6–10 | 30% | 35% | 21% | 58% |
| 11 or more | 57% | 20% | 25% | 56% |
| *11 or more, land made free* | *0%* | *81%* | *19%* | *62%* |

| | Largest faction's counties at the end of each century (median) |
|---|---|
| As tuned | 21 / 24 / 22 |
| Land made free | 22 / 28 / 31 |

What it does:
- **A great domain is slow and thin.** The leader of 11 or more counties loses more than half their cultivation time, and any one county can be defended with a fifth of the faction's strength. Free land would let the largest power keep growing; as tuned, it stops at about 22 counties.
- **The lower world is chaotic.** Borders are raided and counties change hands, while experts stay home (§8: wars per century 26 / 22 / 14, against 22 / 10 / 10 before).
- **Small houses survive.** A family is no longer fought by a great sect's whole strength at once: a median of 7 families are alive at year 300, against 2 before (§8).
- **Land still pays.** The largest domains are short of stones less often than the smallest. Upkeep is a placeholder; raising it would make land a plainer loss.

### 6.3 What the heights need: rare treasures and few seats (owner's answer 1)

The owner: "Maybe not just one person, but very few people, like two or three. And they need rare items." Gaps are filled from *The Mirror Legacy*, as the owner asked; the research is `docs/90-research-mirror-legacy.md` §6. We take its structure, not its names.

**Rare treasures.**
- **What:** a treasure has one element. It appears now and then in a county, owned or not: each county has a 0.4% chance a year. Land does not make more of them.
- **Who hears of it:** an omen goes up. Factions that know that county (doc 03 §6) hear of it, and so does anyone with no faction within 12 days.
- **What it is for:** from Spirit Refinement up, every layer and every crossing needs a treasure of the cultivator's own element, used up when they reach for it. Crossing *into* Spirit Refinement needs none, so the number of experts stays as it was (the owner judged it right).
- **Seeking:** an expert who needs one, and has heard of one of their element, may set out for the nearest on a journey (doc 06 §3.5). They go county by county along the roads, and are away from their people while they do. No one sets out after a treasure someone of their own faction is already on the road for. At the place, each search takes 9 xun and finds it with a 40% chance; after 4 they give up.
- **Fighting for it:** when rivals of different factions meet at the same treasure, each weighs the other by what they can see (doc 08, `impressionOf`). A prudent one may let a rival who seems stronger have it. Otherwise they fight in person, by the duel rules of §6.1. The land around is laid waste, the winner is often wounded, and the one who lost remembers and goes home.
- **After death:** a treasure passes to whoever killed its holder, or else to the holder's faction, whose leader gives it to the member they favour who needs it.
- **Unclaimed:** a treasure no one takes is gone after 30 years, withered or taken by someone from beyond.

**Seats** (owner: two or three holders; the shape from *The Mirror Legacy*):

| Seat | Holders per element | How it is taken |
|---|---|---|
| Main seat | 1 | By whoever crosses into Yang Spirit while it is empty |
| Lesser seats | 2 | By crossing into Yang Spirit with the main holder's leave: their opinion of the aspirant must be at least 20. A refused aspirant remembers it |

- To stand at Yang Spirit, one must hold a seat of one's element. Without a free one, or without leave, one waits at the wall.
- Return to the Void needs the main seat itself.
- A lesser seat's holder fights at 80% of the strength the realm would give.
- A seat is freed only by its holder's death.

`npm run treasures` runs 8 seeds for 300 years, as tuned and with nothing needed. The first column is from before journeys, when a seeker found a treasure without travelling; the second is with journeys:

| | Before journeys | As tuned | Nothing needed |
|---|---|---|---|
| Treasures that appeared | 753 | 753 | 753 |
| …found by a seeker | 306 | 282 | 0 |
| …used | 306 | 280 | 0 |
| …gone unclaimed | 433 | 460 | 711 |
| Fights over a treasure | 102 | 41 | 0 |
| …in which the loser died | 38 | 13 | 0 |
| Expert-years spent waiting for a treasure (%) | 42 | 47 | 0 |
| Spirit Refinement alive at the end | 285 | 295 | 312 |
| …their average layer | 1.5 | 1.6 | 2.8 |
| Ever reached Yang Spirit | 1 | 0 | 3 |

What it does:
- **Experts are occupied.** Almost half of an expert's years are spent at a wall, looking for the one thing that opens it. Most of the rest go to cultivation, at 45 years a layer.
- **The heights are fought over, not the land.** 41 fights over treasures in 2,400 world-years, a third of them fatal. A loser who lives, and the kin of one who dies, remember the winner. Journeys cut the fights by more than half: rivals must now be at the same place at the same time, and no faction sends two of its own after one treasure.
- **As many experts, lower down.** The same number reach Spirit Refinement, but they climb its layers more slowly, so the gaps between them stay small.
- **Seats are not yet tested by the world.** Only one person reached Yang Spirit in 1,800 world-years, so no one has yet been refused a seat in a run. `tests/sim-treasures.test.ts` checks the rules directly. Seats will matter once the pace of the heights is revisited (Draft 2 Q4).

**Not built yet** (from the research): border seats between two elements; what an ownerless seat does when its holder dies; old holders who scheme to keep aspirants down or kill a rival holder.

## 7. What the map sees

`projectFor(world, faction)` (`projection.ts`) builds the `MapProjection` of `src/contracts/map.ts` for any faction, the player's included. It shows only what that faction's people could know:

| Knowledge | Where |
|---|---|
| Watched (3) | Counties it holds, and counties where its people are |
| Known (2) | Next to those; where it fought in the last 5 years; its allies' and in-laws' lands |
| Rumoured (1) | A step beyond what it knows; the other lands of factions it knows |
| Unknown (0) | Everything else: black, with no owner, settlement or layer data |

- **Relations:** all of its own; between others, only open wars and alliances near what it sees.
- **Omens:** breakthroughs, deaths of the great and battles within its knowledge, plus great signs that everyone sees.
- **Layers:** unrest, known veins, and standing with each owner.
- **Size and speed:** a projection is under 10 KB as JSON and takes about a millisecond.
- **Movers:** travellers on the road (doc 06 §3.5). The faction's own are shown all the way to where they are going. Strangers are shown only in counties it watches, on the road they are on, with no house named.
- **Not yet:** armies do not move along roads.

## 8. Does the world stay alive?

A simulated world can die in three ways: it **stagnates** (nothing happens), it **collapses** (everyone dies out) or it falls under a **hegemon**. `npm run equilibrium` runs 12 seeds for 300 years and reports each century as min / median / max over seeds:

| Measure | Century 1 | Century 2 | Century 3 |
|---|---|---|---|
| Factions alive | 9 / 12 / 16 | 6 / 11 / 19 | 10 / 18 / 24 |
| Of them families | 4 / 6 / 10 | 1 / 6 / 12 | 1 / 9 / 20 |
| Largest faction's share of counties (%) | 14 / 25 / 29 | 21 / 34 / 49 | 16 / 37 / 54 |
| Wars declared | 12 / 25 / 32 | 5 / 16 / 37 | 8 / 15 / 37 |
| Counties changing hands | 19 / 43 / 57 | 4 / 34 / 63 | 11 / 30 / 56 |
| New factions (schisms, foundings) | 1 / 2 / 5 | 1 / 6 / 16 | 1 / 10 / 16 |
| Factions ended | 6 / 8 / 11 | 1 / 5 / 15 | 0 / 4 / 10 |
| People alive | 408 / 682 / 1078 | 536 / 929 / 1533 | 570 / 964 / 1297 |
| Changes of leader | 14 / 29 / 33 | 6 / 16 / 32 | 5 / 16 / 63 |
| Highest realm alive | 4 / 4 / 4 | 4 / 4 / 4 | 4 / 4 / 4 |

**Result:** of the 36 centuries, none stagnated, none collapsed (fewer than 4 factions or 150 people), and none ended under a great power holding 60% of the land; the most any faction held was 54%. This is with journeys (doc 06 §3.7): experts now travel to a treasure, are away from their people while they do, and meet rivals only at the place. Just before journeys the most any faction held was 48%, and the third century had a median of 16 factions and 7 families. The clock and each new rule change each seed's history, so single seeds move; the ranges hold. Earlier, life moving temperament (doc 06 §3.1) made the later centuries livelier and removed a stagnant century (seed "Equilibrium 10", years 100–199, eight powers deterring one another). No one reaches Yang Spirit within 300 years in any seed. Compared with Draft 3 (same script):
- **More factions.** A median of 18 factions in the third century, against 12. A small house faces only the part of a great sect's strength that can reach it (§6.2).
- **More families than in Draft 3.** A median of 9 in the third century, against 3, though poor, landless families now fade (§2.2).
- **About as much war.** Median wars per century 25 / 16 / 15, against 28 / 19 / 15. Experts deter attacks on their homes (§6.1), stay out of border fights, and fight each other over treasures instead (§6.3).
- **Growth checked.** The median alive in the third century is 964, against 782 in Draft 3 and 1,118 before provision (§2.2).

**How it was tuned.** The first version emptied families: 37 members in 15 families at year 300. Two things drove it: a whole household walked out when one in-law wanted to, and a family in the hardest times could not marry at all. Now a couple leaves only if both would, and hunger halves commoner matches at most.

## 3. Cultivation

People cultivate on their beliefs and are judged by the true laws (doc 01, doc 03 §6.8):
- They try a breakthrough at the term they believe is best, on the vein they believe suits them.
- Speed comes from root depth, the true vein relation, the faction's stones and comprehension.
- Whether to try at all comes from their own prudence and ambition, and from how desperate they are as their lifespan runs out.

## 4. Economy and reach

| Flow | Rule |
|---|---|
| Mortals | Grow toward the county's carrying capacity; raids cut them |
| Tax | Grain from mortals, sold for stones |
| Veins | Stones by grade² |
| Upkeep | Every cultivator at Qi Condensation or above draws stones, and so does every grown mortal kin a family keeps (§2.1); war adds 40% per war. Short factions cultivate slower and turn rogues away |
| **Work** | While a household's provision is below 50, its grown people up to Foundation work for stones where they live: 2 a year for a mortal, 3 at Body Constitution, 4 at Qi Condensation, 10 at Foundation. Work is one job per 2,000 mortals in the county, shared by everyone working there; more hands than jobs earn nothing more. A cultivator who works loses 30% of their cultivation time. Leaders, stewards and experts do not work; companies earn by escort instead. Without it, a family with no land had no income at all |
| Escort work | A company earns 3 stones per job a year. Jobs come from the mortals where it works: its counties and wherever its people are, one job per 5,000 mortals. Swords beyond the jobs earn nothing |
| **The unpaid leave** | After a year short of stones, each grown cultivator of a sect or company who is not devoted to the leader may leave, as far as greed outruns loyalty (30% of greed − loyalty + 10, per year). Spouse and young children go too. They wander as rogues and join whoever can pay. A family's people stay: it is their house |
| **Reach** | Rule thins with travel time from the seat: beyond 15 days, each day costs 2% of the county's income and adds unrest |
| **Stewards** | Every county beyond the seat needs a member to hold it, chosen by the leader (§5.2) and living there. A steward calms the county by 3 a year; a county no one holds gains 8 unrest a year |
| **Revolt** | A county at 90 unrest may throw off its ruler (never the seat) |

Keeping to itself for a year calms a faction's lands. So conquest has a cost that falls hardest on those who conquer most.

**Why pay had to become real.** Companies used to earn 3 stones per member, however many they had. While wars kept numbers down, nobody noticed. Once great cultivators deterred attack (§6.1), one company in one seed grew to 593 Qi Condensation members. With limited escort work and desertion, the same company has 148.

## 5. Factions are their people

### 5.1 The council

Each year a faction's **council** meets once:
- the leader, with weight 3 in a family, 2 in a sect, 4 in a mercenary company;
- up to 4 elders: the strongest grown members, each with weight 1.

Every councillor scores every option from **their own** personality, memories and the faction's situation. The weighted sum of scores decides. The chronicle says who wanted what.

| Option | What raises a councillor's score | What lowers it |
|---|---|---|
| Keep to itself | Prudence; recent losses; restless lands | |
| Claim an empty county | Ambition, greed; the county's worth | Prudence |
| Raid a neighbour | Greed, ruthlessness, grudges, being short of stones; loot in reach × chance of success | Prudence, good relations |
| Make or press war | Ambition, ruthlessness, pride, grudges; the best enemy county in reach × chance of winning | Prudence, good relations |
| Seek peace | Prudence; losses; years at war; being short of stones | Pride, ruthlessness, grudges |
| Seek an alliance | Prudence, loyalty, good relations, a threatening neighbour | Pride |
| Take in disciples (sects, companies) | Ambition; too few cultivators | Lack of stones |

- **Strength is a means, not a reason.** Being stronger adds to the wish to fight only up to a cap. Being weaker counts in full. A war needs a prize, a raid needs loot, or someone needs a grudge.
- **Strength as believed.** Councils weigh others' strength and stones as they believe them (§5.3), never as they are.
- **The weaker side can buy peace.** It offers the county the other wants most, or a share of its stones. The other council weighs the offer against fighting on.
- **Coalitions.** Factions at war with the same enemy warm to each other each year, which opens alliances. An ally sends half its strength when a member is attacked.

### 5.2 Leaders change, and so does the faction

| Mechanism | Rule |
|---|---|
| Succession | Families pass by blood first (§5.4), then to the head's children, grandchildren, siblings and nephews, then the strongest. Sects follow their own custom (§5.5). Companies go to the strongest |
| Challenge | Only where the custom is that the strongest leads: a member stronger than the leader may challenge them. It takes ambition of at least 60, loyalty below 50 and a poor opinion of the leader. The duel is decided by strength, and 40% are to the death |
| Stewards | The leader gives each county beyond the seat to the member they trust most: their own opinion of them (kin, like minds, old debts) plus a weight for realm. So leaders favour their kin and friends without a rule saying so |
| Dissent | Elders overruled by a wide margin hold it against the leader. Strong members left out of the council grow restless as far as their ambition outruns their loyalty; a steward more than 15 days from the seat, twice as fast. Anyone who thinks poorly of the leader grows restless in proportion (§5.6). Dissent fades and resets with a new leader |
| Schism | Comes out of a plot (§5.6). Followers are the plotters, those who think more of the rebel than of the leader, and the rebel's household. **The rebels take the counties they hold as stewards.** The new faction copies the old records and starts with a quarter of the stones and a feud |
| Course change | When a new leader's first ten years differ sharply from the last leader's (40% or more of decisions aggressive against 10% or fewer, or the reverse), the chronicle notes it |

A real example, from seed "Jade River" (`npm run world -- "Jade River" 200 --faction 25 --level 1`):

> **Year 162.** Gu Xin, captain of Gu's Company (ambition 80, prudence 20), declares war on the Liu family; 2 of his 4 elders would rather have done something else. He refuses the Liu family's offers of peace each year.
> **Year 166.** Cao Feiling (ruthlessness 75) succeeds him and refuses peace for twelve years running. In year 176 the chronicle notes that under Cao Feiling the company turned from peace to war.
> **Year 178.** Xu Dan (prudence 42, ruthlessness 41) succeeds. His council still refuses peace that year; in year 179 it accepts the Liu family's offer.
> **Years 179–196.** Xu Dan keeps to the company's own affairs most years. In year 188 the chronicle notes the turn from war to peace.
> **Year 197.** Xu Dan declares a new war, on the River Sword Sect. Peaceful is not the same as harmless.

Nothing in the rules says "Gu's Company is warlike" or "peaceful". Its leaders were, each in their own way.

### 5.3 What councils know of others

A council weighs war, raids and peace terms on what its faction **believes** about the others (`intel.ts`). Only the battle itself uses the truth.

| Evidence | Error in judging strength and stones |
|---|---|
| A battle with them | None: each side sees what the other really fielded |
| Their land or people where ours are (watched) | ± 10% |
| Their land next to ours, or our allies' (known) | ± 30% |
| Rumour only | ± 60%, and only if we have nothing better from the last 10 years |

Each faction forms its estimates once a year and keeps them until better evidence comes. So they go stale: a quiet neighbour can grow strong without anyone noticing, and a council can start a war it should not have.

### 5.4 Blood and roof (families)

The owner's rule: a family led by someone who married in has been annexed softly. That is taboo. A child of the blood who grew up under another roof leading it should feel somewhat off.

How fit a member is to head a family:

| Level | Who |
|---|---|
| 2 | Descends from the founder **and** came of age (16) in this family |
| 1 | Descends from the founder, but came of age elsewhere: say, the child of a daughter who married out, who later came back |
| 0 | Married in, or joined from outside |

| Rule | What it does |
|---|---|
| Succession | The highest level wins. Within a level, cultivators come first if there are any; then the old head's children, grandchildren, siblings and nephews; then the strongest. A mortal of the blood comes before a cultivator who married in. Someone who married in leads only when no grown member of the blood is left |
| Opinion | Members of the blood think 40 less of a head who married in and 15 less of one raised elsewhere. Low opinion feeds dissent, challenges and schisms through the rules of §5.2, so the taboo has consequences without a rule of its own |
| Regency | If a child of the blood is at home, the one who married in holds the family as **regent** for them, and the blood think only 10 less of them |
| Handing back | A head below level 2 hands the family to a more fit heir once one is grown, **if** their loyalty is at least their ambition. Otherwise they keep it, and the blood keep thinking less of them. A regent who will not hand over is a regent no longer: the full taboo falls on them |
| Kin across lines | Each close relative (parent, child, sibling, spouse) a councillor has in another faction makes them 20 less keen to raid or war on it, and 20 keener on peace or alliance with it. So marriages bind factions without a rule that says "allies by marriage" |

The chronicle marks each case: "…who married into the Hou family, now leads it. Its own blood call it a disgrace." If the in-law came from another faction: "Its own blood whisper that the Wei family is swallowing them."

`npm run succession` (12 seeds, 300 years):

| Changes of head | To a regent, for a child of the blood | Regents who would not hand over | To one who married in, with no child of the blood at home | …of them from another faction | To blood raised elsewhere | Handed back to the blood |
|---|---|---|---|---|---|---|
| 365 | 35 | 9 | 59 | 7 | 6 | 12 |

Rule by one who married in, with no child of the blood to hold it for, happens in about one change of head in six. It happens only when the blood has no grown member at home: they died, married out or broke away. Seven times in twelve worlds the in-law came from another faction: the soft annexation the owner described.

### 5.5 Customs of succession (sects)

The owner's answer: usually the strongest leads, but doctrine plays a role, and a few sects are led by a chosen heir or some other arrangement. Each sect has a **custom**. A starting sect's custom comes from its past (rolled: 20% a named heir, 15% an election, the rest the strongest). A sect that breaks away keeps the custom it grew up with.

| Custom | Who leads next | What it does to the sect |
|---|---|---|
| The strongest | The strongest member | Anyone who outgrows the leader may challenge them (§5.2) |
| A named heir | Whom the master names. Each year the master weighs every grown cultivator by their **own** opinion of them (kin, friends, debts), their realm and their youth, and names the best. They change their mind only for someone clearly better. A named heir, like a leader, does not marry out | No challenges. A member **stronger** than the heir resents the master each year, as far as their ambition outruns their loyalty. That feeds schisms |
| An election | The strongest grown cultivators each vote: for themself if their ambition outruns their loyalty, otherwise for whom they think best, by their own opinion and the candidate's realm. Most votes win; a tie goes to the stronger | No challenges. A well-liked elder can beat a stronger one |

`npm run succession` (12 seeds, 300 years; sects and companies):

| Custom | Factions | Changes of leader | New leader not the strongest | Challenges | Schisms from them |
|---|---|---|---|---|---|
| The strongest | 90 | 305 | 66 (22%) | 10 | 51 |
| A named heir | 32 | 96 | 43 (45%) | 0 | 21 |
| An election | 17 | 53 | 18 (34%) | 0 | 7 |

"Not the strongest" is checked a year after each change, so even "the strongest" shows 22% from breakthroughs, deaths and coups in that year. Against that floor, heirs and elections pick someone else half again to twice as often. Where the strongest leads, there are still challenges; elsewhere there are none.

A real line of named heirs, from seed "Equilibrium 2": the old master of Star Gate names Han Yu in year 0; Han Yu succeeds three years later and names Hua Haoheng; Hua Haoheng succeeds in year 19 and names Lei Ming, then changes his mind for Yu Jinrong in year 34; Yu Jinrong succeeds in year 65 and names Ning Xingning, who succeeds in year 112. Five masters in 112 years, each chosen by the one before. One member, Lan Xi, broke away along the way, in year 96.

`tests/sim-succession.test.ts` checks that a named heir succeeds, that a named heir stays home, that elders can elect a well-liked member over the strongest, and that challenges happen only where the strongest leads.

### 5.6 A leader's standing: renown, devotion, plots

The owner's answer: victories and a rising name should make the young look up to the leader, almost to worship. A leader with many defeats and little affection from the elders can be betrayed with very little warning. Family elders are usually of the blood, so they start closer. The same rules hold for every leader, the player included.

| Rule | What it does |
|---|---|
| Renown | The leader's record, from −100 to 100. A battle won adds to it and a battle lost takes from it, **measured against the odds**: beating a stronger foe is glorious, crushing a weak one adds almost nothing, losing when favoured is shameful. Each of one's own dead, a county lost, a revolt, or peace bought with land or stones takes from it. It fades by 2 a year and dies with the leader |
| Admiration | Each member's opinion of the leader moves with renown, by 40% plus a point for every year they are under 60, plus half their zeal. The young and the zealous feel it most |
| Of one blood | Members of a family's blood think 15 better of each other, so a family's elders start closer to its head |
| Devotion | A member whose opinion of the leader reaches 100 is devoted. The devoted never start or join a plot, always tell the leader of one, and stand between the leader and a blade. When most of the young are devoted, the chronicle says so: "The young of the Hou family speak of Hou Wen with awe." |
| Contempt | A member who thinks poorly of the leader grows restless each year, by a fifth of how poorly |
| Plots | A restless, ambitious, strong member who is not devoted may start a plot, at most one a year in a faction. The plotter sounds out two members a year, those they judge to favour them over the leader, and judges as well as they are cunning. Those who do favour the plotter join. Those who do not may tell the leader, the more likely the more loyal they are |
| The leader's eye | Each year a leader may notice a plot, the likelier the more cunning they are and the more who know |
| Coming to light | A leader of ruthlessness 60 or more has the plotter put to death; a gentler one casts them out, and does not take them back |
| Breakaway | A plotter who could not lead in the leader's place (in a family, one not of the blood raised there) plans to leave. Once a year has passed and someone has joined, they go, with all who favour them (§5.2) |
| Coup | A plotter who could lead, and is ruthless, plans to kill the leader. Only the leader and the devoted stand in the way; the rest wait to see who wins. They strike when stronger than those guards, or after 6 years regardless. Strength decides, with luck. The killer leads; the dead leader's kin remember it |
| Clues | The owner: a leader hears only what spies and devoted members report. When a plotter wins someone over, one of the faction's grown people where they met sees it half the time (less if the plotter is cunning: down to a quarter). The one who saw keeps quiet unless they think 80 or more of the leader (owner); then they tell the leader in private. One who thinks 95 or more of the leader is livid: the plotters they know of become their personal enemies (a grievance of 60). The same holds for one asked to join who refuses, who may also tell as far as they are loyal. The leader then has heard: "Tao Lan says Ning Qingxin and He Yingzhu have been seen together more than usual." Each whisper heard makes the leader likelier to see through the plot, as far as they are cunning. No one else hears it. Spies are not in the game yet |
| What a leader has heard | Each faction keeps what its leader was told in the last 10 years, with who told it (`reports.ts`). It is not proof. For the player's faction, this is what the player reads; the same rule holds for every leader |

`npm run standing -- 12 30` takes 12 worlds at year 30, gives every leader one record, and counts what their own people do over the next 30 years:

| | Great victories (renown 100) | As they are | Bitter defeats (renown −100) |
|---|---|---|---|
| Members devoted to the leader at once (%) | 86 | 1 | 0 |
| The young holding the leader in awe (chronicle) | 94 | 0 | 0 |
| Whispers of plots reported to the leader | 0 | 0 | 0 |
| Plots told to the leader by one asked to join | 7 | 8 | 1 |
| Plots the leader uncovered | 0 | 0 | 7 |
| …of them after hearing whispers | 0 | 0 | 0 |
| Plots that struck with no whisper heard | 4 | 6 | 38 |
| Members who told the leader in private (opinion 80+) | 3 | 0 | 0 |
| Plotters made personal enemies (opinion 95+) | 1 | 0 | 0 |
| Breakaways | 1 | 3 | 18 |
| Coups | 2 | 2 | 8 |
| Coups that failed | 1 | 1 | 11 |
| Leaders still leading at the end | 99 of 176 | 98 of 176 | 92 of 176 |

After victories, most members are devoted. Few plot, and those asked to join tell. After defeats, nobody tells, and there are about six times as many breakaways and coups as under leaders left as they are (37 against 6).

**Whispers are rare, and that comes from the people.** Over 6 worlds of 300 years, plotters won someone over 412 times; someone saw it 107 times. Most who saw favoured the plotter, because plots grow where the leader is disliked. With the owner's bar of 80, 2 whispers reached a leader. In ordinary worlds few think that well of their leader: 64% of members are between 0 and 24, and about 1% at 75 or more (scratch measure over the same worlds). A loved leader is warned; a disliked one hears almost nothing, and only spies could change that (not in yet).

A real betrayal, from seed "Jade River":

> **Year 121.** Grey Lanterns give Taigu Ford to Mist Peak for peace.
> **Year 122.** Ning Qingxin and He Yingzhu of Grey Lanterns have been seen together more than usual.
> **Year 123.** Ning Qingxin rises against Ye Xianjing with 4 others, kills them, and now leads Grey Lanterns.

Ye Xianjing had taken Grey Lanterns the same way, seventy years before. In seed "Crimson Winter", Stone Abode's masters are killed by their own in years 168, 174 and 194; each time the dead master's kin remember who did it. Nothing in the rules says "Stone Abode is treacherous".

`tests/sim-standing.test.ts` checks that the young feel renown more than the old, and that defeats bring more breakaways and coups than victories while victories bring devotion.

## 6. Conflict

- **Power.** Each realm is worth about four times the one below. Within a realm each layer adds a little (§6.1). A wounded cultivator fights at half strength. Counties add levies from their mortals, and defenders get a home bonus of 25%.
- **Battles.** A single roll weighted by power decides the winner. Deaths fall on both sides; higher realms are shielded from lower ones and exposed to higher ones. The defender's fighters remember who came for them.
- **Raids** carry off a fifth of the defender's stones.
- **Wars** are declared and then fought each year the council presses them. Winning a battle takes the county fought over. A landless enemy is fought where its people are.
- **Ending.** A faction with no land and no fighters is destroyed. One with no one able to cultivate ends.

### 6.1 The heights (owner's answer 1)

The owner asked for three things that need no new lore:
- battles past Foundation are very serious;
- a Spirit Refinement expert deters even a faction whose own expert is stronger, because the gaps inside that realm are small;
- a fight between two experts lays waste to the land and wounds the winner unless one clearly outclasses the other.

**Small gaps.** Each layer adds a share of the realm's power:

| Realm | Layers | Each layer adds | Top layer against the first |
|---|---|---|---|
| Body Constitution | 5 | 10% | 1.40× |
| Qi Condensation | 9 | 8% | 1.64× |
| Foundation | 5 | 10% | 1.40× |
| Spirit Refinement and above | 6 / 3 / 3 | 3% | 1.15× (Spirit Refinement) |

**Duels.** When both sides of a battle field someone at Spirit Refinement or above, their best fight each other first:
- The odds follow their power.
- An advantage is **clear** when one has at least 1.5 times the other's power. Between two healthy experts of one realm, it never is. A wound or a whole realm makes it clear.
- The loser dies (70% if the advantage was clear, 30% if not) or flees badly hurt.
- If the advantage was not clear, **the winner is wounded too**: a dao injury and half strength for 10 years.
- **The land pays.** The county loses half its mortals and each neighbour a fifth. Unrest rises by 30 there and 12 next door. Each vein in the county above grade 1 may lose a grade (30%).
- The battle goes on without the loser.

**Deterrence.** A council knows a rival's greatest cultivator by fame; a great name travels further than any count of swords. Before a raid or war on a faction with an expert, each councillor weighs the peril:
- **Outmatched** (their best is of a higher realm than ours): a large peril, larger for the prudent.
- **Matched** (same realm): a smaller one, plus more for the councillor who would have to fight. The prize of war counts for half, since the land would be ruined.
- **We outclass them:** no peril.
- **Where:** experts keep to their cultivation and defend only where they live (§6.2), and everyone knows a great one lives at the seat. A blow anywhere else carries a quarter of the peril, and no ruin.

Peril is weighed against everything else: greed, a grudge, an ongoing war. So experts still fight when the reasons are strong enough.

`npm run heights -- 6 300` runs 6 seeds for 300 years twice: once as tuned and once with councils blind to the peril.

| | Councils weigh the peril | Councils blind to it |
|---|---|---|
| Faction-years with a Spirit Refinement cultivator or greater | 11,336 | 9,709 |
| Attacks on such factions, per 100 of their years | 2.4 | 8.4 |
| …of them by a faction with no one of that realm | 119 | 281 |
| Attacks on other factions, per 100 of their years | 14.6 | 17.0 |
| Duels between experts in battle | 9 | 63 |
| …in which the loser died | 2 | 24 |
| …in which the winner was wounded | 6 | 49 |

A faction with an expert is attacked about 3.5 times less often than if no one feared its expert. It is still raided at its borders, where its expert does not come out. Duels in battle are rare (9 in 1,800 world-years), and most leave the winner wounded. Experts fight each other far more often over treasures (§6.3).

**How many experts.** In "Crimson Winter" (`npm run world`), 37 people are at Spirit Refinement at year 300, among about 840 cultivators. The owner judged that rare enough: Spirit Refinement is not to be thinned out. What the heights need (rare items, few seats) is to give experts something to want and fight over, not to cut their number.

### 6.2 Land is a burden; experts keep to their cultivation (owner's answers 2 and 3)

The owner: land costs "time spent ruling it, time spent resolving local conflicts, diffusion of talent, resources spent on its upkeep". And: "the world of Foundation and below should feel more chaotic. Spirit Refinement experts and above should feel rare, and usually occupied."

| Cost | Rule |
|---|---|
| **Time spent ruling** | A leader spends 10% of their time ruling the seat, and 3% more per county held beyond it. A steward spends 25% holding their county. Time spent ruling is taken off cultivation speed. At most 75% |
| **Local quarrels** | Each county's unrest takes time to settle: 20% of a person's time per 100 unrest. A steward settles their own county's; the leader settles the seat's and those of counties no one holds |
| **Talent spread thin** | A battle is fought by those who can be there. Defenders who live within 6 days of it rally; attackers march from up to 30 days away, but stewards stay to hold their counties. Levies come only from the side's counties within 6 days |
| **Upkeep** | Each county beyond the seat costs 5 stones a year, and up to 10 more when restless |
| **Experts keep to their cultivation** | A cultivator at Spirit Refinement or above holds no county. They defend only the county they live in, and march only to a fight they voted for |

`npm run land -- 6 300` samples every faction every 10 years, grouped by the counties it holds. The second arm makes land free: no ruling time, no county upkeep, everyone at every battle.

| Counties held | Leader's time spent ruling | Strength that can defend a county (% of the whole) | Short of stones | Led by an expert |
|---|---|---|---|---|
| 1 | 11% | 93% | 61% | 35% |
| 2–5 | 17% | 56% | 39% | 50% |
| 6–10 | 30% | 35% | 21% | 58% |
| 11 or more | 57% | 20% | 25% | 56% |
| *11 or more, land made free* | *0%* | *81%* | *19%* | *62%* |

| | Largest faction's counties at the end of each century (median) |
|---|---|
| As tuned | 21 / 24 / 22 |
| Land made free | 22 / 28 / 31 |

What it does:
- **A great domain is slow and thin.** The leader of 11 or more counties loses more than half their cultivation time, and any one county can be defended with a fifth of the faction's strength. Free land would let the largest power keep growing; as tuned, it stops at about 22 counties.
- **The lower world is chaotic.** Borders are raided and counties change hands, while experts stay home (§8: wars per century 26 / 22 / 14, against 22 / 10 / 10 before).
- **Small houses survive.** A family is no longer fought by a great sect's whole strength at once: a median of 7 families are alive at year 300, against 2 before (§8).
- **Land still pays.** The largest domains are short of stones less often than the smallest. Upkeep is a placeholder; raising it would make land a plainer loss.

### 6.3 What the heights need: rare treasures and few seats (owner's answer 1)

The owner: "Maybe not just one person, but very few people, like two or three. And they need rare items." Gaps are filled from *The Mirror Legacy*, as the owner asked; the research is `docs/90-research-mirror-legacy.md` §6. We take its structure, not its names.

**Rare treasures.**
- **What:** a treasure has one element. It appears now and then in a county, owned or not: each county has a 0.4% chance a year. Land does not make more of them.
- **Who hears of it:** an omen goes up. Factions that know that county (doc 03 §6) hear of it, and so does anyone with no faction within 12 days.
- **What it is for:** from Spirit Refinement up, every layer and every crossing needs a treasure of the cultivator's own element, used up when they reach for it. Crossing *into* Spirit Refinement needs none, so the number of experts stays as it was (the owner judged it right).
- **Seeking:** an expert who needs one, and has heard of one of their element, may set out for the nearest on a journey (doc 06 §3.5). They go county by county along the roads, and are away from their people while they do. No one sets out after a treasure someone of their own faction is already on the road for. At the place, each search takes 9 xun and finds it with a 40% chance; after 4 they give up.
- **Fighting for it:** when rivals of different factions meet at the same treasure, each weighs the other by what they can see (doc 08, `impressionOf`). A prudent one may let a rival who seems stronger have it. Otherwise they fight in person, by the duel rules of §6.1. The land around is laid waste, the winner is often wounded, and the one who lost remembers and goes home.
- **After death:** a treasure passes to whoever killed its holder, or else to the holder's faction, whose leader gives it to the member they favour who needs it.
- **Unclaimed:** a treasure no one takes is gone after 30 years, withered or taken by someone from beyond.

**Seats** (owner: two or three holders; the shape from *The Mirror Legacy*):

| Seat | Holders per element | How it is taken |
|---|---|---|
| Main seat | 1 | By whoever crosses into Yang Spirit while it is empty |
| Lesser seats | 2 | By crossing into Yang Spirit with the main holder's leave: their opinion of the aspirant must be at least 20. A refused aspirant remembers it |

- To stand at Yang Spirit, one must hold a seat of one's element. Without a free one, or without leave, one waits at the wall.
- Return to the Void needs the main seat itself.
- A lesser seat's holder fights at 80% of the strength the realm would give.
- A seat is freed only by its holder's death.

`npm run treasures` runs 8 seeds for 300 years, as tuned and with nothing needed. The first column is from before journeys, when a seeker found a treasure without travelling; the second is with journeys:

| | Before journeys | As tuned | Nothing needed |
|---|---|---|---|
| Treasures that appeared | 753 | 753 | 753 |
| …found by a seeker | 306 | 282 | 0 |
| …used | 306 | 280 | 0 |
| …gone unclaimed | 433 | 460 | 711 |
| Fights over a treasure | 102 | 41 | 0 |
| …in which the loser died | 38 | 13 | 0 |
| Expert-years spent waiting for a treasure (%) | 42 | 47 | 0 |
| Spirit Refinement alive at the end | 285 | 295 | 312 |
| …their average layer | 1.5 | 1.6 | 2.8 |
| Ever reached Yang Spirit | 1 | 0 | 3 |

What it does:
- **Experts are occupied.** Almost half of an expert's years are spent at a wall, looking for the one thing that opens it. Most of the rest go to cultivation, at 45 years a layer.
- **The heights are fought over, not the land.** 41 fights over treasures in 2,400 world-years, a third of them fatal. A loser who lives, and the kin of one who dies, remember the winner. Journeys cut the fights by more than half: rivals must now be at the same place at the same time, and no faction sends two of its own after one treasure.
- **As many experts, lower down.** The same number reach Spirit Refinement, but they climb its layers more slowly, so the gaps between them stay small.
- **Seats are not yet tested by the world.** Only one person reached Yang Spirit in 1,800 world-years, so no one has yet been refused a seat in a run. `tests/sim-treasures.test.ts` checks the rules directly. Seats will matter once the pace of the heights is revisited (Draft 2 Q4).

**Not built yet** (from the research): border seats between two elements; what an ownerless seat does when its holder dies; old holders who scheme to keep aspirants down or kill a rival holder.

## 7. What the map sees

`projectFor(world, faction)` (`projection.ts`) builds the `MapProjection` of `src/contracts/map.ts` for any faction, the player's included. It shows only what that faction's people could know:

| Knowledge | Where |
|---|---|
| Watched (3) | Counties it holds, and counties where its people are |
| Known (2) | Next to those; where it fought in the last 5 years; its allies' and in-laws' lands |
| Rumoured (1) | A step beyond what it knows; the other lands of factions it knows |
| Unknown (0) | Everything else: black, with no owner, settlement or layer data |

- **Relations:** all of its own; between others, only open wars and alliances near what it sees.
- **Omens:** breakthroughs, deaths of the great and battles within its knowledge, plus great signs that everyone sees.
- **Layers:** unrest, known veins, and standing with each owner.
- **Size and speed:** a projection is under 10 KB as JSON and takes about a millisecond.
- **Movers:** travellers on the road (doc 06 §3.5). The faction's own are shown all the way to where they are going. Strangers are shown only in counties it watches, on the road they are on, with no house named.
- **Not yet:** armies do not move along roads.

## 8. Does the world stay alive?

A simulated world can die in three ways: it **stagnates** (nothing happens), it **collapses** (everyone dies out) or it falls under a **hegemon**. `npm run equilibrium` runs 12 seeds for 300 years and reports each century as min / median / max over seeds:

| Measure | Century 1 | Century 2 | Century 3 |
|---|---|---|---|
| Factions alive | 8 / 12 / 16 | 5 / 11 / 20 | 11 / 16 / 23 |
| Of them families | 4 / 6 / 10 | 0 / 5 / 14 | 3 / 7 / 14 |
| Largest faction's share of counties (%) | 14 / 25 / 32 | 25 / 36 / 45 | 21 / 40 / 48 |
| Wars declared | 12 / 25 / 33 | 4 / 15 / 34 | 6 / 17 / 30 |
| Counties changing hands | 19 / 43 / 61 | 6 / 33 / 54 | 7 / 32 / 60 |
| New factions (schisms, foundings) | 1 / 2 / 5 | 0 / 4 / 17 | 4 / 9 / 17 |
| Factions ended | 6 / 8 / 11 | 1 / 4 / 12 | 1 / 4 / 14 |
| People alive | 408 / 687 / 1075 | 594 / 774 / 1527 | 651 / 944 / 1487 |
| Changes of leader | 14 / 29 / 33 | 3 / 15 / 32 | 2 / 19 / 47 |
| Highest realm alive | 4 / 4 / 4 | 4 / 4 / 4 | 4 / 4 / 4 |

**Result:** of the 36 centuries, none stagnated, none collapsed (fewer than 4 factions or 150 people), and none ended under a great power holding 60% of the land; the most any faction held was 44%. This is with life moving temperament (doc 06 §3.1). Just before it, one century stagnated: seed "Equilibrium 10", years 100–199, where eight powers, each with a Spirit Refinement expert, deterred one another and kept to themselves, made likelier by seclusion (doc 06 §3.6). With temperament moved by life, the later centuries are livelier: a median of 7 new factions in the third century against 5, and more changes of hands. No one reached Yang Spirit within 300 years in any seed, against one seed before. Compared with Draft 3 (same script):
- **More factions.** A median of 15 factions in the third century, against 12. A small house faces only the part of a great sect's strength that can reach it (§6.2).
- **More families than in Draft 3.** A median of 7 in the third century, against 3, and as many as just before provision (6), though poor, landless families now fade (§2.2). One seed ended with only one.
- **About as much war.** Median wars per century 26 / 16 / 19, against 28 / 19 / 15. Experts deter attacks on their homes (§6.1), stay out of border fights, and fight each other over treasures instead (§6.3).
- **Growth checked.** The median alive in the third century is 951, against 782 in Draft 3 and 1,118 before provision (§2.2).

**How it was tuned.** Deterrence alone (§6.1) first made the world too quiet: wars after the first century fell to a median of 6 and 7, and one century stagnated. Halving the peril, limiting escort pay and letting the unpaid leave (§4) brought wars back to 10 a century. Making land a burden and keeping experts home (§6.2) brought the lower world's wars back to Draft 3's level.

**How plots changed the balance.** The first version of plots let leaders crush them too easily: breakaways fell to 2 a century, and great powers grew to 42% of the land. Two general fixes restored the balance: glory measured against the odds (so conquerors of the weak gain little), and breakaways that go once a few have joined instead of waiting for strength.

In Draft 2, one century did end with a great power holding 65%. It did not last. Followed for 600 years (Draft 2 rules), the two seeds whose largest faction passed 55% went:

| Seed | Largest faction's share of the land at the end of each century (%) |
|---|---|
| Equilibrium 3 | 22, 41, **65**, 40, 30, 24 |
| Equilibrium 6 | 36, 38, **56**, 22, 41, 36 |

Great powers rise and fall. The experiment counts a hegemony that has already lasted a century as a failure; there were none. `tests/sim-equilibrium.test.ts` guards these bounds on 3 seeds.

**How it got here.** These are measurements, not hopes. The first runs failed both ways, and a third way appeared once councils judged each other on beliefs:
- **Too warlike.** Strength alone made war attractive. One sect took 56 of 75 counties, wars never ended (178 refused peace offers in 50 years) and every family died out.
- **Too quiet.** Capping strength too hard made the world peaceful. Factions then multiplied by schism to 63 and the population grew without limit.
- **An empire that never fell.** With beliefs, one seed grew a power to 84% of the land by year 600. Its counties were held by no one, so nothing could break off. Stewards fixed it.

General rules fixed both, each tested on several seeds:
- reach, and stewards who hold the land and can take it with them;
- loot and prizes weighed against the chance of winning;
- peace with terms;
- coalitions;
- households that feed only so many mortal kin;
- memories that fade.

## 9. Does behaviour come from the people?

This is the north star's own test (doc 00). `npm run leaders` takes 8 worlds at year 30, copies each three times, and gives every faction leader one temperament:
- **Hawkish:** ambition 90, ruthlessness 90, greed 80, pride 80, prudence 10.
- **As rolled:** unchanged.
- **Dovish:** ambition 15, ruthlessness 10, greed 20, pride 20, prudence 90.

Nothing else changes: not the elders, not the land, not the rules. The table counts what follows over 30 years.

| Event | Hawkish leaders | As rolled | Dovish leaders |
|---|---|---|---|
| Wars declared | 93 | 68 | 25 |
| Counties taken in war | 188 | 97 | 36 |
| Empty counties claimed | 135 | 94 | 18 |
| Raids that succeeded | 9 | 8 | 0 |
| Peace bought with a county | 12 | 11 | 4 |
| Peace bought with tribute | 6 | 18 | 9 |
| Alliances | 6 | 2 | 0 |
| Revolts | 22 | 5 | 1 |
| Schisms | 10 | 8 | 8 |
| Deaths in battle | 738 | 550 | 232 |

Under hawkish leaders, the same factions in the same worlds declare nearly 4 times as many wars as under dovish ones. Nobody wrote the consequences:
- **Conquerors overextend:** 22 revolts against 1.
- **Conquest is cheap at the edges and dear at the heart:** hawks take 188 counties, but each one taken thins them further (§6.2).

`tests/sim-world.test.ts` guards this: hawks must fight more than twice as often as doves.

## 10. Honest limits

| Limit | What it means | Next step |
|---|---|---|
| Beliefs about others are thin | Factions believe things about each other's strength and stones only. They have no beliefs about intentions, allies do not share what they know, and nobody spies or lies | Envoys, spies and shared reports, all as evidence |
| No movement | Battles happen at once. Armies, envoys and travellers do not cross the map, so the map has no movers yet | Movement along edges using `days` |
| The player does not act yet | The player's faction is skipped in decisions; there is no intent system yet | Player intents through the same council (§12 Q5) |
| Mortals are numbers | Commoners are counts per county, not people | Fine for now; settlements later |
| No hermits yet | People outside factions are only rogues who join or found factions. A hermit who answers as himself (doc 00) needs individual goals and the dialogue layer | Personal goals for unaffiliated cultivators |
| Few reach high realms | In 300 years the highest realm alive is Spirit Refinement, sometimes Yang Spirit; nobody reaches Return to the Void | Owner's call (§12 Q4) |
| Names don't change | A family keeps its founder's name even when in-laws lead it | Owner's call |
| Families can still die out | Fewer do since Draft 4 (§8), but most family endings are still "no one left who could cultivate": the bloodline runs out of rooted members. Families depend on births and marriages; sects recruit | Look at roots inheritance and family size before the player depends on it |
| Speed | About 11 s for 300 years of "Crimson Winter" on the development machine, which now grows larger (§1.1); about 100 s for `npm run equilibrium`. The year's work is spread over its ticks: the median tick is about 1 ms and the slowest 1% under 5 ms (§1.1). The cost follows the number of people and factions. Unmeasured on a phone | Measure on a phone with the map; decide what limits a family's growth (§12) |

## 11. Files

| File | What it does |
|---|---|
| `src/sim/world.ts` | Creates a world: laws, counties, veins, sects, families, companies, rogues, their beliefs and records |
| `src/sim/step.ts` | The clock: `step`, `runYears`, which xun each yearly pass runs on (§1), the yearly hash |
| `src/sim/life.ts` | Death, births, roots, growing up, marriage, rogues, founding families, memories |
| `src/sim/cultivation.ts` | Cultivation speed, time spent ruling, breakthroughs on beliefs |
| `src/sim/economy.ts` | Harvest, veins, reach, unrest, revolt, work, escort work, upkeep, provision |
| `src/sim/factions.ts` | Councils, decisions and their peril, peace terms, succession, challenges, stewards, dissent, plots, desertion, coalitions |
| `src/sim/lineage.ts` | Blood, roof and close kin (§5.4) |
| `src/sim/standing.ts` | Renown and admiration (§5.6); plots and coups are in `factions.ts` |
| `src/sim/reports.ts` | What a faction's leader has been told, and by whom (§5.6) |
| `src/sim/power.ts` | What one cultivator counts for: realm, layer, wounds, seat (§6.1) |
| `src/sim/treasures.ts` | Rare treasures and seats (§6.3) |
| `src/sim/seclusion.ts` | Who withdraws into seclusion, why and for how long (doc 06 §3.6) |
| `src/sim/temper.ts` | What life does to temperament: lessons from memories, what befell someone and how they live (doc 06 §3.1) |
| `src/sim/conflict.ts` | Forces, battles, duels between experts, devastation, raids, conquest |
| `src/sim/reach.ts` | Travel days between counties |
| `src/sim/knowledge.ts` | Beliefs and records (doc 03 §6) |
| `src/sim/projection.ts` | What a faction knows of the map |
| `src/sim/intel.ts` | What a faction believes about other factions' strength and stones |
| `src/sim/chronicle.ts` | The chronicle; texts come from `data/content/chronicle.json` |
| `tools/world.ts` | `npm run world` |
| `tools/equilibrium.ts` | `npm run equilibrium` |
| `tools/leaders.ts` | `npm run leaders` |
| `tools/succession.ts` | `npm run succession` |
| `tools/mercy.ts` | `npm run mercy` |
| `tools/standing.ts` | `npm run standing` |
| `tools/heights.ts` | `npm run heights` |
| `tools/land.ts` | `npm run land` |
| `tools/treasures.ts` | `npm run treasures` |
| `tools/provision.ts` | `npm run provision` |
| `tools/smoothness.ts` | `npm run smoothness` (§1.1) |

## 12. Decisions and questions for the owner

**Decided by me, open to change:**
- Families keep mortal kin; sects and companies do not. This is what makes a family a family here.
- Peace can be bought with a county or tribute.

**The owner's answers to Draft 2's questions**, and where each stands:

| # | Question | Answer | Status |
|---|---|---|---|
| 1 | Great powers | Make scarcity and consequences real. Battles past Foundation are very serious. A Spirit Refinement expert deters even a faction with a stronger one, because the gaps inside that realm are small. A fight between two of them lays waste to the land around it and wounds the winner unless one clearly outclasses the other. High cultivation is not about land: Spirit Refinement and above need specific things land does not give, and more land is a burden (more to manage, feed and defend) | **Done (§6.1–§6.3, §4).** Small gaps, ruinous duels, wounded winners, deterrence, the burden of land, rare treasures and seats |
| 2 | Mortal kin | The player's choice. A merciful head who keeps many mortal kin pays for it | **Done (§2.1)**. Mercy pays off in cultivators over 60 years but leaves the household short of stones most often. Is that the trade you want, or should mercy be a plainer loss? |
| 3 | Sect leadership | Usually the strongest, but doctrine plays a role. A few sects are led by a chosen heir or another arrangement | **Done (§5.5)** |
| 4 | The pace of the heights | Leave it as it is for now | Done |
| 5 | The player's council | Yes, but not as numbers on a screen. Victories and a rising name make the young look up to the leader, almost to worship. Defeats and little affection with the elders can end in betrayal with very little warning. A family's elders are usually of its blood, so they start closer | **Done (§5.6)** for every leader. The player's own intents come later. What the player hears of plots: Draft 4, question 8 |
| 6 | Family names / in-laws | A married-in head is taboo: soft annexation. Their children leading feels somewhat off if they were not raised under that roof | **Done (§5.4)** |

**The owner's answers to Draft 4's questions:**

| # | Question | Answer | Status |
|---|---|---|---|
| 1 | What do Spirit Refinement and above need? | Not one holder but very few, two or three. And rare items. Fill the gaps from *The Mirror Legacy* | **Done (§6.3)**: rare treasures for every layer and crossing from Spirit Refinement up; one main seat and two lesser seats per element |
| 2 | What makes more land a burden at the top? | Time spent ruling it and settling local quarrels, talent spread thin, resources spent on upkeep | **Done (§6.2)** |
| 3 | Is a quieter world right? | The world of Foundation and below should be more chaotic. Spirit Refinement and above should feel rare and usually occupied. About 37 at Spirit Refinement in a world of thousands of cultivators is fine | **Done (§6.2)**: the lower world fights as much as in Draft 3, and experts stay home |
| 4 | What should check a family's growth in peace? | Its ability to provide for its members. A prosperous family is happier and a bit careful with marriage: its name is now something to keep up. In very hard times it is easier for members to go elsewhere: seek a sect, marry into another family, or simply leave | **Done (§2.2)**, with work for a living (§4). Poor landless families fade: the owner confirmed that is the world they want |
| 5 | Seats in play | Seats are for longer games | Decided: the pace stays |
| 6 | Border seats and ownerless seats | Asked again in plainer words | Open |
| 7 | Mercy toward mortal kin | Later | Parked |
| 8 | Whispers of plots | The player hears only what spies and devoted members report. An opinion of the leader of 80 is enough to tell, in private; at 95 the member is livid, and the plotters become their personal enemies | **Done (§5.6)**. Few reach 80 in ordinary worlds (about 1%), so leaders hear little unless victories raise them up. Doc 06 (experiences) may spread opinions wider |
