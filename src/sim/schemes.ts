// Schemes (docs/15 §3.4–3.6, step M3, with a first part of M5): a want with a plan, chosen by the
// systems. A mind given thought (a tier, minds.ts) may turn what it wants most into years of acts
// toward one end, through other people's hands where it must stay hidden:
//
// - undermine: someone it seeks revenge on, or fears, by speaking against them to the people
//   around them: their own house, their head, the heads of other houses. Grievances planted in
//   others feed what those others already do: a council's grudge against a house, a member's
//   loyalty to a head, the plots that loyalty holds back.
// - court: someone stronger, for standing, a realm, a treasure or safety: a gift, then a favour
//   asked, then an oath of sworn kinship offered.
// - seize: the seat of its own house, by turning members against the head while it means to take
//   the seat itself (its grievance carries it into the plots of factions.ts).
//
// Whom it speaks to, it chooses by what it believes of them (its readings), not by the truth: a
// listener it misread may see through it. Each word may leave a trace; the one worked against, and
// their head, piece traces together as far as their wit gets past the schemer's hiding. Found out,
// the scheme ends, and the one wronged remembers it. A scheme that is done is told to no one: its
// marks are what happened. Traces fade with the years; a sharp mind lies low while they are fresh.
//
// Nothing here names a kind of person. Who schemes, how, and how well, comes from wit, temper,
// wants and what each believes of the others.

import type { Person, Scheme, World } from './types.ts';
import { knobs, type Tuning } from './tuning.ts';
import { clamp, div, roll, below } from './util.ts';
import { age, alive, members } from './people.ts';
import { regard } from './bonds.ts';
import { grievance } from './grudges.ts';
import { remember } from './life.ts';
import { record } from './chronicle.ts';
import { askFavour, gift, proposeSworn, purseOf, speakAgainst } from './acts.ts';
import { balanceOf } from './actions/index.ts';
import { getBelief } from './knowing/index.ts';
import { impressionOf } from './news/index.ts';
import { secluded } from './seclusion.ts';
import { devoted } from './factions.ts';
import { legitimacy } from './lineage.ts';
import { hideOf, readingOf, witBand, witOf } from './minds.ts';
import { TRAITS } from './types.ts';

const knob = knobs([
  'life.adultAge', 'schism.dissent', 'schism.minRealm', 'schism.ambition', 'plot.coupRuthlessness',
  'scheme.max.1', 'scheme.max.2', 'scheme.max.3', 'scheme.start', 'scheme.horizon', 'scheme.horizonWit', 'scheme.wait',
  'scheme.seize.ambition', 'scheme.seize.ruthlessness', 'scheme.seize.affection',
  'scheme.court.giftPercent', 'scheme.court.giftMax', 'scheme.court.giftMin', 'scheme.court.favour', 'scheme.court.refusals', 'scheme.foundYears',
  'scheme.clue.base', 'scheme.clue.hidePull', 'scheme.clue.min', 'scheme.clue.seen',
  'scheme.expose.perClue', 'scheme.expose.read', 'scheme.expose.max', 'memory.schemed', 'scheme.spokenKeep',
  'scheme.clue.fade', 'scheme.lowWit',
]);

const LOYALTY = TRAITS.indexOf('loyalty');
const AMBITION = TRAITS.indexOf('ambition');
const GREED = TRAITS.indexOf('greed');

const leads = (w: World, p: Person) => p.faction >= 0 && w.factions[p.faction]?.leader === p.id;
const stat = (w: World, key: string, n = 1) => (w.stats[key] = (w.stats[key] ?? 0) + n);

/** The schemes `p` has under way. */
export const schemesOf = (w: World, p: Person): Scheme[] => (w.schemes ?? []).filter((s) => s.by === p.id);

function finish(w: World, T: Tuning, s: Scheme, how: 'done' | 'failed' | 'abandoned' | 'exposed' | 'died'): void {
  w.schemes = (w.schemes ?? []).filter((x) => x !== s);
  stat(w, `scheme.${how}.${s.kind}`);
  stat(w, `scheme.${how}.years`, w.year - s.since);
  const by = w.people[s.by];
  if (by && s.kind !== 'court') stat(w, `scheme.${how}.${witBand(T, witOf(w, T, by))}`);
}

// ------------------------------------------------------------------ starting

