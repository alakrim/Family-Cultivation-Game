// The world scroll (docs/17 §2): the world as one house knows it, told at the start of a game
// before the house's own story. Pure: reads the world, changes nothing.
//
// Only what the house knows: the land it has walked and heard of, the powers it has heard of and
// how strong it believes them, the greatest names it has heard among the living and the dead,
// and what it cannot settle (reports that disagree, strength it could not read, rumoured
// treasures, houses it cannot size up, houses of which only the name is left). Every fact comes
// from the belief store, the news the house heard, or what its own people see. Nothing from
// the truth of the world.
//
// The facts are fixed here. Words for them come from data/content/scroll.json (`scrollText`),
// or from a language model given the same facts and nothing else (src/ai/scroll.ts).

import type { World } from './types.ts';
import { REALM_NAMES } from './types.ts';
import type { ScrollFacts, ScrollFigure, ScrollMystery, ScrollPower, ScrollText, WorldScroll } from '../contracts/screens.ts';
import { below } from './util.ts';
import { t, type Tuning, DEFAULT_SIM_TUNING } from './tuning.ts';
import { fullName, members } from './people.ts';
import { knowledgeOf, projectFor } from './projection.ts';
import { housesKnownTo, personView } from './views.ts';
import { factionNews } from './news/index.ts';
import { beliefsOf, getBelief } from './knowing/index.ts';
import scroll from '../../data/content/scroll.json' with { type: 'json' };

const KNOWN = 2;
const RUMOURED = 1;
const realmName = (r: number): string | null => (r >= 0 && r < REALM_NAMES.length ? REALM_NAMES[r] : null);

const MYSTERY_ORDER: ScrollMystery['kind'][] = ['contested', 'farBeyond', 'treasure', 'diedFar', 'unnamed', 'unread', 'gone', 'summit'];

