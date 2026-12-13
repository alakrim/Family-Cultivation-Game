# 01: The Cultivation System

> **Status:** Draft 3 for owner review. Realms as set by the owner; Void and Light replace Yin and Yang. (Draft 1, the "Vacant Court" cosmology, was rejected.)
> **Tone:** grim, told with restraint. Sacrifice, purges and executions are real mechanics with real consequences. The chronicle reports them; the screen does not linger on them.
> **Inspirations:** *The Mirror Legacy* gives realms that feel ancient, families as pieces on someone else's board, and old monsters who scheme for centuries. *Lord of the Mysteries* gives the sense that the true rules are hidden and that knowledge is earned, partial and dangerous.

---

## 0. Two layers: what cultivators know, and what is true

The world runs on two layers.

| Layer | Contents | Who sees it |
|---|---|---|
| **What is known** | Realms, spiritual roots, methods, techniques, the cultivation arts, elixirs, spirit veins, the usual wisdom about breakthroughs | Everyone, in proportion to their education. Taught by sects, written in family records, shown in the UI. |
| **What is true** | The *hidden laws* (§7): hidden aptitudes, the real calendar of heaven and earth, how much room there is at the top, what happens to the dead, what the ancients really are | **Nobody fully.** The simulation runs them. Ancients know the most. Players infer fragments over generations. Only the developer balance dashboard shows them whole. |

**Design rules for the hidden layer**
1. Every hidden law leaves **traces** in observable events, so careful players and NPC scholars can infer it.
2. **The UI never shows true odds.** It shows *estimates* made by characters with partial knowledge (§5.4).
3. Different sects hold different **doctrines**, meaning different beliefs about the hidden laws. Some are closer to the truth than others, and that matters (§6).

---

## 1. Pillars

1. **Talent is roots. Fate is everything else.** Roots decide what a cultivator can become; they do not decide whether that cultivator survives.
2. **A breakthrough is a gamble you can only partly measure.**
3. **Resources decide who lives.** Elixirs, methods, veins and a protector turn a coin toss into a near-certainty, and small families rarely have them.
4. **The truth is hidden, and doctrines compete over it.**
5. **The ancients know more than you, and they use it.**

---

## 2. The realms

| # | Realm | Layers | Title | Lifespan | What changes |
|---|---|---|---|---|---|
| 0 | **Mortal** 凡人 *fánrén* | — | — | ~60 | Taxes, harvests, armies, and the pool every family draws its children from. |
| 1 | **Body Constitution** 锻体 *duàntǐ* | 1–5 | — | ~80 | Forging bones, sinews, blood and marrow with herbs, beast blood and hard training. It is open to anyone, roots or not (§12). Rootless family members become guards and soldiers here, and rooted children build a body strong enough to hold qi. Advancing is hard work but never lethal. |
| 2 | **Qi Condensation** 凝气 *níngqì* | 1–9 | *Qi Practitioner* 练气士 | ~120 | Drawing qi from heaven and earth through the roots and condensing it in the dantian. **Roots are required from here on.** Entering is rarely fatal. The ninth layer is a wall. |
| 3 | **Foundation Establishment** 筑基 *zhùjī* | 1–5 | **Daoist** 道人 *dàorén* | ~250 | Qi becomes a permanent foundation. Its quality (Perfect, Sound, or Flawed) shapes everything after it. **The great filter**: most family patriarchs and sect elders live and die here, and many die getting here. |
| 4 | **Spirit Refinement** 炼神 *liànshén* | 1–6 | **Master Daoist** 真人 *zhēnrén* | ~500 | Qi is refined into spirit. The divine sense reaches across counties. Master Daoists found sects, settle regions and end families, and so they are bargained with rather than fought. |
| 5 | **Yang Spirit** 阳神 *yángshén* | Early · Middle · Late | **True Lord** 真君 *zhēnjūn* | ~1,000 | The spirit can leave the body and walk on its own. True Lords are rarely seen; most people only ever meet their disciples, their descendants and their consequences. |
| 6 | **Return to the Void** 还虚 *huánxū* | The records disagree | **Celestial Venerable** 天尊 *tiānzūn* | Unknown | The self begins to dissolve back into heaven and earth. These are the ancient, brilliant, manipulative monsters of this world. Nobody is sure how many exist, and those who know do not say. |
| 7 | **Union with the Dao** 合道 *hédào* | — | Whispered: **Dao Ancestor** 道祖 | — | A legend. Every ancient's longest plan bends toward it, or toward stopping someone else from reaching it. |

