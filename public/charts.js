// Small pictures for the doctor's workspace: sparklines, daily bars, clickable rankings, a segmented control.
// Uses `svg` and `el` from reports.js and common.js, which load first.

// A tiny trend line for a patient card. points: [{ y, out, label }], y may be null.
function sparkline(points, { w = 110, h = 30, color = '#1d4ed8' } = {}) {
  const pts = points.filter((p) => p.y !== null && p.y !== undefined);
  if (!pts.length) return el('span', { className: 'muted', textContent: 'no data' });
  const ys = pts.map((p) => p.y);
  let lo = Math.min(...ys);
  let hi = Math.max(...ys);
  if (hi - lo < 1) { lo -= 1; hi += 1; }
  const pad = 4;
  const X = (i) => pad + (pts.length === 1 ? (w - 2 * pad) / 2 : (i * (w - 2 * pad)) / (pts.length - 1));
  const Y = (y) => h - pad - ((y - lo) / (hi - lo)) * (h - 2 * pad);
  const line = pts.length > 1 ? svg('polyline', { points: pts.map((p, i) => `${X(i).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' '), fill: 'none', stroke: color, 'stroke-width': 1.8, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }) : null;
  const dots = pts.map((p, i) => svg('circle', { cx: X(i).toFixed(1), cy: Y(p.y).toFixed(1), r: p.out ? 3 : i === pts.length - 1 ? 2.6 : 0, fill: p.out ? '#e5534b' : color }, svg('title', {}, p.label || String(p.y))));
  return svg('svg', { viewBox: `0 0 ${w} ${h}`, width: w, height: h, class: 'spark-svg', role: 'img', 'aria-label': 'Trend' }, line, ...dots);
}

// One bar per day. items: [{ day, value (null = nothing that day), tip, cls }]. A hover shows the tip.
function dayBars(items, { h = 120, max, color = '#1d4ed8' } = {}) {
  const top = max || Math.max(1, ...items.map((i) => i.value || 0));
  const step = 10;
  const bars = items.map((it, i) => {
    const x = i * step + 1;
    if (it.value === null || it.value === undefined) return svg('rect', { x, y: h - 3, width: 8, height: 3, rx: 1.5, fill: '#dde4ec' }, svg('title', {}, `${shortDate(it.day)}: ${it.tip || 'nothing recorded'}`));
    const bh = Math.max(3, (Math.min(it.value, top) / top) * (h - 6));
    return svg('rect', { x, y: h - bh, width: 8, height: bh, rx: 2, fill: it.color || color }, svg('title', {}, `${shortDate(it.day)}: ${it.tip ?? it.value}`));
  });
  return el('div', { className: 'daybars' },
    svg('svg', { viewBox: `0 0 ${items.length * step} ${h}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': 'Daily chart' }, ...bars),
    el('div', { className: 'axis' }, el('span', { textContent: shortDate(items[0].day) }), el('span', { textContent: shortDate(items[items.length - 1].day) })));
}

// A list of clickable bars, one per person. items: [{ label, value (0-100 or null), sub, onClick }]
function rankBars(items) {
  const tone = (v) => (v === null ? 'none' : v >= 80 ? 'ok' : v >= 60 ? 'warn' : 'bad');
  return el('div', { className: 'rank' }, ...items.map((it) =>
    el('button', { type: 'button', className: 'rankrow', title: it.sub || '', onclick: it.onClick },
      el('span', { className: 'nm', textContent: it.label }),
      el('span', { className: 'track' }, el('i', { className: `fill ${tone(it.value)}`, style: `width:${it.value ?? 0}%` })),
      el('span', { className: 'v', textContent: it.value === null ? '–' : `${it.value}%` }))));
}

// One bar split into parts you can tap. segments: [{ key, label, count, cls }]
function segmentBar(segments, { active, onPick } = {}) {
  const total = segments.reduce((n, s) => n + s.count, 0);
  if (!total) return el('p', { className: 'empty', textContent: 'No patients yet.' });
  return el('div', {},
    el('div', { className: 'mix' }, ...segments.filter((s) => s.count).map((s) =>
      el('button', { type: 'button', className: `${s.cls}${active && active !== s.key ? ' dim' : ''}`, style: `flex:${s.count}`, ariaLabel: `${s.label}: ${s.count}`, onclick: () => onPick?.(s.key) }, String(s.count)))),
    el('div', { className: 'mixkey' }, ...segments.map((s) => el('span', {}, el('i', { className: `k ${s.cls}` }), `${s.label} ${s.count}`))));
}

// A small switch such as 7 / 30 / 90 days. options: [{ value, label }]
function segmented(options, current, onChange, label = '') {
  return el('div', { className: 'seg', role: 'group', ariaLabel: label }, ...options.map((o) =>
    el('button', { type: 'button', className: o.value === current ? 'on' : '', ariaPressed: String(o.value === current), textContent: o.label, onclick: () => onChange(o.value) })));
}
