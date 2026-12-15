// World creation: geography, laws, counties, veins, and the founding factions
// and people. After this, nothing is placed by hand: history comes from step().

import type { Geography } from '../contracts/map.ts';
import type { CountyState, Element, Faction, FactionKind, Person, Realm, Vein, World } from './types.ts';
import { REALM_KEYS } from './types.ts';
import { generatePlaceholderGeography } from './geo/placeholder.ts';
import { cursor, div, str32, clamp, rand, type Cursor } from './util.ts';
import { surname, sectName, companyName } from './names.ts';
import { DEFAULT_SIM_TUNING, t, type Tuning } from './tuning.ts';
import { ELEMENTS, newPerson, marry, rollRoots, rollPersonality, inheritPersonality, lifespanFor } from './people.ts';
import { raiseBeliefs } from './knowledge.ts';
import { seedTreasures } from './treasures.ts';
// @ts-ignore: plain JavaScript modules
import { generateLaws } from '../../tools/laws.mjs';
// @ts-ignore
import { buildArchive } from '../../tools/knowledge.mjs';

export interface WorldOptions {
  geography?: Geography;
  tuning?: Tuning;
}

const COLOURS = ['#b0413e', '#3e6db0', '#4f8f4a', '#c08a2e', '#7a4fa0', '#2e9c9c', '#a05a2c', '#5c6b7a', '#c25b8a', '#6f8f2e', '#2e4f8f', '#8f2e4f', '#d0a040', '#40a0d0', '#7f7f3f', '#3f7f6f', '#9f5f9f', '#5f9f5f', '#af6f3f', '#3f5faf'];

function veinElementFor(w: World, T: Tuning, county: number): Element {
  const g = w.geo.counties[county];
  const kinds = g.landmarks.map((id) => w.geo.landmarks.find((l) => l.id === id)!.kind);
  const c = cursor(w.seed, 'VEIN/element', county);
  const options: Element[] = [];
  if (kinds.includes('volcano')) options.push('fire', 'fire', 'fire');
  if (kinds.includes('hot_spring')) options.push('fire', 'water');
  if (kinds.includes('waterfall') || g.river >= t(T, 'vein.waterRiver') || g.coastal) options.push('water');
  if (kinds.includes('peak')) options.push('metal', 'light');
  if (kinds.includes('cave') || kinds.includes('gorge')) options.push('earth', 'void');
  if (kinds.includes('ancient_forest') || g.forest >= t(T, 'vein.woodForest')) options.push('wood', 'wood');
  if (g.relief >= t(T, 'vein.highRelief')) options.push('metal', 'earth', 'thunder');
  if (g.temperature < t(T, 'vein.iceBelow')) options.push('ice', 'ice');
  if (g.biome === 'grassland') options.push('wind', 'earth');
  options.push(c.pick(ELEMENTS));
  return c.pick(options);
}

function placeVeins(w: World, T: Tuning): void {
  for (const county of w.counties) {
    const g = w.geo.counties[county.id];
    const c = cursor(w.seed, 'VEIN', county.id);
    const chance = Math.min(t(T, 'vein.maxChance'), t(T, 'vein.baseChance') + g.relief * t(T, 'vein.perRelief') + g.landmarks.length * t(T, 'vein.perLandmark'));
    if (!c.chance(chance)) continue;
    const grade = c.weighted([1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => [g, t(T, `vein.grade${g}`)]));
    const vein: Vein = { county: county.id, element: veinElementFor(w, T, county.id), grade };
    county.veins.push(vein);
  }
}

const countyValue = (w: World, T: Tuning, id: number) => w.geo.counties[id].fertility + w.counties[id].veins.reduce((a, v) => a + v.grade * v.grade * t(T, 'vein.worth'), 0);

/** A number drawn between a tuned least and most: `${id}Min`..`${id}Max`. */
const span = (c: Cursor, T: Tuning, id: string) => c.range(t(T, `${id}Min`), t(T, `${id}Max`));
/** A chance that draws nothing when it is certain either way. */
const maybe = (c: Cursor, pct: number) => pct >= 100 || (pct > 0 && c.chance(pct));

/** A starting member of a sect or company rank (`world.<rank>.*`): sex, layer and age, then whether they follow the seat's element. */
function member(w: World, T: Tuning, c: Cursor, f: Faction, sn: string, rank: string, county: number, lean: Element | null, leanPercent: number): Person {
  const female = c.chance(t(T, `world.${rank}.femalePercent`));
  const layer = span(c, T, `world.${rank}.layer`);
  const ageYears = span(c, T, `world.${rank}.age`);
  return founder(w, T, f, sn, female, t(T, `world.${rank}.realm`) as Realm, layer, ageYears, county, maybe(c, leanPercent) ? lean : null);
}

