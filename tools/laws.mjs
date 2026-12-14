// World-law generator (docs/03-world-laws.md).
//
// Every world seed produces its own laws of cultivation, drawn from a library
// of law templates. The simulation's resolvers use these TRUE laws; every
// character, the player's family included, acts only on what they believe.
//
// Five CORE laws exist in every world, one for each question every world must
// answer: when qi flows (tides), where it pools (veins), how talent passes on
// (inheritance), where power goes at death (essence), and how many may stand
// at the top (capacity). Each world adds a varying set of OPTIONAL laws.
// When an optional law is absent, the common teaching about it is simply true,
// so an optional law, when present, always differs from that teaching.
//
// The world's common teaching (the classic elixir recipes) is seeded too.
// Each law draws from its own counter-based stream, so laws are independent
// of one another. Constraints (data/tuning/laws.json) keep every world
// playable and discoverable; if a draw breaks one, the whole set is redrawn
// with the next attempt number, which is still deterministic.
//
//   node tools/laws.mjs                 -> three sample worlds
//   node tools/laws.mjs "Crimson Winter" 7 -> those seeds

import { cursor } from './rng.mjs';
import { withOverrides } from './tuning-overrides.mjs';

import LAWS_FILE from '../data/tuning/laws.json' with { type: 'json' };

const TUNING_FILE = withOverrides('laws', LAWS_FILE);
export const DEFAULT_TUNING = Object.fromEntries(Object.entries(TUNING_FILE.params).map(([id, p]) => [id, p.value]));

export const ELEMENTS = ['metal', 'wood', 'water', 'fire', 'earth', 'wind', 'thunder', 'ice', 'void', 'light'];
const FIVE = ['wood', 'fire', 'earth', 'metal', 'water'];
const VARIANTS = ['wind', 'thunder', 'ice', 'void', 'light'];
const GENERATES = { wood: 'fire', fire: 'earth', earth: 'metal', metal: 'water', water: 'wood' };
const OVERCOMES = { wood: 'earth', earth: 'water', water: 'fire', fire: 'metal', metal: 'wood' };
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const an = (s) => (/^[aeiou]/i.test(s) ? `an ${cap(s)}` : `a ${cap(s)}`);

export const SOLAR_TERMS = [
  'Start of Spring', 'Rain Water', 'Awakening of Insects', 'Spring Equinox', 'Clear and Bright', 'Grain Rain',
  'Start of Summer', 'Grain Buds', 'Grain in Ear', 'Summer Solstice', 'Minor Heat', 'Major Heat',
  'Start of Autumn', 'End of Heat', 'White Dew', 'Autumn Equinox', 'Cold Dew', 'Frost Descent',
  'Start of Winter', 'Minor Snow', 'Major Snow', 'Winter Solstice', 'Minor Cold', 'Major Cold',
];

// What every almanac in every world teaches: the peak solar term of each element.
export const ALMANAC = { wind: 0, thunder: 2, wood: 3, light: 4, fire: 9, earth: 11, metal: 15, void: 20, water: 21, ice: 23 };

export const HERBS = [
  'Cinnabar Moss', 'Nine-Bend Pine Resin', 'Frost-Vein Lotus', 'Thunderroot', "Crane's-Bill Ginseng", 'Black Tortoise Lichen',
  'Dawn-Dew Orchid', 'Ember Pepper', 'Grave-Silk Fungus', 'Jade Marrow Reed', 'Moon-Pale Peony', 'Hollow Bamboo Sap',
  'Wolf-Eye Berry', 'Copper Thistle', 'Mist-Valley Tea', 'Red Cloud Mushroom', 'Bone-Ash Clover', 'Still-Water Duckweed',
];
const CROSSINGS = ['Qi Condensation', 'Foundation Establishment', 'Spirit Refinement', 'Yang Spirit'];
const FOLK_TRIGGERS = ['breaking an oath', 'killing mortals'];

