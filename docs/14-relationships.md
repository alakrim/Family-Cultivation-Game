# 14. Relationships: what people feel for each other, and what they owe

> **Status:** Design and build, 14 Dec. **B1 built** (§4.1): bonds are kept and read, but no decision reads them yet, so worlds run exactly as before (golden hashes the same). The owner's addition 2: "Replace the single opinion score with multidimensional, directional relationships… friendships, mentorships, rivalries, favours, debts, promises… Characters should develop relationships independently of faction membership. Dialogue must become consequential." The simulation agent builds it; the three fixes go to the other agent (`docs/13-fixes-brief.md`). Build steps are in §4, each with its measurement. Numbers come from `npm run bonds` (to be written with step B1) and the scripts named.

## 1. What there is today

| What | How it works | What is wrong with it |
|---|---|---|
| `opinion(w, a, b)` (`factions.ts`) | One number: kinship (spouse 50, parent 40, sibling 25), same faction 10, likeness of temperament (up to 20), the sum of `a`'s memories of `b`, and, toward a leader, renown, provision, legitimacy and dissent | Trust, liking, fear and grievance are one number. A leader can be loved and distrusted, feared and resented; today that cannot be said |
| Memories (`life.ts` `remember`) | Episodes with a signed weight, fading 2 a year, at most 24 kept | Almost all are grievances (betrayed, humiliated, robbed, turned out, kin killed). Nothing good is remembered except being told of a plot |
| Who reads `opinion` | Elections, the heir, stewards, devotion, plots and whispers, desertion, seat consent, the bond want, the news (witnesses) and the voice | Each of these asks a different question: a steward needs trust, a plot feeds on resentment, an heir is loved, an election is won by respect |
| Friends, masters, debts | None. Two people who lived side by side for eighty years feel what two strangers of like temperament feel | No friendships, no rivalries, no masters and disciples, no favours, no promises |

## 2. The idea

What `a` feels for `b` is **directional** and has **several sides**. It comes from three places:

1. **What happened between them** (episodes: the memories that exist now, and new kinds). Each kind of episode moves certain feelings: a betrayal destroys trust and leaves resentment; a rescue leaves gratitude, trust and warmth.
2. **Living alongside each other** (acquaintance): years in the same house, the same county, the same sect. Warmth grows between those whose temperaments fit and cools between those whose do not; trust grows with time and no betrayal. Apart, it fades.
3. **What `a` sees of `b`** (standing): respect for strength and a rising name, fear of someone stronger and known to be ruthless.

Temperament shapes how each lands: the proud resent a humiliation more, the loyal feel gratitude more, the prudent fear more, the guileful trust less. Nothing is true because of a type.

## 3. The mechanisms

### 3.1 Feelings

| Feeling | Range | Comes from |
|---|---|---|
| Affection | -100..100 | Kinship, marriage, acquaintance (temperaments that fit), rescues and help; dislike when they do not fit; turned out, kin killed |
| Trust | -100..100 | Kinship, time together without betrayal, help kept; betrayal, conspiracy, broken promises |
| Respect | -100..100 | Their strength as `a` knows it, their name (renown), what they did (won against `a`, saved `a`) |
| Fear | 0..100 | Their strength above `a`'s and their known ruthlessness; having been beaten or hurt by them |
| Resentment | 0..100 | Grievances: the memories with negative weight, each kind to its own extent |
| Gratitude | 0..100 | Debts of the heart: saved, helped, taken in |

**Loyalty** is not a stored feeling: it is what a person gives someone they follow, read from the others and their temperament (`loyaltyTo`).

**Storage stays small.** Episodes are the memories already kept (capped at 24, fading). Acquaintance is a short list per person (`p.bonds`, at most a dozen, the weakest dropped). Respect and fear are read when needed from what `a` knows now. A world of 900 living people keeps a few thousand small records.

### 3.2 Ties

| Tie | Stored? | How it forms | What it does |
|---|---|---|---|
| Kin, spouse | Already | Birth, marriage | Warmth and trust from the start |
| Friend | No: read from feelings | Affection and trust both high, both ways | Helps, takes their side, will not plot against them |
| Rival | No: read from feelings | Respect and resentment both high, near in strength | Competes; may fight over a treasure or a seat |
| Enemy | No: read from feelings | Resentment high | Revenge (already a want) |
| Master and disciple | Yes (`p.master`) | An elder of a sect or family takes a young member who is not yet taught by anyone, if they get on | The master's experience passes to the disciple (beliefs, `tools/knowledge.mjs` `absorb`); gratitude and loyalty; to betray one's master is the worst betrayal |
| Sworn kin | Yes (`p.sworn`) | Two who are friends a long time, both loyal by temperament, swear | They count as kin: revenge for each other, aid when called |

