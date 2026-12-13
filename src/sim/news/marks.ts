// N5: Marks — names people give to what someone has become (docs/06 §3.2 option B,
// docs/08-news-brief.md §3 N5).
//
// Marks are never rolled arbitrarily and never tied to faction type: they emerge from
// a person's temperament, grievances, battles, seclusions, plots, rule and wounds, and
// are known only to observers who know the person.

import type { Person, World } from '../types.ts';
import { t, type Tuning, DEFAULT_SIM_TUNING } from '../tuning.ts';
import { age } from '../people.ts';
import { knowsPerson } from './perception.ts';
import { NEWS_CONTENT } from './templates.ts';
import type { Mark } from './types.ts';

function makeMark(id: string): Mark {
  const tpl = NEWS_CONTENT.marks[id];
  return {
    id,
    label: tpl?.label ?? id,
    reason: tpl?.reason ?? id,
  };
}

/**
 * The marks `p` has earned from who they have become (temperament, memories and history),
 * ordered deterministically by strength and capped at `news.mark.maxPerPerson`.
 */
export function marksOf(w: World, T: Tuning = DEFAULT_SIM_TUNING, p: Person): Mark[] {
  const years = age(w, p);
  if (years < t(T, 'news.mark.minAge')) return [];

  const hi = t(T, 'news.mark.highTrait');
  const lo = t(T, 'news.mark.lowTrait');
  const grudgeNeed = t(T, 'news.mark.grudgeWeight');
  const battlesNeed = t(T, 'news.mark.battles');
  const seclusionsNeed = t(T, 'news.mark.seclusions');
  const renownNeed = t(T, 'news.mark.renown');
  const maxMarks = t(T, 'news.mark.maxPerPerson');

  const q = p.personality;
  const taught = p.taught ?? {};
  const grudgeTotal = p.memories.reduce((sum, m) => (m.weight < 0 ? sum - m.weight : sum), 0);
  const battles = (taught['battle.won'] ?? 0) + (taught['battle.lost'] ?? 0);
  const seclusions = taught['seclusion'] ?? 0;
  const rules = taught['rule'] ?? 0;
  const plotted = taught['plotted'] ?? 0;
  const wounded = taught['wounded'] ?? 0;

  const candidates: { id: string; score: number }[] = [];

  if (q.ruthlessness >= hi && grudgeTotal >= grudgeNeed) {
    candidates.push({ id: 'vengeful', score: q.ruthlessness + grudgeTotal });
  }
  if (battles >= battlesNeed) {
    candidates.push({ id: 'battle_hardened', score: 60 + battles * 15 });
  }
  if (seclusions >= seclusionsNeed && q.prudence >= 55) {
    candidates.push({ id: 'reclusive', score: 50 + seclusions * 12 + q.prudence });
  }
  if (q.guile >= hi && (plotted > 0 || q.loyalty <= lo + 15)) {
    candidates.push({ id: 'scheming', score: q.guile + plotted * 25 + (100 - q.loyalty) });
  }
  if (rules >= 2 && q.ruthlessness >= hi) {
    candidates.push({ id: 'iron_handed', score: q.ruthlessness + rules * 10 });
  }
  if (q.loyalty >= hi && q.prudence >= 55) {
    candidates.push({ id: 'steadfast', score: q.loyalty + q.prudence });
  }
  if (q.ambition >= hi && (rules > 0 || p.realm >= 3)) {
    candidates.push({ id: 'ambitious', score: q.ambition + p.realm * 10 });
  }
  if (q.prudence >= hi && q.ambition <= 45) {
    candidates.push({ id: 'cautious', score: q.prudence + (50 - q.ambition) });
  }
  if (q.pride >= hi && ((p.arts ?? 0) > 0 || p.realm >= 3)) {
    candidates.push({ id: 'proud', score: q.pride + p.realm * 8 });
  } else if (q.pride <= lo && years >= t(T, 'news.mark.minAge') + 10) {
    candidates.push({ id: 'humble', score: 90 - q.pride });
  }
  if (p.faction >= 0) {
    const f = w.factions[p.faction];
    if (f && f.ended < 0 && f.leader === p.id && ((f.tenure?.renown ?? 0) >= renownNeed || f.tenure?.revered)) {
      candidates.push({ id: 'renowned', score: 130 + (f.tenure?.renown ?? 0) * 3 });
    }
  }
  if (p.daoInjuries > 0 || wounded >= 2) {
    candidates.push({ id: 'scarred', score: 65 + p.daoInjuries * 20 + wounded * 10 });
  }

  candidates.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return candidates.slice(0, maxMarks).map((c) => makeMark(c.id));
}

/**
 * The marks `observer` knows of `target`. Strangers do not magically know someone's
 * marks: `observer` must know `target` (same faction, kin, memory, or heard news).
 */
export function knownMarks(w: World, T: Tuning = DEFAULT_SIM_TUNING, observer: Person, target: Person): Mark[] {
  if (!knowsPerson(w, observer, target)) return [];
  return marksOf(w, T, target);
}
