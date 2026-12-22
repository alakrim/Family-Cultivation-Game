// Schemes and ill words (src/sim/schemes.ts, src/sim/acts.ts `speakAgainst`, docs/15 §3.3–3.6):
// believed words plant a grievance, and of one's own head, a grievance against them; a lie seen
// through is held against the speaker; a guileful, ambitious mind with a tier turns revenge into a
// scheme, unless its house's will forbids it; traces pieced together end a scheme, and the one
// wronged remembers it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { DEFAULT_SIM_TUNING, type Tuning } from '../src/sim/tuning.ts';
import { age, members } from '../src/sim/people.ts';
import { speakAgainst } from '../src/sim/acts.ts';
import { regard } from '../src/sim/bonds.ts';
import { schemesOf, schemesYear } from '../src/sim/schemes.ts';
import type { Person, World } from '../src/sim/types.ts';

const T: Tuning = { ...DEFAULT_SIM_TUNING, 'act.chance': 0 };
const blank = (p: Person) => {
  p.memories = [];
  delete p.bonds;
  delete p.debts;
  delete p.reads;
  p.personality = { ambition: 50, pride: 50, prudence: 50, ruthlessness: 50, loyalty: 50, greed: 50, guile: 50, zeal: 50 };
};

/** A head, one of their members, and the head of another house. */
function cast(seed = 'Jade Moon') {
  const w = createWorld(seed);
  const [f, g] = w.factions.filter((x) => x.leader >= 0 && members(w, x.id).length > 2);
  const head = w.people[f.leader];
  const member = members(w, f.id).find((p) => p.id !== head.id && age(w, p) >= 20)!;
  const other = w.people[g.leader];
  for (const p of [head, member, other]) blank(p);
  return { w, f, g, head, member, other };
}

test('ill words believed: a grievance against the one spoken of; not twice in a year', () => {
  const { w, member, other, head } = cast();
  const before = regard(w, head, other, T).resentment;
  const r = speakAgainst(w, T, member, head, other);
  assert.equal(r.yes, true, r.why);
  assert.ok(head.memories.some((m) => m.kind === 'heard_ill' && m.person === other.id && m.weight < 0));
  assert.ok(regard(w, head, other, T).resentment > before);
  assert.equal(speakAgainst(w, T, member, head, other).yes, false, 'the same, again this year');
});

test('ill words of one\'s own head add to the grievance against them', () => {
  const { w, member, head, other } = cast('Ashen Peak');
  const dissent = member.dissent;
  const r = speakAgainst(w, T, other, member, head);
  assert.equal(r.yes, true, r.why);
  assert.ok(member.dissent > dissent);
});

test('a lie seen through is held against the one who told it', () => {
  const { w, member, head, other } = cast('Silent Pine');
  const sees: Tuning = { ...T, 'against.see.min': 100 };
  const r = speakAgainst(w, sees, member, head, other);
  assert.equal(r.yes, false);
  assert.equal(r.seen, true);
  assert.ok(head.memories.some((m) => m.kind === 'lied_to' && m.person === member.id));
  assert.ok(!head.memories.some((m) => m.kind === 'heard_ill'));
});

/** A sharp, guileful, ambitious member who wants revenge on the other house's head. */
function schemer(w: World, member: Person, other: Person) {
  member.tier = 1;
  member.witBorn = 90;
  member.personality.guile = 100;
  member.personality.ambition = 100;
  member.wants = [{ kind: 'revenge', weight: 80, target: other.id }];
}

test('a mind with a tier turns revenge into a scheme; a head whose house forbids it does not', () => {
  const { w, f, member, other, head } = cast('Gilded Crane');
  const eager: Tuning = { ...T, 'scheme.start': 100 };
  schemer(w, member, other);
  schemesYear(w, eager, [member]);
  const [s] = schemesOf(w, member);
  assert.ok(s, 'begun');
  assert.equal(s.kind, 'undermine');
  assert.equal(s.target, other.id);
  // The head, under the house's will to start none.
  schemer(w, head, other);
  f.policy = { noSchemes: true };
  schemesYear(w, eager, [head]);
  assert.equal(schemesOf(w, head).length, 0);
});

test('a scheme found out ends, and the one worked against remembers who was behind it', () => {
  const { w, member, other } = cast('Moon Crane');
  const eager: Tuning = { ...T, 'scheme.start': 100, 'scheme.expose.perClue': 100, 'scheme.expose.max': 100, 'scheme.clue.fade': 0, 'scheme.lowWit': 0 };
  schemer(w, member, other);
  schemesYear(w, eager, [member]);
  const s = schemesOf(w, member)[0];
  s.clues = 3;
  w.year++;
  schemesYear(w, eager, [member]);
  assert.equal(schemesOf(w, member).filter((x) => x.id === s.id).length, 0, 'ended');
  assert.ok(other.memories.some((m) => m.kind === 'schemed' && m.person === member.id && m.weight < 0));
  assert.ok(w.chronicle.some((e) => e.kind.startsWith('scheme.exposed') && e.people.includes(member.id)));
  assert.equal(w.stats['scheme.exposed.undermine'], 1);
});
