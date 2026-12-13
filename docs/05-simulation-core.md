# 05: The Simulation Core

> **Status:** Draft 3 for owner review. Draft 3 adds, from the owner's answers, blood and roof in families (§5.4), customs of succession in sects (§5.5) and the price of mortal kin (§2.1), and re-measures everything. Draft 2 added beliefs about other factions (§5.3) and stewards who hold the land (§4, §5.2). This is the first running version of the living world described in `00-north-star.md` and `02-simulation-architecture.md`. It runs 300 years of a 75-county province in about 2.5 seconds on the development machine. Every number is a placeholder in `data/tuning/sim.json`. The numbers in this doc come from `npm run world`, `npm run equilibrium`, `npm run leaders`, `npm run succession` and `npm run mercy`.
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

One tick is one *xun* (ten days); 36 make a year (doc 02 §4). Yearly work is spread out so no tick does everything.

| When | What happens | Code |
|---|---|---|
| Xun 0 | Deaths, children grow up, births, marriages, rogues appear and join or found factions, memories fade, then the faction year: succession, archivists, doctrine, dissent, challenges, schisms | `life.ts`, `factions.ts` |
| Each faction's own xun, `(id × 7 + 3) mod 36` | Its council meets and acts | `factions.ts` |
| Xun 24 | Cultivation and breakthroughs | `cultivation.ts` |
| Xun 27 | Harvest, veins, unrest, revolts, upkeep | `economy.ts` |
| End of year | The year's state hash is stored | `step.ts` |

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
| Families surviving | 29 of 56 | 28 of 56 | 28 of 56 |
| Stones per surviving family | 2712 | 1492 | 1509 |
| Cultivators (Qi and up) | 127 | 236 | 253 |
| Grown mortal kin | 4 | 281 | 526 |
| Rooted children born | 73 | 169 | 175 |
| Mortal kin turned out | 75 | 145 | 48 |
| Members holding it against the head that kin were turned out | 31 | 151 | 59 |
| Family-years short of stones | 773 | 1104 | 1190 |

Each choice has a price:
- **Hard heads** end richest, with almost twice the stones, but have half the cultivators: their bloodline thins.
- **Merciful heads** have the most cultivators and rooted children, but are short of stones more often than anyone.
- **Heads who follow their temperament** trim kin when the stores run short, and are resented most for it.

Survival hardly differs over 60 years.

One more thing this shows: about a third of all family-years are short of stones, while the rich hold thousands with nothing to spend them on. Scarcity is real for the poor and absent for the rich. That is the owner's point 1 (§12).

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
| **Reach** | Rule thins with travel time from the seat: beyond 15 days, each day costs 2% of the county's income and adds unrest |
| **Stewards** | Every county beyond the seat needs a member to hold it, chosen by the leader (§5.2) and living there. A steward calms the county by 3 a year; a county no one holds gains 8 unrest a year |
| **Revolt** | A county at 90 unrest may throw off its ruler (never the seat) |

Keeping to itself for a year calms a faction's lands. So conquest has a cost that falls hardest on those who conquer most.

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
| Dissent | Elders overruled by a wide margin hold it against the leader. Strong members left out of the council grow restless as far as their ambition outruns their loyalty; a steward more than 15 days from the seat, twice as fast. Dissent fades and resets with a new leader |
| Schism | An ambitious, strong, discontented member may break away. Followers are those who think more of the rebel than of the leader, plus the rebel's household. **The rebels take the counties they hold as stewards.** The new faction copies the old records and starts with a quarter of the stones and a feud |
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
| Handing back | A head below level 2 hands the family to a more fit heir once one is grown, **if** their loyalty is at least their ambition. Otherwise they keep it, and the blood keep thinking less of them |
| Kin across lines | Each close relative (parent, child, sibling, spouse) a councillor has in another faction makes them 20 less keen to raid or war on it, and 20 keener on peace or alliance with it. So marriages bind factions without a rule that says "allies by marriage" |

