# 06: Cultivators as People

> **Status:** Draft 3. Draft 1 was a proposal; the owner answered questions 1–5 (§8). Built: temperament moved by experience (§3.1, `npm run temper`), wants and fears weighed each year (§3.3–3.4, `npm run wants`), seclusion (§3.6, `npm run seclusion`), and journeys after a treasure, the first want acted on (§3.7, `npm run journeys`). The rest of §3–§6 is not built yet. §1 describes and measures what exists; its numbers come from `npm run lives` (6 seeds, 300 years). Read `00-north-star.md` first, especially §2: the world is a mystery to the player.
> **Code that exists:** `src/sim/people.ts` (temperament at birth), `src/sim/temper.ts` (what life does to it), `src/sim/wants.ts` (wants and fears), `src/sim/life.ts` (memories), `src/sim/knowledge.ts` (beliefs), `src/sim/reports.ts` (what a leader has been told), `src/sim/seclusion.ts`, `src/sim/journeys.ts`, `tools/lives.ts`, `tools/temper.ts`, `tools/wants.ts`, `tools/seclusion.ts`, `tools/journeys.ts`.

The owner: "I think we should start focusing on the cultivators, personalities, goals, plans, traits, fears, etc." And: the player hears a rumour of a Spirit Refinement expert roaming two counties away. If they know who it is and are on very good terms with that expert's faction, gifts or an invitation to wine are an opportunity. If the expert is unknown, reaching out is more likely to end in death.

---

## 1. What a cultivator is today

| Part | What it is |
|---|---|
| Temperament | Eight traits from 0 to 100: ambition, pride, prudence, ruthlessness, loyalty, greed, guile, zeal. Drawn at birth, leaning toward the parents' as they are then; life moves them (§3.1) |
| Hidden gifts | Comprehension and fortune, from −3 to 3. No one sees them |
| Body and cultivation | Roots, method, realm, layer, progress, heart demons, dao injuries, wounds, lifespan, a treasure, a seat |
| Memories | Up to 24 things they remember about others: helped, saved, betrayed, humiliated, killed kin… Each weighs from −100 to 100 |
| Beliefs | What they think the world's laws are, from what they were taught, saw and read (`03` §6) |
| Place | Faction, county, household, spouse, children |

**What a person decides for themself today:**

| Decision | Moved by |
|---|---|
| Whether to attempt a breakthrough | The chance as they believe it, prudence, ambition, years left |
| Their vote in council: war, raids, peace, alliances, recruiting | All eight traits, grudges, kin on the other side, the peril to themself |
| Whether to march (experts only) | Their own vote |
| Whom to elect | Their opinion of each candidate; their ambition against their loyalty |
| Whether to challenge the leader (where the strongest leads) | Ambition, loyalty, opinion of the leader, realm |
| Whether to start or join a plot, and whether to tell | Ambition, dissent, guile, loyalty, opinion |
| Whether to leave in hard times, desert, or seek a sect | Ambition, greed, loyalty, blood |
| Whether to seek a treasure (experts) | Their need, what they have heard |
| As head: how many mortal kin to keep, how harshly to punish | Ruthlessness, greed, prudence |

**What others or chance decide for them:** where they live, whom they marry (the households arrange it), when they fight in the levy, which method they learn, and most deaths.

### 1.1 Measured: does temperament shape a life?

`npm run lives -- 6 300` follows 6,785 cultivators born in the world who reached Qi Condensation and died before year 300 (with life moving temperament, §3.1):

| Of them | |
|---|---|
| Died of age | 5% |
| Died by violence (battle, duel, coup, execution) | 36% |
| Died in a breakthrough | 17% |
| Died of illness or accident | 43% |
| Led a faction at some time | 3% |
| Died in another faction than the one they grew up in | 18% |
| Named in the chronicle beyond birth, marriage and death | 54% |
| Average realm at death (2 = Qi Condensation) | 2.2 |

The quarter highest in each trait **at birth** against the quarter lowest:

| Trait | Realm at death | Led a faction (%) | Moved faction (%) | Died by violence (%) | Died in a breakthrough (%) | Named in events (%) |
|---|---|---|---|---|---|---|
| Ambition | 2.2 / 2.2 | 5 / 2 | 16 / 14 | 38 / 35 | 18 / 14 | 56 / 54 |
| Pride | 2.2 / 2.2 | 4 / 3 | 17 / 14 | 35 / 36 | 18 / 16 | 54 / 56 |
| Prudence | 2.2 / 2.2 | 3 / 4 | 16 / 13 | 37 / 36 | 16 / 19 | 57 / 55 |
| Ruthlessness | 2.2 / 2.2 | 4 / 3 | 15 / 17 | 36 / 33 | 15 / 17 | 57 / 54 |
| Loyalty | 2.2 / 2.2 | 2 / 4 | 16 / 14 | 36 / 36 | 16 / 16 | 54 / 58 |
| Greed | 2.2 / 2.2 | 3 / 3 | 15 / 15 | 35 / 36 | 16 / 16 | 55 / 54 |
| Guile | 2.2 / 2.2 | 3 / 3 | 15 / 15 | 35 / 36 | 17 / 16 | 56 / 56 |
| Zeal | 2.2 / 2.2 | 4 / 3 | 17 / 15 | 35 / 36 | 17 / 17 | 54 / 55 |

