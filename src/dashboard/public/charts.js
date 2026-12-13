// Plain SVG charts for the Tuning Dashboard's "One world" page (docs/07 §3.3).
// Simple, readable 2D axes, tick labels, legends and hover tooltips — zero dependencies.

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  if (text !== null) node.textContent = String(text);
  return node;
}

function niceCeiling(maxVal, forcedMax = null) {
  if (forcedMax !== null && forcedMax !== undefined) return forcedMax;
  if (!Number.isFinite(maxVal) || maxVal <= 0) return 4;
  const exp = Math.floor(Math.log10(maxVal));
  const base = 10 ** exp;
  const frac = maxVal / base;
  let nice;
  if (frac <= 1) nice = 1;
  else if (frac <= 1.5) nice = 1.5;
  else if (frac <= 2) nice = 2;
  else if (frac <= 2.5) nice = 2.5;
  else if (frac <= 3) nice = 3;
  else if (frac <= 4) nice = 4;
  else if (frac <= 5) nice = 5;
  else if (frac <= 6) nice = 6;
  else if (frac <= 8) nice = 8;
  else nice = 10;
  return Math.max(4, Math.ceil(nice * base));
}

function formatTick(v, unit = '') {
  const rounded = Math.abs(v - Math.round(v)) < 1e-6 ? Math.round(v) : Number(v.toFixed(1));
  return `${rounded.toLocaleString()}${unit}`;
}

function chooseXTicks(years) {
  if (years.length <= 1) return years;
  const maxYear = years[years.length - 1];
  let step = 10;
  if (maxYear > 600) step = 100;
  else if (maxYear > 240) step = 50;
  else if (maxYear > 100) step = 20;
  const ticks = [];
  for (let y = 0; y <= maxYear; y += step) ticks.push(y);
  if (ticks[ticks.length - 1] !== maxYear && maxYear - ticks[ticks.length - 1] >= step * 0.45) {
    ticks.push(maxYear);
  }
  return ticks;
}

function createChartShell(container, { title, subtitle, series, hiddenKeys, isBar = false, onToggle }) {
  container.innerHTML = '';

  const header = document.createElement('div');
  header.className = 'chart-header';
  const h3 = document.createElement('h3');
  h3.className = 'chart-title';
  h3.textContent = title;
  header.appendChild(h3);
  if (subtitle) {
    const sub = document.createElement('p');
    sub.className = 'chart-subtitle';
    sub.textContent = subtitle;
    header.appendChild(sub);
  }
  container.appendChild(header);

  const svgWrap = document.createElement('div');
  svgWrap.className = 'chart-svg-wrap';
  container.appendChild(svgWrap);

  const tooltip = document.createElement('div');
  tooltip.className = 'chart-tooltip';
  tooltip.hidden = true;
  svgWrap.appendChild(tooltip);

  if (series.length > 1) {
    const legend = document.createElement('div');
    legend.className = 'chart-legend';
    for (const s of series) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `legend-item${hiddenKeys.has(s.key) ? ' is-hidden' : ''}`;
      btn.title = 'Click to show or hide this series';

      const swatch = document.createElement('span');
      swatch.className = `legend-swatch${isBar ? ' is-bar' : ''}${s.dashed ? ' is-dashed' : ''}`;
      swatch.style.backgroundColor = s.color;
      swatch.style.color = s.color;

      const label = document.createElement('span');
      label.textContent = s.latest !== undefined && s.latest !== null ? `${s.label} (${s.latest})` : s.label;

      btn.append(swatch, label);
      btn.addEventListener('click', () => {
        if (hiddenKeys.has(s.key)) hiddenKeys.delete(s.key);
        else hiddenKeys.add(s.key);
        onToggle();
      });
      legend.appendChild(btn);
    }
    container.appendChild(legend);
  }

  return { svgWrap, tooltip };
}

