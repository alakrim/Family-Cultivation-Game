// Safe, zero-dependency Markdown parser and HTML renderer for experiment output.
// Supports headings, paragraphs, lists, fenced code blocks, aligned tables,
// inline bold/italic/code, and side-by-side table cell diff highlighting.

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInline(text) {
  let s = escapeHtml(text);
  // Inline code first so markers inside backticks stay literal.
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (_m, inner) => {
    const idx = codes.length;
    codes.push(`<code>${inner}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
  s = s.replace(/\u0000CODE(\d+)\u0000/g, (_m, idx) => codes[Number(idx)]);
  return s;
}

function splitTableRow(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line) {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseAlignments(sepLine) {
  return splitTableRow(sepLine).map((cell) => {
    const left = cell.startsWith(':');
    const right = cell.endsWith(':');
    if (left && right) return 'center';
    if (right) return 'right';
    return 'left';
  });
}

function looksLikePreformattedLine(line) {
  // tools/world.ts prints tabular fixed-width lines like "year    0 |   153 alive | ..."
  return /^year\s+\d+\s*\|/.test(line) || /^\s*\d+\s+.+\|\s*\d+\s+counties/.test(line) || /^   .+weight \d+:/.test(line);
}

/**
 * Parses markdown text into structured blocks, so two outputs can also be
 * compared table-by-table to highlight changed cells.
 */
export function parseMarkdown(md) {
  const lines = String(md ?? '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: 'code', text: codeLines.join('\n') });
      continue;
    }

    // Heading
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line.trim());
    if (headingMatch) {
      blocks.push({ type: 'heading', level: headingMatch[1].length, text: headingMatch[2].trim() });
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Pipe table (must have separator on the next line)
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(line);
      const alignments = parseAlignments(lines[i + 1]);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, alignments, rows });
      continue;
    }

    // Fixed-width plain-text report block (such as tools/world.ts census/factions)
    if (looksLikePreformattedLine(line)) {
      const preLines = [];
      while (i < lines.length && lines[i].trim() && looksLikePreformattedLine(lines[i])) {
        preLines.push(lines[i]);
        i++;
      }
      blocks.push({ type: 'code', text: preLines.join('\n') });
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, '').trim());
        i++;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, '').trim());
        i++;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph (collect contiguous plain lines)
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) &&
      !looksLikePreformattedLine(lines[i])
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push({ type: 'paragraph', lines: paraLines });
  }

  return blocks;
}

/**
 * Renders markdown to HTML. When `compareMarkdown` is supplied, matching tables
 * at the same index and row/column whose cell text differs are highlighted.
 */
export function renderMarkdown(md, compareMarkdown = null) {
  const blocks = parseMarkdown(md);
  const compareTables = compareMarkdown ? parseMarkdown(compareMarkdown).filter((b) => b.type === 'table') : null;
  let tableIndex = 0;

  const parts = [];
  for (const b of blocks) {
    if (b.type === 'heading') {
      const tag = `h${Math.min(4, Math.max(1, b.level))}`;
      parts.push(`<${tag}>${renderInline(b.text)}</${tag}>`);
    } else if (b.type === 'hr') {
      parts.push('<hr>');
    } else if (b.type === 'code') {
      parts.push(`<pre class="md-pre">${escapeHtml(b.text)}</pre>`);
    } else if (b.type === 'ul') {
      parts.push(`<ul>${b.items.map((item) => `<li>${renderInline(item)}</li>`).join('')}</ul>`);
    } else if (b.type === 'ol') {
      parts.push(`<ol>${b.items.map((item) => `<li>${renderInline(item)}</li>`).join('')}</ol>`);
    } else if (b.type === 'paragraph') {
      const htmlLines = b.lines.map((l) => renderInline(l)).join('<br>');
      parts.push(`<p>${htmlLines}</p>`);
    } else if (b.type === 'table') {
      const other = compareTables ? compareTables[tableIndex] : null;
      const sameShape = other && other.headers.length === b.headers.length && other.rows.length === b.rows.length;
      tableIndex++;

      const ths = b.headers
        .map((h, col) => {
          const align = b.alignments[col] ?? 'left';
          const cls = align !== 'left' ? ` class="align-${align}"` : '';
          return `<th${cls}>${renderInline(h)}</th>`;
        })
        .join('');

      const trs = b.rows
        .map((row, rIdx) => {
          const otherRow = sameShape ? other.rows[rIdx] : null;
          const tds = b.headers
            .map((_h, col) => {
              const cell = row[col] ?? '';
              const align = b.alignments[col] ?? 'left';
              const classes = [];
              if (align !== 'left') classes.push(`align-${align}`);
              if (otherRow && col > 0 && (otherRow[col] ?? '') !== cell) {
                classes.push('is-diff');
              }
              const cls = classes.length ? ` class="${classes.join(' ')}"` : '';
              return `<td${cls}>${renderInline(cell)}</td>`;
            })
            .join('');
          return `<tr>${tds}</tr>`;
        })
        .join('');

      parts.push(`<div class="md-table-wrap"><table class="md-table"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`);
    }
  }

  return `<div class="md-body">${parts.join('\n')}</div>`;
}