/** The world's common teaching that is seeded rather than fixed: the classic recipes. */
export function generateTeaching(seed) {
  const c = cursor(seed, 'TEACHING', 'recipes');
  return { recipes: Object.fromEntries(CROSSINGS.map((x) => [x, c.shuffle(HERBS).slice(0, 3).sort()])) };
}

// signal: how quickly evidence accumulates.
//   fast   - shows in cultivation speed every season, for everyone
//   medium - shows over decades (births, deaths, breakthroughs, crafts)
//   slow   - shows over generations
//   rare   - shows in history, legends and the ancients' behaviour
export const LIBRARY = [
  // ---------------------------------------------------------------- core
  {
    id: 'tides', family: 'Tides', core: true, signal: 'fast',
    folk: 'Each element peaks at the solar term the almanac gives.',
    generate(c, T) {
      const n = c.range(T['tides.shiftedMin'], T['tides.shiftedMax']);
      const peaks = { ...ALMANAC };
      for (const e of c.shuffle(ELEMENTS).slice(0, n)) peaks[e] = (ALMANAC[e] + c.pick([-6, -4, -3, -2, 2, 3, 4, 6]) + 24) % 24;
      return { peaks, strength: c.range(T['tides.strengthMin'], T['tides.strengthMax']) };
    },
    contradicts: (p) => ELEMENTS.some((e) => p.peaks[e] !== ALMANAC[e]),
    describe(p, T) {
      const wrong = ELEMENTS.filter((e) => p.peaks[e] !== ALMANAC[e]).map((e) => `${cap(e)} peaks at ${SOLAR_TERMS[p.peaks[e]]}, not ${SOLAR_TERMS[ALMANAC[e]]}`);
      return `Elements wax and wane through the solar terms (±${p.strength} at breakthroughs, ±${p.strength * T['tides.speedPerPoint']}% cultivation speed). ${wrong.length ? `The almanac is wrong: ${wrong.join('; ')}.` : 'The almanac is right.'}`;
    },
  },
  {
    id: 'veins', family: 'Places', core: true, signal: 'fast',
    folk: 'Veins of the generating element feed you; veins of the overcoming element starve you.',
    generate(c, T) {
      const pairs = [];
      for (const v of FIVE) for (const e of FIVE) if (GENERATES[v] === e || OVERCOMES[v] === e) pairs.push([v, e]);
      return { flipped: c.shuffle(pairs).slice(0, c.range(T['veins.flipsMin'], T['veins.flipsMax'])) };
    },
    contradicts: (p) => p.flipped.length > 0,
    describe: (p) =>
      p.flipped.length
        ? `The five-phase teaching about veins holds, except: ${p.flipped.map(([v, e]) => (GENERATES[v] === e ? `${cap(v)} veins starve ${cap(e)} cultivators instead of feeding them` : `${cap(v)} veins feed ${cap(e)} cultivators instead of starving them`)).join('; ')}.`
        : 'The five-phase teaching about veins holds.',
  },
  {
    id: 'crowding', family: 'Places', core: false, signal: 'fast',
    folk: 'Too many cultivators in one county thin the qi a little.',
    generate: (c, T) => ({ level: c.weighted([['none', 100 - T['crowding.harshPercent']], ['harsh', T['crowding.harshPercent']]]) }),
    contradicts: () => true,
    describe: (p) => ({ none: 'Crowding does not thin the qi at all.', harsh: 'Crowding thins the qi far more than taught: crowded counties cultivate at half speed.' })[p.level],
  },
  {
    id: 'inheritance', family: 'Blood', core: true, signal: 'medium',
    folk: "Children take their roots from the father's line.",
    generate: (c) => ({ mode: c.pick(['father', 'mother', 'stronger', 'alternating', 'grandparents']) }),
    contradicts: (p) => p.mode !== 'father',
    describe: (p) =>
      ({
        father: "Children take their roots from the father's line, as taught.",
        mother: "Children take their roots from the mother's line.",
        stronger: 'Children take their roots from whichever parent has more roots.',
        alternating: "Firstborns follow the father, second-borns the mother, and so on.",
        grandparents: 'Roots skip a generation: children take them from their grandparents.',
      })[p.mode],
  },
  {
    id: 'essence', family: 'Death', core: true, signal: 'medium',
    folk: "A dead cultivator's essence returns to heaven.",
    generate: (c, T) => ({ goesTo: c.pick(['land', 'killer', 'kin', 'heaven']), share: c.range(T['essence.shareMin'], T['essence.shareMax']) }),
    contradicts: (p) => p.goesTo !== 'heaven',
    describe: (p) =>
      ({
        land: `${p.share}% of a dead cultivator's essence flows into the nearest spirit vein.`,
        killer: `${p.share}% of a dead cultivator's essence flows into whoever killed them.`,
        kin: `${p.share}% of a dead cultivator's essence passes to their closest living blood relative.`,
        heaven: "A dead cultivator's essence returns to heaven, as taught.",
      })[p.goesTo],
  },
  {
    id: 'relics', family: 'Death', core: false, signal: 'medium',
    folk: 'Relic bones are pure essence.',
    generate: (c) => ({ carry: c.pick(['will', 'skill', 'memory']) }),
    contradicts: () => true,
    describe: (p) =>
      ({
        will: "Relic bones carry the dead's will: consuming them raises heart demons and bends personality.",
        skill: "Relic bones carry the dead's skill: consuming them can grant fragments of their techniques.",
        memory: "Relic bones carry the dead's memories: consuming them can reveal their secrets.",
      })[p.carry],
  },
  {
    id: 'heartTriggers', family: 'Mind', core: false, signal: 'medium',
    folk: 'Breaking an oath and killing mortals stain the heart.',
    generate(c, T) {
      const pool = c.shuffle(['breaking an oath', 'killing mortals', 'eating spirit-beast flesh', 'abandoning a disciple', 'refusing a challenge', 'long idleness']);
      const n = c.range(T['heartTriggers.min'], T['heartTriggers.max']);
      const extra = pool.slice(0, n).sort();
      // Present means different from the teaching: if the draw matches it, add one more.
      if (extra.join() === FOLK_TRIGGERS.join()) extra.push(pool[n]);
      return { extra: extra.sort() };
    },
    contradicts: () => true,
    describe: (p) => `Besides killing kin and betraying a sworn bond, heart demons rise from: ${p.extra.join(', ')}.`,
  },
  {
    id: 'elixirs', family: 'Craft', core: false, signal: 'medium',
    folk: 'The classic recipes are correct.',
    generate(c, T, teaching) {
      // Each classic recipe is wrong by one herb with a set chance (elixirs.wrongPercent); at least one is wrong.
      const wrong = CROSSINGS.filter(() => c.chance(T['elixirs.wrongPercent']));
      if (!wrong.length) wrong.push(c.pick(CROSSINGS));
      const recipes = {};
      for (const x of CROSSINGS) {
        const classic = teaching.recipes[x];
        if (!wrong.includes(x)) recipes[x] = classic;
        else {
          const out = c.pick(classic);
          recipes[x] = [...classic.filter((h) => h !== out), c.pick(HERBS.filter((h) => !classic.includes(h)))].sort();
        }
      }
      return { recipes };
    },
    contradicts: () => true,
    describe: (p, T, teaching) =>
      `Some classic elixir recipes are wrong: ${CROSSINGS.filter((x) => p.recipes[x].join() !== teaching.recipes[x].join())
        .map((x) => `${x} needs ${p.recipes[x].join(' + ')}, not ${teaching.recipes[x].join(' + ')}`)
        .join('; ')}.`,
  },
  {
    id: 'capacity', family: 'The Top', core: true, signal: 'rare',
    folk: '(Nothing is taught. Old people say some regions are "jealous".)',
    generate: (c, T) => ({
      yang: c.range(T['capacity.yangMin'], T['capacity.yangMax']),
      void: c.range(T['capacity.voidMin'], T['capacity.voidMax']),
      scope: c.pick(['shared', 'per element']),
    }),
    contradicts: () => false,
    describe: (p) =>
      `Room at the top: a region sustains ${p.yang} Yang Spirit cultivator${p.yang === 1 ? '' : 's'} and ${p.void || 'no'} Return-to-the-Void cultivator${p.void === 1 ? '' : 's'}${p.scope === 'per element' ? ', for each element' : ', whatever their element'}. With no room, the attempt always kills.`,
  },
  {
    id: 'anchors', family: 'The Top', core: false, signal: 'rare',
    folk: '(Nothing is taught.)',
    generate: (c) => ({ anchor: c.pick(['bloodline', 'worship', 'territory', 'vessel', 'relics']) }),
    contradicts: () => false,
    describe: (p) =>
      ({
        bloodline: 'Ancients stay themselves through living descendants; they breed and protect bloodlines.',
        worship: 'Ancients stay themselves through worship; they need sects and shrines that remember their names.',
        territory: 'Ancients stay themselves through a home vein; they must hold territory.',
        vessel: 'Ancients stay themselves through a chosen young vessel; they raise geniuses for a purpose.',
        relics: "Ancients stay themselves by consuming their own kind's relic bones; they harvest the strong.",
      })[p.anchor],
  },
  // ------------------------------------------------------------ optional
  {
    id: 'longTide', family: 'Tides', core: false, signal: 'slow',
    folk: '(Legends speak of golden ages and ages of decline.)',
    generate(c, T) {
      const period = c.range(T['longTide.periodMin'], T['longTide.periodMax']);
      return { period, year: c.range(0, period - 1), strength: c.range(T['longTide.strengthMin'], T['longTide.strengthMax']) };
    },
    contradicts: () => false,
    describe(p) {
      const phase = ['rising', 'high', 'falling', 'low'][Math.floor((p.year * 4) / p.period)];
      return `A great qi tide runs every ${p.period} years (±${p.strength} at breakthroughs). The world is in year ${p.year}, the ${phase} phase.`;
    },
  },
  {
    id: 'comet', family: 'Tides', core: false, signal: 'medium',
    folk: 'The broom star brings misfortune.',
    generate(c, T) {
      const period = c.range(T['comet.periodMin'], T['comet.periodMax']);
      return { period, next: c.range(1, period), effect: c.pick(['blessed', 'cursed', 'roots wake', 'beasts riot', 'the dead walk']) };
    },
    contradicts: (p) => p.effect === 'blessed' || p.effect === 'roots wake',
    describe: (p) =>
      `A comet returns every ${p.period} years, next in year ${p.next}. In its year, ${({ blessed: 'breakthroughs are blessed', cursed: 'breakthroughs are cursed', 'roots wake': 'dormant roots wake', 'beasts riot': 'spirit beasts riot', 'the dead walk': 'the dead walk' })[p.effect]}.`,
  },
  {
    id: 'hybrids', family: 'Blood', core: false, signal: 'medium',
    folk: '(Nothing is taught.)',
    generate(c, T) {
      const pairs = [];
      for (let i = 0; i < FIVE.length; i++) for (let j = i + 1; j < FIVE.length; j++) pairs.push([FIVE[i], FIVE[j]]);
      return {
        rules: c.shuffle(pairs).slice(0, c.range(T['hybrid.rulesMin'], T['hybrid.rulesMax'])).map(([a, b]) => ({ parents: [a, b], child: c.pick(VARIANTS), chance: c.range(T['hybrid.chanceMin'], T['hybrid.chanceMax']) })),
      };
    },
    contradicts: () => false,
    describe: (p) => `Hybrid roots: ${p.rules.map((r) => `${an(r.parents[0])} and ${an(r.parents[1])} parent have ${an(r.child)} child ${r.chance}% of the time`).join('; ')}.`,
  },
  {
    id: 'birthSeason', family: 'Blood', core: false, signal: 'medium',
    folk: "A child born at an element's peak carries its root.",
    generate: (c) => ({ truth: c.pick(['false', 'reversed']) }),
    contradicts: () => true,
    describe: (p) =>
      ({
        false: 'The season of birth does not matter, whatever the saying.',
        reversed: "Children born at an element's peak are LESS likely to carry its root.",
      })[p.truth],
  },
  {
    id: 'dormant', family: 'Blood', core: false, signal: 'slow',
    folk: 'Roots are fixed at the testing.',
    generate: (c, T) => ({
      trigger: c.pick(['nearly dying above a vein of the element', 'deep grief', 'turning thirty in seclusion', 'eating a beast core of the element', 'witnessing a breakthrough of the element']),
      rate: c.range(T['dormant.rateMin'], T['dormant.rateMax']),
    }),
    contradicts: () => true,
    describe: (p) => `Some rootless people carry a dormant root. It wakes (${p.rate}% chance) after ${p.trigger}.`,
  },
  {
    id: 'fivePhase', family: 'Blood', core: false, signal: 'rare',
    folk: 'Five-phase roots are worthless.',
    generate: (c) => ({ fate: c.pick(['unbounded', 'union', 'unshakable']) }),
    contradicts: () => true,
    describe: (p) =>
      ({
        unbounded: 'Five-phase cultivators are slow, but room at the top does not apply to them.',
        union: 'Only five-phase cultivators can ever attempt Union with the Dao.',
        unshakable: 'Five-phase cultivators never suffer qi deviation.',
      })[p.fate],
  },
  {
    id: 'voidLight', family: 'Blood', core: false, signal: 'slow',
    folk: 'Void and Light in one body always clash.',
    generate: (c) => ({ rule: c.pick(['balanced is strong', 'never clash']) }),
    contradicts: () => true,
    describe: (p) => ({ 'balanced is strong': 'Void and Light in equal numbers do not clash; they strengthen each other.', 'never clash': 'Void and Light never clash.' })[p.rule],
  },
  {
    id: 'ghosts', family: 'Death', core: false, signal: 'medium',
    folk: 'Ghosts are stories for children.',
    generate: (c) => ({ from: c.pick(['violent deaths with a grudge', 'the unburied dead', 'deaths above Void veins']) }),
    contradicts: () => true,
    describe: (p) => `Ghosts rise from ${p.from}.`,
  },
  {
    id: 'inversion', family: 'Mind', core: false, signal: 'slow',
    folk: 'Heart demons always harm.',
    generate: (c, T) => ({ pairs: c.shuffle([['ice', 'grief'], ['fire', 'rage'], ['void', 'despair'], ['thunder', 'vengeance'], ['metal', 'shame']]).slice(0, c.range(T['inversion.pairsMin'], T['inversion.pairsMax'])) }),
    contradicts: () => true,
    describe: (p) => `Some heart demons help: ${p.pairs.map(([e, s]) => `${cap(e)} cultivators break through better in ${s}`).join('; ')}.`,
  },
  {
    id: 'bonds', family: 'Mind', core: false, signal: 'slow',
    folk: 'A protector at your side helps.',
    generate: (c) => ({ rule: c.pick(['kin nearby', 'solitude', 'twin breakthroughs', 'generating protector']) }),
    contradicts: (p) => p.rule === 'solitude',
    describe: (p) =>
      ({
        'kin nearby': 'Breakthroughs go better with blood relatives nearby.',
        solitude: 'Any company during a breakthrough hurts; even a protector costs more than they save.',
        'twin breakthroughs': 'Two cultivators of generating elements who break through in the same place on the same day help each other.',
        'generating protector': 'A protector helps far more if their element generates yours.',
      })[p.rule],
  },
  {
    id: 'harvest', family: 'Craft', core: false, signal: 'medium',
    folk: 'Herbs are best picked at the almanac term.',
    generate: (c, T) => ({ wrong: c.shuffle(HERBS).slice(0, c.range(T['harvest.wrongMin'], T['harvest.wrongMax'])).map((h) => ({ herb: h, term: c.below(24) })) }),
    contradicts: () => true,
    describe: (p) => `Herb almanac errors: ${p.wrong.map((w) => `${w.herb} is most potent at ${SOLAR_TERMS[w.term]}`).join('; ')}.`,
  },
  {
    id: 'graves', family: 'Places', core: false, signal: 'medium',
    folk: 'Battlefields are cursed ground for everyone.',
    generate: (c) => {
      const order = c.shuffle(ELEMENTS);
      return { favoured: order.slice(0, 2).sort(), harmed: order.slice(2, 4).sort() };
    },
    contradicts: () => true,
    describe: (p) => `Ground soaked in death favours ${p.favoured.map(cap).join(' and ')} cultivators and harms ${p.harmed.map(cap).join(' and ')} cultivators.`,
  },
];