### 3.3 What is owed

A **debt** is kept by the one who owes: to whom, why (a life saved, taken in when alone, a favour granted, a promise made), how much, since when. It is paid when the creditor calls it in and the debtor answers, or when the debtor acts for the creditor of their own accord (a vote, aid in a fight). It is **broken** when called and refused, or when the debtor acts against the creditor. A broken debt costs trust with the creditor, and with everyone who hears of it (the news layer spreads it): a name for keeping faith, or for not.

### 3.4 What reads them

| Decision | Today | With feelings |
|---|---|---|
| Choosing stewards | Opinion + realm | Trust + realm |
| Naming an heir | Opinion + realm + youth | Affection + trust + respect + realm + youth |
| Voting in an election | Opinion of the candidate | Respect + affection, less fear |
| Devotion to a leader | Opinion ≥ 100 | Loyalty to them |
| Joining a plot | Opinion of plotter vs leader | Resentment of the leader and affection for the plotter, against loyalty and fear of the leader |
| Telling the leader of a plot | Opinion of leader vs plotter | Trust and loyalty toward the leader vs affection for the plotter |
| Deserting | Opinion of the head + dissent | Loyalty + dissent; ties elsewhere (a friend, a master, a spouse's house) give somewhere to go |
| War on a faction | Kin there | Kin and friends there, and grudges against its people |
| Answering an ally's call (fix 3) | No call at all today | The ally's council, weighed by the leaders' trust and debts (`answersCall`) |

### 3.5 Acts between people

The same acts for anyone, the player included, decided by the simulation, worded by the voice layer: **ask a favour, call in a debt, offer help, ask to be taught, offer to teach, propose sworn kinship, warn, apologise.** Each has a deterministic answer from the target's feelings, temperament and debts, and each leaves a trace: a debt made, a debt paid, trust gained or lost, a memory. This is what makes talking consequential (`docs/09-voice-brief.md` question 4: "yes, later, as general rules in the simulation").

## 4. Build steps, each measured

| Step | What | Measured by |
|---|---|---|
| B1 | Feelings from episodes, kinship and acquaintance; `regard(w, a, b)`; `opinion` becomes a summary of it | `npm run bonds`: how feelings are spread; friends within and across factions; acquaintance over a lifetime |
| B2 | Decisions read the right feeling (§3.4) | `npm run standing`, `npm run succession`, `npm run equilibrium` before and after |
| B3 | Masters and disciples; sworn kin | `npm run bonds`: how many, what a master is worth to a disciple's climb |
| B4 | Debts and promises; calling them in; breaking them; `answersCall` | `npm run bonds`: debts made, paid and broken; allies who come |
| B5 | Acts between people, for the voice layer and the player | Tests: each act's answer follows from feelings and debts |

### 4.1 B1: what was built, and what it shows

- `src/sim/bonds.ts`: `regard(w, a, b)` gives the six feelings; `tie(w, a, b)` reads kin, friend, rival or enemy from both sides; `meet`, and the yearly pass `bondsYear`, split over four xuns (`BOND_XUNS` 4, 13, 22, 31), a quarter of the people on each.
- Each year everyone aged 10 or more who is at hand meets 2 people. 70% of meetings are with someone already known, **sought out by how warmly they are felt**: friends are seen most, the disliked hardly at all. 15% are with anyone in the county, of any house. The rest are with someone of one's own house in the county.
- A meeting adds `bond.fitBase` (6) warmth, less one for every 40 points of unlikeness in temperament (0..800), and 4 trust, less for the guileful. Both are capped at 60.
- An acquaintance not met fades by 4 a year, after the first year apart. It is kept as it was when they last met and faded when read, so nothing is done for it in the years between. At most 12 are kept; when there are more, the dead and the faded go first.
- Episodes: each kind of memory moves feelings by `bond.ep.<kind>.<feeling>` (percent of its weight). For example, a betrayal moves trust by -100%, affection by -60% and resentment by +100%.
- The proud resent more, the loyal are more grateful, the prudent fear more (`50 + trait` percent).

`npm run bonds` (4 seeds, 200 years; people alive at the end, aged 10 or more):

| Measure | Value |
|---|---|
| Acquaintances kept, per person | 3.2 |
| …warm / cold | 89% / 2% |
| …with someone of another house | 33% |
| Friend pairs (not kin), per 100 people | 19.3 |
| …of different houses | 42% |
| People with a friend outside kin | 34% |
| Enemy or rival pairs among acquaintances | none |

| Known for | Share | Mean warmth | Mean trust |
|---|---|---|---|
| under 5 years | 47% | 4.6 | 4.7 |
| 5 to 19 years | 36% | 23.9 | 21.4 |
| 20 years or more | 17% | 37.5 | 37.1 |

What members feel for their own leader (1735 members): affection 25, respect 17, fear 13, resentment 7, trust 2, gratitude 0.3 on average. Affection is the strongest feeling for 61%, respect for 30%, resentment for 7%.

**Cost.** The four ticks that carry it take about 1.9 ms more a year in all, about 10% of a year's work, about 0.5 ms on each (measured tick by tick, meetings on and off, taking turns, 2 seeds × 150 years; `npm run bonds` prints the same comparison). A single pass on one tick cost 3.3 ms there before it was split and made lighter.

What this says:

- **Seeking out those one likes matters most.** Before meetings were weighted by warmth, only 8% had a friend outside kin (3 seeds, 150 years). More meetings, or lower friend thresholds, raised it less than the weighting did. Two meetings a year, each worth half again as much, gave as many friendships as three, for a third less work.
- **Members barely trust their leader.** Few members ever spend time with the leader of a large house. That is honest, so B2 must not read devotion from personal trust alone: loyalty to a leader is given to the seat as well as the person.
- **Gratitude is almost nothing.** Nothing good is remembered yet, as §1 says. B2 adds the good episodes: taken in, guarded at a crossing, fought beside, provided for.
- **No rivals or enemies among acquaintances.** Rivals need resentment both ways between near equals, and grievances rarely fall between acquaintances. B3 brings rivals out of competition for the same seat, treasure or master.

## 5. What this is not

- Not a script for kinds of people ("disciples are loyal"). A disciple is loyal because they were taught, helped and grew fond, or is not.
- Not a hidden truth read by others: what `a` feels for `b` is `a`'s. What others know of it comes from what they saw or heard (the news layer).
- Not a model of every pair: only pairs who met, lived together or have history.

## 6. Where it meets the fixes

The witnesses taken down at the moment (fix 2) say who saw a betrayal or a rescue; their feelings for the doer change too. A secret is a belief few hold (fix 1's store). A gift, a favour and taking a disciple are actions (fix 3). An ally's coming is `answersCall` (fix 3 asks for it). See `docs/13-fixes-brief.md` §5.

## 7. Functions I am changing (files shared with the fixes lane)

| File | Functions |
|---|---|
| `src/sim/factions.ts` | `opinion`, `grudge`, `kinIn`, `elect`, `nameHeir`, `appointStewards`, `devoted`, `plots`, `seenBy`, `tellLeader`, the desertion part of `factionYear` |
| `src/sim/life.ts` | `die` (B1: the dead keep no acquaintances), `remember`, `takenInBy`, the household part of `births` |
| `src/sim/wants.ts` | `wantsOf` (the bond want) |
| `src/sim/types.ts` | `Bond` (B1, new), `Person` (new fields `bonds` (B1), `master`, `sworn`, `debts`), `Memory` (new kinds) |
| `src/sim/step.ts` | `BOND_XUNS` and the call to `bondsYear` in `step` (B1); later the passes for ties |

## 8. Decisions and questions for the owner

| # | Question | My default until you say |
|---|---|---|
| 1 | Should a master be chosen only within one's own sect or family, or may a wandering expert take a disciple from anywhere? | Within the house first; a rogue expert may take a rogue disciple |
| 2 | Sworn kinship: a custom of this world, or too much of a trope? | Built as a general tie (two long friends of loyal temper swear); off with one number if you do not want it |
| 3 | Should a broken promise be known widely (a name for faithlessness), or only to those wronged and their friends? | Spread as news, like any event: by witnesses and talk |
