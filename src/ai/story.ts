// The house's own story (docs/17 §2.4), the first thing a player reads. The simulation fixes the
// facts: the house's ledger (src/sim/ledger.ts), with the real person of the house who kept it and
// what they felt for the people in it. A language model may write it in that person's voice, for
// the present head: partial in judgement, tone and emphasis, never in the facts. A story with no
// ledger (an older save) or no one to write it is told as a chapter of a novel instead, from the
// plain record (houseStory in src/sim/start.ts). A reply that names anyone or anything the facts do
// not hold, or gives a number they do not hold, is set aside, and the record's own sentences kept.
//
// Written once per world, after the world scroll: the caller keeps what this returns with the world.

import type { HouseStory, LedgerFacts } from '../contracts/screens.ts';
import { ask, loadAiConfig, readyProviders, type AiConfig } from './client.ts';
import { counts, findStrangers, PLAIN, triesOf, writingOptions, type OnAsked } from './writing.ts';

/** The house's story in its keeper's voice, from the ledger. */
export const LEDGER_SYSTEM = [
  'You write the first pages a player reads: the history of one house in a world of cultivators, as one of its own set it down in the house\'s ledgers. You are given, as JSON, the house\'s record ("record": every fact in it is true and fixed) and the one who kept the ledgers ("writer"): a living member of the house, with their role, their age, the house they were born into, their marriage, the year they began to keep the record, whether they are of the house\'s blood, their marks (their temperament, and what life has done to them), whom they admired and whom they resent. From their age they know which years they lived through; what came before, they have from older pages.',
  'Write in the first person as the writer, for the house\'s present head (the last of the heads, who holds it now): what one of the generation before leaves for the one who comes after. Open as the first page of a ledger would, and end by handing the house to the present head, with what the writer would have them know.',
  'The writer is partial. They speak warmly of those they admired and give them the benefit of the doubt; they are cold, grudging or sharp toward those they resent; their marks show in what they dwell on and how they judge. One who is not of the blood writes as one who came into the house and watched it from within. One who admires and resents no one writes dry and exact. Their bias is in judgement, tone and emphasis, never in the facts. Make the voice their own: no two keepers write alike.',
  'Rules:',
  '- Use only the facts given. Every name of a person, house, place or realm must come from the JSON, spelled exactly as given. Call no one by a title the JSON does not give. Say he or she as "sex" gives it; for anyone whose sex is not given, use their name, not he or she.',
  '- Invent nothing: no people, places, houses, events, dates, numbers, words spoken, causes, gods, heavens, prophecies, legends or cultivation lore. The writer may say what they think of what happened.',
  '- Write the story, not about the record: do not speak of what the pages lack, of what you will not add, or of these rules. Weave the wars, marriages and losses into the telling, as one who lived among them; do not read them out as entries.',
  '- Keep the order of the record. Wars are given by foe: "won" and "lost" are battles, "fell" are those of the house who died in them, "took" and "gave" are counties.',
  '- Write 6 to 10 paragraphs, 450 to 900 words in all, plain enough to read on a phone. Write every number as numerals, as given; say a count of 0 as none. Do not count or add up anything yourself.',
  'Answer with one JSON object and nothing else: {"title": "...", "paragraphs": ["...", "..."]}. The title is what the writer set at the head of these pages.',
].join('\n');

/** The house's story as a chapter of a novel, from the plain record (older saves, or no writer). */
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

/** The ledger the story is told from, if it has someone to write it. */
const ledgerOf = (story: HouseStory): LedgerFacts | null => (story.ledger?.writer ? story.ledger : null);

/** The system prompt for `story`: the keeper's voice when there is a ledger with a writer. */
export const storySystem = (story: HouseStory): string => (ledgerOf(story) ? LEDGER_SYSTEM : STORY_SYSTEM);

/** The record as the model reads it. */
export function storyPrompt(story: HouseStory): string {
  const l = ledgerOf(story);
  if (l) {
    const { writer, ...record } = l;
    return JSON.stringify({ record, writer }, null, 1);
  }
  return JSON.stringify({ house: story.name, year: story.year, record: story.facts ?? story.lines }, null, 1);
}

/** What in `text` the record does not hold (see findStrangers). Empty when the reply keeps to it. */
export function storyStrangers(text: string, story: HouseStory, title = ''): string[] {
  const allowed = new Set<string>([...PLAIN, 'ledger', 'ledgers']);
  const numbers = new Set<string>();
  const prompt = storyPrompt(story);
  for (const m of prompt.matchAll(/[A-Za-z][A-Za-z'-]*/g)) allowed.add(m[0]);
  const given = [...prompt.matchAll(/\d+/g)].map((m) => Number(m[0]));
  for (const n of given) numbers.add(String(n));
  // How long between two of the record's years ("6 years later") is no invention.
  for (const a of given) for (const b of given) if (a > b && b >= 10) numbers.add(String(a - b));
  const l = ledgerOf(story);
  if (l) {
    // How long a head held the seat, the house has stood, or the writer has kept its record.
    const since = (y: number | null | undefined) => (y !== null && y !== undefined && y <= l.year ? numbers.add(String(l.year - y)) : 0);
    since(l.founded?.year);
    since(l.writer?.since);
    for (const h of l.heads) if (h.from !== null) numbers.add(String((h.to ?? l.year) - h.from));
    for (const n of counts(l.heads, l.wars, l.marriedInto, l.allies, l.splits, l.now.war, l.now.feud)) numbers.add(n);
  }
  return findStrangers(text, allowed, numbers, title);
}

/** A reply's chapter, if it is one: a title and paragraphs of a fair length (longer in the keeper's voice). */
function readReply(json: unknown, long: boolean): { title: string; paragraphs: string[] } | null {
  if (!json || typeof json !== 'object') return null;
  const o = json as { title?: unknown; paragraphs?: unknown };
  if (typeof o.title !== 'string' || !Array.isArray(o.paragraphs)) return null;
  const paragraphs = o.paragraphs.filter((p): p is string => typeof p === 'string').map((p) => p.trim()).filter(Boolean);
  const words = paragraphs.join(' ').split(/\s+/).length;
  const [fewest, most, least, longest] = long ? [4, 12, 300, 1200] : [2, 9, 100, 900];
  if (paragraphs.length < fewest || paragraphs.length > most || words < least || words > longest) return null;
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
  const long = !!ledgerOf(story);
  let why = '';
  for (let i = 0; i < triesOf(base, 'story'); i++) {
    try {
      const r = await ask({
        ...writingOptions(base, 'story'),
        messages: [
          { role: 'system', content: storySystem(story) },
          { role: 'user', content: storyPrompt(story) },
        ],
        json: true,
        env: o.env,
        fetch: o.fetch,
      });
      o.onAsked?.(r);
      const text = readReply(r.json, long);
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
