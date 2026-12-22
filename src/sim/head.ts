// The head's seat (docs/17 §3). The player is the head of their house: they decide what its head
// decides, and nothing else. A head's will is given as orders (`Faction.policy`), carried out at
// the same moments and by the same rules as any other head's choices: the council still meets,
// and elders overruled by a wide margin remember it; the heir passed over resents it; mortal
// kin turned out remember it. Any house's head may hold orders (an experiment's, or a player's);
// with none, a head follows their own temperament.
//
// `councilView` is pure. The `order…` functions only write the head's orders, and only for a
// head who leads the house and is at hand.

import type { DecisionOption, Faction, World } from './types.ts';
import type { ActKind, ActOutcome, ActsView, CouncilView, HeadOrders } from '../contracts/screens.ts';
import { XUN_PER_YEAR } from './types.ts';
import { t, type Tuning, DEFAULT_SIM_TUNING } from './tuning.ts';
import { age, alive, fullName, members } from './people.ts';
import { apologise, askFavour, callIn, gift, proposeMarriage, proposeSworn, speakAgainst, type ActResult } from './acts.ts';
import { owed } from './debts.ts';
import { mayWed } from './life.ts';
import { absent } from './seclusion.ts';
import { decisionXun, deliberate, mercyRoom, orderedOption } from './factions.ts';
import { card } from './views.ts';
import { factionKnownPeople } from './news/index.ts';

/** The leader, if they lead and are at hand to give orders. */
function headAtHand(w: World, f: Faction) {
  const leader = f.leader >= 0 ? w.people[f.leader] : null;
  return leader && alive(leader) && leader.faction === f.id && !absent(w, leader) ? leader : null;
}

/**
 * A council's deliberation, leaving no trace: sizing up land in sight refreshes what the house
 * believes of it, so what the head looks at is put back as it was. The world then runs the same
 * whether or not the head looked.
 */
function quietly<R>(w: World, house: number, look: () => R): R {
  const key = `faction:${house}`;
  const hadKnowing = w.knowing !== undefined;
  const store = w.knowing?.byHolder;
  const had = store ? store[key] : undefined;
  const kept = had ? structuredClone(had) : undefined;
  const f = w.factions[house];
  const intel = f?.intel ? structuredClone(f.intel) : undefined;
  const unsetWit = members(w, house).filter((p) => p.witBorn === undefined);
  const stats = { ...w.stats };
  try {
    return look();
  } finally {
    if (!hadKnowing) {
      delete w.knowing;
    } else if (store) {
      if (kept) store[key] = kept;
      else delete store[key];
    }
    if (f) {
      if (intel) f.intel = intel;
      else delete f.intel;
    }
    for (const p of unsetWit) delete p.witBorn;
    w.stats = stats;
  }
}

/** The next xun the council of `f` meets, counting this one if it has not met yet. */
export function nextCouncil(w: World, f: Faction): { year: number; xun: number; inXuns: number } {
  const xun = w.tick % XUN_PER_YEAR;
  const at = decisionXun(f);
  const inXuns = (at - xun + XUN_PER_YEAR) % XUN_PER_YEAR;
  return { year: w.year + (xun + inXuns >= XUN_PER_YEAR ? 1 : 0), xun: at, inXuns };
}

/** Our own council as its head sees it before it meets. Null if the house is gone or has no one. */
export function councilView(w: World, house: number, T: Tuning = DEFAULT_SIM_TUNING): CouncilView | null {
  const f = w.factions[house];
  if (!f || f.ended >= 0) return null;
  const c = quietly(w, house, () => deliberate(w, T, f));
  if (!c) return null;
  const minGap = t(T, 'dissent.minGap');
  const elders = c.votes.filter((v) => v.person !== c.head?.id);
  const options = c.options.map((o) => ({
    kind: o.kind,
    target: o.target,
    label: o.label,
    favour: elders.filter((v) => v.choice === o.label).map((v) => v.person),
    resent: elders.filter((v) => v.scores[v.choice] - v.scores[o.label] >= minGap).map((v) => v.person),
  }));
  const ordered = orderedOption(w, T, f, c.head, c.options);
  return {
    house,
    meets: nextCouncil(w, f),
    head: c.head ? card(w, T, house, c.head) : null,
    canOrder: !!headAtHand(w, f) && c.head?.id === f.leader,
    elders: elders.map((v) => ({ person: card(w, T, house, w.people[v.person]), weight: v.weight, choice: c.options.findIndex((o) => o.label === v.choice) })),
    options,
    wouldChoose: c.chosen,
    ordered: ordered >= 0 ? ordered : null,
  };
}