function newFaction(w: World, kind: FactionKind, name: string, seat: number, founded: number): Faction {
  const id = w.factions.length;
  const f: Faction = {
    id,
    name,
    kind,
    founded,
    ended: -1,
    endReason: '',
    parent: -1,
    leader: -1,
    succession: kind === 'family' ? 'eldest' : kind === 'sect' ? 'strongest' : 'strongest',
    seat,
    stones: 0,
    grain: 0,
    colour: COLOURS[id % COLOURS.length],
    archive: { tides: {}, inheritance: null, veins: {} },
    archivist: -1,
    relations: {},
    lastDecision: null,
    isPlayer: false,
  };
  w.factions.push(f);
  if (seat >= 0) w.counties[seat].owner = id;
  return f;
}

/** A founder or member of a starting faction, with a believable past at their realm. */
function founder(w: World, T: Tuning, f: Faction | null, sn: string, female: boolean, realm: Realm, layer: number, ageYears: number, county: number, lean: Element | null): Person {
  const roots = realm >= 2 ? rollRoots(w, T, lean, 'founder', w.people.length) : {};
  const p = newPerson(w, T, { surname: sn, female, born: w.year - ageYears, faction: f ? f.id : -1, county, roots, realm, layer });
  if (realm >= 2 && !p.method) {
    p.roots = { [lean ?? 'earth']: 1 };
    p.rooted = true;
    p.method = lean ?? 'earth';
  }
  p.lifespan = Math.max(p.lifespan, ageYears + t(T, 'world.founderLifeLeft') + cursor(w.seed, 'FOUNDER/life', p.id).range(0, div(t(T, `lifespan.${REALM_KEYS[realm]}`), t(T, 'world.founderLifeSpread'))));
  return p;
}

/** The past a founder lived: years at each realm below their own (for their beliefs). */
export function pastHistory(T: Tuning, p: Person, ageYears: number): [string, number][] {
  if (p.realm < 2) return [['body', Math.max(0, ageYears - t(T, 'cultivation.bodyFromAge'))]];
  const spans: [string, number][] = [];
  const qiFrom = t(T, 'cultivation.qiFromAge');
  let left = Math.max(1, ageYears - qiFrom);
  const share = [0, 0, 1, 2, 3, 4, 5].slice(2, p.realm + 1); // weights for qi..current
  const total = share.reduce((a, b) => a + b, 0);
  for (let r = 2; r <= p.realm; r++) {
    const years = r === p.realm ? left : div((ageYears - qiFrom) * share[r - 2], total);
    spans.push([REALM_KEYS[r], Math.max(0, years)]);
    left -= years;
  }
  return spans;
}

function seedArchive(w: World, T: Tuning, f: Faction, years: number, zeal: number): void {
  const people = w.people.filter((p) => p.faction === f.id && p.realm >= 2);
  const counts = new Map<string, number>();
  for (const p of people) counts.set(REALM_KEYS[p.realm], (counts.get(REALM_KEYS[p.realm]) ?? 0) + 1);
  const members = [...counts.entries()].map(([realm, count]) => ({ realm, count: Math.max(1, div(count * t(T, 'world.archiveShare'), 100)) }));
  const held = [...new Set(w.counties.filter((c) => c.owner === f.id).flatMap((c) => c.veins.map((v) => v.element)))];
  const elements = [...new Set(people.map((p) => p.method).filter((e): e is Element => !!e))];
  elements.forEach((el, i) => {
    const a = buildArchive(w.laws, { id: `${f.id}/${el}`, years, zeal, birthsPerYear: i === 0 ? 1 : 0, members, veins: held }, el);
    f.archive.tides[el] = a.tides;
    if (i === 0) f.archive.inheritance = a.inheritance;
    for (const v of held) f.archive.veins[`${v}/${el}`] = a.veins[v];
  });
  if (!f.archive.inheritance) f.archive.inheritance = buildArchive(w.laws, { id: `${f.id}/births`, years, zeal, birthsPerYear: 1, members: [], veins: [] }, 'earth').inheritance;
}

