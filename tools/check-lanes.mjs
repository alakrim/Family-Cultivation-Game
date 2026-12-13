// Lists files changed outside an agent's lane (AGENTS.md).
//
//   node tools/check-lanes.mjs <lane> [base]
//
// lane: map | dashboard | news | sim. base: the git ref to compare with (default: the merge-base
// with origin/claude/determined-brown-5r5rzq). Exits 1 if anything is outside the lane.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

export const LANES = {
  map: [/^src\/map\//, /^tests\/map\//, /^demo\/map\//, /^vendor\/atlas\//, /^docs\/map-notes\.md$/, /^package\.json$/],
  dashboard: [/^src\/dashboard\//, /^tests\/dashboard\//, /^docs\/dashboard-notes\.md$/, /^package\.json$/],
  news: [/^src\/sim\/news\//, /^tests\/news\//, /^tools\/news\//, /^data\/tuning\/news\.json$/, /^data\/content\/news\.json$/, /^docs\/news-notes\.md$/, /^package\.json$/, /^tools\/experiments\.json$/],
  sim: [/^src\/sim\/(?!news\/)/, /^src\/contracts\//, /^tools\/(?!news\/)/, /^data\/(?!tuning\/news\.json$|content\/news\.json$)/, /^tests\/[^/]+$/, /^docs\/[0-9][0-9]-/, /^README\.md$/, /^CLAUDE\.md$/, /^AGENTS\.md$/, /^package\.json$/, /^package-lock\.json$/, /^\.gitignore$/],
};

export function outsideLane(lane, files) {
  const allowed = LANES[lane];
  if (!allowed) throw new Error(`unknown lane "${lane}" (use: ${Object.keys(LANES).join(', ')})`);
  return files.filter((f) => !allowed.some((re) => re.test(f)));
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop());
if (isMain) {
  const [lane, baseArg] = process.argv.slice(2);
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  const base = baseArg ?? git('merge-base', 'HEAD', 'origin/claude/determined-brown-5r5rzq');
  const files = git('diff', '--name-only', `${base}...HEAD`).split('\n').filter(Boolean);
  const status = execFileSync('git', ['status', '--porcelain', '-uall'], { encoding: 'utf8' });
  const uncommitted = status.split('\n').filter(Boolean).map((l) => l.slice(3).replace(/^.* -> /, ''));
  const all = [...new Set([...files, ...uncommitted])].sort();
  const bad = outsideLane(lane, all);
  // package.json: the map and dashboard lanes may only add, change or remove their own scripts ("map:...", "dashboard:...").
  if (lane !== 'sim' && all.includes('package.json')) {
    const strip = (text) => {
      const j = JSON.parse(text);
      for (const k of Object.keys(j.scripts ?? {})) if (k === lane || k.startsWith(`${lane}:`)) delete j.scripts[k];
      return JSON.stringify(j);
    };
    let before = '{}';
    try {
      before = git('show', `${base}:package.json`);
    } catch {}
    if (strip(before) !== strip(readFileSync('package.json', 'utf8'))) bad.push(`package.json (changes other than "${lane}:" scripts)`);
  }
  // tools/experiments.json: the news lane may only add, change or remove entries for its own scripts (tools/news/).
  if (lane === 'news' && all.includes('tools/experiments.json')) {
    const strip = (text) => JSON.stringify(JSON.parse(text).experiments.filter((e) => !e.file.startsWith('tools/news/')));
    let before = '{"experiments":[]}';
    try {
      before = git('show', `${base}:tools/experiments.json`);
    } catch {}
    if (strip(before) !== strip(readFileSync('tools/experiments.json', 'utf8'))) bad.push('tools/experiments.json (changes other than entries for tools/news/)');
  }
  if (bad.length) {
    console.log(`Outside the ${lane} lane (AGENTS.md):\n${bad.map((f) => `  ${f}`).join('\n')}`);
    process.exit(1);
  }
  console.log(`All ${all.length} changed files are inside the ${lane} lane.`);
}
