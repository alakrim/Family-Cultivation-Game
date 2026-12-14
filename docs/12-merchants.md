# 12: Merchants and Other Institutions

> **Status:** Proposal, December 2026, for the owner's review. Nothing here is built. The owner: "we should probably add other institutions, such as merchants (could be a single person to a multi county powerful institution)". This doc proposes how, as mechanisms rather than types, and asks what is the owner's to decide (§7).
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

| # | Question | My recommendation |
|---|---|---|
| 1 | **Which goods?** Doc 01 names spirit herbs, beast cores, minerals and elixirs. Where do herbs and beast cores come from: land (forests, mountains), spirit farming (Wood roots), hunting beasts? Do beasts exist in the world? | Start with what exists (grain, timber, ore, stones), then add herbs and elixirs with alchemy. I need your answer before cultivator goods |
| 2 | **Is a merchant house a new kind of faction?** Or a family or company that lives by trade? | Not a new kind: a family or a company whose income is mostly trade. Its succession follows how it grew (blood or hired) |
| 3 | **Land.** May a house hold counties, or only branches in others' counties with the lord's leave? | Either: branches are the usual way; a house may still buy or take land, and then bears its burden (doc 05 §6.2) |
| 4 | **Mortals and cultivators.** Do mortal merchants and cultivator merchants trade in the same markets? Can a mortal house deal with sects? | One market for mortal goods; cultivator goods (stones, herbs, elixirs) mostly between cultivators, but a mortal house may carry them if it dares |
| 5 | **How powerful may a house become?** Can it keep experts and rival a sect, or does it always need a patron? | It can keep an expert if it can pay one, like anyone. Measure whether that breaks the balance |
| 6 | **Other institutions.** You said "other institutions, such as merchants". Which others? Doc 02 already plans mortal dynasties and demonic cults. Do you want others (for example, crafts such as alchemists or formation masters as their own houses, or auction houses)? | Name them, and I will propose each the same way: a livelihood and its conditions, not a type |
| 7 | **Order.** Merchants before or after the speed-ups the engine agent proposed (doc 11, `docs/engine-notes.md`)? | Speed-ups first: same world, about 35–45% less time, and trade will add work to every year |