/** What realm `p` believes `q` holds: own house as they are; others only from sight or belief. */
function believedRealm(w: World, T: Tuning, p: Person, q: Person): number {
  if (p.faction >= 0 && q.faction === p.faction) return q.realm;
  if (p.county === q.county && !p.journey && !q.journey && !secluded(w, p) && !secluded(w, q)) {
    const seen = impressionOf(w, T, p, q);
    return seen.farBeyond ? p.realm + 2 : seen.apparentRealm;
  }
  const b = (p.faction >= 0 ? getBelief(w, 'faction', p.faction, 'person', q.id, 'realm') : undefined) ?? getBelief(w, 'person', p.id, 'person', q.id, 'realm');
  if (!b) return 0;
  const val = Number(b.value);
  return val < 0 || b.extra?.farBeyond === true ? p.realm + 2 : val;
}

/** The strongest person `p` has read who could lift them: believed higher in realm or leading a house, not one they hold a grievance against. */
function patronFor(w: World, T: Tuning, p: Person): Person | null {
  let best: Person | null = null;
  let bestScore = 0;
  for (const r of p.reads ?? []) {
    const q = w.people[r.id];
    if (!q || !alive(q) || grievance(p, q.id) > 0 || p.sworn?.includes(q.id)) continue;
    const realm = believedRealm(w, T, p, q);
    if (realm <= p.realm && !leads(w, q)) continue;
    // A greedy patron (as believed) is likelier to be won with gifts.
    const score = realm * 10 + (leads(w, q) ? 20 : 0) + div(r.traits[GREED], 5);
    if (score > bestScore || (score === bestScore && best && q.id < best.id)) ((best = q), (bestScore = score));
  }
  return best;
}

/** What `p` would scheme toward, from what they want and fear most: the first that a scheme can serve. */
function aimFor(w: World, T: Tuning, p: Person): Omit<Scheme, 'id' | 'since' | 'until' | 'next' | 'steps' | 'clues' | 'refused' | 'spoken'> | null {
  const K = knob(T);
  const taken = new Set(schemesOf(w, p).map((s) => s.target));
  // Not again, for a while, against one who found them out.
  for (const q of w.living) if (q.memories.some((m) => m.kind === 'schemed' && m.person === p.id && w.year - m.year < K['scheme.foundYears'])) taken.add(q.id);
  for (const a of [...(p.wants ?? []).slice(0, 3), ...(p.fears ?? []).filter((f) => f.kind === 'enemy')]) {
    if ((a.kind === 'revenge' || a.kind === 'enemy') && a.target >= 0) {
      const q = w.people[a.target];
      if (q && alive(q) && q.id !== p.id && !taken.has(q.id)) return { by: p.id, kind: 'undermine', target: q.id, seat: leads(w, q) ? q.faction : -1 };
    }
    if (a.kind === 'standing' && p.faction >= 0 && !leads(w, p)) {
      const f = w.factions[p.faction];
      const head = w.people[f.leader];
      const q = p.personality;
      // Only scheme to seize the seat if factions.ts plots() can actually make them a coup plotter.
      const couldLead = f.kind !== 'family' || legitimacy(w, p, f) === 2;
      if (
        head &&
        alive(head) &&
        !taken.has(head.id) &&
        couldLead &&
        p.realm >= K['schism.minRealm'] &&
        q.ambition >= Math.max(K['scheme.seize.ambition'], K['schism.ambition']) &&
        q.ruthlessness >= Math.max(K['scheme.seize.ruthlessness'], K['plot.coupRuthlessness']) &&
        !devoted(w, p, f, T) &&
        regard(w, p, head, T).affection < K['scheme.seize.affection']
      )
        return { by: p.id, kind: 'seize', target: head.id, seat: p.faction };
    }
    if ((a.kind === 'standing' || a.kind === 'treasure' || a.kind === 'safety') && balanceOf(w, purseOf(w, p)) >= K['scheme.court.giftMin']) {
      const patron = patronFor(w, T, p);
      if (patron && !taken.has(patron.id)) return { by: p.id, kind: 'court', target: patron.id, seat: -1 };
    }
  }
  return null;
}

