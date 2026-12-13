// N1 (Witnesses), N2 (Telling & Rumour), and V0 (per-xun spread for smooth ticks)
// — docs/08-news-brief.md §3, docs/09-voice-brief.md §3 V0.
//
// Reads chronicle events (the truth) and decides who witnessed each event, what they
// could tell of the people involved, whether they told their leader, and how word
// spreads from faction to faction with falling certainty and occasional distortion.
// Writes strictly to `w.news`, never mutating any other world state.

import type { ChronicleEvent, Faction, Person, World } from '../types.ts';
import { REALM_NAMES, XUN_PER_YEAR } from '../types.ts';
import { below, clamp, div, roll } from '../util.ts';
import { t, type Tuning } from '../tuning.ts';
import { age, alive, fullName } from '../people.ts';
import { secluded } from '../seclusion.ts';
import { opinion } from '../factions.ts';
import { renownRegard } from '../standing.ts';
import { NEWS_CONTENT, fillTemplate } from './templates.ts';
import { distortRealm, impressionOf } from './perception.ts';
import type { DistortionKind, NewsItem, NewsState, NewsStats } from './types.ts';

// Quiet xuns (skipping the world passes at 0 lives, 9 marriages, 18 intel, 22 treasures,
// 27 economy, and 35 year-end stateDigest) so per-faction rumour spreading never stacks
// onto heavy ticks (docs/09 V0).
const QUIET_XUNS = [
  1, 2, 3, 4, 5, 6, 7, 8,
  10, 11, 12, 13, 14, 15, 16, 17,
  19, 20, 21,
  23, 24, 25, 26,
  28, 29, 30, 31, 32, 33, 34,
] as const;

const spreadXunOf = (factionId: number): number => QUIET_XUNS[(factionId * 7 + 3) % QUIET_XUNS.length];

function emptyStats(): NewsStats {
  return {
    eventsProcessed: 0,
    eventsSeen: 0,
    eventsUnseen: 0,
    witnessTotal: 0,
    directReports: 0,
    rumoursSpread: 0,
    rumoursDistorted: 0,
    distortedRealm: 0,
    distortedCounty: 0,
    distortedPerson: 0,
    byKindSeen: {},
    byKindUnseen: {},
    byNotabilitySeen: {},
    byNotabilityUnseen: {},
    byKindHops: {},
  };
}

/** Initialize `w.news` if absent. */
export function ensureNewsState(w: World): NewsState {
  const existing = w.news as NewsState | undefined;
  if (existing && typeof existing.lastChronicleIndex === 'number' && existing.byFaction && existing.stats) {
    return existing;
  }
  const fresh: NewsState = {
    lastChronicleIndex: 0,
    nextId: 1,
    witnesses: [],
    byFaction: {},
    stats: emptyStats(),
  };
  w.news = fresh;
  return fresh;
}

function recordHop(stats: NewsStats, kind: string, hops: number, cap: number): void {
  const arr = (stats.byKindHops[kind] ??= new Array(cap + 1).fill(0));
  const bucket = Math.min(cap, Math.max(0, hops));
  arr[bucket]++;
}

function countyName(w: World, county: number): string {
  return county >= 0 && county < w.geo.counties.length ? w.geo.counties[county].name : 'the wilds';
}

function eventCounty(w: World, e: ChronicleEvent): number {
  if (e.county >= 0) return e.county;
  for (const pid of e.people) {
    if (pid >= 0 && pid < w.people.length) return w.people[pid].county;
  }
  for (const fid of e.factions) {
    if (fid >= 0 && fid < w.factions.length && w.factions[fid].seat >= 0) return w.factions[fid].seat;
  }
  return -1;
}

/** Collect counties at exact hop distances 1..maxRange using BFS over w.adjacency. */
function countiesInRange(w: World, start: number, maxRange: number): { dist1: number[]; distFar: number[] } {
  if (start < 0 || maxRange < 1) return { dist1: [], distFar: [] };
  const visited = new Set<number>([start]);
  let frontier = [start];
  const dist1: number[] = [];
  const distFar: number[] = [];

  for (let d = 1; d <= maxRange; d++) {
    const next: number[] = [];
    for (const c of frontier) {
      for (const nb of w.adjacency[c] ?? []) {
        if (visited.has(nb)) continue;
        visited.add(nb);
        next.push(nb);
        if (d === 1) dist1.push(nb);
        else distFar.push(nb);
      }
    }
    frontier = next;
    if (frontier.length === 0) break;
  }
  dist1.sort((a, b) => a - b);
  distFar.sort((a, b) => a - b);
  return { dist1, distFar };
}

function isOmenEvent(e: ChronicleEvent): boolean {
  return (
    e.notability >= 3 ||
    e.kind === 'treasure.omen' ||
    e.kind === 'duel.high' ||
    e.kind === 'duel.treasure'
  );
}