export const CORE = LIBRARY.filter((l) => l.core).map((l) => l.id);
export const OPTIONAL = LIBRARY.filter((l) => !l.core).map((l) => l.id);
const rank = (l) => (l.core ? 0 : 1000) + LIBRARY.indexOf(l);

export function generateLaws(seed, T = DEFAULT_TUNING) {
  const teaching = generateTeaching(seed);
  const core = LIBRARY.filter((l) => l.core);
  const optional = LIBRARY.filter((l) => !l.core);
  for (let attempt = 0; attempt < 1000; attempt++) {
    const pickC = cursor(seed, 'LAWS/optional', attempt);
    const chosen = pickC.shuffle(optional).slice(0, pickC.range(T['optional.min'], T['optional.max']));
    const active = [...core, ...chosen].sort((a, b) => rank(a) - rank(b));
    const laws = active.map((l) => {
      const params = l.generate(cursor(seed, 'LAWS', l.id, attempt), T, teaching);
      return { id: l.id, family: l.family, core: l.core, signal: l.signal, folk: l.folk, contradictsFolk: l.contradicts(params), params };
    });
    const byId = Object.fromEntries(laws.map((l) => [l.id, l]));
    const contradictions = laws.filter((l) => l.contradictsFolk).length;
    // Something to discover early: the almanac or the vein teaching must be wrong somewhere.
    const earlyDiscovery = byId.tides.contradictsFolk || byId.veins.contradictsFolk;
    if (contradictions >= T['folk.minContradictions'] && earlyDiscovery) return { seed, attempt, teaching, laws };
  }
  throw new Error(`no valid law set for seed ${seed}`);
}

