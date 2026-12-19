// What a mind that plans with a language model would be told, and what asking costs (docs/15 §3.8).
//
// The proposal: a few people of great stake choose their next moves with a model. The model sees
// only what that person knows (who they have lived alongside, what they feel, who owes whom) and
// the acts the simulation allows them toward each; it answers with a plan of those acts, and the
// simulation checks every step and decides what comes of it, as for anyone. Nothing here changes
// a world: this tool only builds the request and measures it.
//
// For each sample world at the start of play: who the people of greatest stake are, and how long
// the request for each would be. With --call, one real request for the first of them (it costs
// about 0.05 US cents), with its true price and time, and how many of the steps it chose are ones
// the simulation allows. Then what planning would cost over 300 years, by how many plan and how
// often. Keys come from the environment or the .env file at the top of the repository.
//
//   npm run plans                 (3 seeds; no request)
//   npm run plans -- 2 --call     (and ask the model once)
//   npm run plans -- 1 --show     (and print the first request in full)
//   npm run plans -- 1 --call --any  (OpenRouter picks the endpoint, not the cheapest)

import { existsSync } from 'node:fs';
import { createWorld } from '../src/sim/world.ts';
import { prehistory } from '../src/sim/start.ts';
import { REALM_NAMES, TRAITS, type Person, type World } from '../src/sim/types.ts';
import { age, alive, members } from '../src/sim/people.ts';
import { regard } from '../src/sim/bonds.ts';
import { owed } from '../src/sim/debts.ts';
import { grievance } from '../src/sim/grudges.ts';
import { mayWed } from '../src/sim/life.ts';
import { purseOf } from '../src/sim/acts.ts';
import { balanceOf } from '../src/sim/actions/index.ts';
import { relationKind } from '../src/sim/projection.ts';
import { DEFAULT_SIM_TUNING as T } from '../src/sim/tuning.ts';
import { ask, loadAiConfig, parseJsonReply, type AskResult } from '../src/ai/client.ts';