interface TellParams {
  baseChance: number;
  notabilityBonus: number;
  loyaltyWeight: number;
  guilePenalty: number;
  opinionWeight: number;
  seclusionLeak: number;
  seclusionLoyaltyDiv: number;
}

function readTellParams(T: Tuning): TellParams {
  return {
    baseChance: t(T, 'news.tell.baseChance'),
    notabilityBonus: t(T, 'news.tell.notabilityBonus'),
    loyaltyWeight: t(T, 'news.tell.loyaltyWeight'),
    guilePenalty: t(T, 'news.tell.guilePenalty'),
    opinionWeight: t(T, 'news.tell.opinionWeight'),
    seclusionLeak: t(T, 'news.tell.seclusionLeak'),
    seclusionLoyaltyDiv: t(T, 'news.tell.seclusionLoyaltyDiv'),
  };
}

/** Chance (0..100) a witness chooses to report what they saw to their faction's leader. */
function tellLeaderChance(
  w: World,
  T: Tuning,
  tp: TellParams,
  witness: Person,
  f: Faction,
  notability: number,
  isSeclusionEvent: boolean,
): number {
  if (f.leader < 0) return 0;
  if (witness.id === f.leader) return 100;
  const leader = w.people[f.leader];
  const op = clamp(opinion(w, witness, leader) + renownRegard(w, T, witness, f), -100, 100);
  const q = witness.personality;
  let chance =
    tp.baseChance +
    Math.max(0, notability - 1) * tp.notabilityBonus +
    div(q.loyalty * tp.loyaltyWeight, 100) -
    div(q.guile * tp.guilePenalty, 100) +
    div(op * tp.opinionWeight, 100);
  if (isSeclusionEvent) chance = Math.min(chance, tp.seclusionLeak + div(q.loyalty, Math.max(1, tp.seclusionLoyaltyDiv)));
  return clamp(chance, 0, 100);
}

function buildFactionEventMap(state: NewsState, factionId: number): Map<number, number> {
  const map = new Map<number, number>();
  const items = state.byFaction[factionId];
  if (items) {
    for (let i = 0; i < items.length; i++) map.set(items[i].eventIndex, i);
  }
  return map;
}

function addFactionItem(
  state: NewsState,
  factionId: number,
  heardIdx: (Map<number, number> | undefined)[],
  item: NewsItem,
): boolean {
  let byEvent = heardIdx[factionId];
  if (!byEvent) {
    byEvent = buildFactionEventMap(state, factionId);
    heardIdx[factionId] = byEvent;
  }
  const prevIdx = byEvent.get(item.eventIndex);
  if (prevIdx !== undefined) {
    const list = state.byFaction[factionId];
    const prev = list?.[prevIdx];
    // Keep whichever report has higher certainty (e.g. a direct witness replaces an omen).
    if (prev && item.certainty <= prev.certainty) return false;
    if (list && prevIdx < list.length) list[prevIdx] = item;
    return true;
  }
  let list = state.byFaction[factionId];
  if (!list) {
    list = [];
    state.byFaction[factionId] = list;
  }
  byEvent.set(item.eventIndex, list.length);
  list.push(item);
  return true;
}

/** Strip a prior rumour wrapper prefix so multi-hop rumours stay readable and concise. */
function coreDetail(item: NewsItem): string {
  if (item.hops === 0) return item.text;
  const sep = item.text.indexOf('): ');
  return sep >= 0 ? item.text.slice(sep + 3) : item.text;
}

