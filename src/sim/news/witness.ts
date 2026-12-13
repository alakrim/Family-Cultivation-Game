// N1 (Witnesses) and N2 (Telling & Rumour) — docs/08-news-brief.md §3.
//
// Reads the year's new chronicle events (the truth) and decides who witnessed each
// event, what they could tell of the people involved, whether they told their leader,
// and how word spreads from faction to faction with falling certainty and occasional
// distortion. Writes strictly to `w.news`, never mutating any other world state.

import type { ChronicleEvent, Faction, Person, World } from '../types.ts';
import { REALM_NAMES } from '../types.ts';
import { below, clamp, div, roll } from '../util.ts';
import { t, type Tuning } from '../tuning.ts';
import { age, alive, fullName } from '../people.ts';
import { secluded } from '../seclusion.ts';
import { opinion } from '../factions.ts';
import { renownRegard } from '../standing.ts';
import { NEWS_CONTENT, fillTemplate } from './templates.ts';
import { distortRealm, impressionOf } from './perception.ts';
import type { DistortionKind, NewsItem, NewsState, NewsStats } from './types.ts';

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

function addFactionItem(
  state: NewsState,
  factionId: number,
  heardIdx: (Map<number, number> | undefined)[],
  item: NewsItem,
): boolean {
  let byEvent = heardIdx[factionId];
  if (!byEvent) {
    byEvent = new Map();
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

/**
 * Once a year, at the end of the year (`src/sim/step.ts`):
 *   1. Determine who witnessed each new chronicle event of this year (N1).
 *   2. Witnesses decide whether to tell their faction's leader (N2).
 *   3. Factions pass recent rumours to allies, in-laws and neighbours, losing
 *      certainty and sometimes distorting a detail (N2).
 *   4. Prune old witnesses and expired/excess news items to stay bounded.
 */
export function newsStepYear(w: World, T: Tuning): void {
  const state = ensureNewsState(w);
  const minAge = t(T, 'news.witness.minAge');
  const maxPerEvent = t(T, 'news.witness.maxPerEvent');
  const percBonus = t(T, 'news.witness.perceptionBonus');
  const secPenalty = t(T, 'news.witness.secludedPenalty');
  const hopCap = t(T, 'news.rumour.hopBucketCap');

  // Hoist perception weights so witness rolls avoid repeated tuning lookups.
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

  const tellParams: TellParams = {
    baseChance: t(T, 'news.tell.baseChance'),
    notabilityBonus: t(T, 'news.tell.notabilityBonus'),
    loyaltyWeight: t(T, 'news.tell.loyaltyWeight'),
    guilePenalty: t(T, 'news.tell.guilePenalty'),
    opinionWeight: t(T, 'news.tell.opinionWeight'),
    seclusionLeak: t(T, 'news.tell.seclusionLeak'),
    seclusionLoyaltyDiv: t(T, 'news.tell.seclusionLoyaltyDiv'),
  };

  const startIdx = state.lastChronicleIndex;
  const endIdx = w.chronicle.length;
  state.lastChronicleIndex = endIdx;

  // Build O(1) index of existing faction news by eventIndex (plain array keyed by faction id).
  const heardIdx: (Map<number, number> | undefined)[] = new Array(w.factions.length);
  for (const fidStr in state.byFaction) {
    const fid = Number(fidStr);
    const items = state.byFaction[fid];
    if (!items) continue;
    const map = new Map<number, number>();
    for (let i = 0; i < items.length; i++) map.set(items[i].eventIndex, i);
    heardIdx[fid] = map;
  }

  // ---------------------------------------------------------------- N1 & N2a: Witnesses & direct reports
  if (startIdx < endIdx) {
    const countyCount = w.counties.length;
    const livingByCounty: Person[][] = Array.from({ length: countyCount }, () => []);
    for (let i = 0; i < w.living.length; i++) {
      const p = w.living[i];
      if (!alive(p) || age(w, p) < minAge) continue;
      if (p.county >= 0 && p.county < countyCount) livingByCounty[p.county].push(p);
    }

    const rangeCache = new Map<number, { dist1: number[]; distFar: number[] }>();
    const localCh = t(T, 'news.witness.localChance');
    const regionalCh = t(T, 'news.witness.regionalChance');
    const greatCh = t(T, 'news.witness.greatChance');
    const nbCh = t(T, 'news.witness.neighbourChance');
    const omenRange = t(T, 'news.witness.omenRange');
    const omenFarCh = t(T, 'news.witness.omenFarChance');
    const certStart = t(T, 'news.rumour.certaintyStart');
    const certOmen = t(T, 'news.rumour.certaintyOmen');

    for (let ei = startIdx; ei < endIdx; ei++) {
      const e = w.chronicle[ei];
      // Private plot whispers are already internal two-person reports in reports.ts.
      if (e.kind === 'plot.whisper') continue;

      state.stats.eventsProcessed++;
      const county = eventCounty(w, e);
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
      if (directWitnesses.length > 1) directWitnesses.sort((a, b) => a - b);

      // Great events (notability 3) and omens can be seen from neighbouring counties.
      if (county >= 0 && isOmenEvent(e)) {
        let cached = rangeCache.get(county);
        if (!cached) {
          cached = countiesInRange(w, county, omenRange);
          rangeCache.set(county, cached);
        }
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

  // ---------------------------------------------------------------- N2b: Spreading rumours between factions
  const aliveFactions: Faction[] = [];
  const aliveFlag: boolean[] = new Array(w.factions.length).fill(false);
  for (let i = 0; i < w.factions.length; i++) {
    const f = w.factions[i];
    if (f.ended < 0) {
      aliveFactions.push(f);
      aliveFlag[f.id] = true;
    }
  }

  // Build faction neighbour map from adjacent county ownership in one pass.
  const neighboursOf: (Set<number> | undefined)[] = new Array(w.factions.length);
  for (let ci = 0; ci < w.counties.length; ci++) {
    const owner = w.counties[ci].owner;
    if (owner < 0 || !aliveFlag[owner]) continue;
    let set = neighboursOf[owner];
    if (!set) {
      set = new Set();
      neighboursOf[owner] = set;
    }
    const adj = w.adjacency[ci];
    if (!adj) continue;
    for (let ai = 0; ai < adj.length; ai++) {
      const other = w.counties[adj[ai]]?.owner ?? -1;
      if (other >= 0 && other !== owner && aliveFlag[other]) set.add(other);
    }
  }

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

  // Lazily indexed only if a 'person' distortion actually triggers this year.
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

  // Collect new rumours into a buffer first so news travels at most one hop per year.
  const pending: { targetFaction: number; item: NewsItem }[] = [];

  for (let fi = 0; fi < aliveFactions.length; fi++) {
    const f = aliveFactions[fi];
    const items = state.byFaction[f.id];
    if (!items || items.length === 0) continue;

    // Build deterministic sorted recipient list (allies, in-laws, and county neighbours).
    const recipients = new Set<number>(neighboursOf[f.id] ?? []);
    for (const otherStr in f.relations) {
      const otherId = Number(otherStr);
      if (!aliveFlag[otherId] || otherId === f.id) continue;
      const rel = f.relations[otherId];
      if (rel.alliance || rel.marriages > 0) recipients.add(otherId);
    }
    if (recipients.size === 0) continue;
    const sortedRecipients = [...recipients].sort((a, b) => a - b);

    // Pre-compute spread chance per recipient for this sender once.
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
        if (heardIdx[gId]?.has(item.eventIndex)) continue;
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

  // ---------------------------------------------------------------- Prune old state
  const keepAfter = w.year - t(T, 'news.rumour.years');
  const maxItems = t(T, 'news.rumour.maxPerFaction');

  if (state.witnesses.length > 0 && state.witnesses[0].year <= keepAfter) {
    let firstValid = 0;
    while (firstValid < state.witnesses.length && state.witnesses[firstValid].year <= keepAfter) firstValid++;
    state.witnesses = state.witnesses.slice(firstValid);
  }

  for (const fidStr in state.byFaction) {
    const fid = Number(fidStr);
    if (!aliveFlag[fid]) {
      delete state.byFaction[fid];
      continue;
    }
    let list = state.byFaction[fid];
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