/** A guileful, ambitious mind with room for another scheme may begin one, as long as its wit lets it see. */
function maybeStart(w: World, T: Tuning, p: Person): void {
  const K = knob(T);
  const f = p.faction >= 0 ? w.factions[p.faction] : null;
  if (f && f.leader === p.id && f.policy?.noSchemes) return;
  const max = K[`scheme.max.${p.tier!}`];
  if (!max || schemesOf(w, p).length >= max) return;
  const chance = div((p.personality.guile + p.personality.ambition) * K['scheme.start'], 200);
  if (!roll(chance, w.seed, 'SCHEME/start', w.year, p.id)) return;
  const aim = aimFor(w, T, p);
  if (!aim) return;
  const wit = witOf(w, T, p);
  const s: Scheme = { ...aim, id: (w.schemeIds = (w.schemeIds ?? 0) + 1), since: w.year, until: w.year + K['scheme.horizon'] + div(wit * K['scheme.horizonWit'], 100), next: w.year + 1, steps: 0, clues: 0, refused: 0, spoken: [] };
  (w.schemes ??= []).push(s);
  stat(w, `scheme.started.${s.kind}`);
  if (s.kind !== 'court') stat(w, `scheme.started.${witBand(T, wit)}`);
  // One who means to take the seat carries a grievance that the house's plots take up.
  if (s.kind === 'seize') p.dissent = Math.max(p.dissent, K['schism.dissent']);
}

// ------------------------------------------------------------------ steps

/** A trace left by a step: less likely the better the schemer hides. */
function trace(w: World, T: Tuning, s: Scheme, by: Person, seen: boolean): void {
  const K = knob(T);
  if (seen) s.clues += K['scheme.clue.seen'];
  else if (roll(clamp(K['scheme.clue.base'] - div(hideOf(w, T, by) * K['scheme.clue.hidePull'], 100), K['scheme.clue.min'], 100), w.seed, 'SCHEME/clue', w.year, s.id, s.steps)) s.clues++;
}

/** Whom to speak to against `target`: who has most say over them, as far as `by` believes the listener credulous and not loyal. */
function listenerFor(w: World, T: Tuning, s: Scheme, by: Person, target: Person): Person | null {
  const ids = new Set<number>([...(by.reads ?? []).map((r) => r.id), ...(by.bonds ?? []).map((b) => b.id)]);
  if (by.faction >= 0) ids.add(w.factions[by.faction].leader);
  if (s.kind === 'seize') for (const q of members(w, by.faction)) if (age(w, q) >= knob(T)['life.adultAge']) ids.add(q.id);
  let best: Person | null = null;
  let bestScore = 0;
  for (const id of [...ids].sort((a, b) => a - b)) {
    const q = w.people[id];
    if (!q || !alive(q) || q.id === by.id || q.id === target.id || s.spoken.includes(q.id)) continue;
    let say = 0;
    if (s.kind === 'seize') say = q.faction === by.faction ? 30 : 0;
    else if (q.faction === target.faction && target.faction >= 0) say = leads(w, q) ? 60 : 25;
    else if (leads(w, target) && leads(w, q)) say = 40;
    if (!say) continue;
    const r = readingOf(by, q.id);
    const credulous = r ? div(100 - r.wit, 2) : 25;
    const unloyal = r ? div(100 - r.traits[LOYALTY], 2) : 25;
    const eager = s.kind === 'seize' && r ? div(r.traits[AMBITION], 4) : 0;
    const score = say + credulous + unloyal + eager;
    if (score > bestScore) ((best = q), (bestScore = score));
  }
  return best;
}

function step(w: World, T: Tuning, s: Scheme, by: Person): void {
  const K = knob(T);
  const target = w.people[s.target];
  if (s.kind === 'undermine' || s.kind === 'seize') {
    const listener = listenerFor(w, T, s, by, target);
    if (!listener) return;
    const r = speakAgainst(w, T, by, listener, target);
    s.spoken = [...s.spoken, listener.id].slice(-K['scheme.spokenKeep']);
    s.steps++;
    trace(w, T, s, by, !!r.seen);
    if (s.kind === 'seize') by.dissent = Math.max(by.dissent, K['schism.dissent']);
    return;
  }
  // Court: two gifts first, years apart, then a favour asked, then the oath offered.
  s.steps++;
  if (s.steps <= 2) {
    const purse = balanceOf(w, purseOf(w, by));
    const stones = Math.min(K['scheme.court.giftMax'], div(purse * K['scheme.court.giftPercent'], 100));
    if (stones > 0 && !gift(w, T, by, target, stones).yes) s.refused++;
    return;
  }
  if (s.steps === 3) {
    if (askFavour(w, T, by, target, K['scheme.court.favour']).yes) s.won = true;
    else s.refused++;
    return;
  }
  const r = proposeSworn(w, T, by, target);
  if (!r.yes) s.refused++;
}

