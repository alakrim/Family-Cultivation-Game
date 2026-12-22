// Moments (docs/17 §4): what concerns a house, so the clock can stop for its head. Pure: reads
// the world, changes nothing.
//
// A house knows its own events as they happen: its deaths, births, breakthroughs, wars, battles,
// land, plots brought to light and changes of head. Of the world beyond, it knows only what it
// hears (news): a stranger of great strength heard of near its land is a moment too. And before
// its council meets, the head is asked what it should do.
//
// The same for any house; the screens ask for the player's.

import type { ChronicleEvent, World } from './types.ts';
import type { Moment, MomentKind } from '../contracts/screens.ts';
import { XUN_PER_YEAR } from './types.ts';
import { fullName, members } from './people.ts';
import { type Tuning, DEFAULT_SIM_TUNING } from './tuning.ts';
import { knowledgeOf } from './projection.ts';
import { factionNews } from './news/index.ts';
import type { NewsState } from './news/index.ts';
import { decisionXun, actingHead } from './factions.ts';
import { absent } from './seclusion.ts';
import content from '../../data/content/moments.json' with { type: 'json' };

const KINDS = content.kinds as Record<MomentKind, { title: string; weight: number; pause: boolean }>;
const TEXTS = content.texts as Record<string, string>;
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '');

/** Where to read on from: the chronicle's length and the next news id, at some moment. */
export interface MomentMark {
  chronicle: number;
  news: number;
}

export function markNow(w: World): MomentMark {
  return { chronicle: w.chronicle.length, news: (w.news as NewsState | undefined)?.nextId ?? 0 };
}

const KNOWN = 2;
/** What someone strong does that shows their strength: a breakthrough, a duel, awe, a great find, a death, arriving. */
const SHOWS = /^(breakthrough|duel|awe|treasure\.found|death|journey\.(arrived|passed))/;

function moment(kind: MomentKind, id: string, text: string, year: number, people: number[], houses: number[], county: number): Moment {
  const k = KINDS[kind];
  return { id, kind, title: k.title, text, year, people, houses, county: county >= 0 ? county : null, weight: Math.min(3, Math.max(1, k.weight)) as 1 | 2 | 3, pause: k.pause };
}

/** What kind of moment a chronicle event is for `house`, if it is one. */
function kindOf(w: World, house: number, e: ChronicleEvent, headBefore: number): MomentKind | null {
  const ours = (id: number | undefined) => id !== undefined && id >= 0 && w.people[id]?.faction === house;
  const k = e.kind;
  const involved = e.factions.includes(house);
  if (k.startsWith('death.')) return ours(e.people[0]) ? (e.people[0] === headBefore ? 'death.head' : w.people[e.people[0]].realm >= 1 ? 'death' : 'death.mortal') : null;
  if (k === 'birth.rooted') return ours(e.people[0]) || ours(e.people[1]) ? 'birth' : null;
  if (k.startsWith('breakthrough.')) return ours(e.people[0]) ? (e.notability >= 2 ? 'breakthrough.great' : 'breakthrough') : null;
  if (!involved) return null;
  if (k.startsWith('succession') || k === 'coup' || k.startsWith('head.')) return e.factions[0] === house ? 'succession' : null;
  if (k === 'war.declared') return 'war';
  if (k.startsWith('battle.') || k.startsWith('raid')) return 'battle';
  if (k === 'county.taken' || k === 'revolt' || k === 'expand' || k === 'peace.county' || k === 'absorbed') return 'land';
  if (k.startsWith('plot.') || k === 'coup.failed') return e.factions[0] === house ? 'plot' : null;
  if (k === 'peace.refused') return 'refused';
  if (k.startsWith('peace')) return 'peace';
  if (k === 'alliance' || k === 'marriage' || k === 'gift' || k === 'favour') return 'bond';
  if (k === 'debt.broken') return 'faith';
  if (k.startsWith('scheme.exposed')) return 'scheme';
  if (k === 'schism') return 'schism';
  if (k === 'ended') return 'house';
  return null;
}

/**
 * What has concerned `house` since `mark`, oldest first: its own events, and strangers of great
 * strength it heard of near its land.
 */
export function momentsSince(w: World, house: number, mark: MomentMark, T: Tuning = DEFAULT_SIM_TUNING): Moment[] {
  const f = w.factions[house];
  if (!f) return [];
  const out: Moment[] = [];
  // Who led before these events: the head at the mark, as far as the chronicle shows.
  let head = f.leader;
  for (let i = w.chronicle.length - 1; i >= mark.chronicle; i--) {
    const e = w.chronicle[i];
    if (e.factions[0] === house && (e.kind.startsWith('succession') || e.kind === 'coup') && e.people[1] !== undefined) head = e.people[1];
  }
  for (let i = mark.chronicle; i < w.chronicle.length; i++) {
    const e = w.chronicle[i];
    const kind = kindOf(w, house, e, head);
    if (!kind) continue;
    out.push(moment(kind, `${kind}:${i}`, e.text, e.year, e.people.filter((id) => id >= 0), e.factions.filter((id) => id >= 0), e.county));
  }
  // Heard: someone stronger than any of ours doing something that shows it, near land we know.
  // Once heard of at that strength, they are not news again while the house still has the word.
  const all = factionNews(w, house);
  const news = all.filter((n) => n.id >= mark.news);
  if (news.length) {
    const k = knowledgeOf(w, house, T);
    let best = 0;
    for (const p of members(w, house)) if (p.realm > best) best = p.realm;
    const told = new Set<string>();
    for (const n of [...news].sort((a, b) => a.id - b.id)) {
      if (n.subjectFaction === house || !SHOWS.test(n.kind)) continue;
      const strong = n.farBeyond || n.perceivedRealm > best;
      if (!strong || n.county < 0 || k[n.county] < KNOWN) continue;
      const who = n.subjectPerson >= 0 ? `p${n.subjectPerson}` : `c${n.county}:${n.year}`;
      const before = all.some((o) => o.id < n.id && o.subjectPerson >= 0 && o.subjectPerson === n.subjectPerson && (o.farBeyond || o.perceivedRealm >= n.perceivedRealm));
      if (before || told.has(who)) continue;
      told.add(who);
      out.push(moment('expert', `expert:${n.id}`, n.text, n.heardYear, n.subjectPerson >= 0 ? [n.subjectPerson] : [], n.subjectFaction >= 0 ? [n.subjectFaction] : [], n.county));
    }
  }
  return out;
}

/** The council of `house` meets during the next step: the head is asked first. Null otherwise. */
export function councilMoment(w: World, house: number, T: Tuning = DEFAULT_SIM_TUNING): Moment | null {
  const f = w.factions[house];
  if (!f || f.ended >= 0 || decisionXun(f) !== w.tick % XUN_PER_YEAR || !members(w, house).length) return null;
  const leader = f.leader >= 0 ? w.people[f.leader] : null;
  const seat = actingHead(w, T, f);
  const here = !!leader && leader.died < 0 && !absent(w, leader) && seat?.id === leader.id;
  const text = here
    ? fill(TEXTS.council, { house: f.name, head: fullName(leader) })
    : fill(TEXTS['council.away'], { house: f.name, head: seat ? fullName(seat) : 'no one' });
  return moment('council', `council:${w.tick}`, text, w.year, seat ? [seat.id] : [], [house], f.seat);
}