/** The head's orders as they stand. */
export function headOrders(w: World, house: number, T: Tuning = DEFAULT_SIM_TUNING): HeadOrders | null {
  const f = w.factions[house];
  if (!f || f.ended >= 0) return null;
  const p = f.policy ?? {};
  const byTemperament = f.leader >= 0 ? mercyRoom(w, T, f) : 0;
  const storedTreasures = (w.treasures ?? []).filter((tr) => !tr.used && tr.keeper === house).map((tr) => tr.element);
  return {
    course: p.course ?? null,
    heir: p.heir ?? null,
    treasureTo: p.treasureTo ?? null,
    storedTreasures,
    mortalsPerCounty: p.mortalsPerCounty ?? null,
    mortalsByTemperament: byTemperament,
  };
}

const policy = (f: Faction) => (f.policy ??= {});

/**
 * Set whether the house's head refrains from starting autonomous schemes (`policy.noSchemes`),
 * used when the player holds the head's seat. Keeps `src/ui` out of `w.factions`.
 */
export function orderNoSchemes(w: World, house: number, on: boolean): boolean {
  const f = w.factions[house];
  if (!f) return false;
  if (on) policy(f).noSchemes = true;
  else if (f.policy) {
    delete f.policy.noSchemes;
    if (!Object.keys(f.policy).length) delete f.policy;
  }
  return true;
}

/**
 * Order the course of the next council: one of the options it has now, or null to let it decide.
 * False if the head is not at hand to order it, or it is not a course the council can take.
 */
export function orderCourse(w: World, house: number, course: { kind: DecisionOption['kind']; target: number } | null, T: Tuning = DEFAULT_SIM_TUNING): boolean {
  const f = w.factions[house];
  if (!f || f.ended >= 0 || !headAtHand(w, f)) return false;
  if (course === null) {
    delete policy(f).course;
    return true;
  }
  const c = quietly(w, house, () => deliberate(w, T, f));
  if (!c || !c.options.some((o) => o.kind === course.kind && o.target === course.target)) return false;
  policy(f).course = { kind: course.kind, target: course.target };
  return true;
}

/** Name the heir (under the 'heir' custom): one of the house's grown cultivators. Null: the head's own judgement. */
export function orderHeir(w: World, house: number, person: number | null, T: Tuning = DEFAULT_SIM_TUNING): boolean {
  const f = w.factions[house];
  if (!f || f.ended >= 0 || f.succession !== 'heir' || !headAtHand(w, f)) return false;
  if (person === null) {
    delete policy(f).heir;
    return true;
  }
  const p = w.people[person];
  if (!p || !alive(p) || p.faction !== house || p.id === f.leader || p.realm < 1 || age(w, p) < t(T, 'life.adultAge')) return false;
  policy(f).heir = person;
  return true;
}

/** Who gets the next treasure of the store they can use: one of the house's own. Null: the head's favour. */
export function orderTreasure(w: World, house: number, person: number | null): boolean {
  const f = w.factions[house];
  if (!f || f.ended >= 0 || !headAtHand(w, f)) return false;
  if (person === null) {
    delete policy(f).treasureTo;
    return true;
  }
  const p = w.people[person];
  if (!p || !alive(p) || p.faction !== house) return false;
  policy(f).treasureTo = person;
  return true;
}

/** How many grown mortal kin the household keeps per county held. Null: as the head's temperament would. */
export function orderMortals(w: World, house: number, perCounty: number | null, T: Tuning = DEFAULT_SIM_TUNING): boolean {
  const f = w.factions[house];
  if (!f || f.ended >= 0 || f.kind !== 'family' || !headAtHand(w, f)) return false;
  if (perCounty === null) {
    delete policy(f).mortalsPerCounty;
    return true;
  }
  if (!Number.isInteger(perCounty) || perCounty < 0 || perCounty > t(T, 'family.mortalsPerCountyMax') * 2) return false;
  policy(f).mortalsPerCounty = perCounty;
  return true;
}

/** Everyone the head could name heir now. */
export const heirCandidates = (w: World, house: number, T: Tuning = DEFAULT_SIM_TUNING): number[] => {
  const f = w.factions[house];
  if (!f || f.succession !== 'heir') return [];
  return members(w, house)
    .filter((p) => p.id !== f.leader && p.realm >= 1 && age(w, p) >= t(T, 'life.adultAge'))
    .map((p) => p.id);
};