From Spirit Refinement upward the realms follow the classical inner-alchemy path: refine the spirit, return to the void, unite with the Dao (炼神还虚, 炼虚合道).

**Scale of a region** (~25 counties, ~2 million mortals; all figures are placeholders):

| Group | Roughly |
|---|---|
| People with any spiritual root | 20,000 |
| Body Constitution, including rootless guards and soldiers | 50,000 |
| Qi Condensation (rooted people who have a method and resources) | 6,000 |
| Foundation Establishment | 120 |
| Spirit Refinement | 10–20 |
| Yang Spirit | 0–2 that anyone knows of |
| Return to the Void | Rumoured |

Each realm is roughly four times as powerful as the one below, so the gaps are steep.

---

## 3. Spiritual roots

### 3.1 Testing

At six, a child presses a palm to the family's **root-testing jade** (测灵玉). A light rises for each root, coloured by its element. No light means no roots: the child can still train Body Constitution, but will never condense qi. Rooted children train Body Constitution from about six and attempt Qi Condensation once they reach its fifth layer, usually in their early teens. Testing is exact: roots are the one part of cultivation everyone can measure. Families keep the result secret or announce it, and both choices have consequences.

### 3.2 Count and type

A person has **0 to 9 roots**. Each root has one of **ten elements**.
- **Depth** is the number of roots of one element. A double Fire root is two Fire roots, a quadruple Fire root is four. Deeper means faster cultivation, stronger techniques and greater resonance in that element.
- **Mixed roots**: a person can carry several elements at once, for example a double Fire root and a single Wood root. More elements open more techniques and arts, but every additional element risks a **clash** at breakthroughs (§3.5).

Among rooted children (placeholders): 1 root 55%, 2 roots 25%, 3 roots 12%, 4 roots 5%, 5 roots 2%, 6–9 roots 1%.

### 3.3 The ten elements

| Element | Family | Nature | In combat | Arts it favours | Typical place in a family or sect |
|---|---|---|---|---|---|
| **Metal** 金 | Five Phases | Sharpness, resolve | Swords, flying swords, armour-piercing | **Artifice** | Sword cultivator, smith of treasures |
| **Wood** 木 | Five Phases | Life, growth, renewal | Entangling, poisons, regeneration | **Medicine**, **Spirit Farming** | **Physician**, keeper of the herb gardens |
| **Water** 水 | Five Phases | Flow, adaptation | Mists, illusions, cleansing | **Divination** (still water reflects), Medicine | Seer, second healer |
| **Fire** 火 | Five Phases | Transformation, destruction | Flames, burning wounds | **Alchemy** (furnace control), Artifice | **Alchemist**, the family's main source of elixirs |
| **Earth** 土 | Five Phases | Stability, weight, endurance | Defence, crushing force | **Formations**, Spirit Farming | Formation master, guardian of the estate |
| **Wind** 风 | Variant, of Wood | Speed, freedom | Movement, flight, unseen blades | **Beast Taming**, scouting | Courier, scout, rider of spirit beasts |
| **Thunder** 雷 | Variant, of Wood | Punishment, sudden force | The highest burst damage; the bane of ghosts and demonic cultivators | **Talismans** and thunder rites | Enforcer, talisman master |
| **Ice** 冰 | Variant, of Water | Stillness, preservation | Sealing, freezing; a calm mind (heart demons grow more slowly) | **Sealing** | Keeper of seals and preserved materials |
| **Void** 虚 *xū* | Outside the phases | Emptiness, space, the unseen | Short blinks through space, spatial cuts, concealment, attacks that swallow other attacks | **Spatial Arts**, **Soul Arts** | Spymaster, keeper of storage treasures and transport arrays |
| **Light** 光 *guāng* | Outside the phases | Clarity, purity, revelation | Radiance that burns away the demonic and the hidden; sight through illusions and disguises | **Exorcism**, Divination | Exorcist, judge, the family's defence against the demonic path |

