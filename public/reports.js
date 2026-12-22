// Pictures for numbers: range bars for lab tests, trend lines for vitals and repeated tests.
// Used by the family portal, the doctor portal and the elder app, so everyone sees the same picture.
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...kids) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids.filter(Boolean));
  return n;
};

const FLAG = {
  hi: { low: 'कम', normal: 'ठीक', high: 'ज़्यादा', unknown: '?' },
  en: { low: 'Low', normal: 'Usual', high: 'High', unknown: '?' },
};

// Low / usual / high, in the person's language (English when a language has no word for it).
const flagWord = (lang, flag) => (FLAG[lang] || I18N.data[lang]?.flag || FLAG.en)[flag];

// One test as a bar: the usual range is green, the marker shows where the value is.
function rangeBar(t, lang, big) {
  const lo = t.low ?? (t.value ?? 0) * 0.5;
  const hi = t.high ?? (t.value ?? 0) * 1.5;
  const span = Math.max(hi - lo, 1e-9);
  const v = t.value ?? lo;
  const dmin = Math.min(lo - span * 0.6, v - span * 0.15);
  const dmax = Math.max(hi + span * 0.6, v + span * 0.15);
  const pos = (x) => Math.max(0, Math.min(100, ((x - dmin) / (dmax - dmin)) * 100));
  const bar = el('div', { className: 'rbar', role: 'img', ariaLabel: `${I18N.pick(t.label, lang)} ${t.value} ${t.unit}, ${flagWord(lang, t.flag)}` },
    el('i', { className: 'zone out', style: `left:0;width:${pos(lo)}%` }),
    el('i', { className: 'zone in', style: `left:${pos(lo)}%;width:${pos(hi) - pos(lo)}%` }),
    el('i', { className: 'zone out', style: `left:${pos(hi)}%;right:0` }),
    el('b', { className: `marker ${t.flag}`, style: `left:${pos(v)}%` }));
  const ends = el('div', { className: 'rends' },
    el('span', { style: `left:${pos(lo)}%`, textContent: t.low ?? '' }),
    el('span', { style: `left:${pos(hi)}%`, textContent: t.high ?? '' }));
  return el('div', { className: `rtest${big ? ' large' : ''}` },
    el('div', { className: 'rhead' },
      el('strong', { textContent: I18N.pick(t.label, lang) }),
      el('span', { className: `rval ${t.flag}`, textContent: `${t.value ?? '?'} ${t.unit}` }),
      el('span', { className: `flagchip ${t.flag}`, textContent: flagWord(lang, t.flag) })),
    bar, ends,
    I18N.pick(t.meaning, lang) ? el('p', { className: 'rmean', textContent: I18N.pick(t.meaning, lang) }) : null);
}

// A line chart over time. series: [{ color, points: [{ t, y, out }] }], refs: [{ y, label }] dashed reference lines.
function trendChart({ series, refs = [], unit = '', w = 340, h = 150 }) {
  const all = series.flatMap((s) => s.points);
  if (!all.length) return el('p', { className: 'empty', textContent: 'No readings yet.' });
  const pad = { l: 34, r: 38, t: 12, b: 22 };
  const ys = [...all.map((p) => p.y), ...refs.map((r) => r.y)];
  let y0 = Math.min(...ys);
  let y1 = Math.max(...ys);
  const room = Math.max((y1 - y0) * 0.15, 2);
  y0 -= room; y1 += room;
  const t0 = Math.min(...all.map((p) => p.t));
  const t1 = Math.max(...all.map((p) => p.t));
  const X = (t) => pad.l + (t1 === t0 ? (w - pad.l - pad.r) / 2 : ((t - t0) / (t1 - t0)) * (w - pad.l - pad.r));
  const Y = (y) => pad.t + (1 - (y - y0) / (y1 - y0)) * (h - pad.t - pad.b);
  const root = svg('svg', { viewBox: `0 0 ${w} ${h}`, class: 'trend', role: 'img', 'aria-label': `Trend chart${unit ? ` in ${unit}` : ''}` });
  for (let i = 0; i <= 2; i++) {
    const y = y0 + ((y1 - y0) * i) / 2;
    root.append(svg('line', { x1: pad.l, x2: w - pad.r, y1: Y(y), y2: Y(y), class: 'grid' }),
      Object.assign(svg('text', { x: pad.l - 5, y: Y(y) + 4, class: 'tick', 'text-anchor': 'end' }), { textContent: Math.round(y) }));
  }
  for (const r of refs) {
    root.append(svg('line', { x1: pad.l, x2: w - pad.r, y1: Y(r.y), y2: Y(r.y), class: 'ref' }),
      Object.assign(svg('text', { x: w - pad.r + 4, y: Y(r.y) + 4, class: 'reflabel' }), { textContent: r.label }));
  }
  root.append(Object.assign(svg('text', { x: pad.l, y: h - 5, class: 'tick' }), { textContent: shortDate(new Date(t0).toISOString()) }),
    Object.assign(svg('text', { x: w - pad.r, y: h - 5, class: 'tick', 'text-anchor': 'end' }), { textContent: shortDate(new Date(t1).toISOString()) }));
  for (const s of series) {
    const pts = s.points.slice().sort((a, b) => a.t - b.t);
    if (pts.length > 1) root.append(svg('polyline', { points: pts.map((p) => `${X(p.t)},${Y(p.y)}`).join(' '), fill: 'none', stroke: s.color, 'stroke-width': 2.2, 'stroke-linejoin': 'round' }));
    for (const p of pts) {
      const dot = svg('circle', { cx: X(p.t), cy: Y(p.y), r: 3.8, fill: p.out ? '#dc2626' : s.color, stroke: '#fff', 'stroke-width': 1.5 });
      dot.append(Object.assign(svg('title'), { textContent: `${p.y}${unit ? ` ${unit}` : ''}${p.out ? ' (outside the set range)' : ''}` }));
      root.append(dot);
    }
  }
  return root;
}

