# 01: The Cultivation System

> **Status:** Draft 1 for owner review. Names marked † are placeholders I'd like your call on (see §15).
> **Setting working title:** *The Vacant Court*†
> **Tone:** grim, told with restraint. Sacrifice, purges and executions are real mechanics with real consequences. The chronicle reports them; the screen does not linger on them.
> **Inspirations:** *The Mirror Legacy* gives the realm ladder, the finite seats at the top, families as pieces on someone else's board, and ancients who scheme for centuries. *Lord of the Mysteries* gives acting the role to digest power, the conservation of power after death, madness from contact with the higher, and names that should not be spoken. Every term and rule below is original to this game.

---

## 0. Design pillars

1. **Power is office, not muscle.** A cultivator does not simply grow strong. They claim a post in a celestial bureaucracy whose rulers vanished long ago. Strength is *jurisdiction*.
2. **Every realm crossing is an examination.** The examiner is a dead machine, or, at the top, a living monster.
3. **Posts are finite.** Above Foundation, someone else's existence is your obstacle, and yours is theirs.
4. **You become what you practise.** Personality and deeds are inputs to cultivation, so the social simulation and the cultivation system are one system.
5. **Nothing is wasted.** The dead leave their power behind, and that power remembers who held it.
6. **The mighty do not walk; they lean.** Ancients rarely act in person. They act through their office and through pawns, and the player's family may already be one.

---

## 1. Cosmology: the Vacant Court

Above the world sits the **Court**: a heavenly bureaucracy of Ministries, Offices, registers, quotas and seals. It was never a metaphor. It was the machinery that kept the world in order: rain fell because the Office of Dykes said so, the dead stayed buried because the Office of Funerals saw to it.

In the **Unrecorded Year** (nobody can say how long ago, and the records of that year are *missing* rather than lost) the Lord of the Court disappeared. The throne has been empty ever since. The machinery did not stop. Registers are still kept. Petitions are still read. Quotas are still enforced, and impostors are still struck down. **Raw qi** leaks from the Court into the world like rain through a broken roof.

**What a cultivator actually is:** a self-appointed official. By petitioning the Court a mortal can have their name entered into its Register and receive a post in one of its Offices. The Court does not care whether you are good. It cares whether your petition is in order, whether you behave like the office you claim, and whether the post is free.

**Structure of the Court:**

| Level | Count | Who holds it |
|---|---|---|
| The Vacant Throne | 1 | Nobody, as far as anyone knows. |
| Ministries | 6 (+1 struck from the record) | — |
| Offices | 3 per Ministry = 18 | — |
| Principal Seat of an Office | 1 per Office = 18 | The **Sovereigns**: ancient, half-dissolved into their function. Some seats are empty. |
| Assistant Seats | 3 per Office = 54 | The **Heavenly Officials**. |
| Master Daoist posts | 3 per Office per **Circuit**† (a region of ~25 counties) | Regional powers, sect founders, terrors. |
| Daoists, Ordained, Qi Condensers | Unlimited, but crowding hurts | Everyone else who matters. |

An Office whose Principal Seat is empty runs itself mindlessly and impartially. An Office with a Sovereign bends to that Sovereign's will.

---

## 2. Energy: qi, mandate, precincts, remnants

| Term | What it is | Where it comes from | Why it matters in play |
|---|---|---|---|
| **Raw qi** | Untitled spiritual energy | Leys: mountain spines, river confluences, old meteor craters. Each county has a regional **qi density** that is finite, drained by every cultivator drawing on it and refilled seasonally. | Qi Condensation speed. Too many cultivators in one valley slows everyone, so families fight over leys. |
| **Mandate** | Qi that has been *titled* by an Office | (1) Practising your Office's **Method** inside one of its **Precincts**; (2) **Conduct**, meaning deeds proper to your Office; (3) consuming **Remnants**. | Fuel for every examination from Foundation up. |
| **Precinct** | A place where an Office is "in session" | Execution grounds (Executions), great granaries (Granaries), old battlefields (Banners), ancestral tombs (Funerals), dams (Dykes), exam halls (Examinations)… | Map features worth owning. Holding a Precinct gives +2 to examinations taken there, and a rival Office's Precinct gives −4. |
| **Jurisdiction** | The territory an Office-holder has made theirs through Conduct | Performing your Office in a county over time (judging there, burying its dead, feeding it in famine…). | From Foundation up, powers and **Decrees** are stronger inside your jurisdiction. Territory on the map *is* cultivation, which is why a Crusader Kings-style map fits this setting. |
| **Remnant** | The mandate a dead Ordained-or-higher cultivator leaves behind, condensed into an object: a bead, a scrap of register, a bone tablet | Every death of an Ordained-or-higher cultivator. Mandate is **conserved**: it never vanishes, it changes hands. | The central grim resource (§7). Remnants of the same Office **converge**: they drift toward each other and toward that Office's cultivators, pulling fates together. |
| **Tallies** | Split jade or bamboo tallies storing a measure of raw qi | Refined by cultivators; minted by sects. | The currency of the cultivating world. Mortals use silver. |

