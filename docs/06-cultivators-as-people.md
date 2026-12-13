# 06: Cultivators as People

> **Status:** Draft 2. Draft 1 was a proposal; the owner answered questions 1–5 (§8). Seclusion is built (§3.6, `npm run seclusion`); the rest of §3–§6 is not yet. §1 describes and measures what exists. The numbers come from `npm run lives` (6 seeds, 300 years). Read `00-north-star.md` first, especially §2: the world is a mystery to the player.
> **Code that exists:** `src/sim/people.ts` (temperament), `src/sim/life.ts` (memories), `src/sim/knowledge.ts` (beliefs), `src/sim/reports.ts` (what a leader has been told), `src/sim/seclusion.ts`, `tools/lives.ts`, `tools/seclusion.ts`.

The owner: "I think we should start focusing on the cultivators, personalities, goals, plans, traits, fears, etc." And: the player hears a rumour of a Spirit Refinement expert roaming two counties away. If they know who it is and are on very good terms with that expert's faction, gifts or an invitation to wine are an opportunity. If the expert is unknown, reaching out is more likely to end in death.

---

## 1. What a cultivator is today

| Part | What it is |
|---|---|
| Temperament | Eight traits from 0 to 100: ambition, pride, prudence, ruthlessness, loyalty, greed, guile, zeal. A child's lean toward the parents' |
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

`npm run lives -- 6 300` follows 7,442 cultivators born in the world who reached Qi Condensation and died before year 300:

| Of them | |
|---|---|
| Died of age | 4% |
| Died by violence (battle, duel, coup, execution) | 39% |
| Died in a breakthrough | 15% |
| Died of illness or accident | 42% |
| Led a faction at some time | 2% |
| Died in another faction than the one they grew up in | 20% |
| Named in the chronicle beyond birth, marriage and death | 56% |
| Average realm at death (2 = Qi Condensation) | 2.2 |

The quarter highest in each trait against the quarter lowest:

| Trait | Realm at death | Led a faction (%) | Moved faction (%) | Died by violence (%) | Died in a breakthrough (%) | Named in events (%) |
|---|---|---|---|---|---|---|
| Ambition | 2.2 / 2.2 | 5 / 1 | 20 / 18 | 41 / 38 | 17 / 14 | 59 / 55 |
| Pride | 2.2 / 2.2 | 2 / 3 | 18 / 19 | 39 / 39 | 17 / 15 | 58 / 58 |
| Prudence | 2.2 / 2.2 | 2 / 2 | 17 / 18 | 40 / 40 | 13 / 18 | 59 / 58 |
| Ruthlessness | 2.2 / 2.2 | 2 / 2 | 15 / 18 | 38 / 39 | 17 / 15 | 57 / 60 |
| Loyalty | 2.2 / 2.2 | 2 / 3 | 18 / 19 | 40 / 39 | 15 / 16 | 55 / 60 |
| Greed | 2.2 / 2.2 | 2 / 2 | 18 / 20 | 38 / 41 | 16 / 15 | 59 / 56 |
| Guile | 2.2 / 2.2 | 2 / 2 | 16 / 18 | 40 / 39 | 17 / 15 | 57 / 58 |
| Zeal | 2.2 / 2.2 | 2 / 2 | 17 / 18 | 38 / 41 | 16 / 15 | 60 / 58 |

**What this says:**
- **Temperament decides what factions do, not what becomes of a person.** Ambitious people lead five times as often (5% against 1%). Prudent people die less in breakthroughs (13% against 18%). Everything else differs by a few points at most.
- **A life is mostly what happens to you.** Two in five die in battle or by the sword, two in five of illness or accident. One in twenty-five lives out their years.
- **No one wants anything of their own** beyond the next realm, and no one has a plan that spans years, except plotters.

## 2. What is missing

| Missing | Today |
|---|---|
| **Wants of their own** | No one wants a spouse, a master, revenge, a safer home, or a treasure for a child |
| **Plans** | Nothing spans years except plots |
| **Fears** | No one is afraid of anyone. Peril exists only in council votes |
| **Marks of a life** | Temperament changes only after a qi deviation. A betrayal, a near death or a great victory leaves a memory, but does not change who someone is |
| **Going places** | People stay where they live unless their faction sends them. No one roams |
| **Meeting people** | People deal with others only through factions: marriages, wars, councils. No one visits, gives a gift, asks a favour or gives offence |
| **Being seen** | What a person does is in the chronicle, which is the truth. No one in particular sees it, except plots (`05` §5.6) and battles |

## 3. Proposal: a mind of their own

Four parts. Each is a general rule over who someone is, what they believe and where they stand. None names a kind of person.

### 3.1 Temperament (exists)

The eight traits stay. **Proposal:** life moves them a little, by rules, with the amounts in tuning and a cap per year.

| What happened to them | It moves |
|---|---|
| Betrayed by someone they trusted | Loyalty down, guile up |
| Nearly killed | Prudence up; if proud, ruthlessness up instead |
| A victory against the odds | Pride and ambition up |
| Kin killed | Ruthlessness up |
| Years of peace and plenty | Prudence and loyalty drift toward the middle |

### 3.2 Marks (traits)

Two ways to do traits:

