// The house's ledger (docs/17 §2.4): the record of a house as one of its own kept it. The facts
// are the chronicle's: who led it and how each came and went, its wars by foe, the houses its
// people married into, those who broke away, its great moments. The writer is a real person of
// the house, the one who kept its records (its archivist), else its former head, else its eldest;
// what they felt for the people in it (bonds.ts) is what slants a telling. A model may tell it in
// the writer's voice (src/ai/story.ts); the simulation fixes every fact and every feeling.

import type { ChronicleEvent, Person, World } from './types.ts';
import { REALM_NAMES } from './types.ts';
import type { LedgerFacts, LedgerHead, LedgerWar, LedgerWriter } from '../contracts/screens.ts';
import { t, type Tuning, DEFAULT_SIM_TUNING } from './tuning.ts';
import { age, fullName, members } from './people.ts';
import { relationKind } from './projection.ts';
import { regard } from './bonds.ts';
import { isBlood } from './lineage.ts';
import { marksOf } from './news/marks.ts';

/** How each way of coming to the seat reads in the ledger. */
const CAME: Record<string, string> = {
  founded: 'founded the house',
  succession: 'succeeded',
  'succession.heir': 'named heir',
  'succession.elected': 'chosen by the elders',
  'succession.regent': 'held it as regent',
  'succession.inlaw': 'married into the house',
  'succession.annexation': 'married in from another house',
  'succession.outsider': 'came from outside the house',
  'succession.yield': 'the head gave it up to them',
  coup: 'seized it',
  'challenge.won': 'won it in a challenge',
  schism: 'broke away and founded the house',
};

/** The events that seat a new head, and how the one before them left it ('died': by their death). */
const ENDS: Record<string, string> = {
  founded: '',
  schism: '',
  succession: 'died',
  'succession.heir': 'died',
  'succession.elected': 'died',
  'succession.yield': 'gave up the seat',
  coup: 'overthrown',
  'challenge.won': 'beaten in a challenge',
};

/** How the ledger says what someone is, so a telling need not guess. */
const sexOf = (p: Person): 'man' | 'woman' => (p.female ? 'woman' : 'man');

/** The house's events, in time. */
const ofHouse = (w: World, house: number): ChronicleEvent[] => w.chronicle.filter((e) => e.factions.includes(house));