export function createWorld(seedText: string | number, options: WorldOptions = {}): World {
  const T = options.tuning ?? DEFAULT_SIM_TUNING;
  const seed = typeof seedText === 'number' ? seedText >>> 0 : str32(seedText);
  const geo = options.geography ?? generatePlaceholderGeography(seed);
  const adjacency: number[][] = geo.counties.map(() => []);
  for (const e of geo.edges) {
    adjacency[e.a].push(e.b);
    adjacency[e.b].push(e.a);
  }
  for (const list of adjacency) list.sort((a, b) => a - b);
  const w: World = {
    seed,
    seedText: String(seedText),
    year: 0,
    tick: 0,
    laws: generateLaws(seedText),
    geo,
    adjacency,
    counties: geo.counties.map((c): CountyState => ({ id: c.id, owner: -1, mortals: c.area * c.fertility * t(T, 'world.mortalsPerCell'), unrest: 0, veins: [], lastRaided: -100, steward: -1 })),
    people: [],
    living: [],
    factions: [],
    chronicle: [],
    hashes: [],
    stats: {},
  };
  placeVeins(w, T);
  const c = cursor(seed, 'WORLD/factions');
  const free = (id: number) => w.counties[id].owner < 0;
  const byValue = (ids: number[]) => ids.slice().sort((a, b) => countyValue(w, T, b) - countyValue(w, T, a) || a - b);

  // ---- sects: one per circuit to start with, on its best ground
  const sects: { f: Faction; years: number }[] = [];
  for (let s = 0; s < t(T, 'world.sects'); s++) {
    const region = w.geo.regions[s % w.geo.regions.length];
    const seat = byValue(region.counties.filter(free))[0];
    if (seat === undefined) continue;
    const years = c.range(t(T, 'world.sectAgeMin'), t(T, 'world.sectAgeMax'));
    const f = newFaction(w, 'sect', sectName(seed, s), seat, -years);
    // Most sects follow the strongest; some keep a named heir; a few let the elders choose.
    const custom = rand(seed, 'WORLD/sect-succession', s) % 100;
    if (custom < t(T, 'succession.sectHeirPercent')) f.succession = 'heir';
    else if (custom < t(T, 'succession.sectHeirPercent') + t(T, 'succession.sectCouncilPercent')) f.succession = 'council';
    for (const nb of byValue(adjacency[seat].filter(free)).slice(0, span(c, T, 'world.sect.extraCounties'))) w.counties[nb].owner = f.id;
    const lean = w.counties[seat].veins[0]?.element ?? null;
    const master = member(w, T, c, f, surname(seed, 'sect', s, 0), 'master', seat, lean, t(T, 'world.master.leanPercent'));
    f.leader = master.id;
    const elders = span(c, T, 'world.elder.count');
    for (let i = 0; i < elders; i++) member(w, T, c, f, surname(seed, 'sect', s, 'e', i), 'elder', seat, lean, t(T, 'world.elder.leanPercent'));
    const inner = span(c, T, 'world.inner.count');
    for (let i = 0; i < inner; i++) member(w, T, c, f, surname(seed, 'sect', s, 'i', i), 'inner', seat, lean, t(T, 'world.inner.leanPercent'));
    const outer = span(c, T, 'world.outer.count');
    for (let i = 0; i < outer; i++) member(w, T, c, f, surname(seed, 'sect', s, 'o', i), 'outer', seat, lean, t(T, 'world.outer.leanPercent'));
    f.stones = span(c, T, 'world.sect.stones');
    sects.push({ f, years });
  }

  // ---- families: one county each, spread out
  const families: { f: Faction; years: number }[] = [];
  for (let k = 0; k < t(T, 'world.families'); k++) {
    const options = w.counties.filter((cs) => free(cs.id) && adjacency[cs.id].every((nb) => w.counties[nb].owner < 0 || w.factions[w.counties[nb].owner].kind !== 'family')).map((cs) => cs.id);
    const pool = options.length ? options : w.counties.filter((cs) => free(cs.id)).map((cs) => cs.id);
    if (!pool.length) break;
    const seat = c.pick(byValue(pool).slice(0, Math.max(t(T, 'world.family.seatChoices'), div(pool.length * t(T, 'world.family.seatBestPercent'), 100))));
    const sn = surname(seed, 'family', k);
    const years = c.range(t(T, 'world.familyAgeMin'), t(T, 'world.familyAgeMax'));
    // Two families of one surname are told apart by their seat, as founded families are (life.ts).
    const plain = `${sn} family`;
    const f = newFaction(w, 'family', w.factions.some((x) => x.name === plain) ? `${plain} of ${w.geo.counties[seat].name}` : plain, seat, -years);
    const lean = c.pick(ELEMENTS);
    const headFemale = c.chance(t(T, 'world.head.femalePercent'));
    const high = c.chance(t(T, 'world.head.highPercent')) ? 'high' : 'low';
    const headAge = span(c, T, `world.head.${high}Age`);
    const head = founder(w, T, f, sn, headFemale, t(T, `world.head.${high}Realm`) as Realm, span(c, T, `world.head.${high}Layer`), headAge, seat, lean);
    f.leader = head.id;
    f.founder = head.id;
    head.bornInto = head.raisedIn = f.id;
    const spouse = founder(w, T, f, surname(seed, 'family', k, 'spouse'), !headFemale, (c.chance(t(T, 'world.spouse.cultivatorPercent')) ? t(T, 'world.spouse.realm') : 0) as Realm, span(c, T, 'world.spouse.layer'), headAge - span(c, T, 'world.spouse.younger'), seat, null);
    marry(w, head, spouse);
    const kids = span(c, T, 'world.kids.count');
    for (let i = 0; i < kids; i++) {
      const youngest = t(T, 'world.kids.ageMin');
      const kidAge = c.range(youngest, Math.max(youngest + 1, Math.min(headAge - t(T, 'world.kids.parentAgeMin'), t(T, 'world.kids.ageMax'))));
      const kid = newPerson(w, T, {
        surname: sn,
        female: c.chance(t(T, 'world.kids.femalePercent')),
        born: w.year - kidAge,
        faction: f.id,
        county: seat,
        father: headFemale ? spouse.id : head.id,
        mother: headFemale ? head.id : spouse.id,
        roots: rollRoots(w, T, lean, 'familykid', k, i),
        realm: 2,
        layer: clamp(div(kidAge, t(T, 'world.kids.yearsPerLayer')), 1, t(T, 'layers.qi')),
        personality: inheritPersonality(w, T, head.personality, spouse.personality, 'familykid', k, i),
      });
      kid.lifespan = Math.max(kid.lifespan, kidAge + t(T, 'world.kids.lifeLeft'));
      if (!kid.rooted) {
        kid.roots = { [lean]: 1 };
        kid.rooted = true;
        kid.method = lean;
      }
    }
    f.stones = span(c, T, 'world.family.stones');
    families.push({ f, years });
  }

  // ---- mercenary companies: landless, a captain and a band
  for (let k = 0; k < t(T, 'world.companies'); k++) {
    const f = newFaction(w, 'mercenary', companyName(seed, k), -1, -span(c, T, 'world.companyAge'));
    const county = c.below(w.counties.length);
    const captainFemale = c.chance(t(T, 'world.captain.femalePercent'));
    const captainRealm = (c.chance(t(T, 'world.captain.highPercent')) ? t(T, 'world.captain.highRealm') : t(T, 'world.captain.lowRealm')) as Realm;
    const captain = founder(w, T, f, surname(seed, 'company', k), captainFemale, captainRealm, span(c, T, 'world.captain.layer'), span(c, T, 'world.captain.age'), county, null);
    f.leader = captain.id;
    const band = span(c, T, 'world.band.count');
    for (let i = 0; i < band; i++) member(w, T, c, f, surname(seed, 'company', k, i), 'band', county, null, 0);
    f.stones = span(c, T, 'world.company.stones');
  }

  // ---- rogue cultivators
  for (let k = 0; k < t(T, 'world.rogues'); k++) {
    const high = c.chance(t(T, 'world.rogue.highPercent')) ? 'high' : 'low';
    const female = c.chance(t(T, 'world.rogue.femalePercent'));
    const layer = span(c, T, `world.rogue.${high}Layer`);
    const ageYears = span(c, T, `world.rogue.${high}Age`);
    founder(w, T, null, surname(seed, 'rogue', k), female, t(T, `world.rogue.${high}Realm`) as Realm, layer, ageYears, c.below(w.counties.length), null);
  }

  // ---- what everyone believes, grown from their faction's records and their own past
  for (const { f, years } of [...sects, ...families]) seedArchive(w, T, f, years, w.people[f.leader].personality.zeal);
  for (const p of w.people) raiseBeliefs(w, T, p, pastHistory(T, p, w.year - p.born));
  seedTreasures(w, T);
  return w;
}

export { lifespanFor, rollPersonality };
