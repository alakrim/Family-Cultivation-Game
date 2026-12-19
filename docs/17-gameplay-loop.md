# 17. The gameplay loop: the scroll, the head's seat, and moments

> **Status:** Design and build, 18–19 Dec. 19 Dec: the owner chose Kimi K3.1 Pro for the world scroll and the house's story; both are written by the model (§2.2, §2.4). The owner asked for "an engaging gameplay loop": when the world is made and the family chosen, "first, there's one scroll with the story of this world, written like a major fantasy novel, a few mysteries, legendary figures, etc. All from the POV of the family. And then it comes the family story. Aside from that, I need you to fill in the gaps." The owner then answered three questions: the player is **the head** of the house; the scroll is written by **the language model, with the template when there is no key or no connection**; and the world **runs and stops by itself** when something needs the head. All three are built (§2–§4). Later on 19 Dec the owner asked for the house's story to be biased, "through the hands of the previous generation who wrote the ledgers": it is now written in the voice of the house's keeper of records (§2.4). Numbers come from `npm run scroll` and `npm run head` (6 seeds, 30 years). The world runs exactly as before when no order is given: the golden hashes did not change.

## 1. The loop

| Step | What the player sees | What they can do |
|---|---|---|
| 1. A new world | The seed makes a world and runs its first 100 years. The world picks the house | Choose the seed |
| 2. The world scroll | The world as the house knows it: their land, the powers, the great living and the great dead, what they cannot settle | Read on |
| 3. The house's story | How the house came to be where it is (`start.ts`, built before) | Enter as the head |
| 4. The world runs | Years pass at the chosen speed. The map and the chronicle fill | Change the speed; advance until a moment |
| 5. A moment | The clock stops: a death, a battle, the council, a stranger far beyond anyone of theirs | Read it; open the council; go on |
| 6. The council | What the elders lean to, what the council would do, who would resent each course | Leave it to the council, or order a course |
| 7. The standing orders | The heir, mortal kin kept per county, who gets the next treasure (sim only, §5) | Set or clear them at any time the head is at hand |
| 8. The head dies | The moment "The head is dead", then "A new head" | Go on as the new head |
| 9. The house ends | A banner (built before): the house has ended | Follow another house, or begin a new world (§6 Q2) |

The player is not special (`docs/00`). The orders are the head's own: any house's head could give them. The simulation carries them out and makes the house pay for them through the same rules it uses for everyone.

## 2. The world scroll

### 2.1 What it is made of

`scrollFacts(w, house)` (`src/sim/scroll.ts`) reads only what the house knows: its beliefs and the news that reached it (`docs/03` §6). Nothing is told because it is true.

| Part | Where it comes from |
|---|---|
| Home | Their seat, or where their people are: county, circuit, land, relief, river, coast, up to `scroll.landmarks` landmarks |
| Reach | Counties walked or watched (knowledge 2+), and those known only by report (1) |
| Powers | Other houses, strongest first by the house's own belief of their power, then their strongest realm; up to `scroll.powers` |
| Strife | Wars and alliances between others that the house can see |
| The great living | Others believed to be at realm `scroll.figureRealm` or above, and not believed dead; up to `scroll.figures` |
| The great dead | Deaths they heard of, of people they held strong; up to `scroll.fallen` |
| Mysteries | What they cannot settle (below); up to `scroll.mysteries`, at most `scroll.perKind` of a kind, and the summit always last |
| Certainty | Each belief's confidence, said in words: sure at `scroll.sure`+, "by most accounts" at `scroll.doubt`+, "though the word is thin" below |

| Mystery | When it is there |
|---|---|
| contested | Their people disagree on someone's realm |
| farBeyond | Someone seen is far beyond anyone of theirs; how far, no one can say |
| treasure | A rumour of a treasure |
| diedFar | Someone far beyond them died; how strong they were, no one could tell |
| unnamed | A strong one whose name they never learned |
| unread | A strong one whose realm no one read |
| gone | Someone strong who is no longer heard of |
| summit | The highest realm any of them has heard named, and that nothing above it is known |

