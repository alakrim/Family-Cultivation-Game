// Pure, deterministic formatting helpers for Screens views (zero DOM dependencies).
// Words what a house knows — never invents lore, never exposes hidden simulation numbers.

import type { EdgeKind, HeardItem, Knowledge, Omen, ProjectedSettlement, RelationKind } from '../contracts/map.ts';
import type { Band, Feelings, HouseView, RealmAsKnown, Role, TieKind, TraitName } from '../contracts/screens.ts';
import { REALM_NAMES } from '../sim/types.ts';

export const REALM_SHORT: readonly string[] = [
  'Mortal',
  'Body',
  'Qi Cond.',
  'Foundation',
  'Spirit Ref.',
  'Yang Spirit',
  'Void',
];

/** The 24 solar terms matching `MapProjection.term` (0..23). */
export const SOLAR_TERMS: readonly string[] = [
  'Start of Spring',
  'Rain Water',
  'Awakening of Insects',
  'Vernal Equinox',
  'Clear & Bright',
  'Grain Rain',
  'Start of Summer',
  'Grain Buds',
  'Grain in Ear',
  'Summer Solstice',
  'Minor Heat',
  'Major Heat',
  'Start of Autumn',
  'End of Heat',
  'White Dew',
  'Autumn Equinox',
  'Cold Dew',
  'Frost Descends',
  'Start of Winter',
  'Minor Snow',
  'Major Snow',
  'Winter Solstice',
  'Minor Cold',
  'Major Cold',
];

export const BAND_WORDS: readonly string[] = ['Very Low', 'Low', 'Middling', 'High', 'Very High'];

export const TRAIT_LABELS: Record<TraitName, string> = {
  ambition: 'Ambition',
  pride: 'Pride',
  prudence: 'Prudence',
  ruthlessness: 'Ruthlessness',
  loyalty: 'Loyalty',
  greed: 'Greed',
  guile: 'Guile',
  zeal: 'Zeal',
};

export const ROLE_LABELS: Record<Role, string> = {
  head: 'House Head',
  'stand-in': 'Stand-In',
  heir: 'Heir',
  steward: 'Steward',
  archivist: 'Archivist',
  member: 'Member',
};

export const TIE_LABELS: Record<TieKind, string> = {
  spouse: 'Spouse',
  parent: 'Parent',
  child: 'Child',
  sibling: 'Sibling',
  master: 'Master',
  disciple: 'Disciple',
  sworn: 'Sworn Kin',
  friend: 'Friend',
  rival: 'Rival',
  enemy: 'Enemy',
};

export const RELATION_LABELS: Record<RelationKind, string> = {
  war: 'At War',
  feud: 'Blood Feud',
  alliance: 'Allied',
  vassal: 'Vassal',
  marriage: 'Marriage Tie',
  truce: 'Truce',
  trade: 'Trade',
};

export const HOUSE_KIND_LABELS: Record<HouseView['kind'], string> = {
  family: 'Cultivation Family',
  sect: 'Mountain Sect',
  mercenary: 'Free Company',
};

export const SUCCESSION_LABELS: Record<NonNullable<HouseView['succession']>, string> = {
  strongest: 'Strongest Cultivator',
  heir: 'Named Heir',
  council: 'Elder Council',
  eldest: 'Eldest of Blood',
};

export const KNOWLEDGE_LABELS: Record<Knowledge, string> = {
  0: 'Uncharted Mist',
  1: 'Rumoured Only',
  2: 'Known Territory',
  3: 'Watched Now',
};

export const SETTLEMENT_LABELS: Record<ProjectedSettlement['kind'], string> = {
  sect_gate: 'Sect Gate',
  city: 'City',
  town: 'Town',
  fortress: 'Stronghold',
  market: 'Market Town',
  village: 'Village',
  ruin: 'Ruins',
};

export const EDGE_LABELS: Record<EdgeKind, string> = {
  land: 'Road',
  river: 'Riverway',
  pass: 'Mountain Pass',
  sea: 'Sea Lane',
};

export const OMEN_LABELS: Record<Omen['kind'], string> = {
  breakthrough: 'Great Breakthrough Omen',
  tribulation: 'Heavenly Tribulation',
  death_of_a_great: 'Fall of a Great Cultivator',
  battle: 'Clash of Arms',
  grotto_opening: 'Grotto Opening',
  disaster: 'Calamity',
  festival: 'Grand Gathering',
};

/** One label per want the simulation holds (`WantKind` in src/sim/wants.ts). */
export const WANT_LABELS: Record<string, string> = {
  realm: 'Break through to the next realm',
  treasure: 'Seek a spirit treasure',
  standing: 'Lead the house, or at least be heard',
  revenge: 'Settle an old score',
  heirs: 'Have children with spirit roots',
  stones: 'Gather spirit stones',
  bond: 'Stand by the head of the house',
  safety: 'Be safe from what they fear',
};