Variant roots belong to a parent phase for harmony: Wind and Thunder are Wood trigrams (巽, 震) and Ice belongs to Water. Variants appear in about 10% of roots (placeholder).

### 3.4 What roots do

| Effect | Rule (all values placeholders in `data/tuning/roots.json`) |
|---|---|
| **Cultivation speed** | A method has an element. Speed depends on depth in that element: single ×1.0, double ×1.6, triple ×2.2, quadruple ×2.7, five or more ×3.1. Neutral methods work for anyone at ×0.5. |
| **Resonance** | Techniques, weapons and treasures of an element gain +12% power per root of that element. A triple Fire root swinging a fire-forged blade is a different animal from a single Fire root holding the same blade. |
| **Arts** | Each of the twelve cultivation arts has a primary and a secondary element. Aptitude is 20 per primary root plus 8 per secondary root. An art can be learned without the matching roots, but slowly, and only up to a modest ceiling. |
| **Breakthroughs** | Depth in the method's element and the harmony of all roots (§3.5) both count (§5). |

| Art | Primary | Secondary |
|---|---|---|
| Alchemy 炼丹 | Fire | Wood |
| Artifice 炼器 | Metal | Fire |
| Formations 阵法 | Earth | Water |
| Talismans 符箓 | Thunder | Water |
| Medicine 医道 | Wood | Water |
| Spirit Farming 灵植 | Wood | Earth |
| Divination 卜算 | Water | Light |
| Beast Taming 御兽 | Wind | Wood |
| Sealing 封禁 | Ice | Earth |
| Spatial Arts 空间术 | Void | Wind |
| Soul Arts 魂术 | Void | Ice |
| Exorcism 驱邪 | Light | Thunder |

Roots therefore shape **careers**. A Wood-root child is the family's future physician; a Fire-root child its alchemist; and a family without a Fire root buys every elixir from someone who has one.

### 3.5 Harmony: the generating and overcoming cycles

The Five Phases feed and fight each other. **Generating** (相生): Wood → Fire → Earth → Metal → Water → Wood. **Overcoming** (相克): Wood → Earth → Water → Fire → Metal → Wood.

What every cultivator is taught:
- A pair of roots in the generating cycle steadies a breakthrough (+1 per pair).
- A pair in the overcoming cycle tears at it (−3 per pair). Water and Fire roots in one body "quarrel".
- Void and Light together clash.
- **Five-phase roots** (one of each phase) carry five overcoming pairs and are considered worthless. Families have been known to quietly stop investing in such children.

What is true is partly hidden (§7): a perfectly balanced Void–Light pair (equal counts) does *not* clash; it helps, and the fate of five-phase roots is seeded per world.

### 3.6 Bloodlines

Roots run in families. Each of a child's roots has about a 60% chance of copying the element of one of the parent's roots (placeholder). Families develop **root lineages**, such as "the Fire-rooted Lu" or "the Wood-rooted Qiao physicians", and marriage becomes root strategy. Folk sayings about which lines should and should not marry, such as "Water lines drown Fire children", are partly true and partly superstition, and NPCs act on them either way.

---

## 4. The rest of the visible system

