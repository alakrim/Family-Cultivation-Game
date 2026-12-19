// The house's story in a model's words (src/ai/story.ts, docs/17 §2.4), and the settings for long
// prose (data/ai.json "writing"): the owner's model, OpenRouter routing, NanoGPT's own name for it.
// No test touches the network: a fake fetch stands in.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { houseStory, prehistory, startingHouse } from '../src/sim/start.ts';
import { worldScroll } from '../src/sim/scroll.ts';
import { LEDGER_SYSTEM, STORY_SYSTEM, storyPrompt, storyStrangers, writeStory } from '../src/ai/story.ts';
import { writingConfig } from '../src/ai/writing.ts';
import { writeScroll } from '../src/ai/scroll.ts';
import { loadAiConfig } from '../src/ai/client.ts';
import { DEFAULT_SIM_TUNING } from '../src/sim/tuning.ts';
import type { HouseStory } from '../src/contracts/screens.ts';

const T = { ...DEFAULT_SIM_TUNING, 'start.years': 40 };
const KEYS = { OPENROUTER_API_KEY: 'sk-test' };
const config = loadAiConfig();

function world() {
  const w = createWorld('Jade Moon');
  for (const _ of prehistory(w, T));
  return { w, h: startingHouse(w, T) };
}

/** A telling built from the ledger's own facts, as a keeper who kept to them would write it. */
function faithfulLedger(s: HouseStory): string[] {
  const l = s.ledger!;
  const pad = ' it is set down here as it was, and the pages turn, and the house goes on with its work and its waiting.'.repeat(5);
  const ps = [`I, ${l.writer!.name}, keep these pages for ${l.heads[l.heads.length - 1].name}.` + pad];
  for (const h of l.heads) ps.push(`${h.name} ${h.came}${h.from !== null ? ` in ${h.from}` : ''}.` + pad);
  for (const x of l.wars) ps.push(`Against ${x.foe}, we won ${x.won} battles and lost ${x.lost}.` + pad);
  while (ps.length < 4) ps.push('So it was.' + pad);
  return ps.slice(0, 10);
}

/** A chapter built from the record's own sentences, as a model that keeps to them would write. */
function faithful(s: HouseStory): string[] {
  if (s.ledger?.writer) return faithfulLedger(s);
  const pad = ' The house remembers, and the seasons turn over its roofs, and its people go about their work.'.repeat(3);
  return [s.lines.slice(0, 3).join(' ') + pad, s.lines.slice(3).join(' ') + pad, `So the ${s.name} stand in the year ${s.year}.` + pad];
}

type Sent = { url: string; body: Record<string, unknown> };
function recordingFetch(content: object, status = 200) {
  const sent: Sent[] = [];
  const f = (async (url: string, init: { body: string }) => {
    sent.push({ url, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) }, finish_reason: 'stop' }] }), { status });
  }) as unknown as typeof fetch;
  return { f, sent };
}

test('the writing settings are the owner\'s choice: Kimi K3.1 Pro, routed by price at full precision', async () => {
  assert.equal(config.writing?.model, 'moonshotai/kimi-k3.1-pro');
  const { w, h } = world();
  const story = houseStory(w, h, T)!;
  const { f, sent } = recordingFetch({ title: 'A House', paragraphs: faithful(story) });
  await writeStory(story, { env: KEYS, config, fetch: f });
  assert.equal(sent.length, 1);
  assert.match(sent[0].url, /openrouter/);
  assert.equal(sent[0].body.model, 'moonshotai/kimi-k3.1-pro');
  const provider = sent[0].body.provider as { sort: string; quantizations: string[] };
  assert.equal(provider.sort, 'price');
  assert.ok(provider.quantizations.includes('mxfp4') && !provider.quantizations.includes('fp4'), 'no endpoint below the maker\'s own precision');
  // The house's story is longer and dearer than the scroll: its own budget and a little thinking.
  const own = writingConfig(config, 'story');
  assert.equal(sent[0].body.max_tokens, own.maxTokens);
  assert.ok(own.maxTokens >= config.writing!.maxTokens);
  assert.deepEqual(sent[0].body.reasoning, { effort: own.reasoningEffort });
  assert.equal(writingConfig(config, 'scroll').maxTokens, config.writing!.maxTokens, 'the scroll keeps the shared settings');
});