The chronicle marks each case: "…who married into the Hou family, now leads it. Its own blood call it a disgrace." If the in-law came from another faction: "Its own blood whisper that the Wei family is swallowing them."

`npm run succession` (12 seeds, 300 years):

| Changes of head | To one who married in | …of them from another faction | To blood raised elsewhere | Handed back to the blood |
|---|---|---|---|---|
| 420 | 58 | 7 | 9 | 18 |

In-law rule happens in about one change of head in seven, and only when the blood has no grown member left. It is rare enough to be news. Seven times in twelve worlds, the in-law came from another faction: the soft annexation the owner described.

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
| The strongest | 112 | 391 | 67 (17%) | 2 | 73 |
| A named heir | 46 | 110 | 34 (31%) | 0 | 35 |
| An election | 27 | 79 | 31 (39%) | 0 | 17 |

"Not the strongest" is checked a year after each change, so even "the strongest" shows 17% from breakthroughs and deaths in that year. Against that floor, heirs and elections pick someone else about twice as often. Heir sects split the most: 0.76 schisms per sect against 0.65 for the others. That is the resentment of those passed over.

A real line of named heirs, from seed "Equilibrium 2": the old master of Star Gate names Han Yu in year 0; Han Yu succeeds three years later and names Hua Haoheng; Hua Haoheng succeeds in year 19 and names Lei Ming, then changes his mind for Yu Jinrong in year 34; Yu Jinrong succeeds in year 65 and names Ning Xingning, who succeeds in year 112. Five masters in 112 years, each chosen by the one before. One member, Lan Xi, broke away along the way, in year 96.

`tests/sim-succession.test.ts` checks that a named heir succeeds, that a named heir stays home, that elders can elect a well-liked member over the strongest, and that challenges happen only where the strongest leads.

## 6. Conflict

- **Power.** Each realm is worth about four times the one below. Counties add levies from their mortals, and defenders get a home bonus of 25%.
- **Battles.** A single roll weighted by power decides the winner. Deaths fall on both sides; higher realms are shielded from lower ones and exposed to higher ones. The defender's fighters remember who came for them.
- **Raids** carry off a fifth of the defender's stones.
- **Wars** are declared and then fought each year the council presses them. Winning a battle takes the county fought over. A landless enemy is fought where its people are.
- **Ending.** A faction with no land and no fighters is destroyed. One with no one able to cultivate ends.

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
- **Not yet:** movers are empty, because armies and travellers do not move along roads yet.

## 8. Does the world stay alive?

A simulated world can die in three ways: it **stagnates** (nothing happens), it **collapses** (everyone dies out) or it falls under a **hegemon**. `npm run equilibrium` runs 12 seeds for 300 years and reports each century as min / median / max over seeds:

| Measure | Century 1 | Century 2 | Century 3 |
|---|---|---|---|
| Factions alive | 8 / 10 / 16 | 8 / 11 / 16 | 8 / 12 / 17 |
| Of them families | 1 / 4 / 8 | 0 / 2 / 10 | 0 / 2 / 10 |
| Largest faction's share of counties (%) | 16 / 25 / 40 | 22 / 32 / 48 | 25 / 34 / 52 |
| Wars declared | 21 / 30 / 36 | 9 / 28 / 33 | 11 / 21 / 33 |
| Counties changing hands | 31 / 58 / 65 | 14 / 48 / 66 | 13 / 42 / 59 |
| New factions (schisms, foundings) | 2 / 4 / 8 | 1 / 6 / 8 | 2 / 4 / 12 |
| Factions ended | 8 / 11 / 13 | 2 / 4 / 7 | 1 / 4 / 7 |
| People alive | 251 / 376 / 774 | 326 / 535 / 1334 | 260 / 681 / 1826 |
| Changes of leader | 17 / 33 / 44 | 12 / 29 / 39 | 10 / 26 / 62 |
| Highest realm alive | 4 / 4 / 5 | 4 / 4 / 5 | 4 / 4 / 4 |