**The calendar of the Court.** Each Ministry is "in session" for two months of the twelve, so its Offices gain +1 timing in those months and +2 on the rare **Session Days**. Every twelve years, at the return of the Year Star, comes the **Grand Audit**: the Court recounts its quotas, unclaimed posts of the dead are formally vacated, and Remnants left unclaimed too long are erased. Everyone at Foundation Peak who has waited for a vacancy petitions in the same season. Audit years bring mass ascensions, mass deaths and opportunistic wars, because half the region's elders are in seclusion at once.

---

## 3. The cultivator sheet

Everything here is a deterministic number the simulation tracks and the AI layer can read.

| Stat | Range | Meaning |
|---|---|---|
| **Lamp** (talent) | Unlit · Ember · Candle · Lantern · Beacon · Star-lamp | Fixed at the **Kindling** at age six (§11). Capacity and clarity of the spirit. Unlit people cannot cultivate. |
| **Lamp traits** | optional, rare | *Twin Flame* (can hold two Registers), *Cold Flame* (Dissonance gains halved), *Borrowed Flame* (someone else lit it, which is a hidden link to an ancient), *Black Wick* (can take the struck Seventh Ministry). |
| **Qi** | per layer | Progress through Qi Condensation. |
| **Mandate** | % of next examination's requirement | 100% is the minimum to petition. Overshoot helps a little (+1 per 4%, max +5). |
| **Conduct** | 0–100 | How completely you *are* your Office. It sets digestion speed (mandate gain × (0.5 + Conduct/100)) and is evidence at every examination. |
| **Dissonance** | 0–100 | Friction between the self and the Office. Rises with broken taboos, consumed Remnants, grief, humiliation and whispers from above. It is what kills people quietly. |
| **Demerits** | count | Permanent marks from passing badly. Each is −5 at every future examination; three bar you from any seat. |
| **Grade** | Plain · Superior | Set by Exemplary passes. Superior Foundations are required to sit the Investiture examination without a sponsor. |
| **Lifespan / Fading** | years | In the last tenth of a lifespan a cultivator **fades**: Dissonance rises yearly and desperation drives behaviour (§6.6). |
| **Personality** | shared with the social sim | See `02-simulation-architecture.md` §6. It decides which Offices suit someone and how they petition. |

---

## 4. The realms

| # | Realm | Stages | Title | Lifespan | What it is |
|---|---|---|---|---|---|
| 0 | **Mortal** | — | — | ~60 | Ninety-nine in a hundred people. Taxes, harvests, armies, and the pool every family draws its children from. |
| 1 | **Qi Condensation** (凝气) | Layers 1–9 | *Qi Practitioner* | ~100 | Gathering raw qi into the Lamp. **Pathless**: the practitioner has no Office yet and can still choose any. Moving between layers is slow but never lethal. The ninth layer is a wall. |
| 2 | **Ordination**† (受箓) | Lower, Middle, Upper Register | *Registered* (箓生) | ~150 | Your name enters the Court's Register and you receive the **Register** (箓) of one Office. From here raw qi is turned into mandate and Conduct begins to count. **Choosing an Office is the first great divergence**, and you can only choose from the Registers your faction owns or can steal. |
| 3 | **Foundation Establishment** (筑基) | Initial, Middle, Final, Peak | **Daoist** (道人) | ~250 | You build one of your Office's **Foundation Forms** (§5.2): a permanent body of authority. Jurisdiction begins. Most family patriarchs and sect elders live and die here. |
| 4 | **Refinement** (炼印) | First, Second, Third Smelting; Quenched | **Master Daoist** (真人) | ~500 | You smelt your Foundation into a **Seal** and can issue **Decrees** inside your jurisdiction, such as a season without rain, a county where no-one dies for a night, or a pass that will not open. **Quotas begin**: only three Master Daoists per Office per Circuit. **Your name is read aloud in the Court** when you petition, so the Sovereign of your Office, if there is one, now knows you exist. The *Murmur* of the Court starts to reach you (Dissonance). |
| 5 | **Investiture**† (受封) | Seat-bound | **Heavenly Official**† | ~3,000, then *Sinking* | You take one of an Office's three Assistant Seats. You are now part of the machinery. You can act across whole regions, but every act outside your Office's function risks **Impeachment** (§10). Personhood begins to erode. |
| 6 | **Sovereignty**† (正位) | Seat-bound | **Sovereign**† | Unbounded, Sinking | The single Principal Seat of an Office. Sovereigns are half-person, half-principle. They are the ancient, brilliant and manipulative monsters of this world, and they almost never act in person. |
| 7 | **The Vacant Throne**† (虚位) | — | — | — | The throne of the Court. To sit it, one would have to hold, or command, every Ministry. Every Sovereign's longest design bends toward it, or toward stopping someone else from reaching it. |