### 2.2 The template, and the model

The template (`data/content/scroll.json`) writes five paragraphs from the facts. The seed picks among word variants. It needs no key and is always there.

When the player has turned on AI Voice and set a key, the app asks the language model (`src/ai/scroll.ts`) to write the same scroll as a novel's opening. The model gets the facts and nothing else. Its reply is refused if it:

- names anything capitalised that is not in the facts;
- writes a number that is not in the facts (a count of what the facts list is allowed), or spells out a number the facts do not hold;
- is shorter than 3 paragraphs or 150 words, or longer than 10 paragraphs or 1000 words.

A refused reply is asked for once more (`writing.tries`); if that one strays too, the template stays. A title with a word neither the facts nor the text use is dropped for the template's title.

**The model (owner, 19 Dec):** Kimi K3.1 Pro (`moonshotai/kimi-k3.1-pro`) writes both the scroll and the house's story, "the cheapest full provider available". On OpenRouter the call is routed by price among the endpoints that serve the model at its maker's own precision or finer (mxfp4, fp8, bf16, fp16), passing over one that is busy. If OpenRouter fails, NanoGPT is asked for the same model. All of it is in `data/ai.json` under `writing`; dialogue keeps its own model.

The scroll is written once per world and kept in the save (`w.writings.scroll`, outside the state hash). The House tab shows it again. Which writer made it, and why the template was used if it was, is kept with it.

### 2.3 What a starting house knows (`npm run scroll`)

| Seed | House | People | Counties walked | Heard of | Powers | Great living | Great dead | Mysteries | Words (template) |
|---|---|---|---|---|---|---|---|---|---|
| Crimson Winter | Jiang family | 93 | 44 | 20 | 5 | 4 | 2 | 5 | 356 |
| Jade Moon | Murong family | 4 | 15 | 11 | 4 | 4 | 0 | 3 | 274 |
| Ashen Peak | Du family | 18 | 49 | 20 | 5 | 4 | 2 | 5 | 386 |
| Silent Pine | Zhao family | 6 | 24 | 31 | 5 | 4 | 1 | 5 | 350 |
| Gilded Crane | Su family | 10 | 21 | 45 | 5 | 4 | 3 | 5 | 377 |
| Cold Dew Valley | Guan family | 28 | 47 | 26 | 5 | 4 | 2 | 5 | 339 |
| **Mean** | | | 33.3 | 25.5 | 4.8 | 4.0 | 1.7 | 4.7 | 347 |

The great living are almost all Foundation Establishment or Spirit Refinement: at year 100 that is as high as most houses can see. The higher realms appear as mysteries ("far beyond anyone of theirs"), not as names with a realm.

### 2.4 The house's story: the ledgers of one of its own

The world scroll is neutral. The house's story is not: the player reads it through the hands of the generation before, who kept the house's ledgers. The owner asked for this (19 Dec), with a budget of 2–3 US cents for this text.

**The facts** come from the simulation (`ledgerFacts`, `src/sim/ledger.ts`), kept with the story (`HouseStory.ledger`):

| Part | What it holds |
|---|---|
| Heads | In order: how each came (succeeded, named heir, chosen by the elders, regent, married in, seized it, won a challenge…) and how each left (died, and of what; gave up the seat; overthrown; beaten in a challenge). Their realm, sex and marks. |
| Wars | By foe: declarations, battles won and lost, the house's dead, counties taken and given. |
| Marriages | The houses its people married into, and how often. |
| The rest | How it began, splits, allies, wars and feuds now, its strongest, a few great moments. |

**The writer** is a living member of the house, never its head:

| Who | When |
|---|---|
| The last keeper of the records (the archivist, `knowledge.ts`) | Usually |
| The head before the present one | If no keeper lives |
| The eldest grown member | If neither does |

The writer comes with their age, the house they were born into, their marriage, the year they began the record, whether they are of the blood, and their marks. What they feel slants the telling, and that comes from the simulation too:

