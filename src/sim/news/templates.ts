// Template loader for data/content/news.json. Plain text, zero invented lore.

// JSON import, not the file system, so the simulation also runs in a browser (docs/11 E2).
import newsContent from '../../../data/content/news.json' with { type: 'json' };

interface MarkTemplate {
  label: string;
  reason: string;
}

interface NewsContent {
  impressions: Record<string, string>;
  reports: Record<string, string>;
  observations: Record<string, string>;
  marks: Record<string, MarkTemplate>;
}

export const NEWS_CONTENT: NewsContent = newsContent as NewsContent;

type Segment = { literal: boolean; text: string };
const COMPILED = new Map<string, Segment[]>();

function compileTemplate(template: string): Segment[] {
  let segs = COMPILED.get(template);
  if (segs) return segs;
  segs = [];
  let pos = 0;
  while (pos < template.length) {
    const open = template.indexOf('{', pos);
    if (open < 0) {
      segs.push({ literal: true, text: template.slice(pos) });
      break;
    }
    const close = template.indexOf('}', open + 1);
    if (close < 0) {
      segs.push({ literal: true, text: template.slice(pos) });
      break;
    }
    if (open > pos) segs.push({ literal: true, text: template.slice(pos, open) });
    segs.push({ literal: false, text: template.slice(open + 1, close) });
    pos = close + 1;
  }
  COMPILED.set(template, segs);
  return segs;
}

export function fillTemplate(template: string, vars: Record<string, string | number>): string {
  const segs = compileTemplate(template);
  let out = '';
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    out += seg.literal ? seg.text : String(vars[seg.text] ?? '');
  }
  return out;
}