**Scale of a Circuit** (~25 counties, ~2 million mortals): about 1 child in 200 kindles a Lamp, or 1 in 6–12 among children of two lit parents. That gives roughly 10,000 Qi Condensers, 1,500 Ordained, 150 Daoists, 15–25 Master Daoists, and perhaps one Heavenly Official whom no-one has seen in a century. Power gaps are steep: a Daoist can scatter a hundred Qi Practitioners, and a Master Daoist can end a mid-sized family in an afternoon. That is why Master Daoists are bargained with, never fought.

---

## 5. The Six Ministries and Eighteen Offices

Each Office has a **principle**, a **Conduct** (precepts you must keep and a taboo you must not break), **Precincts**, and a family of powers. Conduct is how *Lord of the Mysteries*' "acting" becomes a simulation rule: deeds are tagged in the event log and move the Conduct score automatically.

### 5.1 The Offices

| Ministry | Office | Principle | Conduct: must… / must never… | Typical Precincts | Who wants it |
|---|---|---|---|---|---|
| **Personnel** (吏部) | **Appointments** (铨) | Who is placed where; succession; fate's assignments | …let others act when someone *can be appointed* to act / …do your own dirty work | Ancestral halls during succession, sect throne rooms | Ancients, schemers, sect masters |
| | **Oaths** (盟) | Covenants, alliances, marriages, binding words | …keep every oath; witness others' / …break a vow | Altars of covenant, marriage halls | Diplomats, matchmakers, alliance leaders |
| | **Examinations** (考) | Testing, measuring, judging worth | …test honestly and publish results / …falsify a judgement | Exam halls, tournament grounds | Tournament hosts, talent scouts. Can read Lamps exactly. |
| **Revenue** (户部) | **Granaries** (仓) | Storage, plenty, famine | …store against bad years and release in famine / …let your jurisdiction starve while you hold grain | Great granaries, terraced valleys | Rulers of farmland, ancients who starve enemies |
| | **Households** (籍) | Census, bloodlines, births, names | …know every name in your jurisdiction; protect a line from ending / …erase a household | Registry offices, birthing shrines | **Families**: bloodline sight, Lamp odds |
| | **Tithes** (赋) | Debts, shares, exchange | …collect every debt; never give without return / …forgive a debt | Markets, toll bridges, counting houses | Merchants, **mercenary** paymasters |
| **Rites** (礼部) | **Funerals** (丧) | Death, burial, passage | …bury the dead and mourn them / …leave a corpse unburied in your jurisdiction | Graveyards, ferry crossings, battlefields after battle | Families, necromantic sects |
| | **Ancestral Temples** (庙) | Ancestors, inheritance, heirlooms | …keep the rites on schedule; honour every tablet / …let a lineage's rites lapse | Ancestral halls, old tombs | **Families**: power scales with the depth of recorded ancestry |
| | **Protocol** (仪) | Precedence, ceremony, Face, envoys | …honour rank and hospitality / …harm a guest or an envoy | Courts, reception halls | Diplomats, great families. Can make others *lose Face* mystically. |
| **War** (兵部) | **Banners** (旗) | Command, morale, formations | …lead from the front; feed your soldiers first / …abandon your troops | Battlefields, drill grounds | Warlords, sect enforcers |
| | **Passes** (关) | Borders, gates, walls, travel | …hold the line; decide who passes / …abandon a post | Mountain passes, city gates | Border families; can close roads on the map |
| | **Hire** (募) | Contracts of the blade | …finish every paid contract / …fight unpaid, or turn on a current employer | Mercenary halls, recruitment fairs | **Mercenaries** |
| **Justice** (刑部) | **Executions** (斩) | Verdict and ending | …pronounce sentence before you strike / …kill without a stated verdict | Execution grounds | Enforcers, orthodox sects |
| | **Prisons** (狱) | Confinement, sealing, punishment | …keep what is imprisoned / …release the unpardoned | Prisons, sealed caves | Sects that cage rivals and seal cultivation |
| | **Investigations** (察) | Uncovering, interrogation, truth | …pursue a found trail; record what you learn / …bury a truth you found | Courts of inquiry, scenes of crimes | Seers, spymasters. The player's best tool against mysteries. |
| **Works** (工部) | **Dykes** (堤) | Water, floods, barriers | …maintain the waterways / …let a dyke in your jurisdiction break | Dams, river mouths | Lowland rulers, formation masters |
| | **Forges** (冶) | Making, smelting, artifacts | …make; repair what is broken / …destroy a well-made thing | Kilns, mines, foundries | Artificers. Can smelt Remnants into treasures. |
| | **Post Roads** (驿) | Messages, couriers, speed | …deliver what is entrusted / …open or withhold a sealed message | Relay stations, crossroads | Spymasters. **Controls the speed of rumours.** |
| **The Seventh** (struck) | *Erasures?* *Masks?* *(a third no-one can recall)* | Unknown | Unknown | Unknown | Heretics. Requires a *Black Wick*. See §5.4. |