/** Process chronicle events `[startIdx, endIdx)` for N1 witnesses and N2a direct reports. */
function processEvents(
  w: World,
  T: Tuning,
  state: NewsState,
  heardIdx: (Map<number, number> | undefined)[],
  startIdx: number,
  endIdx: number,
): void {
  if (startIdx >= endIdx) return;

  const minAge = t(T, 'news.witness.minAge');
  const maxPerEvent = t(T, 'news.witness.maxPerEvent');
  const percBonus = t(T, 'news.witness.perceptionBonus');
  const secPenalty = t(T, 'news.witness.secludedPenalty');
  const hopCap = t(T, 'news.rumour.hopBucketCap');
  const localCh = t(T, 'news.witness.localChance');
  const regionalCh = t(T, 'news.witness.regionalChance');
  const greatCh = t(T, 'news.witness.greatChance');
  const nbCh = t(T, 'news.witness.neighbourChance');
  const omenRange = t(T, 'news.witness.omenRange');
  const omenFarCh = t(T, 'news.witness.omenFarChance');
  const certStart = t(T, 'news.rumour.certaintyStart');
  const certOmen = t(T, 'news.rumour.certaintyOmen');
  const tellParams = readTellParams(T);

  const pw0 = Math.max(0, t(T, 'news.perception.dist.0'));
  const pw1 = Math.max(0, t(T, 'news.perception.dist.1'));
  const pw2 = Math.max(0, t(T, 'news.perception.dist.2'));
  const pw3 = Math.max(0, t(T, 'news.perception.dist.3'));
  const pw4 = Math.max(0, t(T, 'news.perception.dist.4'));
  const percTotal = pw0 + pw1 + pw2 + pw3 + pw4;
  const percCache = new Map<number, number>();
  const getPerc = (pid: number): number => {
    const cached = percCache.get(pid);
    if (cached !== undefined) return cached;
    let tier = 1;
    if (percTotal > 0) {
      let r = below(percTotal, w.seed, 'NEWS/perception', pid);
      if ((r -= pw0) < 0) tier = 0;
      else if ((r -= pw1) < 0) tier = 1;
      else if ((r -= pw2) < 0) tier = 2;
      else if ((r -= pw3) < 0) tier = 3;
      else tier = 4;
    }
    percCache.set(pid, tier);
    return tier;
  };

  // Pre-collect only the counties actually needed for this batch so small per-xun slices stay fast.
  const countyCount = w.counties.length;
  const neededCounty = new Uint8Array(countyCount);
  const rangeCache = new Map<number, { dist1: number[]; distFar: number[] }>();
  const eventCounties: number[] = new Array(endIdx - startIdx);
  let hasAnyCounty = false;

  for (let ei = startIdx; ei < endIdx; ei++) {
    const e = w.chronicle[ei];
    if (e.kind === 'plot.whisper') {
      eventCounties[ei - startIdx] = -1;
      continue;
    }
    const c = eventCounty(w, e);
    eventCounties[ei - startIdx] = c;
    if (c >= 0 && c < countyCount) {
      neededCounty[c] = 1;
      hasAnyCounty = true;
      if (isOmenEvent(e)) {
        let cached = rangeCache.get(c);
        if (!cached) {
          cached = countiesInRange(w, c, omenRange);
          rangeCache.set(c, cached);
        }
        for (let i = 0; i < cached.dist1.length; i++) neededCounty[cached.dist1[i]] = 1;
        for (let i = 0; i < cached.distFar.length; i++) neededCounty[cached.distFar[i]] = 1;
      }
    }
  }

  const livingByCounty: (Person[] | undefined)[] = new Array(countyCount);
  if (hasAnyCounty) {
    for (let i = 0; i < w.living.length; i++) {
      const p = w.living[i];
      const c = p.county;
      if (c < 0 || c >= countyCount || !neededCounty[c]) continue;
      if (!alive(p) || age(w, p) < minAge) continue;
      let list = livingByCounty[c];
      if (!list) {
        list = [];
        livingByCounty[c] = list;
      }
      list.push(p);
    }
  }

  for (let ei = startIdx; ei < endIdx; ei++) {
    const e = w.chronicle[ei];
    // Private plot whispers are already internal two-person reports in reports.ts.
    if (e.kind === 'plot.whisper') continue;

    state.stats.eventsProcessed++;
    const county = eventCounties[ei - startIdx];
    const directWitnesses: number[] = [];
    const omenWitnesses: number[] = [];
    const seenIds = new Set<number>();

    // Participants who are alive witnessed what they took part in.
    for (let pi = 0; pi < e.people.length; pi++) {
      const pid = e.people[pi];
      if (pid < 0 || pid >= w.people.length) continue;
      const p = w.people[pid];
      if (!alive(p) || seenIds.has(p.id)) continue;
      seenIds.add(p.id);
      directWitnesses.push(p.id);
    }

    // People living in the same county may notice the event.
    const baseSameCounty = e.notability >= 3 ? greatCh : e.notability === 2 ? regionalCh : localCh;
    const isSeclusion = e.kind === 'secluded';
    const subjectId = e.people.length > 0 && e.people[0] >= 0 && e.people[0] < w.people.length ? e.people[0] : -1;
    const subject = subjectId >= 0 ? w.people[subjectId] : null;
    const subjectFaction = e.factions.length > 0 && e.factions[0] >= 0 ? e.factions[0] : subject ? subject.faction : -1;

    if (county >= 0 && county < countyCount) {
      const locals = livingByCounty[county];
      if (locals) {
        for (let li = 0; li < locals.length; li++) {
          if (directWitnesses.length >= maxPerEvent) break;
          const p = locals[li];
          if (seenIds.has(p.id)) continue;
          const isSec = secluded(w, p);
          if (isSec && secPenalty === 0) continue;
          const tier = getPerc(p.id);
          let chance = baseSameCounty + Math.max(0, tier - 1) * percBonus;
          if (isSeclusion && p.faction !== subjectFaction) {
            chance = tellParams.seclusionLeak + Math.max(0, tier - 1) * percBonus;
          }
          if (isSec) chance = div(chance * secPenalty, 100);
          chance = clamp(chance, 0, 100);
          if (chance > 0 && roll(chance, w.seed, 'NEWS/witness/local', ei, p.id)) {
            seenIds.add(p.id);
            directWitnesses.push(p.id);
          }
        }
      }
    }
    if (directWitnesses.length > 1) directWitnesses.sort((a, b) => a - b);

    // Great events (notability 3) and omens can be seen from neighbouring counties.
    if (county >= 0 && isOmenEvent(e)) {
      const cached = rangeCache.get(county);
      if (cached) {
        const { dist1, distFar } = cached;
        for (let ci = 0; ci < dist1.length; ci++) {
          if (omenWitnesses.length >= maxPerEvent) break;
          const people = livingByCounty[dist1[ci]];
          if (!people) continue;
          for (let li = 0; li < people.length; li++) {
            if (omenWitnesses.length >= maxPerEvent) break;
            const p = people[li];
            if (seenIds.has(p.id)) continue;
            const isSec = secluded(w, p);
            if (isSec && secPenalty === 0) continue;
            const tier = getPerc(p.id);
            let chance = nbCh + Math.max(0, tier - 1) * percBonus;
            if (isSec) chance = div(chance * secPenalty, 100);
            if (chance > 0 && roll(clamp(chance, 0, 100), w.seed, 'NEWS/witness/nb', ei, p.id)) {
              seenIds.add(p.id);
              omenWitnesses.push(p.id);
            }
          }
        }
        for (let ci = 0; ci < distFar.length; ci++) {
          if (omenWitnesses.length >= maxPerEvent) break;
          const people = livingByCounty[distFar[ci]];
          if (!people) continue;
          for (let li = 0; li < people.length; li++) {
            if (omenWitnesses.length >= maxPerEvent) break;
            const p = people[li];
            if (seenIds.has(p.id)) continue;
            const isSec = secluded(w, p);
            if (isSec && secPenalty === 0) continue;
            const tier = getPerc(p.id);
            let chance = omenFarCh + Math.max(0, tier - 1) * percBonus;
            if (isSec) chance = div(chance * secPenalty, 100);
            if (chance > 0 && roll(clamp(chance, 0, 100), w.seed, 'NEWS/witness/far', ei, p.id)) {
              seenIds.add(p.id);
              omenWitnesses.push(p.id);
            }
          }
        }
      }
      if (omenWitnesses.length > 1) omenWitnesses.sort((a, b) => a - b);
    }

    const totalWitnesses = directWitnesses.length + omenWitnesses.length;
    if (totalWitnesses > 0) {
      state.stats.eventsSeen++;
      state.stats.witnessTotal += totalWitnesses;
      state.stats.byKindSeen[e.kind] = (state.stats.byKindSeen[e.kind] ?? 0) + 1;
      state.stats.byNotabilitySeen[e.notability] = (state.stats.byNotabilitySeen[e.notability] ?? 0) + 1;
    } else {
      state.stats.eventsUnseen++;
      state.stats.byKindUnseen[e.kind] = (state.stats.byKindUnseen[e.kind] ?? 0) + 1;
      state.stats.byNotabilityUnseen[e.notability] = (state.stats.byNotabilityUnseen[e.notability] ?? 0) + 1;
    }

    const toldFactions: number[] = [];
    const cName = countyName(w, county);

    const processWitness = (pid: number, isOmen: boolean) => {
      const witness = w.people[pid];
      if (!witness || witness.faction < 0) return;
      const f = w.factions[witness.faction];
      if (!f || f.ended >= 0 || f.leader < 0) return;
      if (toldFactions.includes(f.id)) return;

      // A household always knows when one of its own enters seclusion.
      const ownSeclusion = isSeclusion && subjectFaction === f.id;
      const chance = ownSeclusion ? 100 : tellLeaderChance(w, T, tellParams, witness, f, e.notability, isSeclusion);
      if (chance <= 0) return;
      if (chance < 100 && !roll(chance, w.seed, 'NEWS/tell', ei, witness.id, f.id)) return;

      // Determine what this witness perceived of the subject person.
      let perceivedPerson = -1;
      let perceivedRealm = -1;
      let farBeyond = false;
      let glimpsedHidden = false;
      let whoLabel = NEWS_CONTENT.impressions.stranger;

      if (subject) {
        const imp = impressionOf(w, T, witness, subject, ei);
        perceivedPerson = imp.knownName ? subject.id : -1;
        perceivedRealm = imp.apparentRealm;
        farBeyond = imp.farBeyond;
        glimpsedHidden = imp.glimpsedHidden;
        whoLabel = imp.summary;
      }

      const detail = subject && perceivedPerson < 0 ? `${whoLabel} (${e.kind})` : e.text;
      let text: string;
      if (isSeclusion && subject) {
        text = fillTemplate(NEWS_CONTENT.reports.secluded, {
          teller: fullName(witness),
          who: whoLabel,
          county: cName,
        });
      } else if (isOmen) {
        text = fillTemplate(NEWS_CONTENT.reports.omen, {
          teller: fullName(witness),
          county: cName,
          detail,
        });
      } else if (witness.id === f.leader) {
        text = fillTemplate(NEWS_CONTENT.reports.witnessSelf, {
          county: cName,
          detail,
        });
      } else {
        text = fillTemplate(NEWS_CONTENT.reports.witness, {
          teller: fullName(witness),
          county: cName,
          detail,
        });
      }

      const item: NewsItem = {
        id: state.nextId++,
        eventIndex: ei,
        year: e.year,
        heardYear: w.year,
        kind: e.kind,
        notability: e.notability,
        subjectPerson: perceivedPerson,
        subjectFaction,
        perceivedRealm,
        farBeyond,
        glimpsedHidden,
        county,
        sourceFaction: -1,
        teller: witness.id,
        hops: 0,
        certainty: isOmen ? certOmen : certStart,
        distortion: 'none',
        text,
      };

      if (addFactionItem(state, f.id, heardIdx, item)) {
        toldFactions.push(f.id);
        state.stats.directReports++;
        recordHop(state.stats, e.kind, 0, hopCap);
      }
    };

    for (let i = 0; i < directWitnesses.length; i++) processWitness(directWitnesses[i], false);
    for (let i = 0; i < omenWitnesses.length; i++) processWitness(omenWitnesses[i], true);
    if (toldFactions.length > 1) toldFactions.sort((a, b) => a - b);

    state.witnesses.push({
      eventIndex: ei,
      year: e.year,
      kind: e.kind,
      notability: e.notability,
      county,
      directWitnesses,
      omenWitnesses,
      toldFactions,
    });
  }
}