/** The house's record as its own keeper of records knew it; null if there is no such house. */
export function ledgerFacts(w: World, house: number, T: Tuning = DEFAULT_SIM_TUNING): LedgerFacts | null {
  const f = w.factions[house];
  if (!f) return null;
  const name = (id: number) => (id >= 0 && w.factions[id] ? w.factions[id].name : '');
  const person = (id: number) => (id >= 0 && w.people[id] ? fullName(w.people[id]) : '');
  const realm = (p: Person | undefined) => (p && p.realm > 0 ? REALM_NAMES[p.realm] : null);
  const sex = (p: Person) => sexOf(p);
  const marks = (p: Person) => marksOf(w, T, p).map((m) => m.label).slice(0, t(T, 'ledger.marks'));
  const ours = ofHouse(w, house);

  // How it began.
  const born = ours.find((e) => (e.kind === 'founded' || e.kind === 'schism') && e.factions[0] === house);
  const founded = born ? { year: born.year, by: person(born.people[0]), splitFrom: born.kind === 'schism' ? name(born.factions[1]) || null : null } : null;

  // Its heads, in order: each one's coming, and how it ended. Each of these events seats a new
  // head (people[0]) in place of the one before (people[1]); the details that follow a succession
  // say what kind of head came.
  const heads: (LedgerHead & { id: number })[] = [];
  const deathOf = new Map<number, ChronicleEvent>();
  for (const e of w.chronicle) if (e.kind.startsWith('death.') && e.people.length) deathOf.set(e.people[0], e);
  const died = (id: number, by: number) => {
    const d = deathOf.get(id);
    return d && d.year <= by ? `died (${d.kind.slice(6)})` : null;
  };
  for (const e of ours) {
    if (e.factions[0] !== house) continue;
    const ends = ENDS[e.kind];
    if (ends !== undefined) {
      const prev = heads[heads.length - 1];
      if (prev && prev.to === null) {
        prev.to = e.year;
        prev.ended = (e.kind === 'challenge.won' && died(prev.id, e.year)) || (ends === 'died' ? died(prev.id, e.year) ?? 'left the seat' : ends);
      }
      if (!prev && ends && e.people[1] >= 0 && w.people[e.people[1]]) {
        const before = w.people[e.people[1]];
        heads.push({ id: before.id, name: fullName(before), sex: sex(before), from: null, to: e.year, came: 'held it before the record', ended: ends === 'died' ? died(before.id, e.year) ?? 'left the seat' : ends, realm: realm(before), marks: marks(before) });
      }
      const p = w.people[e.people[0]];
      if (p) heads.push({ id: p.id, name: fullName(p), sex: sex(p), from: e.year, to: null, came: CAME[e.kind] ?? 'succeeded', ended: null, realm: realm(p), marks: marks(p) });
    } else if (CAME[e.kind] && heads.length && heads[heads.length - 1].id === e.people[0]) {
      heads[heads.length - 1].came = CAME[e.kind];
    }
  }
  if (f.leader >= 0 && heads[heads.length - 1]?.id !== f.leader) {
    const p = w.people[f.leader];
    const prev = heads[heads.length - 1];
    if (prev && prev.to === null) prev.ended = died(prev.id, w.year) ?? 'left the seat';
    heads.push({ id: p.id, name: fullName(p), sex: sex(p), from: null, to: null, came: prev ? 'came after' : 'held it before the record', ended: null, realm: realm(p), marks: marks(p) });
  }
  const last = heads[heads.length - 1];
  if (last && last.to === null && last.id !== f.leader) last.ended = died(last.id, w.year);

  // Wars by foe.
  const wars = new Map<number, LedgerWar>();
  const war = (foe: number, year: number) => {
    let x = wars.get(foe);
    if (!x) wars.set(foe, (x = { foe: name(foe), first: year, last: year, times: 0, won: 0, lost: 0, fell: 0, took: 0, gave: 0 }));
    x.last = Math.max(x.last, year);
    return x;
  };
  for (const e of ours) {
    const [a, d] = e.factions;
    const foe = a === house ? d : a;
    if (foe === undefined || foe < 0 || foe === house) continue;
    if (e.kind === 'war.declared') war(foe, e.year).times++;
    else if (!wars.has(foe)) continue;
    else if (e.kind === 'battle.won') a === house ? war(foe, e.year).won++ : war(foe, e.year).lost++;
    else if (e.kind === 'battle.lost') a === house ? war(foe, e.year).lost++ : war(foe, e.year).won++;
    else if (e.kind === 'death.battle' && a === house) war(foe, e.year).fell++;
    else if (e.kind === 'county.taken') a === house ? war(foe, e.year).took++ : war(foe, e.year).gave++;
  }
  const warList = [...wars.values()].filter((x) => x.times > 0 && x.foe).sort((x, y) => y.times - x.times || y.won + y.lost - (x.won + x.lost) || x.first - y.first).slice(0, t(T, 'ledger.wars'));

  // The houses its people married into, and its allies now.
  const married = new Map<number, number>();
  for (const e of ours) if (e.kind === 'marriage') for (const g of e.factions) if (g !== house && g >= 0) married.set(g, (married.get(g) ?? 0) + 1);
  const marriedInto = [...married.entries()].filter(([g]) => name(g)).sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, t(T, 'ledger.marriages')).map(([g, n]) => ({ house: name(g), marriages: n }));
  const now = { war: [] as string[], feud: [] as string[] };
  const allies: string[] = [];
  for (const g of w.factions) {
    if (g.id === house || g.ended >= 0) continue;
    const k = relationKind(w, house, g.id, T);
    if (k === 'war') now.war.push(g.name);
    else if (k === 'feud') now.feud.push(g.name);
    else if (k === 'alliance') allies.push(g.name);
  }

  // Those who broke away from it.
  const splits = ours.filter((e) => e.kind === 'schism' && e.factions[1] === house).map((e) => ({ year: e.year, by: person(e.people[0]), founded: name(e.factions[0]) }));

  // Its great moments, one of each kind, the most notable first, told in time.
  const told = /^(war\.declared|battle\.|county\.taken|death\.battle|succession|coup$|founded|schism|marriage|archivist|policy|turned\.out|left\.|journey\.|recruit|expand)/;
  const seen = new Set<string>();
  const moments: { year: number; text: string }[] = [];
  for (const e of ours.filter((e) => e.notability >= t(T, 'story.minNotability') && !told.test(e.kind)).sort((x, y) => y.notability - x.notability || y.year - x.year)) {
    const kind = e.kind.split('.')[0];
    if (seen.has(kind)) continue;
    seen.add(kind);
    moments.push({ year: e.year, text: e.text });
    if (moments.length >= t(T, 'ledger.moments')) break;
  }
  moments.sort((x, y) => x.year - y.year);

  const own = members(w, house);
  const best = own.reduce<Person | null>((b, p) => (!b || p.realm > b.realm || (p.realm === b.realm && p.layer > b.layer) ? p : b), null);

  return {
    house: f.name,
    kind: f.kind === 'sect' || f.kind === 'mercenary' ? f.kind : 'family',
    year: w.year,
    seat: f.seat >= 0 ? w.geo.counties[f.seat].name : null,
    people: own.length,
    counties: w.counties.filter((c) => c.owner === house).length,
    founded,
    heads: heads.map(({ id: _, ...h }) => h),
    wars: warList,
    marriedInto,
    allies,
    splits,
    moments,
    strongest: best && best.realm > 0 ? { name: fullName(best), sex: sex(best), realm: REALM_NAMES[best.realm] } : null,
    now,
    writer: ledgerWriter(w, house, heads.map((h) => h.id), T),
  };
}