**What this says:**
- **Temperament decides what factions do, more than what becomes of a person.** Before life moved temperament, those born most ambitious led five times as often as the least (5% against 1%). Now it is two and a half times (5% against 2%): who someone becomes matters as well as how they were born. Those born ambitious also die more often in breakthroughs (18% against 14%); those born prudent less (16% against 19%).
- **A life is mostly what happens to you.** More than a third die in battle or by the sword, more than two in five of illness or accident. One in twenty lives out their years.
- **No one wants anything of their own** beyond the next realm, and no one has a plan that spans years, except plotters.

## 2. What is missing

| Missing | Today |
|---|---|
| **Wants of their own** | Weighed each year (§3.3), but nothing acts on them yet |
| **Plans** | Nothing spans years except plots |
| **Fears** | Weighed each year (§3.4), but nothing acts on them yet, and almost no one fears another person |
| **Marks of a life** | Built in part: life moves temperament (§3.1). There are no names yet for what someone has become (§3.2) |
| **Going places** | People stay where they live unless their faction sends them. No one roams |
| **Meeting people** | People deal with others only through factions: marriages, wars, councils. No one visits, gives a gift, asks a favour or gives offence |
| **Being seen** | What a person does is in the chronicle, which is the truth. No one in particular sees it, except plots (`05` §5.6) and battles |

## 3. Proposal: a mind of their own

Four parts. Each is a general rule over who someone is, what they believe and where they stand. None names a kind of person.

### 3.1 Temperament (built)

The owner: "Maybe predispositions rolled at birth, but individual experiences will do the heavy lifting." The eight traits drawn at birth are kept as a person's **nature**. Their temperament starts there, and what happens to them moves it. Code: `src/sim/temper.ts`. Every number is a placeholder in `data/tuning/sim.json` (`temper.*`).

The owner on loyalty: "Hard times should erode loyalty, yes, but not too much. It should be a slow element to erode loyalty; other things should have a more drastic effect, such as betraying family members, public humiliation."

**When.** Once a year, on their own xun (doc 05 §1), each person takes in the year before:
- **Memories they formed** (betrayed, humiliated, kin killed…), counted by how heavy they are. A memory of weight 50 counts as one full lesson; a heavier one counts up to twice. A wrong done by their own close kin teaches a second lesson on top (below).
- **What befell them:** battles, wounds, breakthroughs, a marriage, a child, the death of someone close, joining a plot. Each kind counts once a year, however often it came.
- **How they lived:** hard times or plenty in their household (from age 6), ruling, seclusion.

**How much.**

| Rule | Amount |
|---|---|
| The young change most, the old least | 150% below age 25, 50% from age 150 |
| A trait moves freely in the middle and resists near its ends | Full step between 25 and 75, falling to nothing at 0 or 100 |
| The first time teaches most | The n-th time an experience comes, it teaches 2 / (2 + n) as much: 100%, 67%, 50%, 40%… |
| The proud learn some things differently | From pride 60, the proud lesson replaces the plain one where there is one |
| Fractions of a point | Kept by chance, so small lessons add up as they should |
| All of it | `temper.percent`, 100. At 0, people stay as they were born |

**What teaches what** (points, in the middle of the range, at full weight):

| Experience | When | It moves | If proud, instead |
|---|---|---|---|
| Humiliated | Lost a challenge for the lead, caught plotting, or attacked at home (more if the attackers won) | prudence +18, pride −23, loyalty −15 | ruthlessness +27, ambition +18, loyalty −20 |
| Betrayed | A plot, a breakaway, a coup against them | loyalty −30, guile +23 | |
| Wronged by close kin | Any of these wrongs done by a parent, child, sibling, grandparent, grandchild or spouse: on top of the wrong's own lesson | loyalty −25, ruthlessness +5 | |
| Kin killed | A parent, spouse or child killed | ruthlessness +15, prudence +8 | ruthlessness +30, pride +15 |
| Turned out | Sent away by the head in hard times, or close kin were | loyalty −30, greed +23 | |
| Helped | Told of a plot against them | loyalty +23, guile −8 | |
| Livid at a plot | Learned of a plot against a leader they think the world of (`05` §5.6) | ruthlessness +15, loyalty +12 | |
| Refused a seat | Asked for a seat and refused (`05` §6.3) | ambition +18, ruthlessness +15 | |
| Robbed | Lost a treasure contest | greed +23, prudence +15 | ruthlessness +23 |
| Won a battle | Fought on the winning side and lived | pride +3, ruthlessness +3, prudence −8 | |
| Lost a battle | Fought on the losing side and lived | prudence +15, pride −12 | ruthlessness +18 |
| Wounded | Wounded in a duel at the heights | prudence +23 | ruthlessness +23 |
| Crossed a realm | A breakthrough succeeded | ambition +8, pride +6, zeal +12, prudence −9 | |
| Failed a breakthrough | Backlash, and lived | prudence +23, zeal −12, pride −6 | |
| Crippled | A breakthrough crippled them | ambition −38, prudence +30, zeal −23 | ruthlessness +30, ambition −15 |
| Qi deviation | The mind went astray | ruthlessness +23, prudence −15 | |
| Bereaved | A parent, spouse or child died, however it came | loyalty +5 | ambition +9 |
| Married | | loyalty +5, ruthlessness −3 | |
| Had a child | | prudence +6, ruthlessness −5, ambition −3 | |
| Plotted | Started or joined a plot | guile +12, loyalty −8 | |
| Hard times | A year with the household's provision at −50 or worse (`05` §2.2) | greed +3, loyalty −1 | |
| Plenty | A year at +50 or better | pride +1, loyalty +2, greed −3 | |
| Ruled | A year leading a faction | pride +2, guile +3 | |
| In seclusion | A year withdrawn (§3.6) | prudence +6 | |