**Result:** of the 36 centuries, none stagnated and none collapsed (fewer than 4 factions or 150 people), and none ended under a great power holding 60% of the land; the most any faction held was 52%. Families are the most fragile kind of faction: in some seeds none is left by year 200 (§10).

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
| Wars declared | 93 | 61 | 22 |
| Counties taken in war | 163 | 86 | 28 |
| Empty counties claimed | 120 | 116 | 38 |
| Raids that succeeded | 11 | 6 | 1 |
| Peace bought with a county | 14 | 22 | 5 |
| Peace bought with tribute | 16 | 15 | 11 |
| Alliances | 3 | 3 | 1 |
| Revolts | 25 | 9 | 0 |
| Schisms | 6 | 8 | 9 |
| Deaths in battle | 1003 | 658 | 236 |

Under hawkish leaders, the same factions in the same worlds declare more than 4 times as many wars as under dovish ones. Nobody wrote the consequences:
- **Conquerors overextend:** 25 revolts against none.
- **Gentle leaders keep fewer of the ambitious in line:** more schisms.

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
| Families are fragile | In some seeds no family is left by year 200, with or without the price of mortal kin (measured both ways). Families depend on births and marriages; sects recruit | Find out why before the player depends on it |
| Speed | About 2.5 s for 300 years of a whole province on the development machine; unmeasured on a phone | Measure on a phone with the map |

## 11. Files

| File | What it does |
|---|---|
| `src/sim/world.ts` | Creates a world: laws, counties, veins, sects, families, companies, rogues, their beliefs and records |
| `src/sim/step.ts` | The clock: `step`, `runYears`, the yearly hash |
| `src/sim/life.ts` | Death, births, roots, growing up, marriage, rogues, founding families, memories |
| `src/sim/cultivation.ts` | Cultivation speed, breakthroughs on beliefs |
| `src/sim/economy.ts` | Harvest, veins, reach, unrest, revolt, upkeep |
| `src/sim/factions.ts` | Councils, decisions, peace terms, succession, challenges, stewards, dissent, schisms, coalitions |
| `src/sim/lineage.ts` | Blood, roof and close kin (§5.4) |
| `src/sim/conflict.ts` | Power, battles, raids, conquest |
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

## 12. Decisions and questions for the owner

**Decided by me, open to change:**
- Families keep mortal kin; sects and companies do not. This is what makes a family a family here.
- Peace can be bought with a county or tribute.

**The owner's answers to Draft 2's questions**, and where each stands:

| # | Question | Answer | Status |
|---|---|---|---|
| 1 | Great powers | Make scarcity and consequences real. Battles past Foundation are very serious. A Spirit Refinement expert deters even a faction with a stronger one, because the gaps inside that realm are small. A fight between two of them lays waste to the land around it and wounds the winner unless one clearly outclasses the other. High cultivation is not about land: Spirit Refinement and above need specific things land does not give, and more land is a burden (more to manage, feed and defend) | Next. Needs the owner's word on what those "specific things" are |
| 2 | Mortal kin | The player's choice. A merciful head who keeps many mortal kin pays for it | **Done (§2.1)**. Mercy pays off in cultivators over 60 years but leaves the household short of stones most often. Is that the trade you want, or should mercy be a plainer loss? |
| 3 | Sect leadership | Usually the strongest, but doctrine plays a role. A few sects are led by a chosen heir or another arrangement | **Done (§5.5)** |
| 4 | The pace of the heights | Leave it as it is for now | Done |
| 5 | The player's council | Yes, but not as numbers on a screen. Victories and a rising name make the young look up to the leader, almost to worship. Defeats and little affection with the elders can end in betrayal with very little warning. A family's elders are usually of its blood, so they start closer | Next |
| 6 | Family names / in-laws | A married-in head is taboo: soft annexation. Their children leading feels somewhat off if they were not raised under that roof | **Done (§5.4)** |