/**
 * Who kept the house's ledgers, among the living, for the record runs to this year: the last of its
 * keepers of records who is not its head now, else the head before the present one, else its eldest
 * grown member. What they felt slants the telling.
 */
function ledgerWriter(w: World, house: number, headIds: number[], T: Tuning): LedgerWriter | null {
  const f = w.factions[house];
  const here = (id: number) => id >= 0 && id !== f.leader && !!w.people[id] && w.people[id].died < 0 && w.people[id].faction === house;
  const keepers = w.chronicle.filter((e) => e.kind === 'archivist' && e.factions[0] === house && here(e.people[0]));
  const keeper = keepers.length ? keepers[keepers.length - 1] : null;
  const before = headIds.length >= 2 ? headIds[headIds.length - 2] : -1;
  let writer: Person | undefined;
  let role: LedgerWriter['role'] = 'keeper of the records';
  let since: number | null = null;
  if (keeper) {
    writer = w.people[keeper.people[0]];
    since = keeper.year;
  } else if (here(f.archivist)) {
    writer = w.people[f.archivist];
  } else if (here(before)) {
    writer = w.people[before];
    role = 'former head';
  } else {
    const grown = members(w, house).filter((p) => p.id !== f.leader && age(w, p) >= t(T, 'life.adultAge'));
    writer = grown.sort((a, b) => a.born - b.born || a.id - b.id)[0];
    role = 'elder';
  }
  if (!writer) return null;
  const me = writer;

  // Whom they held dear or in awe, among the house's heads and strongest; whom they resent.
  const near = new Set<number>([...headIds, ...members(w, house).filter((p) => p.realm >= 2).map((p) => p.id)]);
  near.delete(me.id);
  const felt = [...near]
    .map((id) => w.people[id])
    .filter((p): p is Person => !!p)
    .map((p) => ({ p, r: regard(w, me, p, T) }));
  const admired = felt
    .filter((x) => x.r.affection + x.r.respect >= t(T, 'ledger.admireAbove'))
    .sort((a, b) => b.r.affection + b.r.respect - (a.r.affection + a.r.respect) || a.p.id - b.p.id)
    .slice(0, t(T, 'ledger.admired'))
    .map((x) => fullName(x.p));
  // Whom they resent: those near whom they feel wronged by or hold in contempt, and the people and
  // houses their own memories hold grievances against.
  const over = t(T, 'ledger.resentAbove');
  const grudge = new Map<string, number>();
  const add = (n: string, v: number) => grudge.set(n, (grudge.get(n) ?? 0) + v);
  for (const x of felt) {
    const v = Math.max(x.r.resentment, -(x.r.affection + x.r.respect) >> 1);
    if (v >= over) add(fullName(x.p), v);
  }
  const byPerson = new Map<number, number>();
  const byHouse = new Map<number, number>();
  for (const m of me.memories) {
    if (m.weight >= 0) continue;
    if (m.person >= 0) byPerson.set(m.person, (byPerson.get(m.person) ?? 0) - m.weight);
    if (m.faction >= 0 && m.faction !== house) byHouse.set(m.faction, (byHouse.get(m.faction) ?? 0) - m.weight);
  }
  for (const [g, v] of byHouse) if (v >= over && w.factions[g]) add(w.factions[g].name, v);
  for (const [id, v] of byPerson) if (v >= over && w.people[id] && !near.has(id)) add(fullName(w.people[id]), v);
  const resented = [...grudge.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, t(T, 'ledger.resented'))
    .map(([n]) => n);

  const wed = w.chronicle.find((e) => e.kind === 'marriage' && e.people.includes(me.id));
  const spouse = wed ? w.people[wed.people[0] === me.id ? wed.people[1] : wed.people[0]] : undefined;
  return {
    name: fullName(me),
    role,
    sex: sexOf(me),
    age: age(w, me),
    bornInto: me.bornInto >= 0 && w.factions[me.bornInto] ? w.factions[me.bornInto].name : null,
    married: wed && spouse ? { year: wed.year, to: fullName(spouse), sex: sexOf(spouse) } : null,
    since,
    realm: me.realm > 0 ? REALM_NAMES[me.realm] : null,
    marks: marksOf(w, T, me).map((m) => m.label).slice(0, t(T, 'ledger.marks')),
    blood: f.kind === 'family' ? isBlood(w, me, f) : true,
    admired,
    resented,
  };
}