/** Is the scheme over: done, failed, or out of time? */
function settled(w: World, T: Tuning, s: Scheme, by: Person): boolean {
  const target = w.people[s.target];
  if (s.kind === 'undermine') {
    if (!alive(target)) return (stat(w, 'scheme.done.undermine.died'), finish(w, T, s, 'done'), true);
    if (s.seat >= 0 && w.factions[s.seat]?.leader !== target.id) return (stat(w, 'scheme.done.undermine.seat'), finish(w, T, s, 'done'), true);
  } else if (s.kind === 'seize') {
    if (leads(w, by) && by.faction === s.seat) return (finish(w, T, s, 'done'), true);
    if (by.faction !== s.seat || !alive(target) || w.factions[s.seat]?.leader !== target.id) return (finish(w, T, s, 'failed'), true);
  } else {
    if (by.sworn?.includes(target.id) || (s.won && s.steps >= 4)) return (finish(w, T, s, 'done'), true);
    if (!alive(target) || s.refused >= knob(T)['scheme.court.refusals']) return (finish(w, T, s, 'failed'), true);
  }
  if (w.year > s.until) return (finish(w, T, s, 'abandoned'), true);
  return false;
}

// ------------------------------------------------------------------ being found out

/** Those placed to piece the traces together: the one worked against, and their head. */
function watchers(w: World, s: Scheme): Person[] {
  const target = w.people[s.target];
  const out = [target];
  if (target.faction >= 0) {
    const head = w.people[w.factions[target.faction].leader];
    if (head && head.id !== target.id && head.id !== s.by) out.push(head);
  }
  return out.filter((p) => p && alive(p));
}

function expose(w: World, T: Tuning, s: Scheme, by: Person, found: Person): void {
  const target = w.people[s.target];
  remember(T, target, { year: w.year, kind: 'schemed', person: by.id, faction: by.faction, weight: -knob(T)['memory.schemed'] });
  if (found.id !== target.id) remember(T, found, { year: w.year, kind: 'schemed', person: by.id, faction: by.faction, weight: -div(knob(T)['memory.schemed'], 2) });
  const notability = [found, by, target].some((p) => leads(w, p)) ? 2 : [found, by, target].some((p) => p.realm >= 2) ? 1 : 0;
  record(w, `scheme.exposed.${s.kind}${found.id === target.id ? '' : '.told'}`, { people: [found.id, by.id, target.id], factions: [...new Set([target.faction, by.faction, found.faction].filter((f) => f >= 0))], notability });
  finish(w, T, s, 'exposed');
}

/** Once a year for each scheme with traces: may those placed to see it piece them together? */
function lookInto(w: World, T: Tuning, s: Scheme, by: Person): boolean {
  if (!s.clues || s.kind === 'court') return false;
  const K = knob(T);
  const hide = hideOf(w, T, by);
  for (const p of watchers(w, s)) {
    const chance = clamp(div(s.clues * K['scheme.expose.perClue'] * Math.max(0, 100 + witOf(w, T, p) - hide), 100) + (readingOf(p, by.id) ? K['scheme.expose.read'] : 0), 0, K['scheme.expose.max']);
    if (roll(chance, w.seed, 'SCHEME/expose', w.year, s.id, p.id)) {
      expose(w, T, s, by, p);
      return true;
    }
  }
  return false;
}

// ------------------------------------------------------------------ the year

/**
 * Once a year, on the schemer's own xun: each scheme under way is looked into by those placed to
 * see it, then settled or taken a step further when its time comes; then a mind with room may
 * begin another. Schemes of the dead end with them.
 */
export function schemesYear(w: World, T: Tuning, due: readonly Person[]): void {
  if (!due.length) return;
  const K = knob(T);
  for (const s of [...(w.schemes ?? [])]) if (!alive(w.people[s.by])) finish(w, T, s, 'died');
  for (const p of due) {
    if (!alive(p) || age(w, p) < K['life.adultAge']) continue;
    for (const s of schemesOf(w, p)) {
      if (lookInto(w, T, s, p) || settled(w, T, s, p) || w.year < s.next) continue;
      // Traces fade with the years, the sooner the better one hides; a sharp mind lies low
      // while they are fresh, and lets them fade before the next step.
      if (s.clues && roll(div(hideOf(w, T, p) * K['scheme.clue.fade'], 100), w.seed, 'SCHEME/fade', w.year, s.id)) s.clues--;
      if (s.clues && roll(div(Math.max(0, witOf(w, T, p) - 50) * K['scheme.lowWit'], 100), w.seed, 'SCHEME/low', w.year, s.id)) {
        s.next = w.year + 1;
        continue;
      }
      step(w, T, s, p);
      if (!settled(w, T, s, p)) s.next = w.year + 1 + below(1 + div(K['scheme.wait'] * p.personality.prudence, 100), w.seed, 'SCHEME/wait', w.year, s.id);
    }
    if (p.tier) maybeStart(w, T, p);
  }
}
