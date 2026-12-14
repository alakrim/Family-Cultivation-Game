# 12: Merchants and Other Institutions

> **Status:** Proposal, December 2026. The owner has answered the first questions (§7); nothing is built yet. Speed-ups come first. The owner: "we should probably add other institutions, such as merchants (could be a single person to a multi county powerful institution)". This doc proposes how, as mechanisms rather than types, and asks what is the owner's to decide (§7).
> **Read first:** `00-north-star.md`, `05-simulation-core.md` §4 (economy), `01-cultivation-system.md` §3 and §4 (roots and careers, elixirs), `06-cultivators-as-people.md` §3.5 (journeys).

---

## 1. What there is today

| Part | Today | What a merchant would need from it |
|---|---|---|
| **Kinds of faction** | Family, sect, mercenary company (`FactionKind`). Doc 02 also plans mortal dynasties and demonic cults; neither is built | A way for an organization to live by trade, and to be present where it holds no land |
| **Money** | Spirit stones. Grain is taxed and "sold for stones", but no one buys it: the sale is a formula | Someone to buy and sell, at a price |
| **Goods** | None. Rare treasures exist (doc 05 §6.3), but they are found, not made or sold | Things made in one place and wanted in another |
| **Work** | People short of stones work where they live (doc 05 §4); companies earn by escort | Trade as one more way to earn a living |
| **Travel** | Journeys carry one person county by county to a treasure and back (doc 06 §3.7) | A trading trip is a journey with a load |
| **News** | Witnesses, telling, rumour (doc 08) | Doc 02 already says rumours travel "weighted by trade and road traffic" |
| **The map** | `movers` can be caravans; settlements can be markets (`src/contracts/map.ts`) | Both are in the contract and unused |
| **Designed, not built** | Elixirs made by alchemists from spirit herbs, beast cores and minerals; a family without a Fire root "buys every elixir from someone who has one" (doc 01 §3, §4) | Merchants are who you buy from |

So a merchant is not one new feature. It needs goods, prices and a market first. Without them, a merchant would be a script that hands out stones.

## 2. The idea in one paragraph

**Trade is a way of making a living, not a kind of faction.** Anyone can do it: a mortal peddler, a rogue cultivator, a family's second son, a sect's steward. A person trades when it pays better than their other choices, as their temperament weighs it. One who prospers hires hands, takes apprentices and marries; the household becomes a house. A house that keeps prospering opens branches in other counties, paying the lords there for leave. It hires guards, lends stones and deals in what the great need. It need hold no land at all to be powerful across many counties. Nothing in the code says "merchants do X". A merchant house behaves as it does because of what its people want and where its income comes from: a council whose income runs on roads will weigh war differently, without a rule telling it to.

## 3. The mechanisms, in order

### 3.1 Goods and prices (the market)

Each county makes some goods and needs others. Prices come from that gap, never from a table of "merchant prices".

| What | Made where (from fields that already exist) | Needed by |
|---|---|---|
| Grain | Fertility, mortals at work | Everyone; mortals most |
| Timber, ore | Forest, minerals | Building, smithing (later) |
| Spirit stones | Veins (already) | Cultivators (already) |
| Spirit herbs, beast cores | To be decided (§7, question 1) | Alchemists |
| Elixirs | Alchemists (doc 01; not built) | Anyone at a crossing |

- **Price in a county** rises with need and falls with stock. Each county keeps a stock and a price per good, in integers.
- **The spread** between two counties, less the cost of the road (days, from `reach.ts`) and the risk (war, raids, bandits as believed), is what a trader can earn. Merchants act on prices they **believe**: a price seen in person, or heard of. Prices go stale like every other belief (doc 03 §6).
- **What a lord gains:** a county with trade is worth more (tolls, a market). That couples to `countyValue`, to war prizes and to the council's wish to keep roads open.

### 3.2 A person trades (the peddler)