/** Spread recent rumours from `senders` to their allies, in-laws and neighbours (N2b). */
function spreadFromFactions(
  w: World,
  T: Tuning,
  state: NewsState,
  heardIdx: (Map<number, number> | undefined)[],
  senders: Faction[],
  preventSameYearRelay: boolean,
): void {
  if (senders.length === 0) return;

  const minAge = t(T, 'news.witness.minAge');
  const maxHops = t(T, 'news.rumour.maxHops');
  const certDrop = t(T, 'news.rumour.certaintyDrop');
  const certMin = t(T, 'news.rumour.certaintyMin');
  const allySpread = t(T, 'news.rumour.allySpread');
  const nbSpread = t(T, 'news.rumour.neighbourSpread');
  const hostilePen = t(T, 'news.rumour.hostilePenalty');
  const distortCh = t(T, 'news.rumour.distortChance');
  const minNotability = t(T, 'news.rumour.minNotabilitySpread');
  const spreadWindow = t(T, 'news.rumour.spreadWindow');
  const feudFloor = t(T, 'relation.feudFloor');
  const hopCap = t(T, 'news.rumour.hopBucketCap');

  const senderSet = new Set(senders.map((f) => f.id));
  const neighboursOf: (Set<number> | undefined)[] = new Array(w.factions.length);
  for (let ci = 0; ci < w.counties.length; ci++) {
    const owner = w.counties[ci].owner;
    if (owner < 0 || !senderSet.has(owner)) continue;
    let set = neighboursOf[owner];
    if (!set) {
      set = new Set();
      neighboursOf[owner] = set;
    }
    const adj = w.adjacency[ci];
    if (!adj) continue;
    for (let ai = 0; ai < adj.length; ai++) {
      const other = w.counties[adj[ai]]?.owner ?? -1;
      if (other >= 0 && other !== owner && w.factions[other]?.ended < 0) set.add(other);
    }
  }

  let livingByFaction: Map<number, Person[]> | null = null;
  const getFactionMembers = (fid: number): Person[] => {
    if (!livingByFaction) {
      livingByFaction = new Map();
      for (let i = 0; i < w.living.length; i++) {
        const p = w.living[i];
        if (!alive(p) || p.faction < 0 || age(w, p) < minAge) continue;
        let list = livingByFaction.get(p.faction);
        if (!list) {
          list = [];
          livingByFaction.set(p.faction, list);
        }
        list.push(p);
      }
    }
    return livingByFaction.get(fid) ?? [];
  };

  const pending: { targetFaction: number; item: NewsItem }[] = [];

  for (let fi = 0; fi < senders.length; fi++) {
    const f = senders[fi];
    if (f.ended >= 0) continue;
    const items = state.byFaction[f.id];
    if (!items || items.length === 0) continue;

    const recipients = new Set<number>(neighboursOf[f.id] ?? []);
    for (const otherStr in f.relations) {
      const otherId = Number(otherStr);
      if (otherId === f.id || !w.factions[otherId] || w.factions[otherId].ended >= 0) continue;
      const rel = f.relations[otherId];
      if (rel.alliance || rel.marriages > 0) recipients.add(otherId);
    }
    if (recipients.size === 0) continue;
    const sortedRecipients = [...recipients].sort((a, b) => a - b);

    const recChances = sortedRecipients.map((gId) => {
      const rel = f.relations[gId];
      const friendly = Boolean(rel && (rel.alliance || rel.marriages > 0));
      let chance = friendly ? allySpread : nbSpread;
      if (rel && (rel.war || rel.value <= feudFloor)) {
        chance = div(chance * hostilePen, 100);
      }
      return clamp(chance, 0, 100);
    });

    for (let ii = 0; ii < items.length; ii++) {
      const item = items[ii];
      if (item.hops >= maxHops) continue;
      if (preventSameYearRelay && item.hops > 0 && item.heardYear >= w.year) continue;
      if (w.year - item.heardYear > spreadWindow) continue;
      if (item.notability < minNotability && item.kind !== 'secluded') continue;
      const nextCert = item.certainty - certDrop;
      if (nextCert < certMin) continue;
      // Don't spread a faction's own internal seclusion secret on its own initiative.
      if (item.kind === 'secluded' && item.subjectFaction === f.id && item.hops === 0) continue;

      const baseDetail = coreDetail(item);

      for (let ri = 0; ri < sortedRecipients.length; ri++) {
        const chance = recChances[ri];
        if (chance <= 0) continue;
        const gId = sortedRecipients[ri];
        let gMap = heardIdx[gId];
        if (!gMap) {
          gMap = buildFactionEventMap(state, gId);
          heardIdx[gId] = gMap;
        }
        if (gMap.has(item.eventIndex)) continue;
        if (!roll(chance, w.seed, 'NEWS/spread', w.year, item.id, gId)) continue;

        let nextRealm = item.perceivedRealm;
        let nextCounty = item.county;
        let nextPerson = item.subjectPerson;
        let distortion: DistortionKind = item.distortion;
        let stepDistorted: DistortionKind = 'none';

        if (distortCh > 0 && roll(distortCh, w.seed, 'NEWS/distort', w.year, item.id, gId)) {
          const options: DistortionKind[] = [];
          if (nextRealm >= 1 && !item.farBeyond) options.push('realm');
          if (nextCounty >= 0 && (w.adjacency[nextCounty]?.length ?? 0) > 0) options.push('county');
          if (nextPerson >= 0) options.push('person');

          if (options.length > 0) {
            const pick = options[below(options.length, w.seed, 'NEWS/distort/pick', w.year, item.id, gId)];
            stepDistorted = pick;
            distortion = pick;
            if (pick === 'realm') {
              nextRealm = distortRealm(w, nextRealm, item.eventIndex, gId);
              state.stats.distortedRealm++;
            } else if (pick === 'county') {
              const adj = w.adjacency[nextCounty];
              nextCounty = adj[below(adj.length, w.seed, 'NEWS/distort/county', w.year, item.id, gId)];
              state.stats.distortedCounty++;
            } else if (pick === 'person') {
              const peers = item.subjectFaction >= 0 ? getFactionMembers(item.subjectFaction) : [];
              const otherPeers = peers.filter((p) => p.id !== nextPerson);
              if (otherPeers.length > 0 && below(2, w.seed, 'NEWS/distort/who', w.year, item.id, gId) === 0) {
                nextPerson = otherPeers[below(otherPeers.length, w.seed, 'NEWS/distort/peer', w.year, item.id, gId)].id;
              } else {
                nextPerson = -1;
              }
              state.stats.distortedPerson++;
            }
            state.stats.rumoursDistorted++;
          }
        }

        let text: string;
        if (stepDistorted === 'realm') {
          const whoStr =
            nextPerson >= 0 && nextPerson < w.people.length
              ? fullName(w.people[nextPerson])
              : NEWS_CONTENT.impressions.stranger;
          text = fillTemplate(NEWS_CONTENT.reports.rumourDistortedRealm, {
            source: f.name,
            certainty: nextCert,
            who: whoStr,
            realm: REALM_NAMES[clamp(nextRealm, 0, 6)],
            county: countyName(w, nextCounty),
            kind: item.kind,
          });
        } else if (stepDistorted === 'county') {
          text = fillTemplate(NEWS_CONTENT.reports.rumourDistortedCounty, {
            source: f.name,
            certainty: nextCert,
            detail: baseDetail,
            county: countyName(w, nextCounty),
          });
        } else if (stepDistorted === 'person') {
          const whoStr =
            nextPerson >= 0 && nextPerson < w.people.length
              ? fullName(w.people[nextPerson])
              : NEWS_CONTENT.impressions.stranger;
          text = fillTemplate(NEWS_CONTENT.reports.rumourDistortedPerson, {
            source: f.name,
            certainty: nextCert,
            who: whoStr,
            county: countyName(w, nextCounty),
            kind: item.kind,
          });
        } else {
          text = fillTemplate(NEWS_CONTENT.reports.rumour, {
            source: f.name,
            certainty: nextCert,
            detail: baseDetail,
          });
        }

        pending.push({
          targetFaction: gId,
          item: {
            id: state.nextId++,
            eventIndex: item.eventIndex,
            year: item.year,
            heardYear: w.year,
            kind: item.kind,
            notability: item.notability,
            subjectPerson: nextPerson,
            subjectFaction: item.subjectFaction,
            perceivedRealm: nextRealm,
            farBeyond: item.farBeyond,
            glimpsedHidden: item.glimpsedHidden,
            county: nextCounty,
            sourceFaction: f.id,
            teller: -1,
            hops: item.hops + 1,
            certainty: nextCert,
            distortion,
            text,
          },
        });
      }
    }
  }

  for (let i = 0; i < pending.length; i++) {
    const entry = pending[i];
    if (addFactionItem(state, entry.targetFaction, heardIdx, entry.item)) {
      state.stats.rumoursSpread++;
      recordHop(state.stats, entry.item.kind, entry.item.hops, hopCap);
    }
  }
}