const envFile = new URL('../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const SEEDS = ['Crimson Winter', 'Jade Moon', 'Ashen Peak', 'Silent Pine', 'Gilded Crane', 'Cold Dew Valley'];
const args = process.argv.slice(2);
const [n = '3'] = args.filter((a) => !a.startsWith('--'));
const seeds = SEEDS.slice(0, Math.max(1, Math.min(SEEDS.length, Number(n))));
const calling = args.includes('--call');
const showing = args.includes('--show');
/** How many of the greatest stake to show in each world, and how many people a request names. */
const SHOW = 5;
const KNOWN = 12;
/** Characters per token, for an estimate before any request: about 4 for English and JSON. */
const PER_TOKEN = 4;

const nameOf = (p: Person) => `${p.surname} ${p.name}`;
const houseOf = (w: World, p: Person) => (p.faction >= 0 ? w.factions[p.faction].name : 'no house');
const leads = (w: World, p: Person) => p.faction >= 0 && w.factions[p.faction].leader === p.id;

/**
 * Stake: how much rides on a person's choices. A stand-in until wit exists (docs/15 M1): heads of
 * houses by the size of their house, then everyone by realm and age.
 */
function byStake(w: World): Person[] {
  const size = (p: Person) => (leads(w, p) ? members(w, p.faction).length : 0);
  return w.people.filter((p) => alive(p) && age(w, p) >= 16).sort((a, b) => size(b) - size(a) || b.realm - a.realm || a.born - b.born || a.id - b.id);
}

/** Whom a person knows well enough to plan around: kin, those they have lived alongside, sworn kin, and the heads of houses theirs deals with. */
function knownTo(w: World, p: Person): Person[] {
  const ids = new Set<number>();
  // The heads of houses theirs deals with, and those bound to them by oath or debt, before kin and housemates.
  if (p.faction >= 0) for (const other of Object.keys(w.factions[p.faction].relations).map(Number)) if (relationKind(w, p.faction, other, T)) ids.add(w.factions[other].leader);
  for (const id of [p.spouse, p.master ?? -1, ...(p.sworn ?? []), ...(p.debts ?? []).map((d) => d.to)]) if (id >= 0) ids.add(id);
  for (const b of [...(p.bonds ?? [])].sort((a, b) => b.warmth + b.trust - (a.warmth + a.trust) || a.id - b.id)) ids.add(b.id);
  for (const id of [p.father, p.mother, ...p.children, ...(p.disciples ?? [])]) if (id >= 0) ids.add(id);
  return [...ids].map((id) => w.people[id]).filter((q) => q && q.id !== p.id && alive(q)).slice(0, KNOWN);
}

/** The acts the simulation allows `p` toward `q` now: the rule of `actsView` (head.ts), for anyone. */
function openActs(w: World, p: Person, q: Person): string[] {
  const open = ['favour', 'apologise'];
  if (balanceOf(w, purseOf(w, p)) > 0) open.unshift('gift');
  if (owed(T, q, p.id, w.year) > 0) open.push('callIn');
  if (leads(w, p) && q.faction !== p.faction && members(w, p.faction).some((m) => m.id !== p.id && mayWed(w, T, m, q))) open.push('marriage');
  if (!p.sworn?.includes(q.id)) open.push('sworn');
  return open;
}

const word = (v: number) => (v >= 70 ? 'very high' : v >= 30 ? 'high' : v <= -70 ? 'very low' : v <= -30 ? 'low' : null);

/** The request: what the person knows and may do, as data. */
function request(w: World, p: Person) {
  const temperament: Record<string, string> = {};
  for (const k of TRAITS) {
    const v = word(p.personality[k]);
    if (v) temperament[k] = v;
  }
  const aim = (a: { kind: string; target: number }) => (a.target >= 0 && w.people[a.target] && ['revenge', 'bond', 'enemy', 'safety'].includes(a.kind) ? `${a.kind}: ${nameOf(w.people[a.target])}` : a.kind);
  const known = knownTo(w, p);
  const people = known.map((q) => {
    const r = regard(w, p, q, T);
    const feelings = Object.fromEntries(Object.entries(r).filter(([, v]) => Math.abs(v) >= 10));
    return {
      id: q.id, name: nameOf(q), sex: q.female ? 'woman' : 'man', age: age(w, q), house: houseOf(w, q), realm: REALM_NAMES[q.realm],
      ...(leads(w, q) ? { leads: true } : {}), feelings,
      ...(owed(T, q, p.id, w.year) ? { owesYou: owed(T, q, p.id, w.year) } : {}),
      ...(owed(T, p, q.id, w.year) ? { youOwe: owed(T, p, q.id, w.year) } : {}),
      ...(grievance(p, q.id) ? { grievance: grievance(p, q.id) } : {}),
      acts: openActs(w, p, q),
    };
  });
  const house = p.faction >= 0 ? w.factions[p.faction] : null;
  const dealings = house ? Object.keys(house.relations).map(Number).map((o) => [w.factions[o].name, relationKind(w, house.id, o, T)] as const).filter(([, k]) => k) : [];
  return {
    year: w.year,
    you: {
      name: nameOf(p), sex: p.female ? 'woman' : 'man', age: age(w, p), realm: REALM_NAMES[p.realm], house: houseOf(w, p), leadsHouse: leads(w, p),
      stones: balanceOf(w, purseOf(w, p)), temperament, wants: (p.wants ?? []).slice(0, 3).map(aim), fears: (p.fears ?? []).slice(0, 3).map(aim),
      ...(house ? { houseMembers: members(w, house.id).length, houseDealings: Object.fromEntries(dealings) } : {}),
    },
    people,
  };
}

const SYSTEM = [
  'You choose what one person in a simulated world will try over the next ten years. You are given what they know and the acts open to them toward each person they know.',
  'Choose only acts listed for that person ("acts"), by the person\'s id. The world decides whether each act succeeds; you do not.',
  'Choose as this person would, by their temperament, wants and fears, and by what they feel and owe. A plan may be short, and may wait.',
  'Acts: gift (give stones), favour (ask for help), callIn (call in what they owe you), apologise (make amends), marriage (offer one of your house in marriage), sworn (propose sworn kinship).',
  'Answer with one JSON object: {"goal": "...", "steps": [{"act": "...", "to": <id>, "inYears": <0-10>, "stones": <number, for gift or favour>}], "abortIf": "..."}. At most 5 steps.',
].join('\n');

interface Step { act?: unknown; to?: unknown; inYears?: unknown }

/** How many steps of a reply the simulation would take: a listed act toward a person in the request, within ten years. */
function lawful(reply: unknown, req: ReturnType<typeof request>): { steps: number; lawful: number } {
  const steps = (reply as { steps?: Step[] } | null)?.steps;
  if (!Array.isArray(steps)) return { steps: 0, lawful: 0 };
  const ok = steps.filter((s) => {
    const q = req.people.find((x) => x.id === s.to);
    const y = Number(s.inYears ?? 0);
    return q && typeof s.act === 'string' && q.acts.includes(s.act) && Number.isInteger(y) && y >= 0 && y <= 10;
  });
  return { steps: steps.length, lawful: ok.length };
}

console.log(`# What a planning mind would be told (docs/15 §3.8)\n\n${seeds.length} seeds, at the start of play. Stake is a stand-in until wit exists: heads by the size of their house, then realm and age. Up to ${KNOWN} people in each request; tokens estimated at ${PER_TOKEN} characters each.\n`);
console.log('| Seed | Person | Realm | Role | Knows | Acts open | Characters | Tokens (est.) |\n|---|---|---|---|---|---|---|---|');
let first: { w: World; p: Person; req: ReturnType<typeof request>; text: string } | null = null;
let chars = 0;
let asked = 0;
for (const seed of seeds) {
  const w = createWorld(seed);
  for (const _ of prehistory(w, T));
  for (const p of byStake(w).slice(0, SHOW)) {
    const req = request(w, p);
    const text = JSON.stringify(req);
    const len = SYSTEM.length + text.length;
    chars += len;
    asked++;
    first ??= { w, p, req, text };
    const acts = req.people.reduce((s, q) => s + q.acts.length, 0);
    console.log(`| ${seed} | ${nameOf(p)} | ${REALM_NAMES[p.realm]} | ${leads(w, p) ? `head of ${houseOf(w, p)}` : houseOf(w, p)} | ${req.people.length} | ${acts} | ${len} | ${Math.round(len / PER_TOKEN)} |`);
  }
}
const estIn = Math.round(chars / asked / PER_TOKEN);
console.log(`\nAbout **${estIn} tokens** a request on average.`);
if (showing && first) console.log(`\nThe request for ${nameOf(first.p)}:\n\n\`\`\`json\n${JSON.stringify(first.req, null, 1)}\n\`\`\``);

// The price of one request: measured with --call, else from the model's list price and a reply of 400 tokens.
const config = loadAiConfig();
const PRICE = { in: 0.042, out: 0.184 }; // US dollars per million tokens, z-ai/glm-5.3-flash on OpenRouter, December 2026
let perCall = (estIn * PRICE.in + 400 * PRICE.out) / 1e6;
let measured = false;
if (calling && first) {
  console.log(`\n## One request: ${nameOf(first.p)} (${first.w.seed}), model \`${config.model}\`\n`);
  let r: AskResult | null = null;
  try {
    // Thinking as the dialogue has it (low): this model will not answer without. The JSON is read from
    // the text, as the writing does: one provider's JSON mode cut the first reply to {"goal": ":"}.
    // On OpenRouter, the cheapest endpoint first, as the writing asks (data/ai.json "writing"); --any lets it pick.
    const extra = args.includes('--any') ? undefined : { openrouter: { provider: { sort: 'price', allow_fallbacks: true } } };
    r = await ask({ messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: first.text }], maxTokens: 3000, temperaturePercent: 70, config, extra });
  } catch (e) {
    console.log(`The request failed: ${(e as Error).message}`);
  }
  if (r) {
    let plan: unknown = null;
    try {
      plan = parseJsonReply(r.text);
    } catch {
      console.log(`The reply was not JSON:\n\n${r.text.slice(0, 600)}\n`);
    }
    const { steps, lawful: ok } = lawful(plan, first.req);
    console.log(`| Seconds | Tokens: prompt / reply / thinking | US cents | Served by | Steps | Allowed |\n|---|---|---|---|---|---|`);
    console.log(`| ${(r.ms / 1000).toFixed(1)} | ${r.usage?.prompt ?? '?'} / ${r.usage?.completion ?? '?'} / ${r.usage?.reasoning ?? '?'} | ${r.usage?.cost !== undefined ? (r.usage.cost * 100).toFixed(3) : '?'} | ${r.servedBy ?? r.provider} | ${steps} | ${ok} |`);
    console.log('\nThe plan:\n\n```json\n' + JSON.stringify(plan, null, 1) + '\n```');
    if (r.usage?.cost !== undefined) ((perCall = r.usage.cost), (measured = true));
  }
}