- **Who:** anyone grown with some stones and the freedom to leave home: not a leader, steward or expert keeping to their cultivation. The choice is weighed like any other want (doc 06 §3.3): greed and ambition pull toward it; prudence weighs the road's risk; a household short of stones pushes. It sits beside working for a living (doc 05 §4) as one more option.
- **A trip** is a journey (doc 06 §3.7) with a load: buy where it is cheap, walk, sell where it is dear, come back. It reuses roads, pace, being absent from home, and being seen on the road.
- **The road is dangerous.** A loaded trader can be robbed: by raiders at war, by rogues, by anyone whose greed and ruthlessness outrun their prudence. The same rule for player and NPC. A robbed trader remembers it (`robbed`, doc 06 §3.1).

### 3.3 A house (from a person to an institution)

- **Growth:** a trader who prospers hires hands (as companies take in members today) and takes kin and apprentices along. When they have people of their own, they found a house: a faction whose income is mostly trade. Whether that house is a family (blood) or a company (hired) depends on how it grew, not on a type (§7, question 2).
- **Branches:** a house can open a branch in a county it does not hold, with the lord's leave: a fee or a share. A branch is a member living there, like a steward without the land. It sells, buys, hears news and watches the county.
- **What wealth buys:** guards (it hires swords as a company would be hired), loans to other factions (a debt is a relation, and an unpaid one a grudge), and dealings in what the heights need (elixirs; later, treasures). A great house can afford to keep an expert. That is how a merchant institution becomes powerful across many counties without ruling one.
- **Its council** is a council like any other (doc 05 §5): leader and elders, each weighing options from their own temperament. It gets the options that fit its situation: open or close a branch, hire guards, lend, refuse to trade with someone. Its income runs on roads, so war costs it; it will often weigh war badly, but nothing forbids a ruthless house from hiring a company to break a rival.

### 3.4 Coupling: what trade changes elsewhere

| System | What changes |
|---|---|
| News (doc 08) | Traders carry news: a branch watches its county, and a trader on the road hears and tells. Rumour travels faster along busy roads, as doc 02 planned |
| Economy (doc 05 §4) | Grain is sold to someone, at a price. A family short of stones can sell or borrow; a house can lend. Hard times raise prices; war raises them more |
| War (doc 05 §5–6) | Raiding a caravan is loot. War closes roads and costs the houses that use them. Lords want roads open for tolls |
| Cultivation (doc 01) | A family without an alchemist buys elixirs, if a house sells them, at a price that depends on how many alchemists there are |
| The map (doc 04) | Caravans move along roads (`movers`); a county with a market shows one (`settlements`) |
| The player | The player's family can trade, hire a house's guards, borrow, sell to a house, or rob a caravan. No free lunch: a house prices its goods and its loans as itself, and remembers who robbed it |

## 4. Build steps, each measured

| Step | What | Measured by |
|---|---|---|
| **M1. Goods and prices** | Each county makes and needs grain, timber, ore and stones (the goods that exist). Stocks and prices per county; grain is sold at a price, not by formula | A script shows prices by county over time: do spreads exist, and do war and hard times move them? Equilibrium stays alive |
| **M2. The peddler** | Trading as a way to earn a living: trips as journeys, buying and selling on believed prices, robbery on the road | Who trades, how much they earn against working, how often they are robbed, and whether spreads narrow where trade flows |
| **M3. Houses** | Prosperous traders hire and found houses; branches with the lord's leave; loans | How many houses form, how large they grow, how many counties they reach without holding land, and whether any comes to dominate |
| **M4. Coupling** | News along trade, caravans on the map, war against trade, elixirs once alchemy exists | The same scripts as now (equilibrium, heights, rivals), before and after |

## 5. What this is not

- **Not a "merchant" type with its own rules.** No code says merchants are peaceful, greedy or rich. A house is peaceful when its people are and when its income depends on peace.
- **Not a shop menu for the player.** The player trades with people who price as themselves (doc 02 §6).
- **Not new lore.** The goods are those doc 01 and the map already name. Anything else waits for the owner.