test('the house\'s story is told in the voice of the one who kept its ledgers', async () => {
  const { w, h } = world();
  const story = houseStory(w, h, T)!;
  const l = story.ledger!;
  assert.ok(l && l.writer, 'a house with grown members has someone to write it');
  assert.equal(l.heads[l.heads.length - 1].name, l.heads.length ? l.heads[l.heads.length - 1].name : '');
  const { f, sent } = recordingFetch({ title: `The Pages of ${l.writer!.name}`, paragraphs: faithful(story) });
  const r = await writeStory(story, { env: KEYS, config, fetch: f });
  const messages = sent[0].body.messages as { role: string; content: string }[];
  assert.equal(messages[0].content, LEDGER_SYSTEM);
  const asked = JSON.parse(messages[1].content);
  assert.equal(asked.writer.name, l.writer!.name);
  assert.equal(asked.record.house, l.house);
  assert.equal(asked.record.writer, undefined, 'the writer is apart from the record');
  assert.equal(r.by, 'model', r.fallbackReason);
  assert.equal(r.title, `The Pages of ${l.writer!.name}`);
  assert.deepEqual(r.ledger, l, 'the ledger stays with the story, for the byline');
  // An older save's story has no ledger: it is told as a chapter, from its sentences.
  const old: HouseStory = { ...story, ledger: undefined };
  const { f: f2, sent: sent2 } = recordingFetch({ title: 'A House', paragraphs: faithful(old) });
  const r2 = await writeStory(old, { env: KEYS, config, fetch: f2 });
  assert.equal((sent2[0].body.messages as { content: string }[])[0].content, STORY_SYSTEM);
  assert.equal(r2.by, 'model', r2.fallbackReason);
});

test('the ledger\'s guard: how long a head ruled is no invention; a name or number it does not hold is', () => {
  const ledger = {
    house: 'Lan family', kind: 'family' as const, year: 100, seat: 'Qinghe', people: 12, counties: 1,
    founded: { year: 61, by: 'Lan Yu', splitFrom: null },
    heads: [
      { name: 'Lan Yu', sex: 'man' as const, from: 61, to: 67, came: 'founded the house', ended: 'died (illness)', realm: 'Qi Condensation', marks: [] },
      { name: 'Lan Mei', sex: 'woman' as const, from: 67, to: null, came: 'succeeded', ended: null, realm: 'Foundation Establishment', marks: ['Cautious'] },
    ],
    wars: [{ foe: 'Pine Hall', first: 70, last: 80, times: 1, won: 3, lost: 5, fell: 2, took: 0, gave: 1 }],
    marriedInto: [], allies: [], splits: [], moments: [], strongest: null, now: { war: [], feud: [] },
    writer: { name: 'Gu Jie', role: 'keeper of the records' as const, sex: 'woman' as const, age: 40, bornInto: null, married: null, since: 92, realm: null, marks: [], blood: false, admired: ['Lan Mei'], resented: [] },
  };
  const story: HouseStory = { house: 1, name: 'Lan family', year: 100, lines: ['x'], ledger };
  assert.ok(storyPrompt(story).includes('"writer"'));
  assert.deepEqual(storyStrangers('Lan Yu held the house 6 years. Lan Mei has held it 33 years. I have kept these pages 8 years, and we stood 39 years.', story), []);
  assert.deepEqual(storyStrangers('Lan Mei ruled 34 years beside Elder Shen.', story), ['34', 'Elder', 'Shen']);
});

test('NanoGPT is asked for the same model, without OpenRouter\'s routing', async () => {
  const { w, h } = world();
  const scroll = worldScroll(w, h, T)!;
  const { f, sent } = recordingFetch({ title: 'x', paragraphs: [] });
  await writeScroll(scroll, { env: { NANOGPT_API_KEY: 'sk-test' }, config, fetch: f });
  assert.equal(sent.length, config.writing!.tries, 'an empty reply is asked for again');
  assert.match(sent[0].url, /nano-gpt/);
  assert.equal(sent[0].body.model, config.writing!.models!.nanogpt);
  assert.equal(sent[0].body.provider, undefined);
  assert.deepEqual(sent[0].body.reasoning, { effort: config.writing!.reasoningEfforts!.nanogpt }, 'NanoGPT will not take thinking off for this model');
});

test('with no key the record stays, and says why', async () => {
  const { w, h } = world();
  const story = houseStory(w, h, T)!;
  const r = await writeStory(story, { env: {}, config });
  assert.equal(r.by, 'template');
  assert.deepEqual(r.lines, story.lines);
  assert.match(r.fallbackReason!, /no key/);
});

test('a chapter that keeps to the record is kept, with the record beside it', async () => {
  const { w, h } = world();
  const story = houseStory(w, h, T)!;
  const { f } = recordingFetch({ title: 'The House in the Year', paragraphs: faithful(story) });
  const r = await writeStory(story, { env: KEYS, config, fetch: f });
  assert.equal(r.by, 'model', r.fallbackReason);
  assert.equal(r.lines.length, faithful(story).length);
  assert.deepEqual(r.facts, story.lines, 'the record is the simulation\'s, unchanged');
});