export function describeLaw(law, world, T = DEFAULT_TUNING) {
  return LIBRARY.find((l) => l.id === law.id).describe(law.params, T, world?.teaching);
}

/** Optional laws this world lacks: for each, the common teaching is true. */
export function asTaught(world) {
  const present = new Set(world.laws.map((l) => l.id));
  return LIBRARY.filter((l) => !l.core && !present.has(l.id)).map((l) => ({ id: l.id, folk: l.folk }));
}

// ---------------------------------------------------------------------------
// From true laws to a breakthrough.
//
// The simulation describes the situation (when, where, with whom, with what);
// the world's laws decide what that situation is worth. The result patches the
// candidate passed to tools/breakthrough.mjs.
//
// situation: {
//   crossing: 'qicondensation' | 'foundation' | 'refinement' | 'yangspirit' | 'returnvoid',
//   element, roots,          // the cultivator's method element and roots
//   term, year,              // solar term 0..23; years since the world began
//   veinElement,             // element of the vein under them, or null
//   protector, kin, twin,    // protector's element or null; kin nearby; twin breakthrough
//   emotion,                 // e.g. 'grief', or null
//   deathGround,             // a battlefield or execution ground
//   recipe,                  // the three herbs in their elixir, or null
//   occupants,               // cultivators already at the destination realm in this region
// }
const PHASE = { metal: 'metal', wood: 'wood', water: 'water', fire: 'fire', earth: 'earth', wind: 'wood', thunder: 'wood', ice: 'water' };
const CROSSING_NAME = { qicondensation: 'Qi Condensation', foundation: 'Foundation Establishment', refinement: 'Spirit Refinement', yangspirit: 'Yang Spirit' };
const ELIXIR_ORDER = ['none', 'lesser', 'proper', 'superior'];