| Thing | Notes |
|---|---|
| **Methods** 功法 | The core cultivation scripture. Each has an element, a grade from **Ninth to First** (九品), a ceiling (a Ninth-Grade method cannot carry anyone past Qi Condensation), and a **completeness**: fragments are common, and missing sections raise the risk at every breakthrough. Methods are the most guarded assets a sect or family owns. |
| **Techniques** 术法 | Combat and utility skills, each with an element. They gain from resonance. |
| **Elixirs** 丹药 | Each crossing needs its breakthrough elixir, graded lesser, proper or superior. Alchemists make them from spirit herbs, beast cores and minerals. The forbidden **blood elixirs** are made from people. |
| **Spirit veins** 灵脉 | Map features with a grade from 1 to 9 and an element profile. A Fire vein under a volcano speeds Fire cultivators and steadies their breakthroughs, while Metal cultivators there struggle. Veins can be drained by overuse, damaged in battle and nursed back by formation masters. Families fight over them. |
| **Treasures** 法器 / 法宝 | Weapons, armour and tools with an element. Heirlooms carry a family's history, and sometimes more. |
| **Relic bones** 遗骨 | What remains of a dead Foundation-or-higher cultivator still holds essence. They are prized as an elixir ingredient. Their hidden cost is in §7. |
| **Spirit stones** 灵石 | The currency of the cultivating world. Mortals use silver. |
| **Omens** 异象 | A breakthrough into Foundation or above stirs heaven and earth: clouds gather, the light changes, beasts fall silent. Everyone nearby knows someone is in seclusion and vulnerable, and enemies do strike. |

---

## 5. Breakthroughs

Training through Body Constitution, and advancing *within* any realm, takes time and resources but cannot kill. **Crossing into a new realm** from Qi Condensation upward can.

### 5.1 What cultivators believe kills

"Your cultivation base wasn't full." "The elixir was wrong." "Your roots quarrelled." "Heart demons." "You chose a bad solar term." "Someone disturbed your seclusion." "An old dao injury reopened." All of these are true, *as far as they go*. The rest is in §7.

### 5.2 Inputs

| Input | Effect on the margin | Visible? |
|---|---|---|
| Root depth in the method's element | single 0 · double +2 · triple +4 · quadruple +5 · five or more +6 · none (neutral method) −2 | Yes |
| Root harmony | +1 per generating pair, −3 per overcoming pair, Void–Light −4 when uneven | Yes |
| Void–Light balance | +4 when counts are equal | **Hidden** |
| Cultivation base overshoot | +1 per 4% above full, max +5 | Yes |
| Heart demons 心魔 | −1 per 4 points above 10 | Roughly |
| Elixir | none −15 · lesser −6 · proper 0 · superior +4 · **blood** +7 | Yes |
| Place | spirit vein of the method's element +2 · neutral 0 · vein of an overcoming element −4 | Yes |
| Timing (solar terms 节气) | ±2 per step | Partly: almanacs are not entirely right |
| Method completeness | −1 per 5% missing | Yes |
| Dao injuries 道伤 | −5 each | Yes |
| **Comprehension** 悟性, **Fortune** 气运 | ±3 each | **Hidden** |
| **Room at the top** (Yang Spirit and above) | With no room left, the attempt always fails fatally | **Hidden** |
| Protector 护法 | A higher-realm guardian moves the death line from −12 to −16 | Yes |
| Intent | *Steady*: difficulty −5, no Perfect result. *Reaching for perfection*: difficulty +6, Perfect from margin 6. | Chosen |

**Resolution:** margin = modifiers + 3d20 − difficulty. Difficulties: Qi Condensation 18 · Foundation 33 · Spirit Refinement 38 · Yang Spirit 52 · Return to the Void 60. The math is integer-only and the dice come from the seeded RNG (`02` §5), so the same world, the same person and the same day always give the same result. Every value lives in `data/tuning/breakthrough.json`.

### 5.3 Outcomes