function pruneFactionList(state: NewsState, fid: number, keepAfter: number, certMin: number, maxItems: number): void {
  let list = state.byFaction[fid];
  if (!list || list.length === 0) return;
  let hasExpired = false;
  for (let i = 0; i < list.length; i++) {
    if (list[i].heardYear <= keepAfter || list[i].certainty < certMin) {
      hasExpired = true;
      break;
    }
  }
  if (hasExpired) {
    list = list.filter((item) => item.heardYear > keepAfter && item.certainty >= certMin);
  }
  if (list.length > maxItems) {
    // Keep the most notable, recent, and certain items in a stable order.
    list.sort((a, b) => b.notability - a.notability || b.heardYear - a.heardYear || b.certainty - a.certainty || b.id - a.id);
    list.length = maxItems;
    list.sort((a, b) => a.id - b.id);
  }
  state.byFaction[fid] = list;
}

function pruneWitnessesAndEnded(w: World, T: Tuning, state: NewsState): void {
  const keepAfter = w.year - t(T, 'news.rumour.years');
  const certMin = t(T, 'news.rumour.certaintyMin');
  const maxItems = t(T, 'news.rumour.maxPerFaction');

  if (state.witnesses.length > 0 && state.witnesses[0].year <= keepAfter) {
    let firstValid = 0;
    while (firstValid < state.witnesses.length && state.witnesses[firstValid].year <= keepAfter) firstValid++;
    state.witnesses = state.witnesses.slice(firstValid);
  }

  for (const fidStr in state.byFaction) {
    const fid = Number(fidStr);
    const f = w.factions[fid];
    if (!f || f.ended >= 0) {
      delete state.byFaction[fid];
      continue;
    }
    pruneFactionList(state, fid, keepAfter, certMin, maxItems);
  }
}