/** What the folk teaching (and the true law, before flips) says a vein does. */
export function folkVein(veinElement, element) {
  if (!veinElement) return 'neutral';
  if (veinElement === element) return 'matching';
  const v = PHASE[veinElement];
  const e = PHASE[element];
  if (!v || !e) return 'neutral'; // Void and Light veins only feed their own
  if (v === e || GENERATES[v] === e) return 'matching';
  if (OVERCOMES[v] === e) return 'opposed';
  return 'neutral';
}

/** What a vein of one element really does for a cultivator of another, in this world. */
export function veinRelation(world, veinElement, element) {
  const folk = folkVein(veinElement, element);
  if (folk === 'neutral' || veinElement === element) return folk;
  const flips = world.laws.find((l) => l.id === 'veins').params.flipped;
  const flipped = flips.some(([v, e]) => v === PHASE[veinElement] && e === PHASE[element]);
  return flipped ? (folk === 'matching' ? 'opposed' : 'matching') : folk;
}

export function breakthroughEffects(world, s, T = DEFAULT_TUNING) {
  const law = Object.fromEntries(world.laws.map((l) => [l.id, l.params]));
  const parts = {};
  const year = s.year ?? 0;

  // Tides: near the element's true peak it helps; at the opposite term it hurts.
  const peak = law.tides.peaks[s.element];
  const dist = Math.min((s.term - peak + 24) % 24, (peak - s.term + 24) % 24);
  const w = T['effect.tideWindow'];
  parts.tide = dist <= w ? law.tides.strength : dist >= 12 - w ? -law.tides.strength : 0;

  // Veins: the folk relation, unless this world flips it.
  const vein = veinRelation(world, s.veinElement, s.element);

  if (law.longTide) {
    const q = Math.floor((((law.longTide.year + year) % law.longTide.period) * 4) / law.longTide.period);
    parts.longTide = q === 1 ? law.longTide.strength : q === 3 ? -law.longTide.strength : 0;
  }
  if (law.comet && (((year - law.comet.next) % law.comet.period) + law.comet.period) % law.comet.period === 0) {
    parts.comet = law.comet.effect === 'blessed' ? T['effect.comet'] : law.comet.effect === 'cursed' ? -T['effect.comet'] : 0;
  }
  if (law.bonds) {
    const r = law.bonds.rule;
    parts.bonds =
      r === 'kin nearby' ? (s.kin ? T['effect.kinNearby'] : 0)
      : r === 'solitude' ? (s.protector || s.kin || s.twin ? -T['effect.solitude'] : 0)
      : r === 'twin breakthroughs' ? (s.twin ? T['effect.twin'] : 0)
      : s.protector && GENERATES[PHASE[s.protector]] === PHASE[s.element] ? T['effect.generatingProtector'] : 0;
  }
  if (law.inversion && s.emotion) parts.inversion = law.inversion.pairs.some(([e, m]) => e === s.element && m === s.emotion) ? T['effect.inversion'] : 0;
  if (law.graves && s.deathGround) parts.graves = law.graves.favoured.includes(s.element) ? T['effect.graves'] : law.graves.harmed.includes(s.element) ? -T['effect.graves'] : 0;

  // Elixirs: the right three herbs, or the potency is lost.
  let elixirCap = 'superior';
  const name = CROSSING_NAME[s.crossing];
  if (s.recipe && name) {
    const truth = (law.elixirs ?? world.teaching).recipes[name];
    const right = s.recipe.filter((h) => truth.includes(h)).length;
    elixirCap = right === 3 ? 'superior' : right === 2 ? 'lesser' : 'none';
  }

  // Capacity: room at the top.
  const fivePhase = FIVE.every((e) => Object.keys(s.roots ?? {}).some((r) => PHASE[r] === e));
  const room = s.crossing === 'yangspirit' ? law.capacity.yang : s.crossing === 'returnvoid' ? law.capacity.void : Infinity;
  const noRoom = (s.occupants ?? 0) >= room && !(fivePhase && law.fivePhase?.fate === 'unbounded');

  let total = 0;
  for (const v of Object.values(parts)) total += v;
  return {
    world: total,
    parts,
    vein,
    elixirCap,
    noRoom,
    voidLight: law.voidLight?.rule ?? 'always clash',
    noDeviation: fivePhase && law.fivePhase?.fate === 'unshakable',
  };
}

