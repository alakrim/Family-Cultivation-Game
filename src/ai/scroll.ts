// The world scroll in a novelist's words (docs/17 §2). The simulation fixes the facts: what one
// house knows of its world (src/sim/scroll.ts). A language model may write them as the opening
// of a novel, from that house's point of view, and nothing else. It adds no names, places,
// events, numbers or lore. A reply that names anyone or anything not in the facts, or gives a
// number they do not hold, is set aside, and the template's words are kept.
//
// Written once per world: the caller keeps what this returns with the world.

import type { ScrollFacts, ScrollText, WorldScroll } from '../contracts/screens.ts';
import { ask, loadAiConfig, readyProviders, type AiConfig } from './client.ts';
import scrollContent from '../../data/content/scroll.json' with { type: 'json' };

const LAND = scrollContent.land as Record<string, string>;
const RELIEF = scrollContent.relief as string[];
const RIVER = ['none', 'streams', 'a river', 'a great river'];

export const SCROLL_SYSTEM = [
  'You write the opening pages of a long fantasy novel set in a world of cultivators. You are given, as JSON, what one house knows of its world: its land, the powers it has heard of, the greatest names it has heard among the living and the dead, and what it cannot settle.',
  'Write from that house\'s point of view, in the third person, as a novelist would: grave, vivid and measured, with rhythm, plain enough to read on a phone.',
  'Rules:',
  '- Use only the facts given. Every name of a person, house, place, circuit or realm must come from the facts, spelled exactly as given.',
  '- Invent nothing: no people, places, houses, events, dates, numbers, gods, heavens, prophecies, histories, legends or cultivation lore. Do not explain how cultivation works. Do not name things the facts do not name.',
  '- Tell what is uncertain as uncertain: rumour, report, what some say. "certainty" runs from 0 to 100; below 40 the word is thin, from 75 it is held as known. Say it in words, never as a number. Never tell a rumour as truth.',
  '- "farBeyond" means the one who saw them could not read their strength at all.',
  '- Do not tell the house\'s own history, heads or wars: that is told next.',
  '- In whatTheyCannotSettle, kind is one of: contested (reports disagree on their realm: claims), farBeyond (no one of theirs could read their strength), treasure (a rare treasure of the element in subject is rumoured at place), unread (a house holding land they know, of unknown strength), gone (a house of which only the name is left), unnamed (someone died at place in year, and no one could say who; claims holds their realm if seen), diedFar (subject died at place in year, and no one of theirs could tell how strong they were), summit (the highest realm they have heard named).',
  '- Write 5 to 7 paragraphs, 350 to 550 words in all. Write every number as numerals, as given, never in words.',
  'Answer with one JSON object and nothing else: {"title": "...", "paragraphs": ["...", "..."]}.',
].join('\n');

/** The facts as the model reads them: land in words, keys that say what they hold. */
export function scrollPrompt(facts: ScrollFacts): string {
  const home = facts.home
    ? { seat: facts.home.seated ? facts.home.county : null, whereTheirPeopleAre: facts.home.county, circuit: facts.home.circuit, land: LAND[facts.home.land] ?? facts.home.land, relief: RELIEF[facts.home.relief], river: RIVER[facts.home.river], bySea: facts.home.coastal, landmarksNearby: facts.home.landmarks }
    : null;
  return JSON.stringify({
    house: facts.house,
    houseKind: facts.kind,
    year: facts.year,
    home,
    circuitsTheyKnow: facts.circuits,
    countiesKnownWell: facts.walked,
    countiesKnownOnlyByReport: facts.heardOf,
    powersTheyHaveHeardOf: facts.powers.map((p) => ({ name: p.name, kind: p.kind, seat: p.seat, head: p.head, strongestRealmAsBelieved: p.strongest, strongestFarBeyond: p.farBeyond, certainty: p.certainty, countiesTheyKnowItHolds: p.holds, relationWithThem: p.relation })),
    betweenOthers: facts.strife,
    greatestLivingTheyHaveHeardOf: facts.figures.map((x) => ({ name: x.name, house: x.house, realmAsBelieved: x.realm, certainty: x.certainty, yearHeard: x.year, lastHeardAt: x.place, whatSomeCallThem: x.marks })),
    greatDeadTheyHaveHeardOf: facts.fallen.map((x) => ({ name: x.name, house: x.house, realmAsBelieved: x.realm, certainty: x.certainty, yearDied: x.year, diedAt: x.place })),
    whatTheyCannotSettle: facts.mysteries.map((m) => ({ kind: m.kind, subject: m.subject || null, place: m.place, year: m.year, certainty: m.certainty, claims: m.claims.length ? m.claims : undefined })),
  });
}

/** Numbers in words, which the facts never hold: they give them as numerals. */
const NUMBER_WORD = /^(eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)/i;