| Margin | Outcome | Consequence |
|---|---|---|
| ≥ 14 (≥ 6 when reaching) | **Perfect breakthrough** 完美突破 | A superior foundation: +4 at every later breakthrough. |
| 0 to 13 | **Success** | Advance. |
| −4 to −1 | **Flawed** | Advance with a permanent **dao injury**. |
| −8 to −5 | **Backlash** 反噬 | Stay. Lose 30–50% of the cultivation base; months of injury; heart demons +10. |
| −12 to −9 (−16 with a protector) | **Crippled** | Meridians damaged: drop a stage and spend years recovering. |
| below that | **Death** 身死道消 | Relic bones remain for kin, killers or scavengers. |
| separate d20 | **Qi deviation** 走火入魔 | Possible with any non-fatal outcome when heart demons are above 30, a blood elixir was used, or a relic bone was consumed. The mind begins to go astray (§8). |

### 5.4 True odds, which nobody in the world sees

Computed exactly over every possible roll by `tools/breakthrough.mjs` (`npm run calibrate` shows all three intents). These are the *standard* intent numbers:

| Crossing | Candidate | Mods | Advanced (incl. Perfect) | Flawed | **Death** |
|---|---|---:|---:|---:|---:|
| Body Constitution → Qi Condensation | Single Fire root, properly prepared | 0 | 92% | 5% | **<1%** |
| | Small-family hopeful, double Fire root | −5 | 81% | 9% | **2%** |
| | Five-phase roots | −10 | 65% | 13% | **6%** |
| Qi Condensation → **Foundation** | Single Fire root, properly prepared | 0 | 46% | 15% | **14%** |
| | Small-family hopeful, double Fire root | −5 | 28% | 14% | **28%** |
| | Five-phase roots | −10 | 14% | 11% | **46%** |
| | Ruthless climber, blood elixir | +1 | 51% | 15% | **12%**, plus 13% qi deviation |
| | Desperate elder | −14 | 7% | 7% | **61%** |
| | Great-sect prodigy, quadruple Fire root | +18 | 95% | 3% | **0%** |
| Foundation → **Spirit Refinement** | Single Fire root, properly prepared | 0 | 28% | 14% | **28%** |
| | Small-family hopeful | −5 | 14% | 11% | **46%** |
| | Great-sect prodigy | +18 | 88% | 6% | **0%** |
| Spirit Refinement → **Yang Spirit** | Single Fire root, properly prepared | 0 | 2% | 4% | **78%** |
| | Great-sect prodigy | +18 | 43% | 15% | **9%** |
| Yang Spirit → **Return to the Void** | Great-sect prodigy | +18 | 16% | 12% | **28%** |

**Resources decide who lives.** A great sect's prodigy, with a superior elixir, a matching vein, a protector and a complete method, establishes Foundation safely. A small family's best child, with a lesser elixir and an 85% method, dies on the same day more than one time in four. Marriages, feuds, raids, tournaments and stolen methods are all, underneath, ways to move a loved one from the second kind of candidate to the first.

`tests/breakthrough.test.mjs` pins these properties so tuning cannot quietly change the game's character.

### 5.5 What the player sees: the elder's estimate

The UI never shows the table above. Before a breakthrough, the most experienced person available gives an **estimate**, such as:

> *Elder Lu Wen estimates **45–70%**. He has witnessed four Foundation attempts. Our records hold eleven.*

The estimate uses only visible inputs, weighted by the estimator's **doctrine** (§6). Its width shrinks with the estimator's realm and with the number of breakthroughs recorded in the family or sect archive. The hidden inputs shift the truth without appearing in it. **Keeping records is therefore a real strategy**: a family that writes down every attempt for two centuries starts to see what nobody told them.

### 5.6 Desperation

Each NPC decides deterministically whether to attempt, by comparing the expected value of trying now with that of waiting. Waiting is worth less as lifespan runs out, so **a fading elder will attempt at terrible odds**. This is the canonical cascade: the elder dies in seclusion, his sect's balance breaks, there is a succession crisis, and the neighbours notice.

---

## 6. Doctrines: competing beliefs about the truth

Sects and old families teach **doctrines**, models of what really decides a breakthrough. Each doctrine is a set of weights the estimator uses. A world seed decides which doctrines are closer to that world's truth.