// ------------------------------------------------------------------ acts (docs/14 §3.5)

/**
 * What the head of `house` may do toward `person` now: the same acts anyone may (acts.ts). The
 * head knows what others owe them, having given it, and what they owe; nothing else is shown.
 */
export function actsView(w: World, house: number, person: number, T: Tuning = DEFAULT_SIM_TUNING): ActsView | null {
  const f = w.factions[house];
  const head = f ? headAtHand(w, f) : null;
  const p = w.people[person];
  if (!head || !p || !alive(p) || p.id === head.id) return null;
  const theyOwe = owed(T, p, head.id, w.year);
  const matches = p.faction !== house ? members(w, house).filter((q) => q.id !== head.id && mayWed(w, T, q, p)).map((q) => card(w, T, house, q)) : [];
  const open: ActKind[] = ['gift', 'favour'];
  if (theyOwe > 0) open.push('callIn');
  open.push('apologise');
  if (matches.length) open.push('marriage');
  if (!head.sworn?.includes(p.id)) open.push('sworn');
  // Whom the head could speak against to them: known leaders of houses ours deals with, their own
  // head if known, and those the head has watched (minds.ts). Never leaks an unknown faction head.
  const known = factionKnownPeople(w, house);
  const readIds = new Set((head.reads ?? []).map((r) => r.id));
  const aboutIds: number[] = [];
  const add = (id: number) => {
    const q = w.people[id];
    if (!q || !alive(q) || q.id === p.id || q.id === head.id || aboutIds.includes(id)) return;
    if (q.faction !== house && !known.has(id) && !readIds.has(id)) return;
    aboutIds.push(id);
  };
  if (p.faction >= 0) add(w.factions[p.faction].leader);
  for (const g of Object.keys(f.relations).map(Number).sort((a, b) => a - b)) if (w.factions[g]?.ended < 0) add(w.factions[g].leader);
  for (const r of [...(head.reads ?? [])].sort((a, b) => b.sure - a.sure || a.id - b.id)) add(r.id);
  const about = aboutIds.slice(0, t(T, 'views.maxListed')).map((id) => card(w, T, house, w.people[id]));
  if (about.length) open.push('against');
  return { person, stones: f.stones, theyOwe, weOwe: owed(T, head, p.id, w.year), matches, about, open };
}

const ACT_LABEL: Record<ActKind, string> = {
  gift: 'A gift to',
  favour: 'A favour asked of',
  callIn: 'A debt called in from',
  apologise: 'Amends made to',
  marriage: 'A marriage proposed to',
  sworn: 'An oath of kinship proposed to',
  against: 'Words spoken to',
};

/**
 * The head of `house` acts toward `person`: `stones` for a gift, a favour or a debt called in;
 * `ours`, one of the house's own, for a marriage; `about`, whom to speak against. Answered by the
 * same rules as anyone's act.
 */
export function headAct(w: World, house: number, kind: ActKind, person: number, opts: { stones?: number; ours?: number; about?: number } = {}, T: Tuning = DEFAULT_SIM_TUNING): ActOutcome | null {
  const view = actsView(w, house, person, T);
  if (!view || !view.open.includes(kind)) return null;
  const head = w.people[w.factions[house].leader];
  const p = w.people[person];
  const stones = Math.max(0, Math.floor(opts.stones ?? 0));
  let r: ActResult;
  if (kind === 'gift') r = gift(w, T, head, p, stones);
  else if (kind === 'favour') r = askFavour(w, T, head, p, stones);
  else if (kind === 'callIn') r = callIn(w, T, head, p, stones);
  else if (kind === 'apologise') r = apologise(w, T, head, p);
  else if (kind === 'sworn') r = proposeSworn(w, T, head, p);
  else if (kind === 'against') {
    if (opts.about === undefined || !view.about.some((q) => q.id === opts.about)) return null;
    r = speakAgainst(w, T, head, p, w.people[opts.about]);
  } else {
    const ours = opts.ours !== undefined ? w.people[opts.ours] : undefined;
    if (!ours || !view.matches.some((m) => m.id === ours.id)) return null;
    r = proposeMarriage(w, T, head, ours, p);
  }
  return { act: kind, yes: r.yes, text: `${ACT_LABEL[kind]} ${fullName(w.people[r.to])}: ${r.why}.`, ...(r.stones ? { stones: r.stones } : {}) };
}