/** Capitalised words a reply may use though the facts do not hold them. */
const PLAIN = new Set(['I', 'Spring', 'Summer', 'Autumn', 'Winter', 'Year']);

/** Words of the facts, as a reply may use them. */
function allowedWords(facts: ScrollFacts): Set<string> {
  const words = new Set<string>(PLAIN);
  for (const m of scrollPrompt(facts).matchAll(/[A-Za-z][A-Za-z'-]*/g)) words.add(m[0]);
  for (const w of RELIEF) words.add(w);
  return words;
}

/**
 * What in `text` the facts do not hold: capitalised words that are not the start of a sentence,
 * and numbers. Empty when the reply keeps to the facts.
 */
export function strangers(text: string, facts: ScrollFacts, title = ''): string[] {
  const allowed = allowedWords(facts);
  const lower = new Set([...allowed, ...(text.match(/[A-Za-z][A-Za-z'-]*/g) ?? [])].map((w) => w.toLowerCase()));
  const numbers = new Set<string>();
  for (const m of scrollPrompt(facts).matchAll(/\d+/g)) numbers.add(m[0]);
  const out = new Set<string>();
  // A title is in title case: each word must be one the facts or the text use, or a short word.
  for (const m of title.matchAll(/[A-Za-z][A-Za-z'’-]*|\d+/g)) {
    const word = m[0].replace(/['’]s$/, '');
    if (/^\d+$/.test(word) ? !numbers.has(word) : word.length > 3 && !lower.has(word.toLowerCase()) && !lower.has(word.toLowerCase().replace(/s$/, ''))) out.add(word);
  }
  for (const m of text.matchAll(/[A-Za-z][A-Za-z'’-]*|\d+/g)) {
    const word = m[0].replace(/['’]s$/, '').replace(/[’]/g, "'");
    if (NUMBER_WORD.test(word)) {
      out.add(word);
      continue;
    }
    if (/^\d+$/.test(word)) {
      if (!numbers.has(word)) out.add(word);
      continue;
    }
    if (!/^[A-Z]/.test(word) || allowed.has(word) || (word.endsWith('s') && allowed.has(word.slice(0, -1)))) continue;
    // The first word of a sentence may be any word.
    const before = text.slice(0, m.index).replace(/["“”'‘’(\s]+$/, '');
    if (before === '' || /[.!?:;—–]$/.test(before)) continue;
    out.add(word);
  }
  return [...out];
}

/** A reply's scroll, if it is one: a title and paragraphs of a fair length. */
function readReply(json: unknown): ScrollText | null {
  if (!json || typeof json !== 'object') return null;
  const o = json as { title?: unknown; paragraphs?: unknown };
  if (typeof o.title !== 'string' || !Array.isArray(o.paragraphs)) return null;
  const paragraphs = o.paragraphs.filter((p): p is string => typeof p === 'string').map((p) => p.trim()).filter(Boolean);
  const words = paragraphs.join(' ').split(/\s+/).length;
  if (paragraphs.length < 3 || paragraphs.length > 10 || words < 150 || words > 1000) return null;
  const title = o.title.trim();
  if (!title || title.length > 90) return null;
  return { title, paragraphs };
}

export interface WriteScrollOptions {
  env?: Record<string, string | undefined>;
  fetch?: typeof fetch;
  config?: AiConfig;
}

/**
 * The scroll written by a model from `scroll.facts`, or `scroll` as it is (the template's words)
 * with the reason, when no model can be asked or its reply does not keep to the facts.
 */
export async function writeScroll(scroll: WorldScroll, o: WriteScrollOptions = {}): Promise<WorldScroll> {
  const base = o.config ?? loadAiConfig();
  const keep = (fallbackReason: string): WorldScroll => ({ ...scroll, by: 'template', fallbackReason });
  if (!readyProviders(base, o.env).length) return keep('no key for a language model');
  const s = base.scroll ?? { maxTokens: 2400, temperaturePercent: 80, timeoutSeconds: 90 };
  const config: AiConfig = { ...base, timeoutSeconds: s.timeoutSeconds };
  try {
    const r = await ask({
      messages: [
        { role: 'system', content: SCROLL_SYSTEM },
        { role: 'user', content: scrollPrompt(scroll.facts) },
      ],
      json: true,
      maxTokens: s.maxTokens,
      temperaturePercent: s.temperaturePercent,
      config,
      env: o.env,
      fetch: o.fetch,
    });
    const text = readReply(r.json);
    if (!text) return keep('the reply was not a scroll of a fair length');
    const odd = strangers(text.paragraphs.join('\n'), scroll.facts, text.title);
    if (odd.length) return keep(`the reply named what the facts do not hold: ${odd.slice(0, 6).join(', ')}`);
    return { ...scroll, text, by: 'model' };
  } catch (e) {
    return keep((e as Error).message.slice(0, 200));
  }
}