## 6. Seclusion leaks (the owner's answer, for the news lane)

The owner: "seclusion should leak more according to size of sect/family/organization and witnesses." It is the news agent's to build (`docs/news-notes.md` §13): the more people know someone is withdrawn, the more likely it slips out. Councils already act on it (doc 05 §6.1): an expert heard to be in seclusion leaves an opening.

## 7. Decisions and questions for the owner

**The owner's answers (December 2026):**

| # | Question | Answer | What it means here |
|---|---|---|---|
| 1 | Which goods? | The owner is thinking of having the other agent write "a list of items, manuals, where they come from, a short description for each" | My view and a proposed shape: §8 |
| 2 | Is a merchant house a new kind of faction? | "It could be both." A family sells its own goods, in the right market: "it wouldn't make sense to sell cultivator loot in a mortal market, you'd need to go to a bigger city". And "there should be proper merchant houses behind auctions, who hire powerful swords, and even give you the possibility to work for them (for instance, being security for their shipment)" | Any house trades its own goods; houses that live by trade run auctions, hire strong guards and offer work (an escort contract, doc 91 §2) |
| 3 | May a house hold land? | "Both, but for a merchant to hold even a bit of land, they'd need to be very powerful (otherwise, with riches and land at a play, a family would just take it)" | No rule forbids it: land plus riches is a prize, and councils already weigh prizes and believed strength (doc 05 §5). A weak house that takes land should lose it. To be measured in step M3 |
| 4 | Same markets for mortals and cultivators? | No | Two tiers of market. Cultivator markets gather where cultivators are, in bigger places |
| 5 | Can a house rival a sect? | "Yes, but it should be somewhat rare" | Measured in M3; tuned if it is common |
| 6 | Other institutions? | "Do some research on typical cultivation institutions, alchemy institutions, assassination organizations, etc." | Done: `docs/91-research-institutions.md`. Most of them live by being paid for a service, so one mechanism, the **contract**, could carry escorts, assassins, information houses and crafts' alliances (doc 91 §2). Questions there |
| 7 | Merchants or speed-ups first? | Speed-ups | The engine agent's R1–R5 come first |

## 8. The catalogue of items and manuals (the owner's idea, question 1)

**My view: yes, it is a good task for the other agent, with three conditions.**

1. **Every item is a mechanism, not just flavour.** Each entry says where it comes from and what it does in terms the simulation already has (or will have): cultivation speed, the odds at a crossing, healing a wound, strength in a fight, hiding a breakthrough. An item that does nothing the world can feel is decoration, and decoration can wait.
2. **It grows from what doc 01 already decided:** roots and arts (alchemy is Fire, formations Earth, talismans Thunder), methods graded Ninth to First with completeness, elixirs for each crossing, herbs, beast cores, minerals, veins, relic bones. No new cosmology, no named sects, places or people.
3. **You approve it before it becomes data.** It is lore, so it is yours.

**A shape for each entry** (so I can wire it without rewriting it):

| Field | What |
|---|---|
| Id, name | A plain English name, and the Chinese where it helps |
| Kind | Herb, beast part, mineral, elixir, talisman, formation, artifact, method (manual), technique, material… |
| Grade | Its tier, in the grades doc 01 uses |
| Element | If any |
| Where it comes from | Found (which land: biome, relief, a vein's element), grown (spirit farming), taken (from beasts, if beasts exist), or made (which art, which root, from which inputs) |
| What it does | In the simulation's terms, with the size left as a placeholder in `data/tuning` |
| Market | Mortal or cultivator |
| Rarity | How often it appears |
| Description | One or two plain sentences |

The owner's earlier answer belongs in it too: items that **hide** a breakthrough (talismans, formations; doc 05 §12, question 9).

If you agree, I will write the brief and give the other agent a lane for it (a content file and a notes file), as for the news and the engine work.

## 9. Open questions

- The three in doc 91 §5: the contract as the common mechanism; which institution after merchants; and whether killing for pay is hidden and shameful in this world, or tolerated.