| Doctrine (examples) | Belief | Consequence in the world |
|---|---|---|
| **Pure Root** | One element only; mixed roots are a curse | Rejects mixed-root children, who may go on to thrive elsewhere |
| **Heaven's Calendar** | Timing is everything | Gathers its disciples' breakthroughs into a few auspicious terms, which makes them predictable targets |
| **Still Heart** | Heart demons are the true killer | Long seclusions, slow growth, few deviations |
| **Bones of the Fathers** | The relic bones of ancestors carry their blessing | Strong breakthroughs, and something that whispers (§7) |

Doctrine shapes NPC behaviour: whom they recruit, when they break through, whom they marry. A sect whose doctrine is wrong about *this* world declines without understanding why. Doctrines can be stolen, debated, branded heresy, and **planted**: a false doctrine is one of an ancient's favourite weapons.

---

## 7. The hidden laws

*This section is the developer's truth. In the game, players reach it only through what they observe.*

### 7.1 What a hidden law is

A **hidden law** is a rule the simulation applies but never states. Players, and the characters in the world, see only its effects.

A useful comparison is medicine before modern science. Healers knew that willow bark eased pain and that some wounds rotted, but not *why*, and some of what they believed was wrong. Cultivators in this world stand in the same place with breakthroughs.

**How it works in play:**
1. **Before a breakthrough**, the screen shows an elder's estimate, such as *45–70%*. The estimate uses only what people can see: roots, elixir, method, timing, heart demons. The hidden laws quietly push the real chance up or down.
2. **After the breakthrough**, the player sees the outcome, never the reason.
3. **The family archive records every attempt:** who, which roots, which elixir, what date, where, and the result. When the records hold enough evidence, the game offers an **insight**, such as *"Our records suggest Fire breakthroughs go better in late spring than in midsummer."* Players who study the records can also spot patterns themselves.
4. **NPC scholars and ancients do the same.** Ancients have watched for centuries, so they know the most, and that knowledge is a large part of what makes them dangerous.

**Why have hidden laws at all:**
- **Knowledge becomes a resource.** It is built over generations, like a bloodline or a treasury.
- **The world stays mysterious.** Even strong cultivators argue about why people die.
- **Every world seed changes the details,** so a guide written for one playthrough does not solve the next one.
- **The ancients get a believable edge** that isn't just bigger numbers: they understand rules everyone else only half sees.

### 7.2 The six proposed laws

**H1. Hidden talent**
- *In plain words:* besides roots, every person has three secret qualities, rolled at birth and never displayed:
  - **comprehension** 悟性: how quickly they understand methods;
  - **fortune** 气运: luck at the critical moment;
  - **Dao Heart** 道心: how well they resist heart demons.
- *What you notice:* two brothers, both double Fire roots, with the same elixirs. One reaches Foundation at forty. The other is stuck for decades and dies trying. All the elder can say is "his mind is dull."
- *Who knows:* nobody exactly. Mentors form impressions after years ("learns quickly" appears as an observed trait), and divination masters can estimate.
- *Size:* up to ±3 each at breakthroughs (placeholder), plus learning speed.

**H2. The true calendar**
- *In plain words:* each element waxes and wanes across the year's 24 solar terms. The almanac everyone uses is close but not exactly right, and the true pattern is different in every world.
- *What you notice:* the almanac says Fire breakthroughs are best in midsummer. Your records slowly show late spring is better. A rival family that learned this earlier times every breakthrough perfectly.
- *Who knows:* ancients, and old sects with long, careful records.
- *How to learn it:* records, and Divination.

