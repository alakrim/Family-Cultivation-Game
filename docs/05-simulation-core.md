# 05: The Simulation Core

> **Status:** Draft 2 for owner review. Draft 2 adds beliefs about other factions (§5.3) and stewards who hold the land (§4, §5.2), and re-measures everything. This is the first running version of the living world described in `00-north-star.md` and `02-simulation-architecture.md`. It runs 300 years of a 75-county province in about 2.5 seconds on the development machine. Every number is a placeholder in `data/tuning/sim.json`. The numbers in this doc come from `npm run world`, `npm run equilibrium` and `npm run leaders`.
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
| Succession | Families pass to the head's children, then grandchildren, siblings and nephews, then the strongest member. Sects and companies go to the strongest |
| Challenge | Where the strongest leads, a member stronger than the leader may challenge them. It takes ambition of at least 60, loyalty below 50 and a poor opinion of the leader. The duel is decided by strength, and 40% are to the death |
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
| Factions alive | 7 / 11 / 13 | 9 / 11 / 15 | 9 / 13 / 18 |
| Of them families | 1 / 4 / 6 | 1 / 4 / 8 | 1 / 3 / 12 |
| Largest faction's share of counties (%) | 21 / 25 / 38 | 20 / 38 / 44 | 22 / 41 / 65 |
| Wars declared | 22 / 32 / 36 | 18 / 27 / 35 | 9 / 20 / 28 |
| Counties changing hands | 36 / 55 / 69 | 38 / 50 / 64 | 15 / 31 / 49 |
| New factions (schisms, foundings) | 2 / 5 / 8 | 2 / 5 / 7 | 1 / 4 / 9 |
| Factions ended | 9 / 12 / 13 | 1 / 3 / 7 | 0 / 3 / 6 |
| People alive | 285 / 430 / 933 | 330 / 735 / 1200 | 434 / 714 / 1935 |
| Changes of leader | 19 / 36 / 66 | 18 / 27 / 41 | 10 / 21 / 30 |
| Highest realm alive | 4 / 4 / 5 | 4 / 4 / 5 | 4 / 4 / 5 |

**Result:** of the 36 centuries, none stagnated and none collapsed (fewer than 4 factions or 150 people). One ended with a great power holding 65% of the land. That is not a dead world, because it did not last. Followed for 600 years, the two seeds whose largest faction passed 55% go:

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
| Wars declared | 83 | 69 | 21 |
| Counties taken in war | 158 | 99 | 37 |
| Empty counties claimed | 121 | 99 | 35 |
| Raids that succeeded | 8 | 7 | 3 |
| Peace bought with a county | 13 | 17 | 3 |
| Peace bought with tribute | 20 | 21 | 20 |
| Alliances | 5 | 3 | 1 |
| Revolts | 17 | 6 | 3 |
| Schisms | 6 | 8 | 9 |
| Deaths in battle | 1016 | 640 | 247 |

Under hawkish leaders, the same factions in the same worlds declare 4 times as many wars as under dovish ones. Nobody wrote the consequences:
- **Conquerors overextend:** more than five times as many revolts.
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
| `src/sim/conflict.ts` | Power, battles, raids, conquest |
| `src/sim/reach.ts` | Travel days between counties |
| `src/sim/knowledge.ts` | Beliefs and records (doc 03 §6) |
| `src/sim/projection.ts` | What a faction knows of the map |
| `src/sim/intel.ts` | What a faction believes about other factions' strength and stones |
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
1. **Great powers.** Today the largest faction usually holds 20–45% of the land. Now and then one passes 60% and later falls apart (§8). Is that the history you want, or should the province always stay divided?
2. **Mortal kin.** A family keeps up to 8 grown mortals per county it holds; the rest move out. Mirror Legacy-style clans can be much larger. Should families be bigger, at some cost in speed?
3. **Sect leadership.** Should every sect be led by its strongest, with challenges, or should some choose by council or by a master's chosen heir? If so, what decides which: the founder's temperament, or a doctrine that can change?
4. **The pace of the heights.** In 300 years nobody passes Yang Spirit, and Yang Spirit itself is rare. Is that the right pace, or should the great realms appear within a playthrough?
5. **The player's council.** My proposal: the player's faction has the same council. The player is its leader and can overrule the elders, but overruled elders gain dissent exactly as they do elsewhere, so overruling them too often risks a schism. Is that the feel you want?
6. **Family names.** When in-laws or a married-in line lead a family for generations, should the family's name change, or keep its founder's?
