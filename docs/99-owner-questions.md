# 99. Questions waiting for the owner

> **Status:** A list kept by the simulation agent. The owner asked (14 Dec) to save these and answer them later. None blocks the work in hand. Each says where it comes from; the answer goes back into that doc. New questions are added at the end of their group.

## Institutions and the economy

| # | Question | From | My suggestion |
|---|---|---|---|
| 1 | Should one **contract** mechanism (who asks, who does, for what pay, by when, what happens if it fails) underlie escorts, assassins, information houses and crafts' alliances? Or should each institution be built on its own? | `91` §5 | One mechanism. Addition 3 in the owner's list of 14 Dec asks for the same |
| 2 | Which institution comes first, after merchants? | `91` §5 | Escort contracts, then information for pay, then killing for pay |
| 3 | Is killing for pay hidden and shameful (a discovered assassins' house is hunted by all), or tolerated? It is about the world's customs | `91` §5 | Yours to decide |
| 4 | Shall I write the brief for the other agent to draft the **catalogue** of items and manuals (where each comes from, what it does), on the three conditions in `12` §8? | `12` §8 | Yes, when the fixes now with the other agent are done |

## Players and the AI voice

| # | Question | From | My suggestion |
|---|---|---|---|
| 5 | A spending cap for the language model: lines per play session, or money a month? | `10` §8 | A cap on lines per session in `data/tuning/voice.json` |
| 6 | Which are the "few cases to be decided" for the AI besides dialogue? | `10` §8 | Wait until the voice layer is in play |
| 7 | What tone for voiced lines: plain modern English, or a period flavour? | `09` §7 | Plain, short, in character, unless you give sample lines |
| 8 | Should dialogue be on by default (it needs a key and a connection), or off with templated lines until the player turns it on? | `02` §15 | Off until turned on |

## Saves

| # | Question | From | My suggestion |
|---|---|---|---|
| 9 | Clear dead people's unused fields (beliefs, wants, fears) to halve the raw save? Gzip already brings year 300 to about 1 MB | `engine-notes` R7 | Not yet: check first who reads the dead (voice, marks, family trees) |

## The world (early drafts; some may be settled by now)

| # | Question | From |
|---|---|---|
| 10 | Can the rootless train Body Constitution (to layer 5) and serve as guards and soldiers? | `01` §12 |
| 11 | Void leads to Spatial and Soul Arts; Light to Exorcism, which can sometimes cure qi deviation. Does that fit? | `01` §12 |
| 12 | Mixed roots: more options but more clashes at a crossing; "one deep root beats many shallow ones". Is that the trade-off? | `01` §12 |
| 13 | Spirit stones as the currency: keep them? | `01` §12 |
| 14 | The questions on world laws | `03` §15 |
| 15 | Sea travel in the first worlds, or one landmass? | `04` §8 |
| 16 | Place names: placeholder syllables, or will you give name lists? | `04` §8 |
| 17 | Which Android phone to test the map's speed on? | `02` §15 |

## Deferred by the owner

| # | Question | From |
|---|---|---|
| 18 | Should equals ever give way to each other at a treasure? The owner: it should come from a fuller mind of each cultivator. Addition 1 (minds, `docs/15-minds.md`, proposed 19 Dec) is where it will be answered | `06` §8 Q11 |

## Relationships (addition 2)

| # | Question | From | My suggestion |
|---|---|---|---|
| 19 | Should a master be chosen only within one's own sect or family, or may a wandering expert take a disciple from anywhere? | `14` §8 Q1 | Within the house; one with no house takes one with no house (built so) |
| 20 | Sworn kinship: a custom of this world, or too much of a trope? It is rare: 2% of people | `14` §8 Q2 | Keep it; `sworn.max` 0 turns it off |
| 21 | Should a broken promise be known widely, or only to those wronged and their friends? | `14` §8 Q3 | Spread as news, by witnesses and talk |
| 22 | When elders elect a leader, should strength count most, or whom they like and trust? Today liking wins: 90% of council leaders are not the strongest elector | `14` §8 Q4 | As it is |
| 23 | Should a master matter more to a disciple's climb? Today they add little over a life; the tie matters mostly through feeling | `14` §8 Q5 | As it is |

## Screens and the app

| # | Question | From | My suggestion |
|---|---|---|---|
| 24 | ~~Which house does the player start as in the first build, and is it chosen on a screen or by the seed?~~ **Answered (15 Dec):** a random seed; the world decides the family and tells its story | `16` §6 Q1 | Built (`src/sim/start.ts`) |
| 25 | ~~Should the first build on a phone be "watch the world" before player acts exist?~~ **Answered (15 Dec):** yes, the first APK | `16` §6 Q2 | Built |

## From the independent review (16 Dec)

Two points the review called bugs are choices for you, not bugs.

| # | Question | From | My suggestion |
|---|---|---|---|
| 26 | ~~A head away for years: today only a *named* heir acts for them (your answer to `06` §8 Q10); with none, the elders decide alone. Families pass the seat to the eldest child, but never name an heir, so an absent family head is never stood in for. Should the one who would inherit act instead?~~ **Answered (16 Dec):** yes | Review; `05` §5.1 | Built (`actingHead`, `05` §5.1) |
| 27 | ~~Two limits at the heights: seats per element (one main, two lesser, `05` §6.3) and the circuit's capacity law (a crossing with no room left kills, `03`). They do not know of each other. Should they be one rule?~~ **Answered (16 Dec):** they stay as they are | Review; `03`, `05` §6.3 | Both stay |

## Saves (16 Dec)

| # | Question | From | My suggestion |
|---|---|---|---|
| 28 | Saves are now compressed: about 0.5 million characters at year 100, 1.4 million at year 300. The app keeps them in the browser's storage, which holds about 5 million per site: about ten saves early, three late. Move saves to IndexedDB (no new dependency, far more room) or to the phone's files (a Capacitor plugin, a new dependency)? | `ui-notes`, `engine-notes` R8 | IndexedDB, when the screens worker next touches saves |

## The gameplay loop (18 Dec)

Answered on 18 Dec: the player is the head; the scroll is written by the language model with the template as fallback; the world runs and stops at moments (`17` §6).

| # | Question | From | My suggestion |
|---|---|---|---|
| 29 | Small starting houses: `start.minMembers` is 4, and 2 of 6 starting houses ended within 30 years when the council decided. Raise the minimum? | `17` §6 Q1 | 15 |
| 30 | When the player's house ends, what next? Today the app follows the first surviving house | `17` §6 Q2 | The house's last chapter, then follow the house a survivor joined, or a new world |
| 31 | A hated head: 22 overrulings in 30 years raised dissent from 2 to 34 but brought no coup. Should elders strike sooner? | `17` §6 Q3 | Look at it with the minds work; try a lower coup threshold in the dashboard |
| 32 | Battles stop the clock 12.7 times per 30 years, in bursts during wars. Stop only for battles that take a county or kill one of ours with roots? | `17` §6 Q4 | Yes |
| 33 | A scroll written by the template because there was no key: should the model rewrite it once, later, on the player's request? | `17` §6 Q5 | Yes |
| 40 | The house's story in the keeper's voice needs the model. With no key it is the plain record. Write a short template in the keeper's voice too? | `17` §6 Q6 | Yes |

## Minds (19 Dec)

The owner asked for deeper people and legendary minds: manipulative, long-term thinkers, "true old monsters", horrifying even without a deep cultivation base. The proposal is `15-minds.md`.

| # | Question | From | My suggestion |
|---|---|---|---|
| 34 | How rare should the heights of wit be? | `15` §8 Q1 | 1 in 50 sharp, 1 in 1,000 brilliant |
| 35 | Is wit only inborn, or does it grow with life? | `15` §8 Q2 | Both, slowing in old age |
| 36 | May a schemer plant false evidence (forged rumours, a framed rival)? | `15` §8 Q3 | Yes |
| 37 | Should the player be able to see, from evidence alone, that a scheme was behind events? | `15` §8 Q4 | Yes, never with certainty |
| 38 | Build the acts that move people first (the player needs them too), then wit and schemes on top? | `15` §8 Q5 | Yes |

## The app (19 Dec)

| # | Question | From | My suggestion |
|---|---|---|---|
| 39 | The API key is kept in memory only, so it is entered again at every launch. Remember it on the device? It would sit in the app's storage on that phone | `ui-notes` | Yes, with a "Forget key" button |

## Acts between people (19 Dec)

| # | Question | Where | My default |
|---|---|---|---|
| 41 | The player's head acts of their own accord like any head with no orders: gifts to houses in hard times, calling in debts, making amends. Gifts cost stones. Should the player's head wait for the player's word? | `14` §8 Q6 | Ask with a moment: the clock stops, allow or not |
| 42 | Before acting, the player sees what is owed both ways, not how the other feels toward our head. Show a hint ("warm", "cold")? | `14` §8 Q7 | No: the answer tells |

## Minds that plan with a model (19 Dec)

| # | Question | Where | My default |
|---|---|---|---|
| 43 | May a model choose moves for a few minds, from the moves the simulation allows? It changes the rule "the simulation decides; the AI only voices" | `15` §8 Q6 | Yes: it chooses among allowed moves, as a player does; the simulation decides every outcome |
| 44 | With a key, the same seed no longer gives the same world. A save still replays exactly. Accept? | `15` §8 Q7 | Yes, with a setting to turn the model's planning off |
| 45 | What is "Jev 1.16"? Neither OpenRouter nor NanoGPT offers it | `15` §8 Q8 | Middling minds stay on the systems |
| 46 | Does "under 50 cents for 300 years" include the scroll, the story and speech? | `15` §8 Q9 | Yes: planning capped at about 5 requests a year (about 32 cents) |
| 47 | Tiers chosen anew each year by wit and stake, with caps per world, rather than fixed at birth? | `15` §8 Q10 | Yes |