| | A: rolled at birth | B: earned and described |
|---|---|---|
| What | Crusader Kings style: Brave, Craven, Generous… given at birth, each with fixed effects | A trait is a name for what someone already is: their temperament, memories and history. "Vengeful" is a grudge of −60 or worse and ruthlessness of 60 or more. A few marks come from events and change rules: scarred (wounded at the heights), broken foundation (crippled), oath-bound |
| Who sees it | Everyone who looks | Only those who know the person well enough: their household, those who have dealt with them |
| Risk | Something true because a label says so (`00` §4, item 1) | Fewer surprises at birth |

**Owner's answer:** "Maybe predispositions rolled at birth, but individual experiences will do the heavy lifting." So: the eight traits drawn at birth are the predispositions; what happens to someone moves them far more over a life than the draw does (§3.1), and the names in B describe what they have become.

### 3.3 Wants

Each year a grown person weighs a short list of wants and holds the top three. A want is a goal and, often, a target. Its weight is how much it matters to them (temperament), times how far they are from it (situation), times whether they believe it can be had.

| Want | Grows with | Can lead to |
|---|---|---|
| The next realm | Ambition, years left, progress near full | Cultivating harder, seeking an elixir or a treasure, seclusion, a master |
| A treasure or a seat (experts) | Their need at this layer | A journey, a contest (exists: `05` §6.3) |
| Safety | Fear (§3.4), prudence | Moving the household, seeking protection, gifts to the stronger, flight |
| Standing: to lead, to be heard | Ambition, pride, dissent | A challenge or a plot (exist), seeking victories |
| Revenge on someone | Grudge × ruthlessness, pride | Waiting until stronger, a plot, a duel, hiring others |
| Heirs with roots | Age, zeal for the blood | Seeking a match |
| Stones and comfort | Greed, hard times | Work and leaving (exist), raids |
| A bond with someone | Loyalty, opinion of them | Gifts, visits, help |

The choices people already make (attempting a breakthrough, leaving, plotting, seeking a treasure) become plans that serve a want, under the same rules as now.

### 3.4 Fears

A fear is a want turned around: a belief that something will take what they hold. Fears come from beliefs, so a false rumour frightens as much as a true one.

| Fear | Comes from | What it does |
|---|---|---|
| Death before their time | Years left, against the years they think the next realm needs | Attempts at worse odds (exists), seeking elixirs |
| A stronger enemy | Someone with a grudge against them, whom they believe stronger, and near | Staying hidden, flight, seeking protection, gifts to appease |
| A stranger of unknown strength | A report of an expert nearby (§4). The less they know, the more they fear | Keeping their people home, closing the gates, or reaching out if bold |
| Losing a seat or a treasure | Someone of the same element rising | Guarding it, striking first |
| Heart demons | Heart demons running high | Putting off breakthroughs, seclusion |

### 3.5 Plans

Plans are steps over years, as `02` §6.4 promised. The first ones, all general:

| Plan | Steps | Who sees it |
|---|---|---|
| Seclusion (built, §3.6) | Withdraw for some years, for a reason. They miss councils and duties | Their household knows. A breakthrough omen tells everyone nearby (exists: omens) |
| Journey | Travel to a county for a reason: a treasure, a master, a visit, flight. Come back, or not | Those who live where they pass (§4) |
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

Seclusion came first, because the owner answered it (§3.6).

1. **Wants and fears**, weighed each year, with no new behaviour yet. A script shows what people want and fear by realm, age and temperament. The choices people already make then read from them.
2. **Journeys.** Experts travel for their wants: rare, and usually occupied (owner, `05` §6.2).
3. **Being seen.** Strangers noticed, reports, rumours that spread with doubt.
4. **Approaches.** Gifts, invitations and requests, answered by the one approached.
5. **Marks.** Life moves temperament; names for what people are.

Each step gets a test, a script, a section here and a commit.

## 8. Decisions and open questions for the owner

| # | Question | My recommendation |
|---|---|---|
| 1 | Traits: rolled at birth (A), or earned and described (B)? (§3.2) | **Decided:** predispositions rolled at birth; experiences do the heavy lifting |
| 2 | Can the strong hide their strength from the weaker? If so, a stranger may be far stronger than they seem, and a mistake is deadly | **Decided:** yes, but one with very strong perception catches glimpses of it. Perception is not in the game yet; §4 will need it |
| 3 | Seclusion: how long do experts withdraw, and how often? The Mirror Legacy research found nothing on this (`90` §6) | **Decided:** it depends on what they are going through: to heal wounds, to improve a particular art, for small gains, for a bottleneck. Placeholders now; the owner tunes them later on the dashboard |
| 4 | What does the player see of their own people's wants and fears? | Only what shows: a want through what someone does, a fear through what they ask for. Those close to them (spouse, the devoted) may tell |
| 5 | Is the player one person, the head, who cultivates and meditates, or the household as a whole? `02` §9.5 has the player "lead" the family | The head: the player's own cultivation is the small daily thing; the household follows the head's orders, and its people have wants of their own |
| 6 | 42% of cultivators die of illness or accident, and 4% of age (§1.1). Is that the world you want? | Keep it for now; it is merciless, and it makes the heights rare |