**H3. Room at the top**
- *In plain words:* a region can sustain only a few cultivators at Yang Spirit and above. When there is no room, every attempt fails fatally, however well prepared.
- *What you notice:* your patriarch at Spirit Refinement 6, with the best elixir and a 40–60% estimate, dies on the attempt. Thirty years later an old True Lord three counties away dies, and within a decade two of your neighbours succeed. People say the region is "jealous".
- *Who knows:* the ancients know for certain. **That is why they quietly arrange the deaths of promising rivals long before those rivals are ready: they are protecting their room.** This law is what produces the Mirror Legacy-style ancients.
- *How to learn it:* patterns over centuries, an ancient's servant under interrogation, inheritances found in grotto-heavens.

**H4. Nothing is lost**
- *In plain words:* when a strong cultivator dies, their power does not vanish. Part of it flows into the nearest spirit vein and makes it richer. Part stays in their bones, the relic bones, together with fragments of their will.
- *What you notice:* after a bloody battle, the valley's spirit vein jumps a grade, and everyone wants it. An elder who refines his ancestor's bones into an elixir succeeds at his breakthrough, then starts speaking like the ancestor while his heart demons climb.
- *Who knows:* ancients, who exploit it. They let a family grow strong on a vein, then provoke a war there and harvest what is left.
- *How to learn it:* vein surges after battles, and the behaviour of people who use relic bones.

**H5. What the ancients are**
- *In plain words:* from Yang Spirit upward, the self slowly dissolves. To stay themselves, ancients need **anchors**: descendants, a sect, worshippers, or one chosen young person. Each ancient secretly has their own intent for the people they favour.
- *What you notice:* a True Lord takes an interest in your genius granddaughter. There are gifts, protection, a method far beyond your means. Is she being raised as an heir, used as a tool, or prepared as a future body? You can try to find out what became of the last child he favoured.
- *Who knows:* only the ancient.
- *How to learn it:* clues such as letters, the fates of earlier favourites, and servants.

**H6. Roots are not fixed**
- *In plain words:*
  - Rarely, someone tested as rootless has a **dormant root** that wakes under specific secret conditions.
  - The **five-phase roots** everyone considers worthless have a fate that is secret and differs per world: either they really are worthless, or they are the only bodies able to reach Union with the Dao.
- *What you notice:* a rootless servant awakens a Water root at thirty after nearly drowning above a Water vein. A five-phase child your family neglected becomes something nobody expected.
- *Who knows:* almost nobody.
- *How to learn it:* legends in grotto-heavens, or it happening in your own family.

### 7.3 How much to keep

| Choice | What the game becomes |
|---|---|
| **None** | Estimates become exact odds. It is clearer, closer to a classic management game, and less mysterious. The ancients lose much of their edge. |
| **A core of three: H1, H3, H5** | Small, easy-to-grasp hidden talent, plus the two laws that create scheming ancients. Most of the mystery for the least complexity. |
| **All six** | The full generational mystery. Records, divination and doctrines matter most. It is the most work to tune. |

## 8. Heart demons, qi deviation and the demonic path

- **Heart demons** 心魔 (0–100) rise with grief, humiliation (lost Face), betrayal, killing kin, broken oaths, blood elixirs and relic bones. They fall with seclusion, time with family, a calm mind (Ice roots), and certain treasures.
- At 30 or more, breakthroughs carry a **qi deviation** risk. At 60 or more, personality drifts in fixed ways. At 90, deviation happens on its own.
- **Qi deviation** is not instant death. It begins an **incubation** of one to three years with visible signs, such as an elder who speaks to the dead at dinner. After that the person becomes a **demonic cultivator**: stronger, unpredictable, hungry. A Light-root exorcist can sometimes purge a deviation during incubation, which makes such exorcists precious. Otherwise, families face the restrained horror of deciding what to do with a grandfather in incubation.
- **The demonic path** (blood elixirs, harvesting relic bones from the living) is forbidden by the regional hegemons and punished wherever they are watching. Where they are not watching, it is practised.

---

## 9. The ancients: why they are monsters

They are not stronger in the way a bigger sword is stronger. **They know the hidden laws better than anyone alive, and they plan in centuries.**