/** The facts of the world scroll for `house`: only what it knows. Null if there is no such house. */
export function scrollFacts(w: World, house: number, T: Tuning = DEFAULT_SIM_TUNING): ScrollFacts | null {
  const f = w.factions[house];
  if (!f) return null;
  const geo = w.geo;
  const own = members(w, house);
  const ours = new Set(own.map((p) => p.id));
  const k = knowledgeOf(w, house, T);
  const countyName = (c: number | null | undefined) => (c !== null && c !== undefined && c >= 0 && geo.counties[c] ? geo.counties[c].name : null);
  const houseName = (id: unknown) => (typeof id === 'number' && id >= 0 && w.factions[id] ? w.factions[id].name : null);

  // Home: the seat, or where the head is, or where most of its people are.
  let at = f.seat;
  if (at < 0 && f.leader >= 0 && w.people[f.leader].died < 0) at = w.people[f.leader].county;
  if (at < 0 && own.length) at = own[0].county;
  let home: ScrollFacts['home'] = null;
  if (at >= 0) {
    const c = geo.counties[at];
    const byId = new Map(geo.landmarks.map((l) => [l.id, l]));
    const landmarks = c.landmarks.map((id) => byId.get(id)?.name).filter((n): n is string => !!n).slice(0, t(T, 'scroll.landmarks'));
    home = { county: c.name, circuit: geo.regions[c.region]?.name ?? '', seated: f.seat >= 0, land: c.biome, relief: c.relief, river: c.river, coastal: c.coastal, landmarks };
  }

  // Reach: the circuits where they have walked, home first.
  const perCircuit = new Map<number, number>();
  let walked = 0;
  let heardOf = 0;
  for (let c = 0; c < k.length; c++) {
    if (k[c] >= KNOWN) {
      walked++;
      const r = geo.counties[c].region;
      perCircuit.set(r, (perCircuit.get(r) ?? 0) + 1);
    } else if (k[c] === RUMOURED) heardOf++;
  }
  const homeCircuit = at >= 0 ? geo.counties[at].region : -1;
  const circuits = [...perCircuit.entries()]
    .sort((a, b) => (b[0] === homeCircuit ? 1 : 0) - (a[0] === homeCircuit ? 1 : 0) || b[1] - a[1] || a[0] - b[0])
    .map(([r]) => geo.regions[r]?.name ?? '')
    .filter(Boolean);

  // Powers, strongest first as they reckon it.
  const houses = housesKnownTo(w, house, T).filter((h) => !h.ours);
  const reckoned = (id: number) => {
    const b = getBelief(w, 'faction', house, 'faction', id, 'power');
    return b ? Number(b.value) : -1;
  };
  const powers: ScrollPower[] = houses
    .filter((h) => h.ended !== true)
    .map((h) => ({ h, power: reckoned(h.id) }))
    .sort((a, b) => b.power - a.power || (b.h.strongest.realm ?? -1) - (a.h.strongest.realm ?? -1) || b.h.counties.length - a.h.counties.length || a.h.id - b.h.id)
    .slice(0, t(T, 'scroll.powers'))
    .map(({ h }) => ({
      name: h.name,
      kind: h.kind,
      seat: countyName(h.seat),
      head: h.head?.name ?? null,
      strongest: h.strongest.realm !== null ? realmName(h.strongest.realm) : null,
      farBeyond: h.strongest.farBeyond,
      certainty: h.strongest.certainty,
      holds: h.counties.length,
      relation: h.relation,
    }));

  // Strife between others, as far as they can see it.
  const proj = projectFor(w, house, T);
  const strife: ScrollFacts['strife'] = [];
  for (const r of proj.relations) {
    if (r.a === house || r.b === house || (r.kind !== 'war' && r.kind !== 'alliance')) continue;
    strife.push({ a: w.factions[r.a].name, b: w.factions[r.b].name, kind: r.kind });
  }
  strife.splice(t(T, 'scroll.powers'));

  // The great among the living, and the mysteries that come with them.
  const minRealm = t(T, 'scroll.figureRealm');
  const perKind = t(T, 'scroll.perKind');
  const mysteries: ScrollMystery[] = [];
  const beliefs = beliefsOf(w, 'faction', house);
  const believedDead = new Set(beliefs.filter((b) => b.subjectKind === 'person' && b.aspect === 'dead').map((b) => b.subjectId));
  let summit = -1;
  for (const p of own) if (p.realm > summit) summit = p.realm;
  const living: { id: number; realm: number; far: boolean; certainty: number; year: number; house: string | null; place: string | null }[] = [];
  for (const b of beliefs) {
    if (b.subjectKind !== 'person' || b.aspect !== 'realm' || ours.has(b.subjectId) || believedDead.has(b.subjectId)) continue;
    const realm = Number(b.value);
    const far = realm < 0 || b.extra?.farBeyond === true;
    if (!far && realm > summit) summit = realm;
    living.push({ id: b.subjectId, realm: far ? -1 : realm, far, certainty: b.confidence, year: b.year, house: houseName(b.extra?.faction), place: countyName(b.extra?.county as number | undefined) });
    // Reports that disagree about them.
    const claims = [realm, ...(b.contradictions ?? []).map((c) => Number(c.value))].filter((r, i, all) => r >= 0 && all.indexOf(r) === i);
    if (!far && claims.length > 1) mysteries.push({ kind: 'contested', subject: fullName(w.people[b.subjectId]), place: null, year: b.year, certainty: b.confidence, claims: claims.map((r) => realmName(r)!) });
    if (far) mysteries.push({ kind: 'farBeyond', subject: fullName(w.people[b.subjectId]), place: countyName(b.extra?.county as number | undefined), year: b.year, certainty: b.confidence, claims: [] });
  }
  const marksFor = (id: number) => personView(w, house, id, T)?.marks.map((m) => m.label) ?? [];
  const figures: ScrollFigure[] = living
    .filter((x) => !x.far && x.realm >= minRealm)
    .sort((a, b) => b.realm - a.realm || b.certainty - a.certainty || b.year - a.year || a.id - b.id)
    .slice(0, t(T, 'scroll.figures'))
    .map((x) => ({ name: fullName(w.people[x.id]), house: x.house, realm: realmName(x.realm), farBeyond: false, certainty: x.certainty, year: x.year, place: x.place, marks: marksFor(x.id) }));

  // The great who died, as they heard it; and those whom no one could name.
  const deaths = factionNews(w, house).filter((n) => n.kind.startsWith('death') && (n.farBeyond || n.perceivedRealm >= minRealm) && !ours.has(n.subjectPerson));
  const named = new Set<number>();
  const fallen: ScrollFigure[] = [];
  for (const n of [...deaths].sort((a, b) => b.perceivedRealm - a.perceivedRealm || b.year - a.year || a.id - b.id)) {
    if (n.perceivedRealm > summit) summit = n.perceivedRealm;
    const who = n.subjectPerson;
    if (who >= 0 && w.people[who] && !n.farBeyond) {
      if (named.has(who) || fallen.length >= t(T, 'scroll.fallen')) continue;
      named.add(who);
      fallen.push({ name: fullName(w.people[who]), house: houseName(n.subjectFaction), realm: realmName(n.perceivedRealm), farBeyond: false, certainty: n.certainty, year: n.year, place: countyName(n.county), marks: [] });
    } else {
      const name = who >= 0 && w.people[who] ? fullName(w.people[who]) : '';
      mysteries.push({ kind: name ? 'diedFar' : 'unnamed', subject: name, place: countyName(n.county), year: n.year, certainty: n.certainty, claims: n.farBeyond ? [] : [realmName(n.perceivedRealm)!] });
    }
  }

  // Treasures they heard of, houses they cannot size up, houses of which only the name is left.
  for (const b of beliefs) {
    if (b.subjectKind !== 'treasure') continue;
    const el = typeof b.extra?.element === 'string' ? b.extra.element : '';
    mysteries.push({ kind: 'treasure', subject: el, place: countyName(b.extra?.county as number | undefined), year: b.year, certainty: b.confidence, claims: [] });
  }
  for (const h of houses) {
    if (h.ended === true) mysteries.push({ kind: 'gone', subject: h.name, place: null, year: null, certainty: null, claims: [] });
    else if (h.strongest.source === 'unknown' && h.counties.length > 0) mysteries.push({ kind: 'unread', subject: h.name, place: countyName(h.seat), year: null, certainty: null, claims: [] });
  }
  if (summit >= 1) mysteries.push({ kind: 'summit', subject: realmName(summit)!, place: null, year: null, certainty: null, claims: [] });

  // A few of each kind, in a fixed order.
  const kept: ScrollMystery[] = [];
  for (const kind of MYSTERY_ORDER) {
    const of = mysteries.filter((m) => m.kind === kind).sort((a, b) => (b.year ?? -1) - (a.year ?? -1) || (b.certainty ?? 0) - (a.certainty ?? 0) || a.subject.localeCompare(b.subject));
    kept.push(...of.slice(0, perKind));
  }
  // The summit closes the list whatever else is cut.
  const cap = t(T, 'scroll.mysteries');
  const top = kept.filter((m) => m.kind !== 'summit').slice(0, Math.max(0, cap - 1));
  const peak = kept.find((m) => m.kind === 'summit');
  if (peak && cap > 0) top.push(peak);

  return {
    house: f.name,
    kind: f.kind,
    year: w.year,
    home,
    circuits,
    walked,
    heardOf,
    powers,
    strife,
    figures,
    fallen,
    mysteries: top,
  };
}