test('a chapter that invents a person, a number or a spelled-out number is set aside', async () => {
  const { w, h } = world();
  const story = houseStory(w, h, T)!;
  for (const [extra, odd] of [
    ['Elder Mo Tianyi came down from the north to guide them.', /Mo|Tianyi/],
    ['They had lived there for 9999 years.', /9999/],
    ['Ninety-one of them knelt at the gate.', /Ninety-one/],
  ] as [string, RegExp][]) {
    const paragraphs = faithful(story);
    paragraphs[1] += ` And so it was: ${extra}`;
    const { f } = recordingFetch({ title: 'A House', paragraphs });
    const r = await writeStory(story, { env: KEYS, config, fetch: f });
    assert.equal(r.by, 'template', extra);
    assert.match(r.fallbackReason!, odd);
  }
});

test('the time between two of the record\'s years is no invention; a stray title word only drops the title', async () => {
  const story: HouseStory = { house: 1, name: 'Lan family', year: 100, lines: ['It was founded in year 61 by Lan Yu.', 'In year 67, Lan Yu died of illness at 48.'] };
  assert.deepEqual(storyStrangers('Lan Yu died 6 years after the founding.', story), []);
  assert.deepEqual(storyStrangers('Lan Yu died 7 years after the founding.', story), ['7']);
  const { w, h } = world();
  const real = houseStory(w, h, T)!;
  const { f } = recordingFetch({ title: 'Lanterns of Morning', paragraphs: faithful(real) });
  const r = await writeStory(real, { env: KEYS, config, fetch: f });
  assert.equal(r.by, 'model', r.fallbackReason);
  assert.equal(r.title, undefined, 'the house\'s name stands for a title the record cannot back');
});

test('the app writes both at the start, side by side, and the save keeps them', async () => {
  const { GameSession } = await import('../src/ui/session.ts');
  const s1 = new GameSession(T);
  await s1.beginWorld('Jade Moon');
  const seen: string[] = [];
  const f = (async (_url: string, init: { body: string }) => {
    const body = JSON.parse(init.body) as { messages: { content: string }[] };
    const isStory = body.messages[0].content === LEDGER_SYSTEM || body.messages[0].content === STORY_SYSTEM;
    seen.push(isStory ? 'story' : 'scroll');
    const story = s1.startingStoryOf()!;
    const scroll = s1.worldScrollOf()!;
    const paragraphs = isStory ? faithful(story) : scroll.text.paragraphs.map((p) => `${p} The wind moves over the land, and the house listens to it, as it always has.`);
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ title: isStory ? 'The House' : scroll.text.title, paragraphs }) }, finish_reason: 'stop' }] }), { status: 200 });
  }) as unknown as typeof fetch;
  const r = await s1.writeWorldWritings({ env: KEYS, fetch: f });
  assert.deepEqual(seen.sort(), ['scroll', 'story']);
  assert.equal(r.story?.by, 'model', r.story?.fallbackReason);
  assert.equal(r.scroll?.by, 'model', r.scroll?.fallbackReason);
  const s2 = new GameSession();
  await s2.importSaveAny(await s1.exportSaveCompact('x'));
  assert.equal(s2.startingStoryOf()?.by, 'model');
  assert.deepEqual(s2.startingStoryOf()?.lines, r.story?.lines);
  assert.equal(s2.worldScrollOf()?.by, 'model');
  const again = await s2.writeWorldWritings({ env: KEYS, fetch: f });
  assert.equal(seen.length, 2, 'written once per world: a loaded world asks for nothing');
  assert.deepEqual(again.story?.lines, r.story?.lines);
});

test('a reply that strays is asked for once more; two that stray keep the record', async () => {
  const { w, h } = world();
  const story = houseStory(w, h, T)!;
  let calls = 0;
  const bad = [...faithful(story)];
  bad[1] += ' Elder Mo Tianyi came down from the north.';
  const flaky = (async () => {
    calls++;
    const paragraphs = calls === 1 ? bad : faithful(story);
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ title: 'A House', paragraphs }) }, finish_reason: 'stop' }] }), { status: 200 });
  }) as unknown as typeof fetch;
  const r = await writeStory(story, { env: KEYS, config, fetch: flaky });
  assert.equal(calls, 2);
  assert.equal(r.by, 'model', r.fallbackReason);
  calls = 0;
  const { f } = recordingFetch({ title: 'A House', paragraphs: bad });
  const counted = (async (...a: Parameters<typeof fetch>) => (calls++, f(...a))) as typeof fetch;
  const r2 = await writeStory(story, { env: KEYS, config: { ...config, writing: { ...config.writing!, tries: 2 } }, fetch: counted });
  assert.equal(calls, 2);
  assert.equal(r2.by, 'template');
  assert.match(r2.fallbackReason!, /Mo|Tianyi/);
});