/**
 * Full single-shot yearly pass (kept for direct callers and tests).
 * Normal ticks use `newsStepXun` via `newsXun` so no single xun spikes.
 */
export function newsStepYear(w: World, T: Tuning): void {
  const state = ensureNewsState(w);
  const startIdx = state.lastChronicleIndex;
  const endIdx = w.chronicle.length;
  state.lastChronicleIndex = endIdx;

  const heardIdx: (Map<number, number> | undefined)[] = new Array(w.factions.length);
  processEvents(w, T, state, heardIdx, startIdx, endIdx);

  const aliveFactions = w.factions.filter((f) => f.ended < 0);
  spreadFromFactions(w, T, state, heardIdx, aliveFactions, false);
  pruneWitnessesAndEnded(w, T, state);
}

// Ten evenly spaced quiet xuns for witnessing batches (none on 0, 9, 18, 22, 27, or 35).
const WITNESS_XUNS = new Set([2, 5, 8, 12, 15, 20, 24, 28, 31, 34]);

/**
 * Per-xun news pass (docs/09 V0): spreads witnessing, rumour relay, and pruning evenly
 * across the 36 xuns of the year so no tick carries a large spike while keeping yearly
 * hashes strictly deterministic.
 */
export function newsStepXun(w: World, T: Tuning, xun: number): void {
  const state = ensureNewsState(w);
  const heardIdx: (Map<number, number> | undefined)[] = new Array(w.factions.length);

  // 1. Witness chronicle events in small batches on 10 quiet xuns (flushing up to xun 34),
  //    keeping heavy world passes (0, 9, 18, 22, 27) and year-end digest (35) untouched.
  if (WITNESS_XUNS.has(xun)) {
    const startIdx = state.lastChronicleIndex;
    const totalLen = w.chronicle.length;
    const pending = totalLen - startIdx;
    if (pending > 0) {
      const endIdx = xun === XUN_PER_YEAR - 2 ? totalLen : startIdx + Math.min(pending, Math.max(4, Math.ceil(pending / 2)));
      state.lastChronicleIndex = endIdx;
      processEvents(w, T, state, heardIdx, startIdx, endIdx);
    }
  }

  // 2. Spread rumours for the faction(s) whose quiet xun this is, at most 1 hop per year.
  const dueFactions: Faction[] = [];
  for (let i = 0; i < w.factions.length; i++) {
    const f = w.factions[i];
    if (f.ended < 0 && spreadXunOf(f.id) === xun) dueFactions.push(f);
  }
  if (dueFactions.length > 0) {
    spreadFromFactions(w, T, state, heardIdx, dueFactions, true);
    const keepAfter = w.year - t(T, 'news.rumour.years');
    const certMin = t(T, 'news.rumour.certaintyMin');
    const maxItems = t(T, 'news.rumour.maxPerFaction');
    for (let i = 0; i < dueFactions.length; i++) {
      pruneFactionList(state, dueFactions[i].id, keepAfter, certMin, maxItems);
    }
  }

  // 3. Final lightweight housekeeping on xun 34 (and O(factions) ended cleanup on 35):
  //    keeps ended factions removed and every list within bounds before the yearly hash.
  if (xun === XUN_PER_YEAR - 2) {
    pruneWitnessesAndEnded(w, T, state);
  } else if (xun === XUN_PER_YEAR - 1) {
    for (const fidStr in state.byFaction) {
      const fid = Number(fidStr);
      const f = w.factions[fid];
      if (!f || f.ended >= 0) delete state.byFaction[fid];
    }
  }
}