// What planning would cost over 300 years. The writing (scroll and story) is about 3 US cents a world (docs/17 §2.5).
const YEARS = 300;
const cents = (calls: number) => ((calls * perCall) * 100).toFixed(1);
console.log(`\n## Over ${YEARS} years\n\nOne request: **${(perCall * 100).toFixed(3)} US cents** (${measured ? 'measured above' : `estimated: ${estIn} tokens in, 400 out, at the list price`}).\n`);
console.log('| Who plans | Alive at once | Plans again every | Requests | US cents |\n|---|---|---|---|---|');
for (const [who, alive, every] of [['The few (tier 1)', 5, 1], ['The few (tier 1)', 5, 2], ['The few (tier 1)', 10, 2], ['The able (tier 2)', 40, 10], ['The able (tier 2)', 40, 20], ['The able (tier 2)', 60, 20]] as const) {
  const calls = Math.round((alive * YEARS) / every);
  console.log(`| ${who} | ${alive} | ${every} year${every > 1 ? 's' : ''} | ${calls} | ${cents(calls)} |`);
}
const left = 50 - 3;
console.log(`\nWithin 50 cents, less about 3 for the writing: **${Math.floor(left / 100 / perCall)} requests** in ${YEARS} years, ${(Math.floor(left / 100 / perCall) / YEARS).toFixed(1)} a year.`);
const midMinds = 115;
console.log(`\nFor comparison, a request for every one of ${midMinds} middling minds (tier 3) once a year: ${midMinds * YEARS} requests. Even at the price of one short line of speech (about 0.005 cents, docs/10 §5), that is ${((midMinds * YEARS * 0.00005) * 100).toFixed(0)} cents; at a planning request's price, ${cents(midMinds * YEARS)}.`);
