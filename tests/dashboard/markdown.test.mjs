// Tests for the Markdown renderer used on the Experiments comparison page.

import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown } from '../../src/dashboard/public/markdown.js';

test('markdown renderer: renders headings, tables, alignment, emphasis and escapes HTML', () => {
  const md = [
    '### Intent: standard',
    '',
    'A <script>alert(1)</script> test with **bold**, *italic* and `code`.',
    '',
    '| Crossing | **Death** |',
    '|---|---:|',
    '| Foundation | **14%** |',
  ].join('\n');

  const html = renderMarkdown(md);
  assert.match(html, /<h3>Intent: standard<\/h3>/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<em>italic<\/em>/);
  assert.match(html, /<code>code<\/code>/);
  assert.match(html, /<th class="align-right"><strong>Death<\/strong><\/th>/);
  assert.match(html, /<td class="align-right"><strong>14%<\/strong><\/td>/);
});

test('markdown renderer: highlights cells that changed compared with saved output', () => {
  const saved = '| Metric | Value |\n|---|---:|\n| Illness | 8% |\n| Age | 60% |';
  const changed = '| Metric | Value |\n|---|---:|\n| Illness | 31% |\n| Age | 60% |';

  const html = renderMarkdown(changed, saved);
  assert.match(html, /<td class="align-right is-diff">31%<\/td>/);
  assert.match(html, /<td class="align-right">60%<\/td>/);
});

test('markdown renderer: keeps fixed-width world census lines in a preformatted block', () => {
  const out = 'year    0 |   153 alive | factions  17 (12/3/2)\nyear   50 |   310 alive | factions  16 (11/3/2)';
  const html = renderMarkdown(out);
  assert.match(html, /<pre class="md-pre">year    0 \|/);
});