- **They keep room at the top** (H3) by culling promising rivals of their element long before those rivals can threaten them, usually through other people's hands.
- **They time** their chosen ones' breakthroughs by the true calendar (H2), and they ruin others' timing.
- **They plant doctrines** and **gift flawed methods**, so a family's line thins over three generations before anyone understands why.
- **They arrange marriages** to breed root lineages they want, and to secure anchors (H5).
- **They harvest relic bones** and vein surges (H4). Some families were raised on rich veins the way a farmer raises a crop.
- **They rarely act in person.** At their level, acting openly disturbs heaven and earth in ways every peer can read, so they act through descendants, disciples, debts and dreams.

Each ancient has one to three **Long Designs**: secret goals spanning centuries, run as deterministic schemes with hidden progress that leave clues in the event log.

---

## 10. Grotto-heavens and blessed lands

**Grotto-heavens** 洞天 and **blessed lands** 福地 are pocket realms. Some are natural, some are the abandoned homes of ancients, and a few are rumoured to be ancients' *bodies*. They open on deterministic schedules. Entry requires a token, usually won at regional tournaments, which is one reason ancients sponsor those tournaments. Inside are inheritances (methods, techniques, treasures), concentrated veins, relic bones, guardians, and fragments of the hidden laws.

---

## 11. Hooks into the simulation

| Concept | Deterministic variables | Consumed by |
|---|---|---|
| Roots | Count per element, per person; inheritance | Births, testing events, marriage valuation, professions, cultivation speed, breakthroughs |
| Hidden aptitudes | Comprehension, fortune, Dao Heart (never displayed) | Breakthroughs, learning speed, NPC decisions |
| Methods and techniques | Element, grade, ceiling, completeness, owner | Libraries, theft, gifts, cultivation, breakthroughs |
| Arts | Aptitude per art (derived from roots) | Production: elixirs, treasures, formations, healing, divination |
| Spirit veins | Per-county grade, element profile, depletion | Map, economy, cultivation speed, breakthroughs, war goals |
| Heart demons | Per person, integer | Breakthroughs, personality drift, deviation |
| Omens | Event with radius and duration | Raids, opportunism |
| Calendar | Solar terms; the true table is hidden | Scheduling, estimates, doctrines |
| Room at the top | Per region per realm (hidden) | Breakthrough gate, ancients' culling schemes |
| Relic bones and vein surges | Items and county changes on death | Economy, heart demons, ancients |
| Doctrines | Weight sets per faction | Estimates, recruitment, scheduling, marriages |
| Records | Per-faction archive of past breakthroughs | Estimate width, discovery of hidden laws |

---

## 12. Questions for you

1. **Body Constitution for the rootless:** can people without roots train Body Constitution (up to layer 5) and serve as guards and soldiers, as written above? Or should it be for rooted people only?
2. **Hidden laws:** none, a core of three, or all six (§7.3)?
3. **Void and Light:** Void leads to Spatial Arts and Soul Arts; Light leads to Exorcism, which can sometimes cure qi deviation. Do these fit what you imagine?
4. **Mixed roots:** more elements give more options but more clashes at breakthroughs, and "one deep root beats many shallow ones" is common wisdom. Is that the trade-off you want?
5. **Spirit stones as currency:** keep them, or use something else?

## Glossary

**Body Constitution**: the first realm, forging the body. · **Dantian**: where qi is stored. · **Dao injury**: a permanent flaw from a bad breakthrough. · **Depth**: the number of roots of one element. · **Doctrine**: a sect's belief about what decides breakthroughs. · **Grotto-heaven**: a pocket realm. · **Heart demons**: inner turmoil that rises with grief, shame and forbidden methods. · **Method**: a core cultivation scripture. · **Omen**: the visible sign of a breakthrough. · **Protector**: a guardian during seclusion. · **Qi deviation**: when the mind and qi go astray. · **Relic bones**: what remains of a strong dead cultivator. · **Spirit vein**: a map site of concentrated qi with an element. · **Xun**: ten days, the simulation's tick.