- **Admired:** heads and strong members for whom their affection and respect add up to `ledger.admireAbove` or more (`regard`, `bonds.ts`).
- **Resented:** people and houses their resentment, contempt or memories of harm reach `ledger.resentAbove` (`data/tuning/sim.json`).

**The telling.** With AI Voice on and a key set, the model (`src/ai/story.ts`) writes it in the first person as the writer, for the present head. The writer is partial in judgement, tone and emphasis, never in the facts. The guard is the scroll's: any name, place or number the ledger does not hold sends it back once, then the record's own sentences stay. These numbers are allowed though not written in the ledger: how long a head held the seat, how long the house has stood, how long the writer has kept the record, and how many heads, wars or marriages it lists. The app shows "From the ledgers of …" above it.

A story with no ledger (a save from before this) is told as before: a chapter in the third person.

Both texts are written side by side while the player waits ("A scribe sets down the world and your family…"), once per world, and kept in the save (`w.writings.scroll`, `w.writings.story`). The House tab shows them again under "How It Began" and "The World Scroll".

### 2.5 Measured (`npm run writing`, 19 Dec)

This tool calls the model and costs money. Six worlds, thinking off:

| Seed | Seconds (both) | Scroll | Words | Story | Words | US cents (both) |
|---|---|---|---|---|---|---|
| Crimson Winter | 16.1 | model | 443 | model | 283 | 0.92 |
| Jade Moon | 13.0 | model | 463 | model | 266 | 1.27 |
| Ashen Peak | 13.9 | model | 495 | model | 266 | 1.16 |
| Silent Pine | 10.8 | model | 652 | model | 298 | 1.18 |
| Gilded Crane | 19.4 | model | 632 | model | 307 | 1.14 |
| Cold Dew Valley | 5.4 | template (reply of the wrong shape) | 334 | model | 284 | 1.32 |

11 of 12 kept before the second try was added; with it, 4 of 4 in the run after. About **1.2 US cents a world** and 5–20 seconds.

| Setting tried | Cents a world | Kept |
|---|---|---|
| Thinking minimal | 3.3 | 11 of 12 |
| Thinking off (chosen) | 1.2 | 11 of 12 |
| NanoGPT only (thinking low: it will not take it off) | 1.6 | 4 of 4 |

OpenRouter holds back the most a call could cost while it runs. With 24 calls at once, the key's spending limit ran out and some calls were refused (402); the app makes two at a time, and `writing.maxTokens` is kept at 4,000.

**The ledger voice** (`npm run writing -- 1 --story --from=N`, 19 Dec). The story has its own settings (`writing.story` in `data/ai.json`): thinking low, up to 6,000 tokens, temperature 0.85.

| Seed | Writer | What slants it | Words | Seconds | US cents |
|---|---|---|---|---|---|
| Silent Pine | Gu Jiejie, keeper of the records | admires the head; not of the blood; cautious | 674 | 15 | 1.33 |
| Gilded Crane | Han Yuan, keeper of the records | resents the founder, who still leads | 644 | 12 | 1.90 |
| Moon Crane | Wei Xiao, keeper of the records, 163 years old | resents Sun Hall and Hou Zhu; vengeful, reclusive | 656 | 31 | 3.69 |
| Silent Pine, final prompt | Gu Jiejie, now known as the head's wife | "I will not pretend to be impartial about my husband" | 767 | 20 | 2.50 |

4 of 4 kept at the first ask. About **2.4 US cents** for the story; the price depends on which provider OpenRouter picks. Each read as a different person: dry and exact, cold toward the founder, unforgiving toward a house that took in a deserter. In the first try the model talked about its own rules ("I will not supply either from guesswork") and guessed sexes; the prompt now forbids the first, and the ledger gives each person's sex.

## 3. The head's seat

### 3.1 What the head can order

| Order | Where | How long it holds | When it is refused |
|---|---|---|---|
| The course of the next council | `orderCourse` | One council | The head is away (journey, seclusion) or it is not a course the council can take now |
| The heir | `orderHeir` | Until changed | The house's custom is not 'heir'; the one named is not a grown cultivator of the house |
| Mortal kin kept per county | `orderMortals` (families) | Until changed | Above twice `family.mortalsPerCountyMax` |
| Who gets the next treasure | `orderTreasure` | One treasure | The one named is not of the house |