A child leans toward the temperament their parents have when the child is born (`people.ts`), so a parent hardened by war raises a harder child.

**Measured.** `npm run temper -- 6 300`. Lives: 6,785 cultivators born in the world who reached Qi Condensation and died before year 300; 4,804 of them lived 40 years or more.

| Trait | Spread at birth | Spread at death | Moved on average | Moved 20 or more | Was there at birth | Lived 40+: moved | Lived 40+: was there at birth |
|---|---|---|---|---|---|---|---|
| Ambition | 19 | 21 | 10.0 | 16% | 55% | 10.8 | 50% |
| Pride | 19 | 21 | 8.5 | 11% | 79% | 8.7 | 79% |
| Prudence | 19 | 20 | 13.6 | 25% | 38% | 15.1 | 38% |
| Ruthlessness | 19 | 22 | 13.5 | 23% | 38% | 14.9 | 35% |
| Loyalty | 19 | 21 | 11.5 | 18% | 50% | 12.6 | 45% |
| Greed | 19 | 21 | 8.9 | 14% | 62% | 9.6 | 60% |
| Guile | 18 | 19 | 2.9 | 5% | 86% | 3.5 | 84% |
| Zeal | 19 | 20 | 8.7 | 7% | 73% | 8.5 | 71% |

"Was there at birth" is the share of the spread in temperament at death that the temperament at birth accounts for (r²). The rest is what life did.

| Average among grown people alive | Year 100 | Year 200 | Year 300 |
|---|---|---|---|
| Ambition | 51 | 53 | 53 |
| Pride | 57 | 56 | 56 |
| Prudence | 57 | 59 | 59 |
| Ruthlessness | 49 | 47 | 46 |
| Loyalty | 57 | 52 | 48 |
| Greed | 46 | 55 | 58 |
| Guile | 51 | 52 | 54 |
| Zeal | 55 | 57 | 57 |

At birth every trait averages 50. Run longer (`npm run temper -- 3 600`), the averages settle by year 300 and stay there.

What moved each trait, in points summed over everyone in all seeds (the largest each way):

| Trait | Pushed up by | Pushed down by |
|---|---|---|
| Ambition | bereaved (the proud) +98k, crossing a realm +67k, humiliated (the proud) +8k | a child −127k, crippled −29k |
| Pride | crossing a realm +49k, battles won +30k, kin killed (the proud) +26k | battles lost −20k, humiliated −11k, failed breakthroughs −6k |
| Prudence | a child +233k, seclusion +58k, kin killed +28k | battles won −92k, crossing a realm −81k |
| Ruthlessness | kin killed +134k, battles won +32k, battles lost (the proud) +24k | a child −195k, marriage −83k |
| Loyalty | marriage +138k, bereaved +90k, plenty +45k | turned out −190k, betrayed −59k, hard times −38k |
| Greed | turned out +139k, hard times +106k | plenty −68k |
| Guile | betrayed +52k, ruling +6k, plotting +5k | helped (almost nothing) |
| Zeal | crossing a realm +100k | crippled −14k, failed breakthroughs −12k |

Hard times come 174,000 times and move loyalty 1 point each at most; being turned out comes 16,600 times and moves it 30. Over the whole world, being turned out, which hard times cause when a head cannot feed everyone (`05` §2.1), wears loyalty down five times as much as hard times themselves.

| In 300 years, all seeds | As tuned | People stay as born |
|---|---|---|
| Wars declared | 350 | 358 |
| Counties taken | 535 | 462 |
| Deaths in battle | 3,016 | 3,348 |
| Breakaways | 55 | 56 |
| Coups | 47 | 22 |
| Plots told to the leader | 20 | 32 |
| Raids | 8 | 24 |

Most taken in, over all seeds: hard times 173,939; plenty 119,277; a child 86,237; bereaved 45,486; married 36,288; seclusion 32,576; battles won 28,718; ruled 24,693. Wronged by close kin: 1,282. Rarest: helped 20, robbed 48, wounded 110.