function positionTooltip(tooltip, svgWrap, relX, relY) {
  tooltip.hidden = false;
  const wrapW = svgWrap.clientWidth || 500;
  const tipW = tooltip.offsetWidth || 160;
  const left = relX + 14 + tipW > wrapW ? Math.max(6, relX - tipW - 14) : relX + 14;
  const top = Math.max(6, Math.min((svgWrap.clientHeight || 220) - (tooltip.offsetHeight || 80) - 6, relY - 12));
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

/**
 * Renders a plain 2D SVG line chart with axes, gridlines, legend and hover tooltip.
 */
export function renderLineChart(container, config, hiddenKeys = new Set()) {
  const {
    title,
    subtitle = '',
    xValues = [],
    series = [],
    yLabel = '',
    yUnit = '',
    xLabel = 'Year',
    forcedYMax = null,
    height = 240,
  } = config;

  const draw = () => {
    const { svgWrap, tooltip } = createChartShell(container, {
      title,
      subtitle,
      series,
      hiddenKeys,
      isBar: false,
      onToggle: draw,
    });

    if (xValues.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'Waiting for world samples…';
      svgWrap.appendChild(empty);
      return;
    }

    const width = 620;
    const pad = { top: 14, right: 18, bottom: 38, left: 54 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const visibleSeries = series.filter((s) => !hiddenKeys.has(s.key));
    let rawMax = 0;
    for (const s of visibleSeries) {
      for (const v of s.values) {
        if (typeof v === 'number' && v > rawMax) rawMax = v;
      }
    }
    const yMax = niceCeiling(rawMax, forcedYMax);
    const xMin = xValues[0];
    const xMax = Math.max(xMin + 1, xValues[xValues.length - 1]);

    const xToPx = (x) => pad.left + ((x - xMin) / (xMax - xMin)) * plotW;
    const yToPx = (y) => pad.top + plotH - (Math.max(0, y) / yMax) * plotH;

    const svg = el('svg', {
      viewBox: `0 0 ${width} ${height}`,
      class: 'chart-svg',
      role: 'img',
      'aria-label': title,
    });

    // Horizontal gridlines & Y ticks
    const yTickCount = 4;
    for (let t = 0; t <= yTickCount; t++) {
      const val = (yMax * t) / yTickCount;
      const y = yToPx(val);
      svg.appendChild(
        el('line', {
          x1: pad.left,
          y1: y,
          x2: width - pad.right,
          y2: y,
          stroke: t === 0 ? '#9c9282' : '#e4ddd0',
          'stroke-width': t === 0 ? 1.2 : 1,
        }),
      );
      svg.appendChild(
        el(
          'text',
          {
            x: pad.left - 8,
            y: y + 4,
            'text-anchor': 'end',
            fill: '#6c655a',
            'font-size': 11,
            'font-family': 'var(--font-mono)',
          },
          formatTick(val, yUnit),
        ),
      );
    }

    // Y axis left line
    svg.appendChild(
      el('line', {
        x1: pad.left,
        y1: pad.top,
        x2: pad.left,
        y2: pad.top + plotH,
        stroke: '#9c9282',
        'stroke-width': 1.2,
      }),
    );

    // X ticks
    const xTicks = chooseXTicks(xValues);
    for (const xt of xTicks) {
      const x = xToPx(xt);
      svg.appendChild(
        el('line', {
          x1: x,
          y1: pad.top + plotH,
          x2: x,
          y2: pad.top + plotH + 5,
          stroke: '#9c9282',
          'stroke-width': 1,
        }),
      );
      svg.appendChild(
        el(
          'text',
          {
            x,
            y: pad.top + plotH + 19,
            'text-anchor': 'middle',
            fill: '#6c655a',
            'font-size': 11,
            'font-family': 'var(--font-mono)',
          },
          xt,
        ),
      );
    }

    // Axis titles
    if (xLabel) {
      svg.appendChild(
        el(
          'text',
          {
            x: pad.left + plotW / 2,
            y: height - 4,
            'text-anchor': 'middle',
            fill: '#7d7669',
            'font-size': 11,
          },
          xLabel,
        ),
      );
    }
    if (yLabel) {
      svg.appendChild(
        el(
          'text',
          {
            x: 13,
            y: pad.top + plotH / 2,
            'text-anchor': 'middle',
            fill: '#7d7669',
            'font-size': 11,
            transform: `rotate(-90 13 ${pad.top + plotH / 2})`,
          },
          yLabel,
        ),
      );
    }

    // Data lines
    for (const s of visibleSeries) {
      const pts = [];
      for (let i = 0; i < xValues.length; i++) {
        const v = s.values[i];
        if (typeof v !== 'number') continue;
        pts.push(`${xToPx(xValues[i]).toFixed(1)},${yToPx(v).toFixed(1)}`);
      }
      if (pts.length === 1) {
        const [cx, cy] = pts[0].split(',');
        svg.appendChild(el('circle', { cx, cy, r: 3.5, fill: s.color }));
      } else if (pts.length > 1) {
        svg.appendChild(
          el('polyline', {
            points: pts.join(' '),
            fill: 'none',
            stroke: s.color,
            'stroke-width': s.dashed ? 1.8 : 2.2,
            'stroke-dasharray': s.dashed ? '5 4' : null,
            'stroke-linejoin': 'round',
            'stroke-linecap': 'round',
            opacity: s.dashed ? 0.72 : 0.95,
          }),
        );
      }
    }

    // Hover crosshair & dots
    const guide = el('line', {
      x1: pad.left,
      y1: pad.top,
      x2: pad.left,
      y2: pad.top + plotH,
      stroke: '#3a342c',
      'stroke-width': 1,
      'stroke-dasharray': '3 3',
      visibility: 'hidden',
    });
    svg.appendChild(guide);

    const hoverDots = el('g', { visibility: 'hidden' });
    svg.appendChild(hoverDots);

    const hitRect = el('rect', {
      x: pad.left,
      y: pad.top,
      width: plotW,
      height: plotH,
      fill: 'transparent',
      style: 'cursor: crosshair',
    });
    svg.appendChild(hitRect);

    hitRect.addEventListener('mousemove', (ev) => {
      const rect = svg.getBoundingClientRect();
      const svgX = ((ev.clientX - rect.left) / rect.width) * width;
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < xValues.length; i++) {
        const d = Math.abs(xToPx(xValues[i]) - svgX);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      const px = xToPx(xValues[bestIdx]);
      guide.setAttribute('x1', String(px));
      guide.setAttribute('x2', String(px));
      guide.setAttribute('visibility', 'visible');

      hoverDots.innerHTML = '';
      hoverDots.setAttribute('visibility', 'visible');

      const rowsHtml = [];
      for (const s of visibleSeries) {
        const val = s.values[bestIdx];
        if (typeof val !== 'number') continue;
        hoverDots.appendChild(
          el('circle', {
            cx: px,
            cy: yToPx(val),
            r: 3.5,
            fill: s.color,
            stroke: '#fffdfa',
            'stroke-width': 1.4,
          }),
        );
        rowsHtml.push(
          `<div class="chart-tooltip-row"><span class="chart-tooltip-name"><span class="legend-swatch${s.dashed ? ' is-dashed' : ''}" style="background:${s.color};color:${s.color}"></span>${s.label}</span><span class="mono">${formatTick(val, yUnit)}</span></div>`,
        );
      }

      tooltip.innerHTML = `<div class="chart-tooltip-year">Year ${xValues[bestIdx]}</div>${rowsHtml.join('')}`;
      const wrapRect = svgWrap.getBoundingClientRect();
      positionTooltip(tooltip, svgWrap, ev.clientX - wrapRect.left, ev.clientY - wrapRect.top);
    });

    hitRect.addEventListener('mouseleave', () => {
      guide.setAttribute('visibility', 'hidden');
      hoverDots.setAttribute('visibility', 'hidden');
      tooltip.hidden = true;
    });

    svgWrap.insertBefore(svg, tooltip);
  };

  draw();
}

/**
 * Renders a plain 2D SVG bar chart (grouped or stacked) for per-decade metrics.
 */
export function renderBarChart(container, config, hiddenKeys = new Set()) {
  const {
    title,
    subtitle = '',
    labels = [],
    series = [],
    stacked = false,
    yLabel = '',
    xLabel = 'Decade ending year',
    height = 240,
  } = config;

  const draw = () => {
    const { svgWrap, tooltip } = createChartShell(container, {
      title,
      subtitle,
      series,
      hiddenKeys,
      isBar: true,
      onToggle: draw,
    });

    if (labels.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'Waiting for completed decades…';
      svgWrap.appendChild(empty);
      return;
    }

    const width = 620;
    const pad = { top: 14, right: 18, bottom: 38, left: 54 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const visibleSeries = series.filter((s) => !hiddenKeys.has(s.key));
    let rawMax = 0;
    for (let i = 0; i < labels.length; i++) {
      if (stacked) {
        let sum = 0;
        for (const s of visibleSeries) sum += s.values[i] ?? 0;
        if (sum > rawMax) rawMax = sum;
      } else {
        for (const s of visibleSeries) {
          const v = s.values[i] ?? 0;
          if (v > rawMax) rawMax = v;
        }
      }
    }
    const yMax = niceCeiling(rawMax);
    const yToPx = (y) => pad.top + plotH - (Math.max(0, y) / yMax) * plotH;

    const svg = el('svg', {
      viewBox: `0 0 ${width} ${height}`,
      class: 'chart-svg',
      role: 'img',
      'aria-label': title,
    });

    const yTickCount = 4;
    for (let t = 0; t <= yTickCount; t++) {
      const val = (yMax * t) / yTickCount;
      const y = yToPx(val);
      svg.appendChild(
        el('line', {
          x1: pad.left,
          y1: y,
          x2: width - pad.right,
          y2: y,
          stroke: t === 0 ? '#9c9282' : '#e4ddd0',
          'stroke-width': t === 0 ? 1.2 : 1,
        }),
      );
      svg.appendChild(
        el(
          'text',
          {
            x: pad.left - 8,
            y: y + 4,
            'text-anchor': 'end',
            fill: '#6c655a',
            'font-size': 11,
            'font-family': 'var(--font-mono)',
          },
          formatTick(val),
        ),
      );
    }

    svg.appendChild(
      el('line', {
        x1: pad.left,
        y1: pad.top,
        x2: pad.left,
        y2: pad.top + plotH,
        stroke: '#9c9282',
        'stroke-width': 1.2,
      }),
    );

    const slotW = plotW / labels.length;
    const innerPad = Math.max(1.5, Math.min(6, slotW * 0.14));
    const usableW = Math.max(2, slotW - innerPad * 2);
    const labelEvery = Math.max(1, Math.ceil(labels.length / 8));

    const highlightBand = el('rect', {
      x: pad.left,
      y: pad.top,
      width: slotW,
      height: plotH,
      fill: 'hsla(36, 30%, 50%, 0.10)',
      visibility: 'hidden',
    });
    svg.appendChild(highlightBand);

    for (let i = 0; i < labels.length; i++) {
      const slotX = pad.left + i * slotW;
      if (stacked) {
        let acc = 0;
        for (const s of visibleSeries) {
          const val = s.values[i] ?? 0;
          if (val <= 0) continue;
          const yTop = yToPx(acc + val);
          const yBot = yToPx(acc);
          svg.appendChild(
            el('rect', {
              x: slotX + innerPad,
              y: yTop,
              width: usableW,
              height: Math.max(0.5, yBot - yTop),
              fill: s.color,
              rx: 1,
            }),
          );
          acc += val;
        }
      } else {
        const count = Math.max(1, visibleSeries.length);
        const gap = count > 1 ? Math.min(2, usableW * 0.08) : 0;
        const barW = Math.max(1.5, (usableW - gap * (count - 1)) / count);
        visibleSeries.forEach((s, sIdx) => {
          const val = s.values[i] ?? 0;
          if (val <= 0) return;
          const yTop = yToPx(val);
          svg.appendChild(
            el('rect', {
              x: slotX + innerPad + sIdx * (barW + gap),
              y: yTop,
              width: barW,
              height: Math.max(0.5, pad.top + plotH - yTop),
              fill: s.color,
              rx: 1,
            }),
          );
        });
      }

      if (i % labelEvery === 0 || i === labels.length - 1) {
        svg.appendChild(
          el(
            'text',
            {
              x: slotX + slotW / 2,
              y: pad.top + plotH + 19,
              'text-anchor': 'middle',
              fill: '#6c655a',
              'font-size': 11,
              'font-family': 'var(--font-mono)',
            },
            labels[i],
          ),
        );
      }
    }

    if (xLabel) {
      svg.appendChild(
        el(
          'text',
          {
            x: pad.left + plotW / 2,
            y: height - 4,
            'text-anchor': 'middle',
            fill: '#7d7669',
            'font-size': 11,
          },
          xLabel,
        ),
      );
    }
    if (yLabel) {
      svg.appendChild(
        el(
          'text',
          {
            x: 13,
            y: pad.top + plotH / 2,
            'text-anchor': 'middle',
            fill: '#7d7669',
            'font-size': 11,
            transform: `rotate(-90 13 ${pad.top + plotH / 2})`,
          },
          yLabel,
        ),
      );
    }

    const hitRect = el('rect', {
      x: pad.left,
      y: pad.top,
      width: plotW,
      height: plotH,
      fill: 'transparent',
      style: 'cursor: crosshair',
    });
    svg.appendChild(hitRect);

    hitRect.addEventListener('mousemove', (ev) => {
      const rect = svg.getBoundingClientRect();
      const svgX = ((ev.clientX - rect.left) / rect.width) * width;
      const idx = Math.max(0, Math.min(labels.length - 1, Math.floor((svgX - pad.left) / slotW)));
      highlightBand.setAttribute('x', String(pad.left + idx * slotW));
      highlightBand.setAttribute('visibility', 'visible');

      const rows = visibleSeries.map(
        (s) =>
          `<div class="chart-tooltip-row"><span class="chart-tooltip-name"><span class="legend-swatch is-bar" style="background:${s.color}"></span>${s.label}</span><span class="mono">${formatTick(s.values[idx] ?? 0)}</span></div>`,
      );
      if (stacked && visibleSeries.length > 1) {
        const total = visibleSeries.reduce((a, s) => a + (s.values[idx] ?? 0), 0);
        rows.push(`<div class="chart-tooltip-row" style="margin-top:4px;padding-top:3px;border-top:1px solid hsla(0,0%,100%,0.18)"><strong>Total</strong><span class="mono"><strong>${formatTick(total)}</strong></span></div>`);
      }

      tooltip.innerHTML = `<div class="chart-tooltip-year">Decade ending year ${labels[idx]}</div>${rows.join('')}`;
      const wrapRect = svgWrap.getBoundingClientRect();
      positionTooltip(tooltip, svgWrap, ev.clientX - wrapRect.left, ev.clientY - wrapRect.top);
    });

    hitRect.addEventListener('mouseleave', () => {
      highlightBand.setAttribute('visibility', 'hidden');
      tooltip.hidden = true;
    });

    svgWrap.insertBefore(svg, tooltip);
  };

  draw();
}