An order is the head's own. If the head is away, or someone stands in for them (`actingHead`), the order is not carried: the stand-in and the elders decide as before. The orders are kept on the house, not on the person: if the head dies before the council meets, the next head (the player) carries the order unless they clear it.

### 3.2 What the head sees before the council

`councilView(w, house)` (`src/sim/head.ts`) runs the same deliberation the council will run, without changing the world: the courses open, each elder's first choice, the course the council would take, and how many elders would resent each course. It is pure: a test runs a world 72 steps with and without reading it, and they come out the same.

### 3.3 The price of an order

The council weighs the head's vote at `council.leaderWeight.<kind>` (family 3, sect 2, mercenary 4) and each elder's at 1. An order sets the course outright. The rest is the same rule as for every council: each elder whose own choice was at least `dissent.minGap` better than the course taken gains dissent. Dissent feeds plots, whispers, desertion and schism as before. An order that overrules the council is counted in `decision.overruled`.

### 3.4 Measured (`npm run head`)

The same six starting houses, 30 years from the start, played four ways. Per house:

| Way | Orders | Overruled the council | Mean dissent | Plots | Coups | Changes of head | Wars declared | Members ± | Counties ± | Houses ended (of 6) |
|---|---|---|---|---|---|---|---|---|---|---|
| The council decides | 0 | 0 | 2.0 | 0 | 0 | 0.3 | 0 | +3.7 | −0.3 | 2 |
| The head orders what the elders like least | 23.3 | 22.2 | 33.8 | 0.7 | 0 | 1.5 | 0 | −21.0 | −1.3 | 2 |
| The head orders war when it can | 14.8 | 13.8 | 0.2 | 0 | 0 | 1.0 | 2.0 | −15.7 | −0.3 | 4 |
| The head orders the house to keep to itself | 25.5 | 12.2 | 1.8 | 0.2 | 0 | 0 | 0 | +2.5 | −0.5 | 2 |

What this says:

- **Orders matter.** The same houses end up with 21 fewer people, or 4 of 6 destroyed instead of 2, depending only on the head's orders.
- **Overruling is paid for mostly through the course itself.** The course the elders dislike most is usually an attack on a stronger house. Its dead (dozens in Crimson Winter) cost far more than the elders' anger.
- **The elders' anger is real but slow.** Overruling 22 times raises mean dissent from 2 to 34, and brings plots to light, but no coup came in 30 years. See §6 Q3.
- **Changes of head** come from heads dying in the wars they ordered, and from the in-law and regent rules (`docs/05` §5.4), not from coups.

## 4. Moments

### 4.1 What stops the clock

`momentsSince(w, house, mark)` (`src/sim/moments.ts`) reads the chronicle and the house's news since the last look. `councilMoment` fires on the xun the house's council meets. The kinds, their weight (1 a note, 2 worth stopping, 3 grave) and whether they stop by default are in `data/content/moments.json`.

| Moment | From | Stops by default |
|---|---|---|
| council | The house's council meets this xun | Yes |
| death / death.head | One of theirs with roots dies / the head dies | Yes |
| death.mortal | A mortal of theirs dies | No |
| succession | A new head (succession, coup, regent, in-law) | Yes |
| birth | A child with roots | Yes |
| breakthrough / breakthrough.great | One of theirs breaks through / a notable breakthrough | No / Yes |
| war, battle, land | War declared on or by them; a battle or raid; a county taken, lost, revolted, gained | Yes |
| plot, schism | A plot or failed coup; a schism | Yes |
| house | The house ends (the app shows its own banner) | No |
| peace / refused | Peace made / refused | Yes / No |
| bond | An alliance or marriage | No |
| expert | News of someone far beyond them, or stronger than their best, in a county they know, seen for the first time at that strength | Yes |

### 4.2 How the app uses them