**What this says:**
- **Experience does the heavy lifting where the world gives people experiences.** For those who lived 40 years, life accounts for about two thirds of the spread in ruthlessness and prudence, and about half in ambition and loyalty.
- **Loyalty is lost slowly to hard times and quickly to wrongs** (owner's answer). Being turned out, betrayed, humiliated or wronged by close kin each takes 15 to 30 points at once.
- **Pride, greed, zeal and guile are still mostly inborn,** because few things in the world teach them yet. Guile is taught only by plots, betrayal and ruling. Wants, journeys, approaches and being seen (§3.3–§5) will bring more lessons.
- **Hungry centuries wear loyalty down and greed up**, mostly through the kin they turn out. As the world fills and households run short, loyalty falls to 48 by year 300 and greed rises to 58. Coups double (47 against 22), and fewer plots are told to the leader (20 against 32).
- **Wars and conquests stay about as common** as when people stay as born. A first draft of the lessons made the world far more warlike: experts who crossed realms, won battles and ruled grew proud and ambitious, and experts sit in the councils that vote for war. The lessons for crossing, winning and ruling are now small.
- **The spread grows a little** (19 to 20–22): people become more different from one another, not all the same.

### 3.2 Marks (traits)

Two ways to do traits:

| | A: rolled at birth | B: earned and described |
|---|---|---|
| What | Crusader Kings style: Brave, Craven, Generous… given at birth, each with fixed effects | A trait is a name for what someone already is: their temperament, memories and history. "Vengeful" is a grudge of −60 or worse and ruthlessness of 60 or more. A few marks come from events and change rules: scarred (wounded at the heights), broken foundation (crippled), oath-bound |
| Who sees it | Everyone who looks | Only those who know the person well enough: their household, those who have dealt with them |
| Risk | Something true because a label says so (`00` §4, item 1) | Fewer surprises at birth |

**Owner's answer:** "Maybe predispositions rolled at birth, but individual experiences will do the heavy lifting." So: the eight traits drawn at birth are the predispositions, and what happens to someone moves them (built: §3.1). The names in B, describing what someone has become, are not built yet.

### 3.3 Wants (built: weighed; journeys act on one, §3.7)

Each year, at its start, every grown person (16 and over) weighs a short list of wants and holds the strongest three. A want is a goal and, often, a target. Its weight is how much it matters to them (temperament), times how far they are from it (situation), times whether they believe it can be had. Code: `src/sim/wants.ts`; every number is a placeholder in `data/tuning/sim.json` (`want.*`). **Journeys act on the want of a treasure (§3.7).** Other wants are not acted on yet (§7).

| Want | Who weighs it | Its weight | Can lead to (later) |
|---|---|---|---|
| The next realm | Rooted cultivators below Return to the Void | Ambition plus half their zeal; half of it at the start of a realm, all of it at the wall; 30 more when a fifth of their life or less is left | Cultivating harder, seeking an elixir or a treasure, seclusion, a master |
| A rare treasure | Experts at a wall only a treasure of their element opens (`05` §6.3) | 60 plus half their ambition | A journey, a contest (exists) |
| Standing: to lead, to be heard | Cultivators who do not lead | Ambition, plus half their pride and their dissent, less half their loyalty, less 25. In a family, one not of the blood counts 60% | A challenge or a plot (exist), seeking victories |
| Revenge on someone | Anyone with a grudge against a living person | The grudge, times ruthlessness plus half their pride, times their reach: in full against someone no stronger, 40% against one realm above, 10% beyond | Waiting until stronger, a plot, a duel, hiring others |
| Heirs with roots | From age 20, growing to full by 50 | Zeal; 40% of it with one rooted child living, none with two | Seeking a match |
| Stones and comfort | Everyone | Greed, times 20% in ordinary times and up to 120% in the worst; those with no faction count as halfway to the worst | Work and leaving (exist), raids |
| A bond with their leader | Members who think 25 or more of their leader | Loyalty times opinion | Gifts, visits, help |
| Safety | Anyone who fears something (§3.4) | Their worst fear, times prudence plus 50, over 150 | Moving the household, seeking protection, gifts to the stronger, flight |

A want below 20 is not held. What someone knows of another's strength is, for now, the realm of someone they have dealt with; the news agent's impressions (`08`) will replace it.

`npm run wants -- 6 300`, everyone grown and alive at the end of each century (12,359 people). Share holding each want:

| Realm | People | Next realm | Treasure | Standing | Revenge | Heirs | Stones | Bond | Safety | None |
|---|---|---|---|---|---|---|---|---|---|---|
| Mortal | 4,229 | – | – | – | 0% | 58% | 77% | 5% | 0% | 8% |
| Body Constitution and Qi Condensation | 5,003 | 97% | – | 35% | 1% | 50% | 49% | 5% | 1% | 1% |
| Foundation | 2,679 | 100% | – | 48% | 4% | 70% | 36% | 8% | 1% | 0% |
| Spirit Refinement and above | 448 | 93% | 46% | 33% | 4% | 66% | 30% | 6% | 4% | 0% |

Share whose strongest want it is:

| Realm | Next realm | Treasure | Standing | Revenge | Heirs | Stones | Bond |
|---|---|---|---|---|---|---|---|
| Mortal | – | – | – | 0% | 33% | 56% | 3% |
| Body Constitution and Qi Condensation | 79% | – | 1% | 0% | 6% | 12% | 0% |
| Foundation | 71% | – | 5% | 0% | 16% | 7% | 0% |
| Spirit Refinement and above | 21% | 42% | 7% | 0% | 21% | 8% | 1% |

Temperament, the quarter highest in a trait against the quarter lowest (share holding the want):

| Want | Moved most by | Next |
|---|---|---|
| Standing | Ambition 47% / 3% | Pride 46% / 10% |
| Stones | Greed 77% / 22% | Loyalty 40% / 71% |
| Heirs | Zeal 70% / 37% | Loyalty 59% / 54% |
| The next realm | Zeal 81% / 50% | Loyalty 76% / 48% |
| Bond | Loyalty 13% / 0% | Greed 1% / 12% |
| Revenge | Ruthlessness 4% / 0% | Pride 3% / 1% |

Some of them at year 300, seed "Equilibrium 1":
- Zhou Zhili, Spirit Refinement, 258, Grey Spears. Wants a rare treasure (86), stones and comfort (74), the next realm (66).
- Ma Xuanqian, Spirit Refinement, 327, Silver Abode. Wants a rare treasure (95), standing in Silver Abode (66), the next realm (60).
- Ouyang Bai, Qi Condensation, 49, no faction. Wants the next realm (89), heirs with roots (51), stones and comfort (22).
- Meng Yan, mortal, 34, no faction. Wants stones and comfort (58).

**What this says:**
- **Cultivators live for the next realm.** Nine in ten hold it, and it is the strongest want of three in four below Spirit Refinement. At the heights, the treasure that opens the wall takes its place for two in five.
- **Mortals want to get by and to have heirs with roots.**
- **Temperament shows:** the ambitious and proud want standing (47% against 3%), the greedy want stones (77% against 22%), the zealous want heirs and the next realm. Loyalty's link to the next realm is mostly who is a cultivator: mortals turned out of their houses lose loyalty (§3.1).
- **Revenge is rare** (4% at most), because most wrongs today are done faction to faction: a battle's dead have no single killer, and grudges point at a faction or at a leader far away and stronger. Journeys, duels and approaches will make wrongs between people more common.

### 3.4 Fears (built: weighed, not yet acted on)

A fear is a want turned around: a belief that something will take what they hold. Fears come from beliefs, so a false rumour frightens as much as a true one. Each grown person holds their two strongest fears of 20 or more. Every fear weighs more with prudence: its weight is multiplied by 50% plus half their prudence (`fear.*`).

| Fear | Who holds it | Its weight | What it does (later) |
|---|---|---|---|
| Dying before the next realm | Rooted cultivators who, at the pace they grow now, would need more years than they have left | The shortfall (up to 100), times 50% plus half their ambition | Attempts at worse odds (exists), seeking elixirs |
| An enemy | Anyone someone else holds a grudge against: the one who did the wrong knows it | The grudge (up to 100); in full if the enemy is stronger, 50% if as strong, 15% if weaker; in full if they live in the same or the next county, 40% if further | Staying hidden, flight, seeking protection, gifts to appease |
| A stranger of unknown strength | Not yet: needs the news agent's reports (`08`) | | Keeping their people home, closing the gates, or reaching out if bold |
| Losing a treasure or a seat | Holders, when others of the same element are rising | 30, and 10 for each such rival, up to 4 | Guarding it, striking first |
| Heart demons | Cultivators with heart demons of 15 or more | Twice their heart demons | Putting off breakthroughs, seclusion |

`npm run wants -- 6 300`, share holding each fear:

| Realm | People | Dying first | Enemy | Heart demons | Losing a treasure | None |
|---|---|---|---|---|---|---|
| Mortal | 4,229 | – | 0% | – | – | 100% |
| Body Constitution and Qi Condensation | 5,003 | 0% | 0% | 4% | 0% | 96% |
| Foundation | 2,679 | 2% | 0% | 1% | 0% | 97% |
| Spirit Refinement and above | 448 | 21% | 0% | 0% | 0% | 78% |

**What this says:** almost no one fears anyone. Grudges between people are few and point upward (at stronger leaders far away), so no one has a near, strong enemy. The fear that matters is time: one in five at Spirit Refinement and above fears dying before the next realm. Fear of strangers waits on the news agent; fear of enemies will grow as wrongs between people do.

**Cost.** Weighing everyone's wants and fears takes about 3 ms a year with 900 people alive, about a tenth of a world's run time.

### 3.5 Plans

Plans are steps over years, as `02` §6.4 promised. The first ones, all general:

| Plan | Steps | Who sees it |
|---|---|---|
| Seclusion (built, §3.6) | Withdraw for some years, for a reason. They miss councils and duties | Their household knows. A breakthrough omen tells everyone nearby (exists: omens) |
| Journey (built for a treasure, §3.7) | Travel to a county for a reason: a treasure, a master, a visit, flight. Come back, or not | Those who live where they pass (§4) |
| Approach | Go, or send someone, to a person with an offer and an ask (§5) | Those present |
| Vengeance | Wait until stronger, then strike or plot | Those who are told |

### 3.6 Seclusion (built)

The owner: "It depends on what they're going through: there's seclusion to heal from wounds, seclusion for improving on specific arts, seclusion for minor improvements, for bottlenecks. Put placeholders for now; I will fine-tune this later on the dashboard." Every number below is a placeholder in `data/tuning/sim.json` (`seclusion.*`).

| Reason | Who goes | What it does | How long |
|---|---|---|---|
| **To heal** | A wounded cultivator, 80% of the time | The wound heals in half the time left | Until healed |
| **At a bottleneck** | One at the top of their realm who does not feel ready to cross: they failed lately, or their heart demons are above 10. Up to 40% a year, the more the more prudent. Not one who still lacks the treasure they need (`05` §6.3) | Heart demons fall by 6 a year, which betters their odds (`01` §8). They may cross while withdrawn | Until they cross, or 3 years and 2 more per realm above Qi Condensation |
| **To hone an art** | One free to grow (below) who is proud or hard | 5% more strength in a fight when it ends, up to 30% | 2 years, and 2 more per realm above Qi Condensation |
| **For small gains** | One free to grow who is ambitious or careful | Cultivation 40% faster while withdrawn | 1 year, and 2 more per realm above Qi Condensation |

**Free to grow:** a cultivator from Qi Condensation up who holds no post (leaders and stewards withdraw only to heal or at a bottleneck). The chance a year rises with the realm (4% at Qi Condensation, 8% at Foundation, 20% at Spirit Refinement, more above) and with ambition. It falls to 30% of that while their faction is at war.

**While withdrawn,** heart demons fall by 2 a year (6 at a bottleneck). They sit in no council, fight in no battle, hold no county, do no work and seek no treasure. From Foundation up, the chronicle notes who went in and why. Their household knows; no one else does yet (§4).

`npm run seclusion -- 6 300`, each cultivator counted once a year:

| Realm | Cultivator-years | Withdrawn | To heal | At a bottleneck | To hone an art | For small gains |
|---|---|---|---|---|---|---|
| Qi Condensation | 414,915 | 2% | 0% | 1% | 1% | 0% |
| Foundation | 223,550 | 6% | 0% | 0% | 4% | 2% |
| Spirit Refinement and above | 31,675 | 24% | 1% | 0% | 10% | 13% |

Of the years of those at Spirit Refinement and above: 24% withdrawn, 30% holding a post, 19% waiting for a treasure, 27% free. Against worlds where no one withdraws:

| At year 300, all seeds | As tuned | No one withdraws |
|---|---|---|
| Foundation and above alive | 1,369 | 1,250 |
| Spirit Refinement and above alive | 206 | 200 |
| Average heart demons of cultivators (Qi Condensation up) | 5 | 8 |
| Deaths in breakthroughs | 1,385 | 1,515 |
| Deaths in battle | 3,348 | 3,652 |
| Battles where the defenders had an expert withdrawn | 22 | 0 |
| Seclusions: to heal / at a bottleneck / art / gains | 97 / 2,186 / 7,222 / 7,646 | none |

What it does:
- **Experts are usually occupied** (owner, `05` §6.2): three years in four, withdrawn, holding a post or waiting for a treasure.
- **Calmer hearts, fewer deaths at the wall.** Heart demons had no way down before; now 9% fewer die breaking through.
- **A withdrawn expert leaves their people open.** 22 battles were fought at home while the defenders' expert was away.
- **One-sided caution.** A council whose only expert is withdrawn sees itself outmatched and starts no fight. Its rivals do not know (nothing tells them yet), so they stay deterred too. In one seed, eight powers, each with an expert, kept to themselves for a century (`05` §8). Once a seclusion can be seen or rumoured (§4), it becomes an opening.
- **Bottlenecks at the heights are rare** because from Spirit Refinement up, what stands at the wall is the missing treasure, not the heart.
- **A leader away for years hands over the seat** (owner, §8 Q10 and `99` Q26). In `npm run seclusion` (6 seeds, 300 years), 344 of 23,653 council decisions were made with the leader away for years: 220 with the one who would inherit acting, 124 by the elders alone. Before Q26 only a named heir acted, and most factions name none (`05` §5.5): the same script then gave 53 and 295.

### 3.7 Journeys (built)

The owner: experts travel for their wants, but rarely, and are usually occupied (`05` §6.2). The first reason to travel is a rare treasure (`05` §6.3), because it is the one want that only travel can meet. The other reasons in §3.5 (a master, a visit, flight) come with approaches (§5). Code: `src/sim/journeys.ts`; every number is a placeholder in `data/tuning/sim.json` (`journey.*`).

| Step | What happens | Placeholders |
|---|---|---|
| Setting out | On their own xun, someone who wants a treasure (§3.3) and has heard of one of their element may set out for the nearest. Not while withdrawn or wounded. No one goes after a treasure that someone of their own faction is already on the road for | Chance a year: half of how much they want it (30–55%). While their faction is at war, 30% of that. For a faction's leader, half of it |
| The road | County by county along the shortest road. Each xun they cover some days of road, a little more the higher their realm (owner: faster, "not dramatically"). Short roads can be crossed several in a xun | 10 days of road a xun for a mortal, 10% more for each realm: 14 at Spirit Refinement, 16 at Return to the Void |
| Away | They sit in no council, fight in no battle, are given no county and do no work. They cultivate at half speed, with no vein, and attempt no crossing. A faction's store gives its treasures only to those at hand. A leader away still leads, unless they have been away for years (`05` §5.1) | Half speed; 2 years |
| Seen | Each county they enter is in the chronicle, so those who live there may see them pass (news lane). The map shows a faction its own travellers all the way to where they are going, and strangers only where it watches (`05` §7) | |
| At the place | Each search takes 9 xun and finds the treasure 40% of the time. After 4 searches they give up. If it is gone, they turn back | 9 xun, 40%, 4 searches |
| A rival there | Someone of another faction is already searching for the same treasure. Each weighs the other by what they can see (`impressionOf`, doc 08). Someone facing a rival who seems stronger (a higher realm, or "far beyond me") may let them have it, with a chance equal to their prudence. Otherwise they fight (`05` §6.1). A loser who lives remembers it and goes home | Chance to give way: prudence × 100% |
| Home | Where they set out from, or their faction's seat if that land is no longer theirs | |

`npm run journeys` (6 seeds, 200 years) runs the same worlds as tuned, and with people half as likely and twice as likely to set out:

| | As tuned | Half as likely | Twice as likely |
|---|---|---|---|
| Journeys set out | 155 | 137 | 171 |
| …by a faction's leader | 28% | 33% | 34% |
| Xun on the road, per journey | 23 | 23 | 22 |
| Counties entered, per journey (there and back) | 10.2 | 10.4 | 10.0 |
| Found what they went for | 79% | 80% | 78% |
| Found it gone | 0% | 3% | 1% |
| Gave up the search | 15% | 14% | 7% |
| Fights at the place | 9 | 4 | 21 |
| Gave way to a rival who seemed stronger | 0 | 0 | 0 |
| Died before coming home | 3% | 1% | 8% |
| Expert time spent on the road | 1% | 1% | 1% |
| Expert-years waiting at home for a treasure | 40% | 47% | 37% |
| Treasures used | 122 | 109 | 132 |
| Spirit Refinement alive at the end | 136 | 148 | 131 |
| …their average layer | 1.6 | 1.6 | 1.7 |
| "Passed through" lines, share of the chronicle | 3% | 3% | 3% |
| Seconds per world | 5.1 | 4.9 | 4.9 |

Before the owner's answers (every county a whole xun, whatever the realm; no stand-in for a leader away), a journey took 29 xun and there were 20 fights at the place. Faster roads mean rivals are less often at the same place at the same time.

What it shows:
- **Rare, and the rest of the time occupied.** Experts spend about 1% of their time on the road. A journey takes most of a year (23 xun), through about ten counties there and back.
- **Most find what they went for.** Four in five come home with it. One in seven gives up. One in thirty dies before coming home.
- **Leaders go too.** 28% of journeys are a leader's, even at half the chance: many families and small sects are led by their only expert. A journey is short, so they lead from the road; only an absence of years hands the seat to the heir or the elders (`05` §5.1).
- **No one has given way yet.** Rivals for the same treasure are nearly always of the same realm, so neither can see that the other is stronger. Whether equals should ever give way waits for a fuller mind (§8 Q11).
- **Setting out more often costs lives.** Twice as likely: 21 fights against 9, and 131 experts alive at the end against 136, though a little higher in their layers.
- **Fewer fights than before journeys.** When a treasure was found without travel, there were 102 fights over 2,400 world-years (`npm run treasures`); now 41. Rivals must be at the same place at the same time (`05` §6.3).

**Not built yet:** strangers on the road noticed and feared by those they pass (§3.4, through `impressionOf`) and robbing a traveller who carries a treasure home. Both come with approaches (§5).

## 4. Being seen: the mystery from the inside

A person somewhere is seen by the people who live there. That is how news starts.

| Step | Rule (proposal) |
|---|---|
| Noticed | Each grown cultivator in a county may notice a stranger passing: more likely if the stranger is near their own realm, less if the stranger keeps out of sight |
| What they can tell | The stranger's realm only up to one realm above their own. Beyond that: "far beyond me". The name only if they knew the stranger before, or are told it |
| Reported | They tell their leader as they would tell of a plot (exists: `reports.ts`, `05` §5.6) |
| Rumour | From the leader it spreads to neighbours and allies, losing certainty with each step. Fixed templates sometimes change it: a wrong realm, a wrong county, a wrong name |
| Signs | A breakthrough or a duel at the heights is seen from far away (exists: omens) |

**The roaming expert, step by step:**
1. **The truth.** A Spirit Refinement expert wants a wood treasure for their next layer (§3.3). They set out on a journey (§3.5).
2. **Noticed.** In Willow Ford, a Qi Condensation herb gatherer of a small family notices a stranger "far beyond me" and tells the head.
3. **Heard.** The head's reports now hold: "Someone far beyond us passed through Willow Ford, going east." No name, no realm, no purpose.
4. **The head weighs it.** Keep the young at home? Ask friends who it might be? Send gifts? Invite them for wine? Do nothing? The player is that head, or any NPC head is, under the same rules.
5. **What the head knows decides the risk.** If their people met this expert before, or an ally knows them, the head knows who it is and where they stand with that expert's faction. If not, they are reaching out to a stranger who may be much stronger than anyone they have.
6. **The expert answers as themself** (§5).

## 5. Person to person

An approach is: who comes, to whom, offering what, asking what.

| | Examples |
|---|---|
| Offer | Gifts (stones, treasures, herbs), wine and hospitality, service, news, a marriage |
| Ask | Nothing but goodwill, protection, a favour, a lesson, an answer, to be left in peace |

The one approached answers from:
- **What they think of the one asking:** memories, relations between their factions, renown.
- **What they want** (§3.3). A gift that serves their want weighs far more. One who wants a treasure the asker holds may simply take it.
- **What they fear** (§3.4): who stands behind the asker.
- **Their temperament.** Pride takes offence at a small gift or a lowly envoy. Greed takes gifts. Ruthlessness harms the weak when nothing holds it back. Prudence avoids trouble.

The answers: a welcome and a bond; the gift taken and nothing more; a refusal; offence taken (a grudge); the envoy robbed or killed. **No free lunch:** an unknown expert has no reason to be kind, and an envoy is a person at risk.

The same holds for NPCs. A family under threat sends gifts to an expert nearby. A sect invites a roaming expert to stay as a guest elder.

## 6. The beginning is small

What the player does day to day comes from the same rules as everyone: cultivate, work for stones (exists: `05` §4), go into seclusion, keep the household (mortal kin, marriages), raise the young. The world's great events reach them as reports, rumours and signs, if at all.

## 7. Build order (proposal)

Seclusion came first, because the owner answered it (§3.6). Then temperament moved by life (§3.1), because the owner's answer on traits needs it before wants and fears can read from who someone has become.

1. **Wants and fears**, weighed each year, with no new behaviour yet (built, §3.3–3.4). A script shows what people want and fear by realm, age and temperament. The choices people already make then read from them (next).
2. **Journeys** (built for treasures, §3.7). Experts travel for their wants: rare, and usually occupied (owner, `05` §6.2). Other reasons come with approaches.
3. **Being seen.** Strangers noticed, reports, rumours that spread with doubt.
4. **Approaches.** Gifts, invitations and requests, answered by the one approached.
5. **Marks.** Life moves temperament (built, §3.1); names for what people are (not yet).

Each step gets a test, a script, a section here and a commit.

**Split with the news agent** (owner: another agent helps; `08-news-brief.md`): being seen (step 3) and the names in marks (step 5) are the news agent's, along with impressions of strength and hiding it (§8 Q2). The simulation agent builds wants and fears, journeys and approaches, which read what the news agent offers.

## 8. Decisions and open questions for the owner

| # | Question | My recommendation |
|---|---|---|
| 1 | Traits: rolled at birth (A), or earned and described (B)? (§3.2) | **Decided:** predispositions rolled at birth; experiences do the heavy lifting |
| 2 | Can the strong hide their strength from the weaker? If so, a stranger may be far stronger than they seem, and a mistake is deadly | **Decided:** yes, but one with very strong perception catches glimpses of it. Perception is not in the game yet; §4 will need it |
| 3 | Seclusion: how long do experts withdraw, and how often? The Mirror Legacy research found nothing on this (`90` §6) | **Decided:** it depends on what they are going through: to heal wounds, to improve a particular art, for small gains, for a bottleneck. Placeholders now; the owner tunes them later on the dashboard |
| 4 | What does the player see of their own people's wants and fears? | Only what shows: a want through what someone does, a fear through what they ask for. Those close to them (spouse, the devoted) may tell |
| 5 | Is the player one person, the head, who cultivates and meditates, or the household as a whole? `02` §9.5 has the player "lead" the family | The head: the player's own cultivation is the small daily thing; the household follows the head's orders, and its people have wants of their own |
| 6 | 45% of cultivators die of illness or accident, and 6% of age (§1.1). Is that the world you want? | Keep it for now; it is merciless, and it makes the heights rare |
| 7 | Are these the lessons you want (§3.1)? For example: a humiliation makes the humble careful and the proud hard; grief makes the proud more ambitious; a child makes a parent gentler and more careful | **Decided:** yes |
| 8 | Hard times wear loyalty down over the centuries, and coups double (§3.1). Is that the world you want? | **Decided:** hard times erode loyalty, but slowly; betraying family members and public humiliation should have a more drastic effect. Built: hard times −1 a year, wrongs by close kin −25 on top, humiliation −15 (−20 for the proud) |
| 9 | Do higher realms travel faster? (§3.7) | **Decided:** yes, but not dramatically. Built: 10% more road a xun for each realm. The owner is also bringing every cultivator onto the map, seen when near the player's people (a scout, a stronghold) |
| 10 | Who leads a faction while its leader is away, on a journey or in seclusion? (§3.7) | **Decided:** they lead from afar for a short absence; for an absence of years, the heir acts, or the elders decide alone. Built (`05` §5.1). 16 Dec (`99` Q26): the heir is whoever would inherit, named or by custom |
| 11 | Should equals ever give way to each other at a treasure? Now only someone who sees the rival as stronger may (§3.7) | **Deferred** (owner): it should come from a fuller mind of each cultivator, how they think. Come back to it once that is built |
