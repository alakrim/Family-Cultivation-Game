// Long prose, written once per world: the world scroll (scroll.ts) and the house's story
// (story.ts). They use their own model and settings (data/ai.json "writing"), chosen by the
// owner; what is left out there falls back to the dialogue's.

import type { AiConfig, AskOptions, AskResult, WritingConfig } from './client.ts';

/** Which text is written: the world scroll, or the house's story with its own overrides. */
export type WritingPart = 'scroll' | 'story';

/** The writing settings for `part`: the story's overrides over the shared ones. */
export function writingConfig(base: AiConfig, part: WritingPart = 'scroll'): WritingConfig {
  const w: WritingConfig = base.writing ?? { maxTokens: 2400, temperaturePercent: 80, timeoutSeconds: 90 };
  const { story, ...shared } = w;
  return part === 'story' && story ? { ...shared, ...story } : shared;
}

/** Called with each answer a writer gets, for tools that count time and cost. */
export type OnAsked = (r: AskResult) => void;

/** The ask options for long prose, from `config.writing` (and its `story` overrides for the story). */
export function writingOptions(base: AiConfig, part: WritingPart = 'scroll'): Pick<AskOptions, 'config' | 'model' | 'models' | 'reasoningEffort' | 'maxTokens' | 'temperaturePercent' | 'extra'> {
  const w = writingConfig(base, part);
  const effort = (id: 'openrouter' | 'nanogpt') => (w.reasoningEfforts?.[id] ? { reasoning: { effort: w.reasoningEfforts[id] } } : {});
  return {
    config: { ...base, timeoutSeconds: w.timeoutSeconds },
    model: w.model,
    models: w.models,
    reasoningEffort: w.reasoningEffort,
    maxTokens: w.maxTokens,
    temperaturePercent: w.temperaturePercent,
    extra: {
      // OpenRouter says what each call cost when asked; the writing tool reports it (tools/writing.ts).
      openrouter: { ...(w.openrouterProvider ? { provider: w.openrouterProvider } : {}), usage: { include: true }, ...effort('openrouter') },
      nanogpt: { ...effort('nanogpt') },
    },
  };
}

/** Numbers a text may give that the facts do not spell out: how many of each list it holds. */
export function counts(...lists: unknown[][]): string[] {
  return lists.map((l) => String(l.length)).filter((n) => n !== '0');
}

const NUMBER_WORD = /^(eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)/i;

const UNITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** The value of a number spelled out from eleven to ninety-nine ("twenty-six"); null for anything else. */
export function spelled(word: string): number | null {
  const [a, b] = word.toLowerCase().split('-');
  const u = UNITS.indexOf(a);
  if (u >= 0 && b === undefined) return u;
  const t = TENS.indexOf(a);
  if (t < 2) return null;
  if (b === undefined) return t * 10;
  const v = UNITS.indexOf(b);
  return v >= 1 && v <= 9 ? t * 10 + v : null;
}

/** Capitalised words a reply may use though the facts do not hold them. */
export const PLAIN = new Set(['I', 'Spring', 'Summer', 'Autumn', 'Winter', 'Year']);

/**
 * What in `text` (and `title`) the facts do not hold: capitalised words that are not the start of
 * a sentence and are not in `allowed`, numbers not in `numbers`, and numbers spelled out. A title
 * is in title case: each of its words must be one the facts or the text use, or a short word.
 * Empty when the reply keeps to the facts.
 */
export function findStrangers(text: string, allowed: Set<string>, numbers: Set<string>, title = ''): string[] {
  const lower = new Set([...allowed, ...(text.match(/[A-Za-z][A-Za-z'-]*/g) ?? [])].map((w) => w.toLowerCase()));
  const out = new Set<string>();
  // A title is in title case: each word must be one the facts or the text use, or a short word.
  for (const m of title.matchAll(/[A-Za-z][A-Za-z'’-]*|\d+/g)) {
    const word = m[0].replace(/['’]s$/, '');
    if (/^\d+$/.test(word) ? !numbers.has(word) : word.length > 3 && !lower.has(word.toLowerCase()) && !lower.has(word.toLowerCase().replace(/s$/, ''))) out.add(word);
  }
  for (const m of text.matchAll(/[A-Za-z][A-Za-z'’-]*|\d+/g)) {
    const word = m[0].replace(/['’]s$/, '').replace(/[’]/g, "'");
    if (NUMBER_WORD.test(word)) {
      // A number spelled out ("Fourteen of them fell") is no invention if the facts hold it.
      const n = spelled(word);
      if (n === null || !numbers.has(String(n))) out.add(word);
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

/** How many times a writer asks when a reply strays from the facts. */
export const triesOf = (base: AiConfig, part: WritingPart = 'scroll'): number => Math.max(1, Math.min(5, writingConfig(base, part).tries ?? 1));