/** One label per fear the simulation holds (`FearKind` in src/sim/wants.ts). */
export const FEAR_LABELS: Record<string, string> = {
  early_death: 'Dying before their time',
  enemy: 'An enemy who will come for them',
  heart: 'Their own heart failing at a threshold',
  loss: 'Losing those they love',
};

/** How sharp a mind seems (src/sim/minds.ts `witBand`). */
export const WIT_LABELS: Record<string, string> = {
  dull: 'Slow of mind',
  ordinary: 'Of ordinary wit',
  sharp: 'Sharp',
  brilliant: 'Brilliant',
};

export function escapeHtml(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function solarTermName(term: number): string {
  const idx = ((Math.floor(term) % SOLAR_TERMS.length) + SOLAR_TERMS.length) % SOLAR_TERMS.length;
  return SOLAR_TERMS[idx];
}

export function bandWord(b: Band): string {
  return BAND_WORDS[b] ?? 'Middling';
}

export function wantLabel(kind: string): string {
  if (WANT_LABELS[kind]) return WANT_LABELS[kind];
  return kind.replace(/[._-]+/g, ' ').replace(/^\w/, (ch) => ch.toUpperCase());
}

export interface FormattedRealm {
  text: string;
  short: string;
  badgeClass: 'realm-own' | 'realm-seen' | 'realm-heard' | 'realm-beyond' | 'realm-unknown';
  sourceLine: string;
}

/** Format a `RealmAsKnown` faithfully: exact for our own, uncertain/veiled/far-beyond for outsiders. */
export function formatRealm(r: RealmAsKnown): FormattedRealm {
  if (r.farBeyond) {
    const src = r.source === 'seen' ? 'Directly witnessed' : r.source === 'heard' ? 'By rumour' : 'Estimated';
    const yr = r.year !== null ? ` · Year ${r.year}` : '';
    return {
      text: 'Far Beyond Our Sight',
      short: 'Far Beyond',
      badgeClass: 'realm-beyond',
      sourceLine: `${src} (${r.certainty}% certainty${yr})`,
    };
  }
  if (r.realm === null || r.source === 'unknown') {
    return {
      text: 'Strength Unknown',
      short: 'Unknown',
      badgeClass: 'realm-unknown',
      sourceLine: 'No sighting or credible word',
    };
  }
  const full = REALM_NAMES[r.realm] ?? `Realm ${r.realm}`;
  const abbrev = REALM_SHORT[r.realm] ?? full;
  if (r.source === 'own') {
    const layerText = r.realm > 0 && r.layer !== null ? ` · Layer ${r.layer}` : '';
    const layerShort = r.realm > 0 && r.layer !== null ? ` L${r.layer}` : '';
    return {
      text: `${full}${layerText}`,
      short: `${abbrev}${layerShort}`,
      badgeClass: 'realm-own',
      sourceLine: 'Known of our own house',
    };
  }
  const yr = r.year !== null ? ` · Yr ${r.year}` : '';
  if (r.source === 'seen') {
    return {
      text: `Seems ${full}`,
      short: `~${abbrev}`,
      badgeClass: 'realm-seen',
      sourceLine: `Direct impression · ${r.certainty}% certainty${yr}`,
    };
  }
  return {
    text: `Heard: ${full}`,
    short: `? ${abbrev}`,
    badgeClass: 'realm-heard',
    sourceLine: `Hearsay · ${r.certainty}% certainty${yr}`,
  };
}

export interface FeelingChip {
  label: string;
  tone: 'jade' | 'gold' | 'seal' | 'neutral';
}

/** Express a person's six feelings in plain, readable words (never raw jargon). */
export function describeFeelings(f: Feelings): FeelingChip[] {
  const chips: FeelingChip[] = [];
  if (f.affection >= 45) chips.push({ label: 'Deeply fond', tone: 'jade' });
  else if (f.affection >= 20) chips.push({ label: 'Warm', tone: 'jade' });
  else if (f.affection <= -45) chips.push({ label: 'Cold contempt', tone: 'seal' });
  else if (f.affection <= -20) chips.push({ label: 'Dislikes', tone: 'seal' });

  if (f.trust >= 45) chips.push({ label: 'Trusts deeply', tone: 'jade' });
  else if (f.trust >= 20) chips.push({ label: 'Trusts', tone: 'jade' });
  else if (f.trust <= -35) chips.push({ label: 'Deeply wary', tone: 'seal' });
  else if (f.trust <= -15) chips.push({ label: 'Distrusts', tone: 'gold' });

  if (f.respect >= 50) chips.push({ label: 'Reveres', tone: 'gold' });
  else if (f.respect >= 25) chips.push({ label: 'Respects', tone: 'gold' });
  else if (f.respect <= -30) chips.push({ label: 'Scorns', tone: 'seal' });

  if (f.fear >= 50) chips.push({ label: 'Dreads', tone: 'seal' });
  else if (f.fear >= 25) chips.push({ label: 'Fears', tone: 'gold' });

  if (f.resentment >= 55) chips.push({ label: 'Bitter grudge', tone: 'seal' });
  else if (f.resentment >= 25) chips.push({ label: 'Resents', tone: 'seal' });

  if (f.gratitude >= 40) chips.push({ label: 'Indebted', tone: 'jade' });
  else if (f.gratitude >= 20) chips.push({ label: 'Grateful', tone: 'jade' });

  if (chips.length === 0) chips.push({ label: 'Guardedly neutral', tone: 'neutral' });
  return chips.slice(0, 4);
}

export function formatStanding(standing: number | null): { text: string; tone: 'jade' | 'gold' | 'seal' | 'neutral' } {
  if (standing === null) return { text: 'Unknown', tone: 'neutral' };
  if (standing >= 50) return { text: `Cordial (+${standing})`, tone: 'jade' };
  if (standing >= 15) return { text: `Favourable (+${standing})`, tone: 'jade' };
  if (standing <= -50) return { text: `Hostile (${standing})`, tone: 'seal' };
  if (standing <= -15) return { text: `Strained (${standing})`, tone: 'seal' };
  return { text: `Cool (${standing >= 0 ? '+' : ''}${standing})`, tone: 'neutral' };
}

export function formatProvision(provision: number): { label: string; pct: number; tone: 'jade' | 'gold' | 'seal' } {
  const pct = Math.max(4, Math.min(100, Math.round((provision + 100) / 2)));
  if (provision >= 45) return { label: 'Stores Overflowing', pct, tone: 'jade' };
  if (provision >= 10) return { label: 'Stores Steady', pct, tone: 'jade' };
  if (provision >= -20) return { label: 'Stores Tight', pct, tone: 'gold' };
  return { label: 'Lean & Hungry', pct, tone: 'seal' };
}

export interface FormattedHeard {
  title: string;
  sourceLabel: string;
  isOmen: boolean;
  isHearsay: boolean;
  categoryLabel: string;
}

export function formatHeardMeta(h: HeardItem): FormattedHeard {
  const isHearsay = h.hops > 0;
  const isOmen =
    h.kind.startsWith('breakthrough.4') ||
    h.kind.startsWith('breakthrough.5') ||
    h.kind.startsWith('breakthrough.6') ||
    h.kind.startsWith('death.') ||
    h.kind.includes('battle') ||
    h.kind.includes('war') ||
    h.kind.includes('fell') ||
    h.farBeyond;

  const sourceLabel =
    h.hops === 0
      ? 'Direct sighting by our house'
      : h.hops === 1
        ? 'Second-hand word (1 hop)'
        : `Distant rumour (${h.hops} hops)`;

  let title = 'Word Reaching Hall';
  let categoryLabel = 'Report';
  if (h.kind.startsWith('breakthrough')) {
    title = h.farBeyond ? 'Unfathomable Ascent Reported' : 'Realm Breakthrough';
    categoryLabel = 'Breakthrough';
  } else if (h.kind.startsWith('duel')) {
    title = 'Clash Between Cultivators';
    categoryLabel = 'Duel';
  } else if (h.kind.startsWith('battle') || h.kind.startsWith('raid') || h.kind.startsWith('war')) {
    title = 'Warfare & Raid Word';
    categoryLabel = 'Conflict';
  } else if (h.kind.startsWith('death')) {
    title = 'Passing of a Notable Figure';
    categoryLabel = 'Passing';
  } else if (h.kind.includes('seclud')) {
    title = 'Secluded Cultivation';
    categoryLabel = 'Seclusion';
  } else if (h.kind.includes('journey') || h.kind.includes('treasure')) {
    title = 'Movement on the Roads';
    categoryLabel = 'Traveller';
  } else if (h.kind.includes('marriage') || h.kind.includes('ally') || h.kind.includes('truce')) {
    title = 'House Pact & Diplomacy';
    categoryLabel = 'Diplomacy';
  } else if (h.kind.includes('faction') || h.kind.includes('founded') || h.kind.includes('ended')) {
    title = 'Rise & Fall of Houses';
    categoryLabel = 'Houses';
  }

  return { title, sourceLabel, isOmen, isHearsay, categoryLabel };
}

/** Short 1-2 character chop monogram for a house or person's seal badge. */
export function houseChop(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '道';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function formatPopulation(pop: number): string {
  if (pop >= 10000) return `${(pop / 1000).toFixed(1)}k`;
  return pop.toLocaleString('en-US');
}