/** Apply a world's laws to a breakthrough candidate. */
export function applyLaws(world, candidate, s, T = DEFAULT_TUNING) {
  const e = breakthroughEffects(world, { roots: candidate.roots, element: candidate.method, ...s }, T);
  const quality = candidate.elixir ?? 'proper';
  const elixir = quality === 'blood' || ELIXIR_ORDER.indexOf(quality) <= ELIXIR_ORDER.indexOf(e.elixirCap) ? quality : e.elixirCap;
  const lawScale = T[`effect.lawScale.${s.crossing}`] ?? 100;
  return { ...candidate, world: e.world, vein: e.vein, elixir, noRoom: e.noRoom, voidLight: e.voidLight, noDeviation: e.noDeviation, lawScale };
}

const isMain = typeof process !== 'undefined' && process.argv?.[1] && import.meta.url.endsWith(process.argv[1].split('/').pop()); // safe in a browser
if (isMain) {
  const { distribution } = await import('./breakthrough.mjs');
  const seeds = process.argv.length > 2 ? process.argv.slice(2).map((s) => (/^\d+$/.test(s) ? Number(s) : s)) : ['Crimson Winter', 'Moon Crane', 'Ashen Peak'];
  const worlds = seeds.map((seed) => generateLaws(seed));
  for (const w of worlds) {
    console.log(`\n### World seed: "${w.seed}"\n`);
    console.log('| Family | Law | Speed of evidence | Common teaching wrong? |');
    console.log('|---|---|---|---|');
    for (const l of w.laws) console.log(`| ${l.core ? '**Core** · ' : ''}${l.family} | ${describeLaw(l, w)} | ${l.signal} | ${l.contradictsFolk ? '**yes**' : ''} |`);
    const taught = asTaught(w).filter((l) => !l.folk.startsWith('('));
    console.log(`\nNo law, so the teaching is true: ${taught.map((l) => `"${l.folk}"`).join(' ')}`);
  }

  // One attempt, done exactly as the classics say, in every world.
  const candidate = { roots: { water: 2 }, method: 'water' };
  console.log('\n### The same textbook attempt in each world\n');
  console.log("Double Water root, Qi Condensation 9 -> Foundation, at the Winter Solstice (the almanac's Water peak), on a Metal vein (Metal generates Water), with the classic elixir recipe, no protector.\n");
  console.log('| World | Law effects | Vein (true) | Elixir (true) | Advance | **Death** |');
  console.log('|---|---|---|---|---:|---:|');
  for (const w of worlds) {
    const s = { crossing: 'foundation', term: 21, year: 0, veinElement: 'metal', recipe: w.teaching.recipes['Foundation Establishment'] };
    const e = breakthroughEffects(w, { roots: candidate.roots, element: candidate.method, ...s });
    const c = applyLaws(w, candidate, s);
    const d = distribution(c, 'foundation');
    const parts = Object.entries(e.parts).filter(([, v]) => v).map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${v}`).join(', ') || 'none';
    console.log(`| "${w.seed}" | ${parts} | ${c.vein} | ${c.elixir} | ${Math.round(d.advanced)}% | **${Math.round(d.death)}%** |`);
  }
}
