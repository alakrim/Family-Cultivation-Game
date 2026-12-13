// Seeded placeholder names (data/content/names.json). Names are content, not
// lore: the owner may replace the lists.

import { readFileSync } from 'node:fs';
import { cursor } from './util.ts';

interface NameParts {
  surnames: string[];
  given: string[];
  place: string[];
  placeSuffix: string[];
  regionSuffix: string[];
  sectFirst: string[];
  sectSecond: string[];
  companyFirst: string[];
  companySecond: string[];
}

export const NAMES: NameParts = JSON.parse(readFileSync(new URL('../../data/content/names.json', import.meta.url), 'utf8'));

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function placeName(seed: number, kind: string, id: number, attempt = 0): string {
  const c = cursor(seed, 'NAME/place', kind, id, attempt);
  const a = c.pick(NAMES.place);
  let b = c.pick(NAMES.place);
  if (b === a) b = c.pick(NAMES.place);
  return `${a}${b.toLowerCase()}${c.pick(NAMES.placeSuffix)}`;
}

export function regionName(seed: number, id: number): string {
  const c = cursor(seed, 'NAME/region', id);
  return `${c.pick(NAMES.place)}${c.pick(NAMES.place).toLowerCase()}${c.pick(NAMES.regionSuffix)}`;
}

export function surname(seed: number, ...keys: (string | number)[]): string {
  return cursor(seed, 'NAME/surname', ...keys).pick(NAMES.surnames);
}

export function givenName(seed: number, ...keys: (string | number)[]): string {
  const c = cursor(seed, 'NAME/given', ...keys);
  return c.chance(35) ? cap(c.pick(NAMES.given)) : cap(c.pick(NAMES.given)) + c.pick(NAMES.given);
}

export function sectName(seed: number, ...keys: (string | number)[]): string {
  const c = cursor(seed, 'NAME/sect', ...keys);
  const first = c.pick(NAMES.sectFirst);
  let second = c.pick(NAMES.sectSecond);
  while (second.split(' ').includes(first)) second = c.pick(NAMES.sectSecond); // no "Lotus Lotus Sect"
  return `${first} ${second}`;
}

export function companyName(seed: number, ...keys: (string | number)[]): string {
  const c = cursor(seed, 'NAME/company', ...keys);
  return `${c.pick(NAMES.companyFirst)} ${c.pick(NAMES.companySecond)}`;
}