// ------------------------------------------------------------------ the template's words

const TPL = scroll.templates as Record<string, string | string[]>;
const KINDS = scroll.kinds as Record<string, string>;
const LAND = scroll.land as Record<string, string>;
const RELATIONS = scroll.relations as Record<string, string>;

/** "A", "A and B", "A, B and C". */
function listOf(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

const count = (n: number) => `${n} ${scroll.nouns.county[n === 1 ? 0 : 1]}`;
const THE = new Set(scroll.the);
/** A house's name as it reads in a sentence: "the Jiang family", "Moon Hall". */
const the = (name: string) => (name.split(' ').some((x) => THE.has(x)) ? `the ${name}` : name);
const capital = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** The scroll's words for `facts`, from data/content/scroll.json. The seed picks among variants. */
export function scrollText(facts: ScrollFacts, seed: number, T: Tuning = DEFAULT_SIM_TUNING): ScrollText {
  const pick = (key: string): string => {
    const v = TPL[key];
    return Array.isArray(v) ? v[below(v.length, seed, 'SCROLL', key)] : v;
  };
  const fill = (key: string, v: Record<string, string | number>) => pick(key).replace(/\{(\w+)\}/g, (_, x: string) => String(v[x] ?? ''));
  const doubt = (c: number) => (c >= t(T, 'scroll.sure') ? scroll.certainty.sure : c >= t(T, 'scroll.doubt') ? scroll.certainty.fair : scroll.certainty.thin);
  const base = { house: the(facts.house), House: capital(the(facts.house)), year: facts.year };
  const paragraphs: string[] = [];

  // The land.
  const land: string[] = [];
  if (facts.home) {
    const h = facts.home;
    const v = { ...base, county: h.county, circuit: h.circuit, relief: scroll.relief[h.relief], land: LAND[h.land] ?? h.land, river: scroll.river[h.river], coast: h.coastal ? pick('coast') : '' };
    land.push(fill(h.seated ? 'home' : 'home.landless', v));
    if (h.landmarks.length) land.push(fill(h.landmarks.length === 1 ? 'landmarks.one' : 'landmarks', { list: listOf(h.landmarks) }));
  } else land.push(fill('home.none', base));
  land.push(fill('reach', { walked: count(facts.walked), heardOf: facts.heardOf }));
  if (facts.circuits.length > 1) land.push(fill('reach.circuits', { list: listOf(facts.circuits) }));
  paragraphs.push(land.join(' '));

  // The powers.
  const pw: string[] = [];
  if (!facts.powers.length) pw.push(fill('powers.none', base));
  else {
    const [first, ...rest] = facts.powers;
    const strongest = first.farBeyond ? pick('strongest.far') : first.strongest ? fill('strongest', { realm: first.strongest, certainty: doubt(first.certainty) }) : '';
    pw.push(
      fill('powers.first', {
        name: the(first.name),
        kind: KINDS[first.kind] ?? first.kind,
        seat: first.seat ? fill('seat', { county: first.seat }) : '',
        head: first.head ? fill('head', { head: first.head }) : '',
        strongest,
      }),
    );
    if (rest.length) pw.push(fill('powers.rest', { list: listOf(rest.map((p) => fill('power.item', { name: the(p.name), relation: p.relation && RELATIONS[p.relation] ? fill('power.relation', { relation: RELATIONS[p.relation] }) : '' }))) }));
  }
  for (const s of facts.strife) pw.push(fill(s.kind === 'war' ? 'strife.war' : 'strife.alliance', { a: the(s.a), b: the(s.b) }));
  paragraphs.push(pw.join(' '));

  // The great, living and dead.
  const great: string[] = [];
  if (facts.figures.length) {
    great.push(pick('figures.intro'));
    for (const x of facts.figures)
      great.push(fill('figure', { name: x.name ?? '', house: x.house ? fill('figure.house', { house: the(x.house) }) : '', realm: x.realm ?? '', certainty: doubt(x.certainty), marks: x.marks.length ? fill('figure.marks', { list: listOf(x.marks.slice(0, 2).map((m) => m.toLowerCase())) }) : '' }));
  } else great.push(fill('figures.none', base));
  if (facts.fallen.length) {
    great.push(pick('fallen.intro'));
    for (const x of facts.fallen)
      great.push(fill('fallen', { name: x.name ?? '', house: x.house ? fill('figure.house', { house: the(x.house) }) : '', realm: x.realm ?? '', place: x.place ? fill('fallen.place', { place: x.place }) : '', year: x.year ?? '', certainty: doubt(x.certainty) }));
  }
  paragraphs.push(great.join(' '));

  // What they cannot settle.
  if (facts.mysteries.length) {
    const m: string[] = [pick('mysteries.intro')];
    for (const x of facts.mysteries) {
      const place = x.place ?? '';
      if (x.kind === 'contested') m.push(fill('mystery.contested', { subject: x.subject, first: x.claims[0], rest: listOf(x.claims.slice(1)) }));
      else if (x.kind === 'farBeyond') m.push(fill('mystery.farBeyond', { subject: x.subject, place: place ? fill('mystery.farBeyond.place', { place }) : '' }));
      else if (x.kind === 'treasure') m.push(fill(place ? 'mystery.treasure' : 'mystery.treasure.nowhere', { subject: x.subject, place, year: x.year ?? '', certainty: doubt(x.certainty ?? 0) }));
      else if (x.kind === 'unread') m.push(capital(fill('mystery.unread', { subject: the(x.subject) })));
      else if (x.kind === 'gone') m.push(fill('mystery.gone', { subject: the(x.subject) }));
      else if (x.kind === 'unnamed') m.push(fill(x.claims.length ? 'mystery.unnamed' : 'mystery.unnamed.far', { year: x.year ?? '', place: place ? fill('fallen.place', { place }) : '', realm: x.claims[0] ?? '' }));
      else if (x.kind === 'diedFar') m.push(fill('mystery.diedFar', { subject: x.subject, year: x.year ?? '', place: place ? fill('fallen.place', { place }) : '' }));
      else if (x.kind === 'summit') m.push(fill('mystery.summit', { subject: x.subject }));
    }
    paragraphs.push(m.join(' '));
  }

  paragraphs.push(fill('close', base));
  const title = scroll.titles[below(scroll.titles.length, seed, 'SCROLL', 'title')].replace(/\{(\w+)\}/g, (_, x: string) => String((base as Record<string, string | number>)[x] ?? ''));
  return { title, paragraphs: paragraphs.map(capital) };
}

/** The world scroll for `house`, in the template's words. Null if there is no such house. */
export function worldScroll(w: World, house: number, T: Tuning = DEFAULT_SIM_TUNING): WorldScroll | null {
  const facts = scrollFacts(w, house, T);
  if (!facts) return null;
  return { house, year: w.year, facts, text: scrollText(facts, w.seed, T), by: 'template' };
}