function fnvInt(h: number, n: number): number {
  const v = n | 0;
  h ^= v & 0xff;
  h = Math.imul(h, 0x01000193);
  h ^= (v >>> 8) & 0xff;
  h = Math.imul(h, 0x01000193);
  h ^= (v >>> 16) & 0xff;
  h = Math.imul(h, 0x01000193);
  h ^= (v >>> 24) & 0xff;
  return Math.imul(h, 0x01000193);
}

function distortionCode(d: DistortionKind): number {
  return d === 'none' ? 0 : d === 'realm' ? 1 : d === 'county' ? 2 : 3;
}

/** Stable, compact integer FNV-1a digest of everything in `w.news`, added to the yearly state hash. */
export function buildNewsDigest(w: World): string {
  const state = w.news as NewsState | undefined;
  if (!state || typeof state.lastChronicleIndex !== 'number') return '';
  let h = 0x811c9dc5;
  h = fnvInt(h, state.lastChronicleIndex);
  h = fnvInt(h, state.nextId);
  h = fnvInt(h, state.witnesses.length);

  const wStart = Math.max(0, state.witnesses.length - 16);
  for (let i = wStart; i < state.witnesses.length; i++) {
    const r = state.witnesses[i];
    h = fnvInt(h, r.eventIndex);
    h = fnvInt(h, r.directWitnesses.length);
    h = fnvInt(h, r.omenWitnesses.length);
    h = fnvInt(h, r.toldFactions.length);
  }

  const fids = Object.keys(state.byFaction)
    .map(Number)
    .sort((a, b) => a - b);
  for (let fi = 0; fi < fids.length; fi++) {
    const fid = fids[fi];
    const items = state.byFaction[fid];
    if (!items) continue;
    h = fnvInt(h, fid);
    h = fnvInt(h, items.length);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      h = fnvInt(h, it.id);
      h = fnvInt(h, it.eventIndex);
      h = fnvInt(h, it.heardYear);
      h = fnvInt(h, it.hops);
      h = fnvInt(h, it.certainty);
      h = fnvInt(h, distortionCode(it.distortion));
      h = fnvInt(h, it.perceivedRealm);
      h = fnvInt(h, it.county);
      h = fnvInt(h, it.subjectPerson);
      h = fnvInt(h, (it.farBeyond ? 2 : 0) | (it.glimpsedHidden ? 1 : 0));
    }
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