Personality matters: a cruel, impatient person in **Protocol** or a merciful one in **Executions** accumulates Dissonance just by living. NPCs gravitate to Offices that fit them. The player's children often get whatever Register the family library holds, and that mismatch is a quiet, generational source of tragedy.

Enemies can read your Office, so they know your taboo. Luring a Protocol Daoist into harming a guest, or trapping an Oaths cultivator between two incompatible vows, are legitimate schemes in this world.

### 5.2 Foundation Forms (the paths diverge)

Each Office offers 3–4 Foundation Forms. Draft 1 details the three Offices closest to each starting faction; the others follow the same template once you approve the direction.

**Funerals** (often taken by families)
- **Ferryman's Lantern**: senses every death in its jurisdiction and guides the dead. *Seal at Refinement:* **The Last Crossing**, a Decree under which, for one night, nobody in the jurisdiction can die (or everybody may).
- **Unbroken Mourning**: draws power from the grief around it and is strongest at funerals. Its Dissonance rises in years when no-one in the jurisdiction mourns.
- **Ash and Urn**: preserves and commands bones. The most stable Form, but people fear its holders, a permanent Face penalty with mortals.

**Executions** (orthodox sects)
- **Verdict Before Blade**: once a sentence is pronounced, the strike that follows is nearly certain against an equal realm. Breaking the precept collapses it.
- **Headsman's Patience**: power accumulates while a pronounced sentence is left pending, so sentences become curses that ripen over years. Long feuds suit it.
- **Pardon's Edge**: the rare Form that draws power from *sparing* the condemned. Each pardon creates a life-debt (`02` §7).

**Hire** (mercenaries)
- **Paid in Full**: strength scales with the contract's price; a broken contract shatters the Form.
- **Nameless Blade**: the holder forgets their own name while under contract. Rumours slide off them and Face does not stick, but loyalty bonds cannot form either.
- **Banner for Rent**: lends mandate to the employer's soldiers. A force multiplier, and the reason warlords hire mercenaries at all.

### 5.3 Other divergences

- **Lateral transfer.** At Refinement (Quenched), a special petition can move you to an *adjacent* Office in the same Ministry. Dissonance is heavy and success is not guaranteed.
- **Twin Registers.** A Twin Flame lamp can be Ordained into two Offices. You gain two kinds of powers and two Conducts, and when their precepts conflict, Dissonance follows.
- **Resignation.** A cultivator may formally surrender their post. They drop a realm and lose most of their remaining lifespan, but they leave the Register: no Sovereign reads their name, no quota counts them, and their mandate condenses into a Remnant *while they still live*. It is a way to hide from an ancient, or to hand an heir a priceless Remnant.

### 5.4 The Seventh Ministry

The Court's own records show six Ministries, but the gaps in the Register show seven. The **Seventh** was struck out in or around the Unrecorded Year.

- Its cultivators are **never examined**: there is no quota, no reading of names, and less risk of dying at a breakthrough.
- But they are **unregistered**. They leave no Remnant at death (they simply stop), the people around them slowly forget them, and every Office treats them as fugitives.
- Every orthodox sect hunts them. Its Principal Seats are *not* all empty, which should be impossible, and that is one of the world's central mysteries.

---

## 6. Why breakthroughs kill: the Heavenly Examination

Advancing *within* a realm (layers, Registers, stages, Smeltings) takes time and resources but is never lethal. **Crossing into a new realm** means burning a **Petition** and sitting the Court's examination. The examination kills for seven reasons, and each is a lever the simulation pulls:

