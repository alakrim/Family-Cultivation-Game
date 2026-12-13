# 05: The Simulation Core

> **Status:** Draft 1 for owner review. This is the first running version of the living world described in `00-north-star.md` and `02-simulation-architecture.md`. It runs 300 years of a 75-county province in about 2.5 seconds on the development machine. Every number is a placeholder in `data/tuning/sim.json`. The numbers in this doc come from `npm run world`, `npm run equilibrium` and `npm run leaders`.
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
- **Rootless children.** A family keeps its rootless children as mortal kin, because they carry the bloodline: their children may be rooted. A family feeds only so many grown mortals (8 per county it holds). The rest, furthest from the head's line, move out among the commoners. In sects and companies a rootless child grows up among the commoners, counted but not followed.
- **Marriage.** Each faction's head judges matches by roots, realm, standing with the other side and their own pride. The couple's household follows each family's doctrine on inheritance. If the two sides cannot agree, there is no match. A leader never marries out of the faction they lead.
- **Death.** People die of age, illness, failed breakthroughs, battle and duels.
- **Memory.** Kin remember who killed their own. Children inherit grievances at half strength. Every memory fades by 2 a year.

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
| Upkeep | Every cultivator at Qi Condensation or above draws stones; war adds 40% per war. Short factions cultivate slower and turn rogues away |
| **Reach** | Rule thins with travel time from the seat: beyond 15 days, each day costs 2% of the county's income and adds unrest |
| **Hands** | A faction needs 3 cultivators per county it holds; with fewer, all its counties grow restless |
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
- **The weaker side can buy peace.** It offers the county the other wants most, or a share of its stones. The other council weighs the offer against fighting on.
- **Coalitions.** Factions at war with the same enemy warm to each other each year, which opens alliances. An ally sends half its strength when a member is attacked.

### 5.2 Leaders change, and so does the faction

| Mechanism | Rule |
|---|---|
| Succession | Families pass to the head's children, then grandchildren, siblings and nephews, then the strongest member. Sects and companies go to the strongest |
| Challenge | Where the strongest leads, a member stronger than the leader may challenge them. It takes ambition of at least 60, loyalty below 50 and a poor opinion of the leader. The duel is decided by strength, and 40% are to the death |
| Dissent | Elders overruled by a wide margin hold it against the leader. Strong members left out of the council grow restless as far as their ambition outruns their loyalty. Dissent fades and resets with a new leader |
| Schism | An ambitious, strong, discontented member may break away. Followers are those who think more of the rebel than of the leader, plus the rebel's household. The new faction copies the old records and starts with a quarter of the stones and a feud |
| Course change | When a new leader's first ten years differ sharply from the last leader's (40% or more of decisions aggressive against 10% or fewer, or the reverse), the chronicle notes it |

A real example, from seed "Equilibrium 2" (`npm run world -- "Equilibrium 2" 20 --level 1`):

> **Years 0–1.** The Hou family head, Hou Ningsong (ambition 86, ruthlessness 90), claims two empty counties.
> **Year 2.** He declares war on the Guan family; 2 of his 4 elders would rather have done something else. He takes Lingshuang Heights and refuses the Guan family's offer of peace.
> **Year 3.** Lingshuang Heights rises and throws off his rule.
> **Years 3–7.** He fights on, refusing peace each year.
> **Year 7.** He falls in battle.
> **Year 8.** His heir, Hou Yuyun (ambition 33), takes over and keeps to the family's own lands every year after. In year 18 the chronicle notes that under Hou Yuyun the Hou family turned from war to peace.

Nothing in the rules says "the Hou family is warlike". Its head was.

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
| Factions alive | 8 / 11 / 15 | 9 / 13 / 15 | 9 / 13 / 20 |
| Of them families | 2 / 4 / 10 | 1 / 3 / 9 | 1 / 5 / 11 |
| Largest faction's share of counties (%) | 20 / 25 / 33 | 21 / 33 / 41 | 22 / 30 / 48 |
| Wars declared | 20 / 26 / 30 | 2 / 18 / 30 | 6 / 23 / 35 |
| Counties changing hands | 32 / 52 / 60 | 2 / 55 / 91 | 12 / 53 / 69 |
| New factions (schisms, foundings) | 1 / 3 / 7 | 1 / 4 / 5 | 1 / 4 / 7 |
| Factions ended | 5 / 9 / 14 | 0 / 2 / 5 | 1 / 2 / 4 |
| People alive | 367 / 521 / 964 | 377 / 1142 / 1764 | 635 / 1278 / 1594 |
| Changes of leader | 18 / 26 / 46 | 8 / 19 / 30 | 10 / 20 / 25 |
| Highest realm alive | 4 / 4 / 5 | 4 / 4 / 5 | 4 / 4 / 5 |

**Result:** of the 36 centuries, none stagnated, none collapsed (fewer than 4 factions or 150 people), and none fell under a hegemon (60% of the land). `tests/sim-equilibrium.test.ts` guards these bounds on 3 seeds.