// BP: two lines (top and bottom number), the upper limits dashed. Out-of-range readings are red.
function bpChart(vit) {
  const list = vit.bp.slice(-20);
  const r = vit.ranges.bp;
  return trendChart({
    unit: 'mmHg',
    series: [
      { color: '#0f766e', points: list.map((v) => ({ t: Date.parse(v.at), y: v.sys, out: v.out })) },
      { color: '#6366f1', points: list.map((v) => ({ t: Date.parse(v.at), y: v.dia, out: v.out })) },
    ],
    refs: [{ y: r.sysMax, label: `${r.sysMax}` }, { y: r.diaMax, label: `${r.diaMax}` }],
  });
}

function sugarChart(vit) {
  const list = vit.sugar.slice(-20);
  const r = vit.ranges.sugar;
  return trendChart({
    unit: 'mg/dL',
    series: [{ color: '#d97706', points: list.map((v) => ({ t: Date.parse(v.at), y: v.value, out: v.out })) }],
    refs: [{ y: r.fastingMax, label: `${r.fastingMax}` }],
  });
}

function weightChart(vit) {
  return trendChart({ unit: 'kg', series: [{ color: '#0e7490', points: vit.weight.slice(-20).map((v) => ({ t: Date.parse(v.at), y: v.value })) }] });
}

// Lab reports, newest first, each test as a bar. Tests that appear in two or more reports also get a trend line.
function renderLabs(container, labs, lang, opts = {}) {
  container.replaceChildren();
  if (!labs.length) {
    container.append(el('p', { className: 'empty', textContent: I18N.t(lang, 'अभी कोई रिपोर्ट नहीं है।', 'No lab reports yet.') }));
    return;
  }
  const sorted = labs.slice().sort((a, b) => b.date.localeCompare(a.date));
  const history = {};
  for (const l of labs) for (const t of l.tests) if (t.value !== null) (history[t.name] ||= []).push({ t: Date.parse(`${l.date}T12:00:00`), y: t.value, out: t.flag !== 'normal', unit: t.unit, low: t.low, high: t.high });
  sorted.forEach((lab, i) => {
    const out = lab.tests.filter((t) => t.flag === 'low' || t.flag === 'high').length;
    const read = () => speak([lab.title, lab.note, ...lab.tests.map((t) => `${I18N.pick(t.label, lang)}: ${I18N.pick(t.meaning, lang)}`)].filter(Boolean).join('. '), lang);
    const box = el('details', { className: 'lab', open: i === 0 },
      el('summary', {},
        el('b', { textContent: lab.title }),
        el('span', { className: 'when', textContent: shortDate(lab.date) }),
        el('span', { className: `chip ${out ? 'warn' : 'taken'}`, textContent: out ? I18N.t(lang, `${out} बातें डॉक्टर से पूछनी हैं`, `${out} to ask the doctor about`) : I18N.t(lang, 'सब सामान्य सीमा में', 'all in the usual range') }),
        opts.onDelete ? el('button', { className: 'ghost small', type: 'button', textContent: 'Delete', onclick: (e) => { e.preventDefault(); opts.onDelete(lab); } }) : null),
      lab.note ? el('p', { className: 'docnote', textContent: `🩺 ${lab.note}` }) : null,
      opts.extra ? opts.extra(lab) : null,
      opts.speak ? el('button', { className: 'ghost small', type: 'button', textContent: I18N.t(lang, '🔊 सुनिए', '🔊 Read aloud'), onclick: read }) : null,
      ...lab.tests.map((t) => rangeBar(t, lang, opts.big)));
    container.append(box);
  });
  const repeated = Object.entries(history).filter(([, pts]) => pts.length > 1);
  if (repeated.length) {
    container.append(el('h3', { className: 'sub', textContent: I18N.t(lang, 'समय के साथ बदलाव', 'How it changed over time') }),
      ...repeated.map(([name, pts]) => el('div', { className: 'trendbox' },
        el('strong', { textContent: name }),
        trendChart({ unit: pts[0].unit, w: 300, h: 110, series: [{ color: '#0f766e', points: pts }], refs: pts[0].high !== null ? [{ y: pts[0].high, label: `${pts[0].high}` }] : [] }))));
  }
}