1. **The Court strikes impostors.** A claim that falls short is not refused; the claimant is *struck from the Register*. The body becomes ash and ink, and a Remnant is left behind.
2. **Posts are finite.** From Refinement up, petitioning for a post that does not exist is a false claim, and the penalty is death. Some Master Daoists are hermits nobody knows about, so a Circuit that looks vacant may not be.
3. **You must be the Office.** Conduct is evidence. A Daoist of Executions who killed without verdicts will be examined on that.
4. **The paperwork must be right.** The Petition text, the offerings, the place and the day all count. A **forged Petition** (§7) can carry an error that only shows when it kills you.
5. **The dead ride along.** Consumed Remnants raise Dissonance, and a petition at high Dissonance can be accepted while the person is not. That is **Unmooring**.
6. **The Sovereign reads your name.** From Refinement up, the occupant of your Office's Principal Seat perceives every candidate and may favour, sabotage, mark, or claim them as a Vessel.
7. **The Proclamation.** A burning petition raises a visible column over the surrounding counties. Everyone nearby knows someone is in seclusion and vulnerable, and enemies do strike.

### 6.1 Inputs

Every number below is a tunable value in `data/tuning/examination.json`, each with a label, an allowed range and a *placeholder*/*calibrated* status, ready for the balance dashboard (`02` §12).

| Input | Effect on the margin |
|---|---|
| Lamp | Ember −3 · Candle 0 · Lantern +2 · Beacon +4 · Star-lamp +6 |
| Mandate overshoot | +1 per 4% above 100%, max +5 |
| Conduct | +1 per 5 points above 60 (and −1 per 5 below) |
| Dissonance | −1 per 4 points above 10 |
| Offerings | none −15 · lesser −6 · proper 0 · superior +4 · **living** +7 (§7) |
| Timing | ±2 per step (Ministry session months, Session Days, the Grand Audit) |
| Place | own Precinct +2 · neutral 0 · a rival Office's Precinct −4 |
| Petition completeness | −1 per 5% missing |
| Demerits | −5 each |
| Crowding (Foundation) | −3 per same-Office Daoist in your jurisdiction beyond two |
| Sovereign's disposition (Refinement+) | favour +6 · indifferent 0 · hostile −10 · *Vessel*: passes, with a hidden flag |
| **Warden** | A higher-realm protector watching the seclusion pushes the death line from −12 down to −16. |
| **Intent** | *Cautious* (petition for a plain grade): difficulty −5, no Exemplary. *Reaching* (petition for a superior grade): difficulty +6, Exemplary from margin 6. |

**Resolution:** margin = modifiers + 3d20 − difficulty (Ordination 18 · Foundation 33 · Refinement 38 · Investiture 54). It uses integer math only. The dice come from the seeded counter-based RNG (`02` §5), so the same world, the same candidate and the same day always give the same result.

### 6.2 Outcomes

| Margin | Outcome | Consequence |
|---|---|---|
| ≥ 14 (≥ 6 if Reaching) | **Exemplary** | Advance with a **Superior** grade: +4 at later examinations, and Investiture can be attempted without a sponsor. |
| 0 to 13 | **Passed** | Advance. |
| −4 to −1 | **Passed with Demerit** | Advance with a permanent Demerit. |
| −8 to −5 | **Rejected** | Stay. Lose 30–50% mandate, months of injury, +10 Dissonance. |
| −12 to −9 (to −16 with a Warden) | **Censured** | Fall back a stage, crippled for years, offerings lost, and Face lost if the attempt was public. |
| below that | **Struck from the Register** | Death. A Remnant forms, to be claimed by kin, by a killer, or by the Sovereign of the Office. |
| *separate d20* | **Unmoored** | Possible with any non-fatal outcome when Dissonance is above 30, the offering was a living one, or a Remnant was used. The person begins to hollow out (§9). |

### 6.3 Calibration

The table is computed exactly over every possible roll by `tools/examination.mjs`; run `npm run calibrate` for all three intents. These are the *Standard* intent numbers:

| Examination | Candidate | Mods | Passed (incl. Exemplary) | Demerit | **Death** |
|---|---|---:|---:|---:|---:|
| Qi Condensation 9 → Ordination | Typical, properly prepared | 0 | 92% | 5% | **<1%** |
| | Small-family hopeful | −6 | 78% | 10% | **2%** |
| | Desperate elder | −16 | 43% | 15% | **17%** |
| Ordination → **Foundation** | Typical, properly prepared | 0 | 46% | 15% | **14%** |
| | Small-family hopeful | −6 | 26% | 14% | **32%** |
| | Ruthless climber (living offering) | +2 | 54% | 15% | **10%**, and 13% Unmoored |
| | Desperate elder | −16 | 5% | 6% | **68%** |
| | Great-sect prodigy | +18 | 95% | 3% | **0%** |
| Foundation → **Refinement** | Typical, properly prepared | 0 | 28% | 14% | **28%** |
| | Small-family hopeful | −6 | 12% | 10% | **50%** |
| | Great-sect prodigy | +18 | 88% | 6% | **0%** |
| Refinement → **Investiture** (vacant seat) | Typical, properly prepared | 0 | 1% | 3% | **83%** |
| | Great-sect prodigy | +18 | 36% | 15% | **12%** |

This table is the design statement. **Resources decide who lives.** A great sect's prodigy, with superior offerings, its own Precinct, a Warden and a complete Petition, establishes Foundation safely. A small family's best child, with lesser offerings and an 85% Petition, has a one-in-three chance of dying on the same day. Everything the player does with marriages, feuds, raids, tournaments and stolen Petitions is, underneath, an attempt to move a loved one from the second row to the first.

`tests/examination.test.mjs` pins these properties so that later tuning cannot quietly change the game's character.

### 6.4 Quotas and seats

- **Foundation:** no hard quota. Crowding gives −3 per same-Office Daoist in your jurisdiction beyond two.
- **Refinement:** three posts per Office per Circuit. If all are held, petitioning is fatal. You must wait for a death, cause one, persuade someone to Resign, or move to another Circuit, which means leaving your jurisdiction behind.
- **Investiture:** three Assistant Seats per Office in the world. Without a vacancy, the only route is a seat-holder's sponsorship, which is almost always a leash.
- **Sovereignty:** one seat. It can be taken only from a dead, Impeached or Sunk Sovereign.

This is the engine of emergent conflict at the top. **Two Daoists of the same Office in the same Circuit are natural enemies**, whatever their families think of each other.

### 6.5 The Proclamation and the seclusion window

Seclusion lasts from 1 xun (ten days) for Ordination to a full season for Investiture. The petition's column is visible over a radius that grows with the realm. Anyone hostile and opportunistic within range may move. A disrupted examination resolves at once with margin −10 (Censured) at best. Wards, hidden sites and Lost Yamens (§12) reduce visibility. Families schedule examinations around feuds, and rivals schedule raids around examinations.

### 6.6 Desperation

The simulation decides deterministically whether a cultivator petitions, by comparing the expected value of petitioning with the expected value of waiting. Waiting is worth less as remaining lifespan shrinks. **A fading elder with nothing to lose will petition at terrible odds** (the "desperate elder" row). This is the canonical cascade: an elder dies at his examination, his sect's balance breaks, there is a succession crisis, and the neighbours notice.

---

## 7. Petitions, offerings and Remnants: the grim economy

**Petitions** are the recipes of this world: a ritual text, a list of offerings, a place and a day. Each is specific to an Office *and* a Foundation Form or Seal. Petitions are owned knowledge, and owning them is the whole reason sects exist and families have libraries.
- **Completeness** (0–100%) is visible to anyone who knows that Office's Petitions well. Fragments are traded, stolen and pieced together.
- **Forged Petitions** carry a hidden flaw, a hidden −8 that is not shown, or a hidden Unmooring rider. Rivals plant them, and ancients gift them. One that has spread through a family library will thin that family's Daoists over three generations before anyone understands why.

**Offerings** follow each Petition's list. Example (Funerals → Foundation, *Ferryman's Lantern*): a lantern that has burned at a hundred wakes; river water from a crossing where someone drowned; a Funerals Remnant of Ordination grade or higher. Substitutes count as *lesser*.

**Remnants** are what make the dead a resource:
- **Families** keep their ancestors' Remnants in the ancestral hall. Kin can draw on them with half the Dissonance, and Ancestral Temples cultivators with none. A family with deep, well-kept ancestry is quietly strong.
- **Sects** take a disciple's Remnant on death; it is written into the vows. Sect libraries are partly ossuaries.
- **Mercenaries** loot them. A battlefield of cultivators is a harvest.
- **Convergence** pulls Remnants of an Office together. The simulation turns this into encounters, thefts and "chance" meetings. Carrying three Executions Remnants draws Executions cultivators to you.

**Living offerings.** Some Petitions accept a living person with a lit Lamp of the same Office in place of a Remnant. It is +7 to the examination and the best grade available, but it carries Unmooring risk, a catastrophic loss of Face if discovered, and permanent hostility from every Oaths, Protocol and Households cultivator who learns of it. The chronicle records it with restraint: *"The third son of the Wen household was not seen after the spring. That summer the patriarch emerged from seclusion a Daoist."*

---

## 8. Conduct: becoming the Office

- Every Office has 2–3 precepts and one taboo (§5.1). Events in the simulation carry deed tags such as `pronounced_sentence`, `buried_dead`, `broke_contract` or `fed_famine`, and these move Conduct automatically. No subjective scoring is involved.
- Conduct drives digestion: mandate gain × (0.5 + Conduct/100). A model Daoist of Granaries who fed three counties through a famine cultivates twice as fast as one who hoarded.
- **Breaking the taboo** costs −25 Conduct and +20 Dissonance, and at Foundation and above the Form itself may crack.
- Personality fit sets a background Dissonance trickle. People cultivate best when the Office matches who they are, which gives NPCs real reasons to choose and envy.

---

## 9. Dissonance, Unmooring and Hollow Officials

| Dissonance | Effect |
|---|---|
| 0–29 | Normal. |
| 30–59 | Unmooring risk at examinations; personality drifts toward the Office's archetype. |
| 60–89 | **The Murmur**: whispers from the Court. Deterministic trait changes; sleepless, erratic decisions. |
| 90+ | Spontaneous Unmooring. |

**Sinks:** rest in an own-Office Precinct, kin nearby (families heal), confession rites (Investigations), long seclusion in a Lost Yamen, and certain treasures.

**Unmooring** is not immediate death. It starts an **incubation** of one to three years with visible signs, such as a Funerals elder who sets a place at dinner for the dead. Then the person becomes a **Hollow Official**: a thing that performs its Office with nobody inside. A Hollow Executioner pronounces sentence on travellers for crimes no-one remembers. A Hollow Granary-keeper seals a valley's harvest away and the valley starves. A Hollow Matchmaker of Oaths binds strangers together.

Hollow Officials are this world's monsters, and *the world makes them itself*. Destroying one yields a Remnant heavy with Dissonance. Families face the restrained horror of deciding what to do with a grandfather in incubation.

---

## 10. The mighty do not walk: how ancients act

**The Law of Jurisdiction.** A seat-holder is supreme *within their Office's function*. Acting outside it is **Overstepping**, and Overstepping lets the Court's machinery hand any other seat-holder the right of **Impeachment**: a strike that cannot be refused. So the Sovereign of Granaries does not murder a rival sect. They let three harvests fail across its territory, and the sect murders itself. The Sovereign of Funerals sends a family's ancestors into their descendants' dreams. The Sovereign of Appointments arranges who succeeds whom. The Sovereign of Oaths writes a marriage.

**Sinking.** Seat-holders slowly become their Office. To keep a self they need **Proxies**, meaning Master Daoists who act for them and are rewarded with sponsorship, and **Vessels**, meaning chosen candidates passed at the examination for a purpose the candidate does not know. Whether a Vessel is an heir or a future body is deliberately ambiguous, and it is seeded per ancient (§15).

**Long Designs.** Every seat-holder has one to three secret goals that run for centuries, and each is a deterministic scheme with hidden progress. Examples: *keep the Granaries Principal Seat vacant by ensuring no Granaries Master Daoist survives Investiture*; *recover the Register pages of the Unrecorded Year*; *breed a Star-lamp in a Households bloodline*; *provoke the two great sects of the Circuit into exhausting each other before the next Grand Audit*.

**Their instruments:** forged Petitions, gifted heirlooms that converge to them, sponsored tournaments, arranged marriages, famines, floods, dreams, debts, and families raised on rich Precincts the way a farmer raises a crop, to be harvested for their Remnants when the time comes.

**Honorifics.** Every seat-holder has a three-part honorific. Speaking it in full is a petition addressed to *them*, and they may answer. Knowing a full honorific is dangerous knowledge, and cults form around it. The player may one day be desperate enough to pray.

---

## 11. Talent, bloodlines and geniuses

- **The Kindling** happens at age six. A child holds a cold bronze lamp at the ancestral altar, and if the lamp catches, their life changes. The flame's height and colour give the grade: Ember, Candle, Lantern, Beacon, Star-lamp.
- **Inheritance:** each person carries two *wicks* from their parents, and a child's Lamp is drawn from them with a seeded mutation chance. Marriage therefore really is bloodline strategy, and a family's Lamp history is public knowledge that suitors weigh.
- **Perception:** outsiders *estimate* a person's Lamp from their progress. Examinations cultivators read it exactly. Families hide their geniuses or flaunt them, and both choices have consequences.
- **Rare traits:** *Twin Flame*, *Cold Flame*, *Black Wick*, and *Borrowed Flame*. The last means a child whose Lamp was lit by someone else; it is a genius with a string attached, and one of the seeded mysteries.

---

## 12. Lost Yamens (pocket realms)

**Yamens** were the Court's own office compounds. Some fell into the world in the Unrecorded Year, and each still belongs to an Office. They open on deterministic schedules and hold archives (Petitions), vaults of Remnants, Hollow clerks still filing paperwork for a court that no longer exists, and seclusion cells where the Proclamation cannot be seen. Entry requires a **Writ of Summons**. Writs are prizes at tournaments run by the Office of Examinations, and ancients sometimes sponsor those tournaments to choose who goes in.

---

## 13. Seeded mysteries

Each world seed decides:
- which Principal and Assistant Seats are occupied, by whom, and their Long Designs;
- which Circuits hide hermit Master Daoists who fill quotas unseen;
- which families carry forged Petitions, and who forged them;
- which children are Borrowed Flames, and whose;
- which Seventh-Ministry seats are occupied;
- fragments of the Unrecorded Year scattered through Lost Yamens;
- whether anyone has started climbing toward the Vacant Throne.

Clues are deterministic facts gated behind investigation (Investigations Office, spies, Yamen archives, and interrogation of captured Proxies). The AI layer can *describe* a clue but can never invent one (`02` §9).

---

## 14. Hooks into the simulation

| Concept | Deterministic variables | Consumed by |
|---|---|---|
| Lamp & wicks | grade, traits, wick pair | births, marriage valuation, Kindling events |
| Mandate & Conduct | per-cultivator integers; deed tags on events | cultivation tick, examination resolver |
| Dissonance | integer and decay | examination, personality drift, Hollow spawning |
| Precincts, leys, jurisdiction | per-county ownership and density | map, economy, examinations, war goals |
| Quotas & seats | per Office per Circuit tables | examination gate, assassination and succession schemes |
| Remnants | items with Office, grade, origin, convergence | economy, theft, inheritance, encounters |
| Petitions | knowledge items: Office, Form, completeness, hidden flaw | libraries, espionage, gifts, examinations |
| Proclamations | event with radius and duration | AI opportunism, raids |
| Grand Audit & sessions | calendar | scheduling, war timing |
| Sovereign dispositions & Long Designs | hidden agent state | examination modifiers, world events, clues |

---

## 15. Questions for you

1. **Realm names.** My proposals, with alternatives:
   - Realm 2: **Ordination** (受箓), or *Registration*, or *Enrolment*.
   - Realm 5: **Investiture** (受封), or *Appointment*, or *Enfeoffment*.
   - Realm 6: **Sovereignty** (正位), or *the Principal Seat*, or *Enthronement*.
   - Realm 7: **The Vacant Throne** (虚位), or *the Court's Audience*, or *Heaven's Gate*.
2. **Titles.** You specified Daoist (Foundation) and Master Daoist (Refinement). For the rest I propose *Qi Practitioner*, *Registered*, *Heavenly Official* and *Sovereign*. Do those work for you?
3. **Eighteen Offices** is a lot of content. Should v1 ship three Ministries fully playable (nine Offices) with the rest NPC-only at first?
4. **Vessels:** should it always be ambiguous whether a Vessel is an heir or a host body, or should each ancient's intent be seeded and discoverable?
5. **Should the player ever reach Investiture?** I lean toward "possible but generational": a dynasty that survives two or three centuries might seat one member, and doing so makes them a pawn-holder in turn.
6. **The Seventh Ministry:** playable for the player's family, or NPC-only?
7. **Quota death rule:** I made petitioning without a vacancy *certain* death. It is brutal and generates great conflict, but invisible hermits can kill a beloved elder with no warning. Keep it, or soften it to a very large penalty?

---

## Glossary

**Circuit**: a region of ~25 counties; the unit of Master Daoist quotas. · **Conduct**: how fully a cultivator embodies their Office. · **Decree**: a Master Daoist's jurisdiction-wide power. · **Dissonance**: friction between self and Office. · **Grand Audit**: the twelve-yearly recount of the Court. · **Hollow Official**: an Unmoored cultivator. · **Impeachment**: the Court's sanction for Overstepping. · **Kindling**: the Lamp test at age six. · **Lamp**: talent. · **Lost Yamen**: a pocket realm. · **Mandate**: titled qi. · **Petition**: a breakthrough recipe. · **Precinct**: a place where an Office is in session. · **Proclamation**: the visible sign of an examination. · **Remnant**: the conserved mandate of the dead. · **Register**: the document of an Office received at Ordination. · **Seat**: Assistant or Principal post of an Office. · **Tally**: cultivator currency. · **Xun**: ten days, the simulation's tick.
