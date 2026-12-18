// The world scroll in a model's words (src/ai/scroll.ts, docs/17 §2): only the facts, or the
// template's words stay. No test touches the network: a fake fetch stands in.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { prehistory, startingHouse } from '../src/sim/start.ts';
import { worldScroll } from '../src/sim/scroll.ts';
import { strangers, writeScroll } from '../src/ai/scroll.ts';
import { loadAiConfig } from '../src/ai/client.ts';
import { DEFAULT_SIM_TUNING } from '../src/sim/tuning.ts';
import type { WorldScroll } from '../src/contracts/screens.ts';

const T = { ...DEFAULT_SIM_TUNING, 'start.years': 40 };
const KEYS = { OPENROUTER_API_KEY: 'sk-test' };
const config = loadAiConfig();

function scroll(): WorldScroll {
  const w = createWorld('Jade Moon');
  for (const _ of prehistory(w, T));
  return worldScroll(w, startingHouse(w, T), T)!;
}

/** A reply built from the facts' own names, as a model that keeps to them would write. */
function faithful(s: WorldScroll): string[] {
  const f = s.facts;
  const p = f.powers[0];
  const lines = [
    `The ${f.house} keep watch over their land in the year ${f.year}, and the snow comes early.`,
    `They know ${f.walked} counties well, and more by report; past that, the land is dark to them and the roads run into rumour.`,
    p ? `Of all the powers they have heard of, ${p.name} stands highest in their reckoning, and they speak of it carefully, as of weather.` : 'They have heard of no other power, and the silence weighs on them like a held breath.',
    `Some names are spoken more than others, and some are only whispered; the elders weigh each one before they repeat it to the young.`,
    `And there is much they cannot settle. They count what they know, and they mark what they do not, and they wait for word.`,
  ];
  return lines.map((l) => `${l} ${'The wind moves over the land and the people go about their work, and the house listens. '.repeat(3)}`);
}

const fakeFetch = (content: object) =>
  (async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) }, finish_reason: 'stop' }] }), { status: 200 })) as unknown as typeof fetch;

test('with no key the template stays, and says why', async () => {
  const s = scroll();
  const r = await writeScroll(s, { env: {}, config });
  assert.equal(r.by, 'template');
  assert.deepEqual(r.text, s.text);
  assert.match(r.fallbackReason!, /no key/);
});

test('a reply that keeps to the facts is kept', async () => {
  const s = scroll();
  const r = await writeScroll(s, { env: KEYS, config, fetch: fakeFetch({ title: 'Snow Over the Land', paragraphs: faithful(s) }) });
  assert.equal(r.by, 'model', r.fallbackReason);
  assert.equal(r.text.title, 'Snow Over the Land');
  assert.deepEqual(r.facts, s.facts, 'the facts are the simulation\'s, unchanged');
});

test('a reply that invents a name, a number or lore is set aside', async () => {
  const s = scroll();
  const cases: [string, RegExp][] = [
    ['They remember how Elder Mo Tianyi of the Azure Heaven came down from the north.', /Mo|Tianyi|Azure|Heaven/],
    [`In year ${s.facts.year + 7} the river burned.`, new RegExp(String(s.facts.year + 7))],
    ['Fifty-six counties lie in their keeping.', /Fifty/],
  ];
  for (const [line, odd] of cases) {
    const paragraphs = faithful(s);
    paragraphs[2] = `${line} ${paragraphs[2]}`;
    const r = await writeScroll(s, { env: KEYS, config, fetch: fakeFetch({ title: 'Snow Over the Land', paragraphs }) });
    assert.equal(r.by, 'template', line);
    assert.match(r.fallbackReason!, odd);
    assert.deepEqual(r.text, s.text);
  }
});

test('a reply that is not a scroll, or a model that fails, leaves the template', async () => {
  const s = scroll();
  const short = await writeScroll(s, { env: KEYS, config, fetch: fakeFetch({ title: 'Snow', paragraphs: ['Too short.'] }) });
  assert.equal(short.by, 'template');
  const down = await writeScroll(s, { env: KEYS, config, fetch: (async () => new Response('down', { status: 503 })) as unknown as typeof fetch });
  assert.equal(down.by, 'template');
  assert.match(down.fallbackReason!, /503/);
});

test('names at the start of a sentence pass; names in the middle must be in the facts', () => {
  const s = scroll();
  assert.deepEqual(strangers('Snow fell. Beyond the river, nothing.', s.facts), []);
  assert.deepEqual(strangers('They spoke of Lord Wuxian.', s.facts), ['Lord', 'Wuxian']);
  assert.deepEqual(strangers(`They spoke of the ${s.facts.house}.`, s.facts), []);
});