**How it got here.** These are measurements, not hopes. The first runs failed both ways:
- **Too warlike.** Strength alone made war attractive. One sect took 56 of 75 counties, wars never ended (178 refused peace offers in 50 years) and every family died out.
- **Too quiet.** Capping strength too hard made the world peaceful. Factions then multiplied by schism to 63 and the population grew without limit.

General rules fixed both, each tested on several seeds:
- reach and manpower;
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
| Wars declared | 81 | 55 | 18 |
| Counties taken in war | 159 | 85 | 24 |
| Empty counties claimed | 129 | 97 | 37 |
| Raids that succeeded | 12 | 12 | 1 |
| Peace bought with a county | 9 | 8 | 3 |
| Peace bought with tribute | 14 | 22 | 15 |
| Alliances | 4 | 0 | 1 |
| Revolts | 95 | 15 | 7 |
| Schisms | 2 | 4 | 7 |
| Deaths in battle | 1044 | 584 | 235 |

Under hawkish leaders, the same factions in the same worlds declare 4.5 times as many wars as under dovish ones. Nobody wrote the consequences:
- **Conquerors overextend:** six times as many revolts.
- **Gentle leaders keep fewer of the ambitious in line:** more schisms.

`tests/sim-world.test.ts` guards this: hawks must fight more than twice as often as doves.

## 10. Honest limits

| Limit | What it means | Next step |
|---|---|---|
| Councils read some truths | Factions know each other's true strength and treasury when they weigh war and raids. Doc 03 §6 says knowledge should come from evidence | Give factions beliefs about others' strength, from battles, envoys and rumour |
| No movement | Battles happen at once. Armies, envoys and travellers do not cross the map, so the map has no movers yet | Movement along edges using `days` |
| The player does not act yet | The player's faction is skipped in decisions; there is no intent system yet | Player intents through the same council (§12 Q5) |
| Mortals are numbers | Commoners are counts per county, not people | Fine for now; settlements later |
| No hermits yet | People outside factions are only rogues who join or found factions. A hermit who answers as himself (doc 00) needs individual goals and the dialogue layer | Personal goals for unaffiliated cultivators |
| Few reach high realms | In 300 years the highest realm alive is Spirit Refinement, sometimes Yang Spirit; nobody reaches Return to the Void | Owner's call (§12 Q4) |
| Names don't change | A family keeps its founder's name even when in-laws lead it | Owner's call |
| Speed | About 2.5 s for 300 years of a whole province on the development machine; unmeasured on a phone | Measure on a phone with the map |

## 11. Files

| File | What it does |
|---|---|
| `src/sim/world.ts` | Creates a world: laws, counties, veins, sects, families, companies, rogues, their beliefs and records |
| `src/sim/step.ts` | The clock: `step`, `runYears`, the yearly hash |
| `src/sim/life.ts` | Death, births, roots, growing up, marriage, rogues, founding families, memories |
| `src/sim/cultivation.ts` | Cultivation speed, breakthroughs on beliefs |
| `src/sim/economy.ts` | Harvest, veins, reach, unrest, revolt, upkeep |
| `src/sim/factions.ts` | Councils, decisions, peace terms, succession, challenges, dissent, schisms, coalitions |
| `src/sim/conflict.ts` | Power, battles, raids, conquest |
| `src/sim/reach.ts` | Travel days between counties |
| `src/sim/knowledge.ts` | Beliefs and records (doc 03 §6) |
| `src/sim/projection.ts` | What a faction knows of the map |
| `src/sim/chronicle.ts` | The chronicle; texts come from `data/content/chronicle.json` |
| `tools/world.ts` | `npm run world` |
| `tools/equilibrium.ts` | `npm run equilibrium` |
| `tools/leaders.ts` | `npm run leaders` |

## 12. Decisions and questions for the owner

**Decided by me, open to change:**
- Families keep mortal kin; sects and companies do not. This is what makes a family a family here.
- Sects and companies are led by the strongest, so they have leadership challenges. Families pass leadership by blood.
- Peace can be bought with a county or tribute.

**Questions:**
1. **Great powers.** Today the largest faction holds 20–48% of the land. Should a hegemon sometimes rise and fall, or should the province always stay divided?
2. **Mortal kin.** A family keeps up to 8 grown mortals per county it holds; the rest move out. Mirror Legacy-style clans can be much larger. Should families be bigger, at some cost in speed?
3. **Sect leadership.** Should every sect be led by its strongest, with challenges, or should some choose by council or by a master's chosen heir? If so, what decides which: the founder's temperament, or a doctrine that can change?
4. **The pace of the heights.** In 300 years nobody passes Yang Spirit, and Yang Spirit itself is rare. Is that the right pace, or should the great realms appear within a playthrough?
5. **The player's council.** My proposal: the player's faction has the same council. The player is its leader and can overrule the elders, but overruled elders gain dissent exactly as they do elsewhere, so overruling them too often risks a schism. Is that the feel you want?
6. **Family names.** When in-laws or a married-in line lead a family for generations, should the family's name change, or keep its founder's?
