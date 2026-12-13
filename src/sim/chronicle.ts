// The chronicle: the append-only log of what happened (docs/02 §8). Text comes
// from templates in data/content/chronicle.json; content, never plot.

import { readFileSync } from 'node:fs';
import type { ChronicleEvent, World } from './types.ts';
import { fullName } from './people.ts';

const TEMPLATES: Record<string, string> = JSON.parse(readFileSync(new URL('../../data/content/chronicle.json', import.meta.url), 'utf8')).templates;

export interface Record_ {
  people?: number[];
  factions?: number[];
  county?: number;
  x?: string | number;
  y?: string | number;
  why?: string;
  notability?: number;
}

function personWithFaction(w: World, id: number): string {
  const p = w.people[id];
  const f = p.faction >= 0 ? w.factions[p.faction] : null;
  return f ? `${fullName(p)} of ${f.name}` : `${fullName(p)} (a rogue cultivator)`;
}

/** A template filled in with names, as anyone would say it. */
export function render(w: World, kind: string, r: Record_): string {
  const people = r.people ?? [];
  const factions = r.factions ?? [];
  const template = TEMPLATES[kind] ?? kind;
  return template.replace(/\{(pf|p|f|c|x|y)(\d?)\}/g, (_m, k: string, n: string) => {
    const i = Number(n || 0);
    if (k === 'p') return people[i] >= 0 ? fullName(w.people[people[i]]) : 'someone';
    if (k === 'pf') return people[i] >= 0 ? personWithFaction(w, people[i]) : 'someone';
    if (k === 'f') return factions[i] >= 0 ? w.factions[factions[i]].name : 'no one';
    if (k === 'c') return r.county !== undefined && r.county >= 0 ? w.geo.counties[r.county].name : 'the wilds';
    if (k === 'x') return String(r.x ?? '');
    return String(r.y ?? '');
  }).replace(/s's\b/g, "s'");
}

export function record(w: World, kind: string, r: Record_): ChronicleEvent {
  const people = r.people ?? [];
  const factions = r.factions ?? [];
  const text = render(w, kind, r);
  const e: ChronicleEvent = {
    year: w.year,
    term: Math.floor(((w.tick % 36) * 2) / 3),
    kind,
    people,
    factions,
    county: r.county ?? -1,
    text,
    notability: r.notability ?? 1,
  };
  if (r.why) e.why = r.why;
  w.chronicle.push(e);
  w.stats[`event.${kind}`] = (w.stats[`event.${kind}`] ?? 0) + 1;
  return e;
}

export function chronicleText(w: World, minNotability = 1, from = 0, to = Infinity): string[] {
  return w.chronicle.filter((e) => e.notability >= minNotability && e.year >= from && e.year <= to).map((e) => `Year ${e.year}: ${e.text}${e.why ? ` (${e.why})` : ''}`);
}