- The world runs at the chosen speed. After each step the session reads the moments; one that stops pauses the clock and opens it.
- Before the council's xun the clock stops and offers the council. Going on without ordering leaves it to the council.
- "Advance until something needs the head" runs to the next stopping moment.
- Settings has "Stop at Moments" (on by default). Off, the world runs on and the moments are still listed under "Lately in the House".

### 4.3 How often (`npm run head`, the council deciding)

About **1.9 stops a year**, one every 19 xuns. Per house over 30 years:

| Moment | Stops |
|---|---|
| council | 24.8 |
| battle | 12.7 |
| expert | 10.3 |
| death | 3.5 |
| land | 2.2 |
| peace | 1.0 |
| succession | 0.8 |
| war | 0.8 |
| birth | 0.5 |
| death.head | 0.3 |
| schism | 0.2 |

Councils are fewer than 30 because two houses ended early. Battles come in bursts during wars.

## 5. Gaps still open

The loop is playable as it stands. These are the next pieces, in the order I suggest:

| Gap | What it needs | Where |
|---|---|---|
| Treasure order on screen | The simulation takes it (`orderTreasure`); the House tab does not show it yet. It matters only when the house holds a treasure in store | Screens |
| Choosing stops kind by kind | A setting per moment kind; today one switch for all | Screens, `moments.json` |
| Speaking to others | The head asks, offers, threatens, through the voice layer: promises and debts (B4) and acts (B5) in `docs/14` §4. The owner's answer (the player is the head) unblocks it | Simulation, then voice |
| Gifts and favours | The head gives from the store to a member or another house; it moves feelings (`docs/14` §3) | Simulation, then screens |
| Appointments | Steward, archivist, envoy chosen by the head, where today the head's judgement picks | Simulation |
| A worse fate for a hated head | Coups did not come in 30 years of constant overruling (§3.4) | Simulation, tuning (§6 Q3) |
| The house ends | What the player does next (§6 Q2) | Owner, then screens |

## 6. Decisions and questions for the owner

### Decided

| Question | Answer |
|---|---|
| Who is the player? | The head of the house. When the head dies, the player goes on as the next head |
| Who writes the scroll? | The language model from the house's facts only, with the template when there is no key or connection. Written once and kept |
| How does time flow? | The world runs at the chosen speed and stops by itself at moments; "advance until" skips to the next |
| How is each text told? | The world scroll: neutral. The house's story: biased, in the voice of the one who kept the house's ledgers, for 2–3 US cents (owner, 19 Dec; §2.4) |

### Questions

| # | Question | My suggestion |
|---|---|---|
| Q1 | **Small starting houses.** `start.minMembers` is 4. Under the council, 2 of 6 starting houses ended within 30 years: the Murong family (4 people) was destroyed in year 117, the Su family (10 people) split and died out in year 111. Merciless, but the player had little to decide. Raise the minimum? | Raise it to 15, so the player starts with room to choose. Ending stays possible |
| Q2 | **When the house ends,** the app offers to follow the first surviving house, which is arbitrary. What should happen? | Show the house's last chapter, then offer: follow the house a survivor of ours joined, or begin a new world |
| Q3 | **A hated head.** Overruling the elders 22 times in 30 years raised their dissent from 2 to 34 but brought no coup. Should the elders strike sooner? | Look at it with the minds work (`docs/15`); for now, a lower coup threshold for dissent is a tuning change you can try in the dashboard |
| Q4 | **Battles stop the clock often in a war** (12.7 per 30 years on average, in bursts). Keep them all, or stop only for battles that take a county or kill one of ours with roots? | Stop only for those |
| Q5 | **A scroll written by the template** (no key at the start): should the model rewrite it once, later, when a key is set? | Yes, once, from the facts kept with it, on the player's request |
| Q6 | **The keeper's voice when the model is not asked.** With no key, the house's story is the plain record, not the keeper's. Write a template in the keeper's voice too (shorter, with the admired and resented named)? | Yes, a short one: the first thing a player reads should have a voice even offline |
