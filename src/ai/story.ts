// The house's own story in a novelist's words (docs/17 §2.4). The simulation fixes the facts: the
// plain record of the house as it knows it (houseStory in src/sim/start.ts, one sentence a fact).
// A language model may tell it as a chapter of a novel, from the house's point of view, and
// nothing else. A reply that names anyone or anything the record does not hold, or gives a number
// it does not hold, is set aside, and the record's own sentences are kept.
//
// Written once per world, after the world scroll: the caller keeps what this returns with the world.

import type { HouseStory } from '../contracts/screens.ts';
import { ask, loadAiConfig, readyProviders, type AiConfig } from './client.ts';
import { findStrangers, PLAIN, triesOf, writingOptions, type OnAsked } from './writing.ts';

export const STORY_SYSTEM = [
  'You write one chapter of a long fantasy novel set in a world of cultivators: the story of one house, told from that house\'s point of view. You are given, as JSON, the plain record of the house as it knows it, one fact a sentence: who they are, how they began, their heads, their wars, battles and land, their great moments, their strongest, and where they stand now.',
  'Write as a novelist would, in the third person ("the Zhao family", "they"): grave, vivid and measured, with rhythm, plain enough to read on a phone. Work the numbers into the telling; do not list them like a ledger. Say a count of 0 as none. The chapter ends where the house stands now, with its present head.',
  'Rules:',
  '- Use only the facts given. Every name of a person, house, place or realm must come from the record, spelled exactly as given.',
  '- Invent nothing: no people, places, houses, events, dates, numbers, words spoken, causes, gods, heavens, prophecies, legends or cultivation lore. You may give the weight and mood of what the record says, not add to it.',
  '- Keep the order of the record. Do not tell what other houses did beyond what the record says.',
  '- Write 4 to 7 paragraphs, 200 to 500 words in all. Write every number as numerals, as given, never in words. Do not count or add up anything yourself: use only the numbers in the record.',
  'Answer with one JSON object and nothing else: {"title": "...", "paragraphs": ["...", "..."]}.',
].join('\n');

/** The record as the model reads it. */
export function storyPrompt(story: HouseStory): string {
  return JSON.stringify({ house: story.name, year: story.year, record: story.facts ?? story.lines }, null, 1);
}

/** What in `text` the record does not hold (see findStrangers). Empty when the reply keeps to it. */
export function storyStrangers(text: string, story: HouseStory, title = ''): string[] {
  const allowed = new Set<string>(PLAIN);
  const numbers = new Set<string>();
  const prompt = storyPrompt(story);
  for (const m of prompt.matchAll(/[A-Za-z][A-Za-z'-]*/g)) allowed.add(m[0]);
  const given = [...prompt.matchAll(/\d+/g)].map((m) => Number(m[0]));
  for (const n of given) numbers.add(String(n));
  // How long between two of the record's years ("6 years later") is no invention.
  for (const a of given) for (const b of given) if (a > b && b >= 10) numbers.add(String(a - b));
  return findStrangers(text, allowed, numbers, title);
}

/** A reply's chapter, if it is one: a title and paragraphs of a fair length. */
function readReply(json: unknown): { title: string; paragraphs: string[] } | null {
  if (!json || typeof json !== 'object') return null;
  const o = json as { title?: unknown; paragraphs?: unknown };
  if (typeof o.title !== 'string' || !Array.isArray(o.paragraphs)) return null;
  const paragraphs = o.paragraphs.filter((p): p is string => typeof p === 'string').map((p) => p.trim()).filter(Boolean);
  const words = paragraphs.join(' ').split(/\s+/).length;
  if (paragraphs.length < 2 || paragraphs.length > 9 || words < 100 || words > 900) return null;
  const title = o.title.trim();
  return { title: title.length <= 90 ? title : '', paragraphs };
}

export interface WriteStoryOptions {
  env?: Record<string, string | undefined>;
  fetch?: typeof fetch;
  config?: AiConfig;
  onAsked?: OnAsked;
}

/**
 * The house's story written by a model from the record in `story`, or `story` as it is (the
 * record's sentences) with the reason, when no model can be asked or its reply does not keep to it.
 */
export async function writeStory(story: HouseStory, o: WriteStoryOptions = {}): Promise<HouseStory> {
  const base = o.config ?? loadAiConfig();
  const keep = (fallbackReason: string): HouseStory => ({ ...story, by: 'template', fallbackReason });
  if (story.by === 'model') return story;
  if (!readyProviders(base, o.env).length) return keep('no key for a language model');
  let why = '';
  for (let i = 0; i < triesOf(base); i++) {
    try {
      const r = await ask({
        ...writingOptions(base),
        messages: [
          { role: 'system', content: STORY_SYSTEM },
          { role: 'user', content: storyPrompt(story) },
        ],
        json: true,
        env: o.env,
        fetch: o.fetch,
      });
      o.onAsked?.(r);
      const text = readReply(r.json);
      if (!text) {
        why = 'the reply was not a chapter of a fair length';
        continue;
      }
      const body = text.paragraphs.join('\n');
      const odd = storyStrangers(body, story);
      if (odd.length) {
        why = `the reply named what the record does not hold: ${odd.slice(0, 6).join(', ')}`;
        continue;
      }
      // A title with a word the record and the text do not use is left out: the house's name stands.
      const title = text.title && !storyStrangers(body, story, text.title).length ? text.title : undefined;
      return { ...story, lines: text.paragraphs, title, facts: story.lines, by: 'model', fallbackReason: undefined };
    } catch (e) {
      return keep((e as Error).message.slice(0, 200)); // no model answered: asking again would only wait longer
    }
  }
  return keep(why);
}
