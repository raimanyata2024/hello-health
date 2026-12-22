// Shared pieces of the three dashboards (patient, family, doctor): the four facts, the week chart, greetings.
// One global name, DASH, so nothing collides with the other scripts.
const DASH = (() => {
  const MOODS = { 1: ['Very low', 'बहुत उदास'], 2: ['Low', 'उदास'], 3: ['Okay', 'ठीक'], 4: ['Good', 'अच्छा'], 5: ['Happy', 'खुश'] };
  const pick = (hi, en, lang) => I18N.t(lang, hi, en);
  const locale = (lang) => (lang === 'en' ? 'en-GB' : I18N.bcp(lang));
  const initials = (name) => String(name || '?').replace(/\b(Dr\.?|Mr\.?|Mrs\.?|Ms\.?)\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
  const greeting = (lang) => {
    const h = new Date().getHours();
    return h < 12 ? pick('सुप्रभात', 'Good Morning', lang) : h < 17 ? pick('नमस्कार', 'Good Afternoon', lang) : pick('शुभ संध्या', 'Good Evening', lang);
  };
  const today = (lang) => new Date().toLocaleDateString(locale(lang), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const moodWord = (m, lang) => (m ? pick(MOODS[m][1], MOODS[m][0], lang) : pick('अभी नहीं', 'Not yet', lang));

  // The four facts. `cols` stacks the icon over the text, as in the family and doctor cards.
  function tiles(snap, lang, cols = false) {
    const s = snap || {};
    const meds = s.meds || { total: 0, taken: 0 };
    const medTxt = meds.total ? `${meds.taken}/${meds.total}` : '—';
    const medSub = !meds.total ? pick('आज कोई नहीं', 'None today', lang) : meds.taken === meds.total ? pick('सब ली', 'All taken', lang) : meds.missed ? pick('छूटी', 'Missed', lang) : pick('ली गई', 'Taken', lang);
    const tile = (cls, ic, label, value, sub) => el('div', { className: `hh-tile ${cls}` },
      el('span', { className: 'ic' }, icon(ic, 24)),
      el('div', {}, el('small', { textContent: label }), el('b', { textContent: value }), sub ? el('small', { textContent: sub }) : null));
    return el('div', { className: `hh-tiles${cols ? ' col' : ''}` },
      tile('mood', 'smile', pick('मूड', 'Mood', lang), moodWord(s.mood, lang)),
      tile('meds', 'pill', pick('आज की दवाई', 'Medicines Today', lang), medTxt, medSub),
      tile('ex', 'dumbbell', pick('कसरत', 'Exercise', lang), s.exercise?.done ? pick('हो गई', 'Done', lang) : pick('अभी नहीं', 'Not yet', lang), s.exercise?.done ? `${s.exercise.minutes} ${pick('मिनट', 'min', lang)}` : ''),
      tile('sleep', 'moon', pick('नींद', 'Sleep', lang), s.sleep === 'good' ? pick('अच्छी', 'Slept well', lang) : s.sleep === 'poor' ? pick('कमज़ोर', 'Slept badly', lang) : '—'));
  }

  // Seven days, three lines: mood, exercise and medicines, each scaled 0 to 1.
  function trend(week, lang, { height = 170 } = {}) {
    const W = 440; const H = height; const L = 14; const R = 10; const T = 12; const B = 26;
    const n = week.length; const x = (i) => L + (i * (W - L - R)) / Math.max(1, n - 1); const y = (v) => T + (1 - v) * (H - T - B);
    const series = [
      { c: '#f2a03d', f: (d) => (d.mood ? (d.mood - 1) / 4 : null) },
      { c: '#3f9b5a', f: (d) => (d.exercise !== null && d.exercise !== undefined ? Math.min(1, d.exercise / 10) : null) },
      { c: '#4a86d9', f: (d) => (d.meds !== null && d.meds !== undefined ? d.meds / 100 : null) },
    ];
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'hh-trend'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', pick('इस हफ़्ते का मूड, कसरत और दवाई', 'This week: mood, exercise and medicines', lang));
    const add = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; svg.append(e); return e; };
    [0, .5, 1].forEach((g) => add('line', { x1: L, x2: W - R, y1: y(g), y2: y(g), stroke: '#efe3d3', 'stroke-width': 1, 'stroke-dasharray': g ? '3 4' : '' }));
    week.forEach((d, i) => add('text', { x: x(i), y: H - 7, 'text-anchor': 'middle', 'font-size': 11, fill: '#7a8398' }, new Date(`${d.day}T12:00:00`).toLocaleDateString(locale(lang), { weekday: 'short' })));
    for (const s of series) {
      let path = ''; let pen = false;
      week.forEach((d, i) => { const v = s.f(d); if (v === null) { pen = false; return; } path += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)} `; pen = true; });
      if (path) add('path', { d: path, fill: 'none', stroke: s.c, 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      week.forEach((d, i) => { const v = s.f(d); if (v !== null) add('circle', { cx: x(i), cy: y(v), r: 3.4, fill: '#fff', stroke: s.c, 'stroke-width': 2 }); });
    }
    return svg;
  }
  const legend = (lang) => el('div', { className: 'hh-legend' },
    ...[['#f2a03d', 'मूड', 'Mood'], ['#3f9b5a', 'कसरत', 'Exercise'], ['#4a86d9', 'दवाई', 'Medicines']].map(([c, hi, en]) => el('span', {}, el('i', { style: `background:${c}` }), pick(hi, en, lang))));

  const avatar = (name, cls = '') => el('span', { className: `avatar ${cls}`, textContent: initials(name), 'aria-hidden': 'true' });
  return { pick, initials, greeting, today, moodWord, tiles, trend, legend, avatar, MOODS };
})();
