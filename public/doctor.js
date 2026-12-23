// Doctor workspace: a work queue for the day (reports to check, decisions, appointments), a schedule,
// everything about one patient, and a consultation page. The doctor sees summaries and flags, never call recordings.
if (!guard('doctor')) throw new Error('not signed in');
let S = null; // the selected patient's state
let D = null; // the work queue across patients
let hist = null; // chart history for the selected patient
let consult = null;
let consultHist = null;
let visitSaved = '';
let histDays = 30;
let elderId = sessionStorage.getItem('elder') || '';
let lastMonitor = 'dashboard';
const filters = { q: '' };
const inboxF = { show: 'open', type: '', who: '' };
paintIcons();
const msg = (id, text, ok) => { const n = $(id); n.textContent = text; n.className = `status${ok === false ? ' bad' : text ? ' ok' : ''}`; };
const empty = (t, ico = 'info') => el('div', { className: 'empty' }, icon(ico, 26), t);
const badge = (cls, text) => el('span', { className: `badge ${cls}`, textContent: text });
const pct = (n) => (n === null || n === undefined ? '–' : `${Math.round(n)}%`);
const reload = () => { sig = {}; return refresh(); };
const initial = (name) => String(name || '?').trim().charAt(0).toUpperCase();
const typing = (box) => box.contains(document.activeElement) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);

// ---- small formatters ----
const clock = (t) => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
const dayName = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(uiLocale(), { weekday: 'short', day: 'numeric', month: 'short' });
const dayLabel = (d) => { const t = D?.today || new Date().toISOString().slice(0, 10); const diff = Math.round((Date.parse(`${d}T12:00:00Z`) - Date.parse(`${t}T12:00:00Z`)) / 86_400_000); return diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : dayName(d); };
const ago = (iso) => { const n = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`; };
const TYPE_TONE = { visit: 'info', review: 'accent', test: 'violet' };
const TYPE_WORD = { visit: 'Visit', review: 'Review', test: 'Test' };
const nowHHMM = () => new Date().toTimeString().slice(0, 5);
const familyOf = (e) => (e?.contacts || []).filter((c) => c.role === 'family').map((c) => c.name);
const goesText = (names, demo) => (names.length ? `Goes to ${names.join(', ')} and shows in the family portal.${demo ? ' This is a sample person, so nothing leaves the app.' : ''}` : 'No family contact is saved yet, so it will only show in the family portal.');
const sentText = (out) => `${out.goesTo?.length ? `Goes to ${out.goesTo.join(', ')}. ` : ''}${out.delivery || ''}`.trim();

// ---- scanned copies of reports (fetched with the sign-in, never a public link) ----
const scans = new Map();
function scanUrl(eid, lid) {
  const key = `${eid}/${lid}`;
  if (!scans.has(key)) scans.set(key, fetch(`/api/elders/${eid}/labs/${lid}/image`, { headers: { 'x-app-pin': getPin() } }).then((r) => { if (!r.ok) throw new Error('missing'); return r.blob(); }).then((b) => URL.createObjectURL(b)));
  return scans.get(key);
}
function thumb(eid, lid, title, cls = 'thumb') {
  const img = el('img', { alt: `Scan of ${title}` });
  const b = el('button', { type: 'button', className: cls, ariaLabel: `View the scan of ${title}`, onclick: () => openScan(eid, lid, title) }, img);
  scanUrl(eid, lid).then((u) => { img.src = u; }).catch(() => { b.classList.add('none'); b.replaceChildren(icon('flask', 22)); b.disabled = true; });
  return b;
}
async function openScan(eid, lid, title) {
  $('lbTitle').textContent = title;
  $('lbImg').removeAttribute('src');
  $('lightbox').hidden = false;
  try { $('lbImg').src = await scanUrl(eid, lid); } catch (e) { $('lbTitle').textContent = 'The scan could not be opened'; }
}
const closeScan = () => { $('lightbox').hidden = true; };
$('lbClose').onclick = closeScan;
$('lightbox').onclick = (e) => { if (e.target === $('lightbox')) closeScan(); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('lightbox').hidden) closeScan(); });

// ---- navigation ----
const MONITOR = ['dashboard', 'today', 'schedule', 'inbox'];
const PATIENT = ['overview', 'labs', 'rx', 'meds', 'vitals', 'careplan', 'messages'];
function showTab(name) {
  if (!$(`tab-${name}`)) name = 'dashboard';
  if (MONITOR.includes(name) || PATIENT.includes(name)) lastMonitor = name;
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.id === `tab-${name}`));
  document.querySelectorAll('.nav[data-tab]').forEach((b) => (b.dataset.tab === name ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  $('who').hidden = !PATIENT.includes(name);
  $('modeMonitor').classList.toggle('on', name !== 'consult');
  $('modeConsult').classList.toggle('on', name === 'consult');
  document.body.classList.toggle('consulting', name === 'consult');
  history.replaceState(null, '', `#${name}`);
  document.body.classList.remove('menu-open');
  window.scrollTo(0, 0);
  if (name === 'overview') loadHistory();
  if (name === 'consult') loadConsult();
  if (name === 'careplan') renderCarePlan();
  if (name === 'rx') renderRx();
  else if (rxFig) { rxFig.destroy(); rxFig = null; }
}
document.querySelectorAll('.nav[data-tab]').forEach((b) => { b.onclick = () => showTab(b.dataset.tab); });
document.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => showTab(b.dataset.go); });
window.addEventListener('hashchange', () => showTab(location.hash.slice(1)));
$('modeMonitor').onclick = () => showTab(lastMonitor);
$('modeConsult').onclick = () => { if (!elderId) return; showTab('consult'); };
$('menuBtn').onclick = () => document.body.classList.toggle('menu-open');
document.addEventListener('click', (e) => { if (document.body.classList.contains('menu-open') && !e.target.closest('.side') && !e.target.closest('#menuBtn')) document.body.classList.remove('menu-open'); });
$('signout').onclick = signOut;
$('elderSel').onchange = () => pick($('elderSel').value);
$('toInbox').onclick = () => showTab('inbox');
$('toSchedule').onclick = () => showTab('schedule');

// Open a patient. `tab` is where to land. `fill` pre-fills a form there (see applyFill).
let fill = null;
function pick(id, tab, f) {
  elderId = id;
  sessionStorage.setItem('elder', id);
  hist = null; consult = null; sig = {}; rxDirty = false; rxEx = null;
  fill = f || null;
  return refresh().then(() => {
    if (tab) showTab(tab);
    else if (location.hash === '#overview') loadHistory();
    else if (location.hash === '#consult') loadConsult();
    applyFill();
  });
}
function applyFill() {
  if (!fill) return;
  if (fill.ins !== undefined) { $('insText').value = fill.ins; if (fill.insRef !== undefined) $('insRef').value = fill.insRef; $('insText').focus(); }
  if (fill.msg !== undefined) { $('msgText').value = fill.msg; $('msgText').focus(); }
  if (fill.appt) { $('fuWhat').value = fill.appt.what || ''; $('fuType').value = fill.appt.type || 'visit'; $('fuDate').focus(); }
  fill = null;
}

// ---- medicines ----
function medRow(m = {}) {
  const f = (key, label, value = m[key] ?? '', wide = false) => { const i = el('input', { placeholder: label, value }); i.dataset.key = key; return el('label', { className: `field${wide ? ' wide' : ''}` }, el('span', { textContent: label }), i); };
  const food = el('select', {}, ...[['any', 'Any time'], ['before_food', 'Before food'], ['after_food', 'After food'], ['with_food', 'With food']].map(([v, l]) => el('option', { value: v, textContent: l })));
  food.value = m.food || 'any'; food.dataset.key = 'food';
  const row = el('div', { className: 'med-edit' },
    el('div', { className: 'grid2' },
      f('name', 'Medicine and strength', undefined, true), f('dose', 'Dose'), f('times', 'Times, e.g. 09:00, 21:00', (m.times || []).join(', ')),
      el('label', { className: 'field' }, el('span', { textContent: 'Food' }), food),
      f('salt', 'Generic salt, e.g. metformin'), f('days', 'Days of medicine'),
      f('purpose', 'What it is for, in simple words, e.g. BP के लिए / for blood pressure', undefined, true),
      f('looks', 'What the pill looks like', undefined, true)),
    m.unsure ? el('div', { className: 'warn-note', textContent: `Please check: ${m.unsure}` }) : null,
    el('div', { className: 'foot' }, el('button', { className: 'btn ghost sm', type: 'button', onclick: () => row.remove() }, icon('trash', 15), 'Remove')));
  return row;
}
const readMeds = (root = $('meds')) => [...root.querySelectorAll('.med-edit')].map((row) => {
  const m = Object.fromEntries([...row.querySelectorAll('[data-key]')].map((i) => [i.dataset.key, i.value]));
  m.times = m.times.split(',').map((t) => t.trim().replace(/^(\d):/, '0$1:')).filter(Boolean);
  return m;
});
const dupeNotes = (list) => list.map((d) => el('div', { className: 'notice warn' }, icon('alert', 20), el('div', {}, el('b', { textContent: 'Two medicines may overlap' }), el('span', { className: 't', textContent: d.note }))));

$('addMed').onclick = () => $('meds').append(medRow());
$('saveMeds').onclick = async () => {
  try { const out = await post(`/api/elders/${elderId}/schedule`, { meds: readMeds() }, 'PUT'); $('dupes').replaceChildren(...dupeNotes(out.duplicates)); msg('medMsg', 'Saved'); reload(); } catch (e) { msg('medMsg', e.message, false); }
};
$('photo').onchange = async () => {
  const file = $('photo').files[0];
  if (!file) return;
  msg('parseMsg', 'Reading the prescription…');
  try {
    const { medicines, duplicates } = await sendPhoto(`/api/prescription?elder=${elderId}`, file);
    if (!medicines.length) throw new Error('No medicines found in this photo');
    const have = readMeds().filter((m) => m.name);
    const names = new Set(have.map((m) => m.name.toLowerCase()));
    $('meds').replaceChildren(...[...have.map(medRow), ...medicines.filter((m) => !names.has(String(m.name).toLowerCase())).map(medRow)]);
    $('dupes').replaceChildren(...dupeNotes(duplicates));
    msg('parseMsg', `Added ${medicines.length} draft line${medicines.length > 1 ? 's' : ''}. Check against the paper, write the purposes, then save.`);
  } catch (e) { msg('parseMsg', e.message, false); }
  $('photo').value = '';
};

const ACTION = { added: ['ok', 'Added'], changed: ['info', 'Changed'], removed: ['bad', 'Removed'], renewed: ['accent', 'Renewed'] };
function renderMedLog() {
  const log = S.elder.medLog.slice().reverse();
  $('medLog').replaceChildren(...(log.length ? log.map((l) => {
    const [cls, label] = ACTION[l.action] || ['', l.action];
    return el('div', { className: 'row-item' },
      el('div', { className: 'main' }, el('b', { textContent: l.name }), el('small', { textContent: `${l.detail ? `${l.detail} · ` : ''}by ${l.by === 'doctor' ? 'the doctor' : 'the family'} · ${when(l.at)}` })),
      badge(cls, label));
  }) : [empty('No changes recorded yet.', 'clipboard')]));
}

// ---- reports: scanned and read by AI, checked against the scan, then confirmed ----
function testRow(t = {}) {
  const f = (key, ph, type = 'text') => { const i = el('input', { type, placeholder: ph, value: t[key] ?? '', ariaLabel: ph, step: 'any' }); i.dataset.key = key; return i; };
  const row = el('div', { className: `trow${t.unsure ? ' unsure' : ''}` }, f('name', 'Test name'), f('value', 'Value', 'number'), f('unit', 'Unit'), f('low', 'Low', 'number'), f('high', 'High', 'number'),
    el('button', { type: 'button', className: 'btn ghost sm', ariaLabel: 'Remove test', onclick: () => row.remove() }, icon('x', 14)),
    t.unsure ? el('p', { className: 'un', textContent: `Check against the scan: ${t.unsure}` }) : null);
  return row;
}
const outsideCount = (tests) => tests.filter((t) => { const v = Number(t.value); const lo = t.low === '' ? null : Number(t.low); const hi = t.high === '' ? null : Number(t.high); return Number.isFinite(v) && ((lo !== null && Number.isFinite(lo) && v < lo) || (hi !== null && Number.isFinite(hi) && v > hi)); }).length;

// After confirming, the next steps a doctor usually takes, one tap each.
function afterConfirm(lab, tests) {
  const out = outsideCount(tests);
  const text = out ? `Your ${lab.title} report is confirmed. ${out} value${out > 1 ? 's are' : ' is'} outside the usual range. We will go through ${out > 1 ? 'them' : 'it'} at the next visit.` : `Your ${lab.title} report is confirmed. Every value is in the usual range.`;
  const go = (tab, f) => { fill = f; showTab(tab); applyFill(); };
  $('labNext').replaceChildren(el('div', { className: 'notice ok next' }, icon('checkc', 20),
    el('div', {}, el('b', { textContent: `${lab.title} confirmed and shared` }), el('span', { className: 't', textContent: `What next for ${S.elder.name}?` })),
    el('div', { className: 'btn-row' },
      el('button', { className: 'btn sm', type: 'button', onclick: () => go('careplan', { ins: '', insRef: `lab:${lab.id}` }) }, 'Give an instruction'),
      el('button', { className: 'btn ghost sm', type: 'button', onclick: () => go('careplan', { appt: { what: `${lab.title} review`, type: 'review' } }) }, 'Set next appointment'),
      el('button', { className: 'btn ghost sm', type: 'button', onclick: () => go('messages', { msg: text }) }, 'Send an update to the family'),
      el('button', { className: 'btn ghost sm', type: 'button', ariaLabel: 'Dismiss', onclick: () => $('labNext').replaceChildren() }, icon('x', 14)))));
}

function labEditor(lab) {
  const isNew = !lab.id;
  const title = el('input', { value: lab.title || '', placeholder: 'Report name, e.g. Blood sugar and kidney check', ariaLabel: 'Report name' });
  const date = el('input', { type: 'date', value: lab.date || new Date().toISOString().slice(0, 10), ariaLabel: 'Report date' });
  const note = el('input', { value: lab.note || '', placeholder: 'Your note in simple words (shown at the top of the report)', maxLength: 300, ariaLabel: 'Doctor note' });
  const rows = el('div', {}, el('div', { className: 'hint', style: 'margin-bottom:6px', textContent: 'Test, value, unit, then the low and high of the normal range' }), ...(lab.tests || []).map(testRow));
  const m = el('p', { className: 'status', role: 'status' });
  const unsure = (lab.tests || []).filter((t) => t.unsure).length;
  return el('div', { className: `labedit${isNew ? '' : ' pending'}` },
    el('div', { className: 'btn-row' }, el('b', { textContent: isNew ? 'New report' : 'Waiting for your check' }), isNew ? null : badge('warn', 'Not shared yet'), lab.source === 'scan' ? badge('info', 'Read by AI') : null, unsure ? badge('warn', `${unsure} value${unsure > 1 ? 's' : ''} hard to read`) : null),
    lab.image ? el('div', { className: 'scanline' }, thumb(elderId, lab.id, lab.title || 'report', 'thumb lg'), el('p', { className: 'hint', textContent: `Read from the scan${lab.readAt ? ` on ${when(lab.readAt)}` : ''}. Tap the scan to enlarge it and compare each number. Rows in amber were hard to read.` })) : null,
    el('div', { className: 'form-row' }, el('label', { className: 'field' }, el('span', { textContent: 'Report name' }), title), el('label', { className: 'field', style: 'max-width:180px' }, el('span', { textContent: 'Date' }), date)),
    rows,
    el('div', { className: 'btn-row' }, el('button', { type: 'button', className: 'btn ghost sm', onclick: () => rows.append(testRow()) }, icon('plus', 15), 'Add a test')),
    el('label', { className: 'field' }, el('span', { textContent: 'Note for the patient' }), note),
    el('div', { className: 'btn-row' },
      el('button', { type: 'button', className: 'btn', onclick: async () => {
        const tests = [...rows.querySelectorAll('.trow')].map((r) => Object.fromEntries([...r.querySelectorAll('[data-key]')].map((i) => [i.dataset.key, i.value])));
        try {
          if (isNew) await post(`/api/elders/${elderId}/labs`, { title: title.value, date: date.value, note: note.value, tests });
          else await post(`/api/elders/${elderId}/labs/${lab.id}`, { title: title.value, date: date.value, note: note.value, tests }, 'PUT');
          msg('labMsg', ''); await reload(); afterConfirm({ id: lab.id, title: title.value || 'Lab report' }, tests);
        } catch (e) { m.textContent = e.message; m.className = 'status bad'; }
      } }, icon('check', 16), 'Confirm and share'),
      isNew ? el('button', { type: 'button', className: 'btn ghost', onclick: (ev) => ev.target.closest('.labedit').remove() }, 'Cancel') : el('button', { type: 'button', className: 'btn danger', onclick: async () => { if (confirm('Discard this report?')) { await del(`/api/elders/${elderId}/labs/${lab.id}`).catch(() => {}); reload(); } } }, 'Discard')),
    m);
}
$('labNew').onclick = () => $('labEditors').prepend(labEditor({ tests: [{}, {}, {}] }));
$('labPhoto').onchange = async () => {
  const file = $('labPhoto').files[0];
  if (!file) return;
  msg('labMsg', 'Reading the report…');
  try { await sendPhoto(`/api/elders/${elderId}/labs/upload`, file); msg('labMsg', 'Read and saved. Check every number against the scan, then confirm.'); reload(); } catch (e) { msg('labMsg', e.message, false); }
  $('labPhoto').value = '';
};
// The library: each confirmed report says how it came in, and can show its scan.
const libraryExtra = (lab) => el('div', { className: 'libline' },
  el('span', { className: 'hint', textContent: `${lab.source === 'scan' ? 'Read by AI' : 'Typed in'}${lab.readAt ? ` ${when(lab.readAt)}` : ''} · confirmed${lab.confirmedAt ? ` ${when(lab.confirmedAt)}` : ''}` }),
  lab.hasImage ? el('button', { className: 'btn soft sm', type: 'button', onclick: (e) => { e.preventDefault(); openScan(elderId, lab.id, lab.title); } }, icon('camera', 14), 'View scan') : null);

// ---- vitals and limits ----
const syncVital = () => { const k = $('vkind').value; $('vbp').hidden = k !== 'bp'; $('vval').hidden = k === 'bp'; $('vwhenWrap').hidden = k !== 'sugar'; };
$('vkind').onchange = syncVital; syncVital();
$('vform').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const out = await post(`/api/elders/${elderId}/vitals`, { kind: $('vkind').value, sys: $('vsys').value, dia: $('vdia').value, value: $('vvalue').value, when: $('vwhen').value });
    msg('vmsg', out.out ? 'Saved. Outside the limits, so the family was told.' : 'Saved');
    ['vsys', 'vdia', 'vvalue'].forEach((id) => { $(id).value = ''; }); reload();
  } catch (err) { msg('vmsg', err.message, false); }
};
$('rangeForm').onsubmit = async (e) => {
  e.preventDefault();
  const n = (id) => $(id).value;
  try {
    await post(`/api/elders/${elderId}/ranges`, { bp: { sysMax: n('r_sysMax'), diaMax: n('r_diaMax'), sysMin: n('r_sysMin'), diaMin: n('r_diaMin') }, sugar: { fastingMax: n('r_fastingMax'), afterMax: n('r_afterMax'), min: n('r_sugarMin') } }, 'PUT');
    msg('rangeMsg', 'Limits saved. New readings use them.'); reload();
  } catch (err) { msg('rangeMsg', err.message, false); }
};

// ---- appointments ----
const stOf = (a) => a.status || 'upcoming';
async function setAppt(eid, id, body) { await post(`/api/elders/${eid}/appointments/${id}`, body, 'PATCH'); await reload(); }

// One appointment. `rail` is the compact version used on the Today screen.
function apptRow(a, { eid = a.elderId, rail = false, showDate = false } = {}) {
  const st = stOf(a);
  const date = el('input', { type: 'date', value: a.date, min: D?.today, ariaLabel: 'New date' });
  const time = el('input', { type: 'time', value: a.time || '', ariaLabel: 'New time' });
  const mv = el('div', { className: 'mvform', hidden: true },
    date, time,
    el('button', { className: 'btn sm', type: 'button', onclick: () => setAppt(eid, a.id, { date: date.value, time: time.value }).catch((e) => alert(e.message)) }, 'Save'),
    el('button', { className: 'btn ghost sm', type: 'button', onclick: () => { mv.hidden = true; } }, 'Cancel'));
  const today = a.date === D?.today;
  const gone = today && a.time && a.time < nowHHMM() && st === 'upcoming';
  const acts = el('div', { className: 'acts' });
  if (st === 'upcoming') {
    if (rail && today) acts.append(el('button', { className: 'btn sm', type: 'button', onclick: () => pick(eid, 'consult') }, 'Start consult'));
    acts.append(
      el('button', { className: 'btn ghost sm', type: 'button', title: 'Mark as done', ariaLabel: `Mark ${a.what} as done`, onclick: () => setAppt(eid, a.id, { status: 'done' }) }, icon('check', 14), rail ? '' : 'Done'),
      el('button', { className: 'btn ghost sm', type: 'button', title: 'Did not come', ariaLabel: `Mark ${a.what} as missed`, onclick: () => setAppt(eid, a.id, { status: 'missed' }) }, icon('x', 14), rail ? '' : 'Missed'),
      el('button', { className: 'btn ghost sm', type: 'button', title: 'Move to another time', onclick: () => { mv.hidden = !mv.hidden; } }, icon('clock', 14), 'Move'));
  }
  if (!rail) acts.append(el('button', { className: 'btn ghost sm', type: 'button', ariaLabel: 'Delete appointment', onclick: async () => { if (confirm('Remove this appointment?')) { await del(`/api/elders/${eid}/appointments/${a.id}`).catch(() => {}); reload(); } } }, icon('trash', 14)));
  return el('div', { className: `appt${gone ? ' past' : ''}${st === 'done' || st === 'missed' ? ' closed' : ''}` },
    el('div', { className: 'when' }, el('b', { textContent: a.time ? clock(a.time) : 'All day' }), showDate ? el('small', { textContent: dayLabel(a.date) }) : null),
    el('div', { className: 'main' },
      el('b', { textContent: rail ? a.name : a.what }),
      el('small', { textContent: rail ? a.what : [a.note, a.by === 'family' ? 'Asked for by the family' : ''].filter(Boolean).join(' · ') }),
      rail && a.note ? el('small', { className: 'note', textContent: a.note }) : null,
      el('div', { className: 'chips' }, badge(TYPE_TONE[a.type] || 'info', TYPE_WORD[a.type] || 'Visit'), st === 'done' ? badge('ok', 'Done') : st === 'missed' ? badge('bad', 'Missed') : st === 'requested' ? badge('warn', 'Waiting for you') : gone ? badge('', 'Time passed') : null)),
    acts, mv);
}

// A request from the family: choose the time and confirm.
function requestRow(a) {
  const date = el('input', { type: 'date', value: a.date, min: D?.today, ariaLabel: 'Date' });
  const time = el('input', { type: 'time', value: '10:00', ariaLabel: 'Time' });
  const m = el('p', { className: 'status', role: 'status' });
  return el('div', { className: 'req' },
    el('div', { className: 'main' }, el('b', { textContent: `${a.name} · ${a.what}` }), el('small', { textContent: `Wanted ${dayLabel(a.date)}${a.note ? `. ${a.note}` : ''}` })),
    el('div', { className: 'mvform' }, date, time,
      el('button', { className: 'btn sm', type: 'button', onclick: async () => { try { await setAppt(a.elderId, a.id, { status: 'upcoming', date: date.value, time: time.value }); } catch (e) { m.textContent = e.message; m.className = 'status bad'; } } }, icon('check', 14), 'Confirm and tell the family'),
      el('button', { className: 'btn ghost sm', type: 'button', onclick: () => pick(a.elderId, 'careplan') }, 'Open patient')), m);
}

$('fuForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const out = await post(`/api/elders/${elderId}/appointments`, { what: $('fuWhat').value, type: $('fuType').value, date: $('fuDate').value, time: $('fuTime').value, note: $('fuNote').value });
    ['fuWhat', 'fuDate', 'fuTime', 'fuNote'].forEach((id) => { $(id).value = ''; });
    msg('planMsg', `Set. ${sentText(out)}`); reload();
  } catch (err) { msg('planMsg', err.message, false); }
};
$('apForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const out = await post(`/api/elders/${$('apPatient').value}/appointments`, { what: $('apWhat').value, type: $('apType').value, date: $('apDate').value, time: $('apTime').value });
    ['apWhat', 'apDate', 'apTime'].forEach((id) => { $(id).value = ''; });
    msg('apMsg', `Set. ${sentText(out)}`); reload();
  } catch (err) { msg('apMsg', err.message, false); }
};

// ---- instructions ----
const INS_TEMPLATES = [
  'Check BP every morning before the tablet and write it down, for 7 days.',
  'Walk 20 minutes after dinner if you feel steady.',
  'Use less salt: no pickle or papad this week.',
  'Drink at least 2 litres of water a day.',
  'Repeat the test in 3 months.',
  'Bring all medicine strips to the next visit.',
];
$('insTemplates').replaceChildren(...INS_TEMPLATES.map((t) => el('button', { className: 'chipbtn', type: 'button', textContent: t.replace(/\.$/, ''), onclick: () => { $('insText').value = t; $('insText').focus(); } })));
$('insForm').onsubmit = async (e) => {
  e.preventDefault();
  const sel = $('insRef').selectedOptions[0];
  const ref = sel && sel.value ? { type: sel.value.split(':')[0], label: sel.dataset.label } : undefined;
  try {
    const out = await post(`/api/elders/${elderId}/instructions`, { text: $('insText').value, ref });
    $('insText').value = ''; $('insRef').value = '';
    msg('insMsg', `Given. ${sentText(out)}`); reload();
  } catch (err) { msg('insMsg', err.message, false); }
};
const MSG_TEMPLATES = ['Reports are normal. Nothing to change.', 'Please repeat the BP tomorrow morning and tell me the numbers.', 'Please book a visit this week.', 'Please continue the same medicines and plan.'];
$('msgTemplates').replaceChildren(...MSG_TEMPLATES.map((t) => el('button', { className: 'chipbtn', type: 'button', textContent: t.replace(/\.$/, ''), onclick: () => { $('msgText').value = t; $('msgText').focus(); } })));

function renderCarePlan() {
  if (!S) return;
  const e = S.elder;
  $('fuGoes').textContent = goesText(familyOf(e), e.demo);
  const rank = { requested: 0, upcoming: 1, done: 2, missed: 2 };
  const list = e.followups.slice().sort((a, b) => rank[stOf(a)] - rank[stOf(b)] || (rank[stOf(a)] === 2 ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''))).slice(0, 10);
  $('apptList').replaceChildren(...(list.length ? list.map((a) => apptRow(a, { eid: e.id, showDate: true })) : [empty('No appointments yet. Set the next one on the left.', 'calendar')]));

  const keep = $('insRef').value;
  const opt = (value, text, label) => { const o = el('option', { value, textContent: text }); if (label) o.dataset.label = label; return o; };
  const opts = [opt('', 'Not about anything in particular'),
    ...S.labs.slice().reverse().slice(0, 6).map((l) => opt(`lab:${l.id}`, `Report: ${l.title} (${shortDate(l.date)})`, `${l.title} report`)),
    ...S.stats.attention.reasons.map((r, i) => opt(`flag:${i}`, `Flag: ${r.en}`, r.en))];
  $('insRef').replaceChildren(...opts);
  if ([...$('insRef').options].some((o) => o.value === keep)) $('insRef').value = keep;

  const ins = e.instructions.slice().sort((a, b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1) || b.at.localeCompare(a.at));
  const shown = [...ins.filter((i) => i.status === 'active'), ...ins.filter((i) => i.status === 'done').slice(0, 4)];
  $('insList').replaceChildren(...(shown.length ? shown.map((i) => {
    const old = i.status === 'active' && Date.now() - Date.parse(i.at) >= 7 * 86_400_000;
    return el('div', { className: `row-item${i.status === 'done' ? ' doneins' : ''}` },
      el('div', { className: 'main' }, el('b', { textContent: i.text }), el('small', { textContent: `Given ${ago(i.at)}${i.ref ? ` · about ${i.ref.label}` : ''}${i.status === 'done' ? ` · ticked ${ago(i.doneAt)} by ${i.doneBy === 'doctor' ? 'you' : 'the family'}` : ''}` })),
      el('div', { className: 'btn-row' },
        i.status === 'done' ? badge('ok', 'Done') : badge(old ? 'warn' : 'info', old ? `Not ticked, ${Math.floor((Date.now() - Date.parse(i.at)) / 86_400_000)} days` : 'Waiting'),
        i.status === 'active' ? el('button', { className: 'btn ghost sm', type: 'button', onclick: async () => { await post(`/api/elders/${e.id}/instructions/${i.id}/done`, { done: true }).catch(() => {}); reload(); } }, icon('check', 14), 'Mark done') : null,
        el('button', { className: 'btn ghost sm', type: 'button', ariaLabel: 'Remove instruction', onclick: async () => { if (confirm('Remove this instruction?')) { await del(`/api/elders/${e.id}/instructions/${i.id}`).catch(() => {}); reload(); } } }, icon('trash', 14))));
  }) : [empty('No instructions yet.', 'clipboard')]));
}

// ---- messages and questions ----
function answerBox(q, after) {
  const t = el('textarea', { rows: 2, maxLength: 300, placeholder: 'Your answer in simple words', ariaLabel: 'Answer' });
  const m = el('p', { className: 'status', role: 'status' });
  return el('div', { className: 'stack tight' }, el('label', { className: 'field' }, el('span', { className: 'sr', textContent: 'Answer' }), t),
    el('div', { className: 'btn-row' }, el('button', { type: 'button', className: 'btn sm', onclick: async () => {
      try { await post(`/api/elders/${elderId}/questions/${q.id}/answer`, { text: t.value }); await reload(); after?.(); } catch (e) { m.textContent = e.message; m.className = 'status bad'; }
    } }, icon('send', 15), 'Answer'), m));
}
function questionList(box) {
  if (typing(box)) return;
  const qs = S.elder.questions;
  box.replaceChildren(...(qs.length ? qs.map((q) => el('div', { className: 'qrow' },
    el('b', { textContent: q.text }),
    q.answer ? el('div', { className: 'docnote' }, `You answered ${when(q.answeredAt)}: ${q.answer}`) : answerBox(q))) : [empty('No questions from the family.', 'bulb')]));
}
function renderMessages() {
  const e = S.elder;
  $('msgGoes').textContent = goesText(familyOf(e), e.demo);
  $('thread').replaceChildren(...(e.messages.length ? e.messages.map((m) => el('div', { className: `bubble ${m.from === 'doctor' ? 'patient' : 'ai'}` }, m.text, el('small', { textContent: `${m.from === 'doctor' ? 'You' : 'Family'} · ${when(m.at)}${m.toPatient ? ' · shown to the patient' : ''}` }))) : [empty('No messages yet. Write the first one below.', 'chat')]));
  $('thread').scrollTop = $('thread').scrollHeight;
  questionList($('qList'));
  const open = e.questions.filter((q) => !q.answer).length;
  $('msgBadge').hidden = !open;
  $('msgBadge').textContent = open;
}
$('msgForm').onsubmit = async (ev) => {
  ev.preventDefault();
  try {
    const out = await post(`/api/elders/${elderId}/messages`, { text: $('msgText').value, toPatient: $('msgPatient').checked });
    $('msgText').value = ''; $('msgPatient').checked = false;
    msg('msgMsg', `Sent. ${out.delivery || ''}`); reload();
  } catch (err) { msg('msgMsg', err.message, false); }
};

// ---- the Today screen ----
const TYPE = { emergency: 'Emergency', alert: 'Alert', lab: 'Report', effect: 'Side effect', reading: 'Reading', conversation: 'Conversation', mood: 'Mood', question: 'Question', reply: 'Reply', overlap: 'Medicines', request: 'Appointment', instruction: 'Instruction' };
const WHERE = { emergency: 'overview', alert: 'overview', lab: 'labs', effect: 'careplan', reading: 'careplan', conversation: 'careplan', mood: 'careplan', question: 'messages', reply: 'messages', overlap: 'meds', request: 'careplan', instruction: 'careplan' };
const OPEN_LABEL = { effect: 'Give instruction', reading: 'Give instruction', conversation: 'Give instruction', mood: 'Give instruction', question: 'Answer', reply: 'Reply', overlap: 'Review medicines', request: 'Open', instruction: 'Open care plan' };
const TONE = { urgent: 'bad', high: 'warn', normal: 'info' };

async function markReviewed(it, note) { await post('/api/doctor/reviews', { elder: it.elderId, key: it.key, note }); await refresh(); }
async function undoReview(it) { await post('/api/doctor/reviews/undo', { elder: it.elderId, key: it.key }); await refresh(); }

// One thing waiting on the doctor.
function inboxItem(it, { compact = false } = {}) {
  const acts = el('div', { className: 'acts' });
  const form = el('div', { className: 'rvform', hidden: true });
  const note = el('input', { placeholder: 'Optional note, e.g. called the family', maxLength: 160, ariaLabel: 'Review note' });
  note.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); save.click(); } };
  const save = el('button', { className: 'btn sm', type: 'button', onclick: () => { note.blur(); markReviewed(it, note.value).catch((e) => alert(e.message)); } }, icon('check', 14), 'Save');
  form.append(note, save, el('button', { className: 'btn ghost sm', type: 'button', onclick: () => { note.blur(); form.hidden = true; } }, 'Cancel'));
  acts.append(el('button', { className: 'btn ghost sm', type: 'button', onclick: () => pick(it.elderId, WHERE[it.type] || 'overview') }, OPEN_LABEL[it.type] || 'Open'));
  if (it.reviewed) acts.append(el('button', { className: 'btn ghost sm', type: 'button', onclick: () => undoReview(it) }, 'Undo'));
  else acts.append(el('button', { className: 'btn soft sm', type: 'button', onclick: () => { form.hidden = false; note.focus(); } }, icon('check', 14), 'Mark reviewed'));
  return el('div', { className: `ibx sev-${it.severity}${it.reviewed ? ' done' : ''}` },
    el('i', { className: 'sevbar' }),
    el('div', { className: 'body' },
      el('div', { className: 'top' }, el('b', { textContent: it.title }), badge(TONE[it.severity], TYPE[it.type] || it.type)),
      el('p', { className: 'who', textContent: `${it.name} · ${it.day ? shortDate(it.at) : when(it.at)}` }),
      it.detail && !compact ? el('p', { className: 'det', textContent: it.detail }) : null,
      it.reviewed ? el('p', { className: 'rv', textContent: `Reviewed ${when(it.review.at)}${it.review.note ? `: ${it.review.note}` : ''}` }) : null,
      form),
    acts);
}

function reportCard(r) {
  return el('div', { className: 'rep' },
    r.hasImage ? thumb(r.elderId, r.labId, r.title) : el('div', { className: 'thumb none' }, icon('flask', 22)),
    el('div', { className: 'main' },
      el('div', { className: 'top' }, el('b', { textContent: r.name }), r.age ? el('span', { className: 'muted', textContent: `${r.age} years` }) : null),
      el('p', { className: 'ttl', textContent: `${r.title} · ${shortDate(r.date)}` }),
      el('div', { className: 'chips' },
        r.scanned ? badge('info', 'Read by AI') : null,
        r.outside ? badge('warn', `${r.outside} of ${r.tests} outside the usual range`) : badge('ok', 'All in the usual range'),
        r.unsure ? badge('warn', `${r.unsure} value${r.unsure > 1 ? 's' : ''} hard to read`) : null)),
    el('div', { className: 'acts' },
      el('button', { className: 'btn sm', type: 'button', onclick: () => pick(r.elderId, 'labs') }, 'Review and confirm'),
      r.hasImage ? el('button', { className: 'btn ghost sm', type: 'button', onclick: () => openScan(r.elderId, r.labId, `${r.name}: ${r.title}`) }, 'View scan') : null));
}

const lastLabel = (list) => { const l = list.filter((p) => p.y !== null && p.y !== undefined).pop(); return l ? l.label || String(l.y) : '–'; };
function patientRow(p) {
  const lv = { high: ['bad', 'Needs attention'], watch: ['warn', 'Keep an eye'], ok: ['ok', 'Steady'] }[p.attention.level];
  const bp = p.spark.bp.length ? el('div', { className: 'spark' }, el('small', { textContent: 'BP' }), el('b', { textContent: lastLabel(p.spark.bp) }), sparkline(p.spark.bp, { w: 70, h: 22 })) : null;
  const sg = p.spark.sugar.length ? el('div', { className: 'spark' }, el('small', { textContent: 'Sugar' }), el('b', { textContent: lastLabel(p.spark.sugar) }), sparkline(p.spark.sugar, { w: 70, h: 22, color: '#d97706' })) : null;
  return el('button', { type: 'button', className: `prow ${p.attention.level}${p.id === elderId ? ' on' : ''}`, onclick: () => pick(p.id, 'overview') },
    el('span', { className: 'avatar', textContent: initial(p.name) }),
    el('div', { className: 'main' },
      el('h3', {}, p.name, p.demo ? el('span', { className: 'tag sample', style: 'margin-left:8px', textContent: 'sample' }) : null),
      el('small', { className: 'muted', textContent: [p.age ? `${p.age} years` : '', p.conditions.join(', ')].filter(Boolean).join(' · ') }),
      el('small', { className: 'muted', textContent: [p.next ? `Next: ${p.next.what}, ${dayLabel(p.next.date)}${p.next.time ? ` ${clock(p.next.time)}` : ''}` : 'No appointment set', p.lastVisit ? `last visit ${shortDate(p.lastVisit)}` : ''].filter(Boolean).join(' · ') })),
    el('div', { className: 'sparks' }, bp, sg),
    el('div', { className: 'st' }, badge(lv[0], lv[1]), p.toReview ? badge('info', `${p.toReview} to review`) : null));
}

function renderToday() {
  if (!D) return;
  const h = new Date().getHours();
  $('greet').textContent = `${h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'}, ${D.doctor.name}`;
  const c = D.counts;
  $('todaySub').textContent = [new Date().toLocaleDateString(uiLocale(), { weekday: 'long', day: 'numeric', month: 'long' }), `${c.reports} report${c.reports === 1 ? '' : 's'} to check`, `${c.decisions} decision${c.decisions === 1 ? '' : 's'}`, `${c.appointments} appointment${c.appointments === 1 ? '' : 's'} today`].join(' · ');
  $('emerg').replaceChildren(...D.emergencies.map((it) => el('div', { className: 'notice bad' }, icon('alert', 20),
    el('div', {}, el('b', { textContent: `Emergency · ${it.name}` }), el('span', { className: 't', textContent: `${it.title} (${when(it.at)})` })),
    el('div', { className: 'btn-row' }, el('button', { className: 'btn sm', type: 'button', onclick: () => pick(it.elderId, 'overview') }, 'Open patient'), el('button', { className: 'btn ghost sm', type: 'button', onclick: () => markReviewed(it, 'Seen') }, 'Mark reviewed')))));

  $('rReports').replaceChildren(...(D.reports.length ? D.reports.map(reportCard) : [empty('No reports are waiting. Scan one from a patient\'s Reports page.', 'flask')]));
  for (const [card, box] of [['cRequests', 'rRequests'], ['cRequests2', 'rRequests2']]) {
    $(card).hidden = !D.requests.length;
    if (!typing($(box))) $(box).replaceChildren(...D.requests.map(requestRow));
  }
  const dec = D.decisions;
  if (!typing($('rDecisions'))) $('rDecisions').replaceChildren(...(dec.length ? [...dec.slice(0, 6).map((i) => inboxItem(i, { compact: true })), dec.length > 6 ? el('p', { className: 'more', textContent: `${dec.length - 6} more in the inbox` }) : null] : [empty('Nothing needs a decision. Well done.', 'checkc')]));

  const q = filters.q.trim().toLowerCase();
  const list = D.people.filter((p) => !q || p.name.toLowerCase().includes(q));
  $('plistSub').textContent = `${D.people.length} patient${D.people.length === 1 ? '' : 's'}, those needing the most attention first.`;
  $('plist').replaceChildren(...(list.length ? list.map(patientRow) : [empty('Nobody matches that name.', 'users')]));

  // right rail
  const t = D.today;
  const todays = D.todays.concat(D.overdue.map((a) => ({ ...a, note: a.note ? `${a.note} (earlier)` : `Earlier, ${dayLabel(a.date)}: not marked done` })));
  $('rToday').replaceChildren(...(todays.length ? todays.map((a) => apptRow(a, { rail: true })) : [empty('No appointments today.', 'calendar')]));
  const later = D.upcoming.filter((a) => a.date > t && a.date <= new Date(Date.parse(`${t}T12:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10));
  const days = [...new Set(later.map((a) => a.date))];
  $('rWeek').replaceChildren(...(days.length ? days.map((d) => el('div', { className: 'dgroup' }, el('h4', { textContent: dayLabel(d) }), ...later.filter((a) => a.date === d).map((a) => el('button', { type: 'button', className: 'mini', onclick: () => pick(a.elderId, 'careplan') }, el('b', { textContent: a.time ? clock(a.time) : 'All day' }), el('span', { textContent: `${a.name} · ${a.what}` }))))) : [empty('Nothing booked for the next 7 days.', 'calendar')]));
  $('rFollow').replaceChildren(...(D.following.length ? D.following.slice(0, 6).map((f) => el('button', { type: 'button', className: 'mini follow', onclick: () => pick(f.elderId, 'careplan') }, el('span', {}, el('b', { textContent: f.name }), el('small', { textContent: f.text })), badge(f.days >= 7 ? 'warn' : '', f.days === 0 ? 'today' : `${f.days}d`))) : [empty('Every instruction has been ticked.', 'checkc')]));
  $('rRecent').replaceChildren(...(D.recent.length ? D.recent.map((r) => el('div', { className: 'recent' }, thumb(r.elderId, r.labId, r.title, 'thumb sm'), el('button', { type: 'button', className: 'mini', onclick: () => pick(r.elderId, 'labs') }, el('span', {}, el('b', { textContent: r.title }), el('small', { textContent: `${r.name} · ${shortDate(r.date)} · ${r.status === 'pending' ? 'to confirm' : 'confirmed'}` }))))) : [empty('No scanned reports yet.', 'camera')]));

  const open = D.inbox.filter((i) => !i.reviewed).length;
  $('inboxBadge').hidden = !open; $('inboxBadge').textContent = open;
  const todo = D.counts.reports + D.counts.decisions + D.counts.emergencies;
  $('todayBadge').hidden = !todo; $('todayBadge').textContent = todo;
  $('schedBadge').hidden = !D.requests.length; $('schedBadge').textContent = D.requests.length;
}
$('pSearch').oninput = () => { filters.q = $('pSearch').value; renderToday(); };

// ---- the schedule: the next two weeks, every patient ----
function renderSchedule() {
  if (!D) return;
  const t = D.today;
  const day = (n) => new Date(Date.parse(`${t}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const byDay = (d) => D.upcoming.filter((a) => a.date === d);
  const card = (d) => el('div', { className: `dayc${d === t ? ' today' : ''}` }, el('h3', {}, dayLabel(d), el('small', { textContent: d === t || dayLabel(d) === 'Tomorrow' ? dayName(d) : '' })),
    ...(byDay(d).length ? byDay(d).map((a) => el('button', { type: 'button', className: 'slot', onclick: () => pick(a.elderId, 'careplan') }, el('b', { textContent: a.time ? clock(a.time) : 'All day' }), el('span', { textContent: a.name }), el('small', { textContent: a.what }), badge(TYPE_TONE[a.type] || 'info', TYPE_WORD[a.type] || 'Visit'))) : [el('p', { className: 'free', textContent: 'Nothing booked' })]));
  $('agenda').replaceChildren(...Array.from({ length: 7 }, (_, i) => card(day(i))));
  const later = D.upcoming.filter((a) => a.date >= day(7));
  $('cLater').hidden = !later.length;
  $('agendaLater').replaceChildren(...later.map((a) => el('div', { className: 'row-item' }, el('div', { className: 'main' }, el('b', { textContent: `${a.name} · ${a.what}` }), el('small', { textContent: `${dayLabel(a.date)}${a.time ? `, ${clock(a.time)}` : ''}` })), badge(TYPE_TONE[a.type] || 'info', TYPE_WORD[a.type] || 'Visit'))));
  const keep = $('apPatient').value || elderId;
  $('apPatient').replaceChildren(...D.people.map((p) => el('option', { value: p.id, textContent: `${p.name}${p.demo ? ' (sample)' : ''}` })));
  if ([...$('apPatient').options].some((o) => o.value === keep)) $('apPatient').value = keep;
  $('apDate').min = t;
}

// ---- the inbox (everything, reviewed too) ----
function renderInbox() {
  if (!D) return;
  $('inboxShow').replaceChildren(...[['open', 'Not reviewed'], ['done', 'Reviewed'], ['all', 'All']].map(([v, l]) => el('button', { type: 'button', className: inboxF.show === v ? 'on' : '', textContent: l, onclick: () => { inboxF.show = v; renderInbox(); } })));
  const types = [...new Set(D.inbox.map((i) => i.type))];
  $('inboxType').replaceChildren(el('option', { value: '', textContent: 'All types' }), ...types.map((t) => el('option', { value: t, textContent: TYPE[t] || t })));
  $('inboxType').value = inboxF.type;
  $('inboxWho').replaceChildren(el('option', { value: '', textContent: 'All patients' }), ...D.people.map((p) => el('option', { value: p.id, textContent: p.name })));
  $('inboxWho').value = inboxF.who;
  if (typing($('inboxList'))) return; // do not wipe a note being typed
  const rows = D.inbox.filter((i) => (inboxF.show === 'all' || (inboxF.show === 'open') === !i.reviewed) && (!inboxF.type || i.type === inboxF.type) && (!inboxF.who || i.elderId === inboxF.who));
  $('inboxList').replaceChildren(...(rows.length ? rows.map((i) => inboxItem(i)) : [empty(inboxF.show === 'open' ? 'Nothing is waiting for you here.' : 'Nothing to show.', 'checkc')]));
}
$('inboxType').onchange = () => { inboxF.type = $('inboxType').value; renderInbox(); };
$('inboxWho').onchange = () => { inboxF.who = $('inboxWho').value; renderInbox(); };

// ---- overview and charts ----
const moodColor = (m) => (m >= 4 ? '#3fb76a' : m >= 3 ? '#f0a53a' : '#e5534b');
function scoreBox(box, part, emptyText) {
  box.replaceChildren(
    el('div', { className: 'score-big' }, el('b', { textContent: part.score ?? '–' }), el('span', { textContent: part.score === null ? emptyText : part.steady ? 'Steady this week' : 'Something to look at' })),
    ...(part.reasons.length ? [el('ul', { className: 'plain' }, ...part.reasons.map((r) => el('li', { textContent: r.en })))] : []));
}
function labTrends(box, labs) {
  const by = {};
  for (const l of labs) for (const t of l.tests) if (t.value !== null) (by[t.name] ||= []).push({ t: Date.parse(`${l.date}T12:00:00`), y: t.value, out: t.flag !== 'normal', unit: t.unit, high: t.high });
  const rep = Object.entries(by).filter(([, pts]) => pts.length > 1);
  box.replaceChildren(...(rep.length ? [el('div', { className: 'cols' }, ...rep.map(([name, pts]) => el('div', { className: 'c6 trendbox' }, el('strong', { textContent: name }), trendChart({ unit: pts[0].unit, w: 300, h: 110, series: [{ color: '#1d4ed8', points: pts }], refs: pts[0].high !== null ? [{ y: pts[0].high, label: `${pts[0].high}` }] : [] }))))] : [empty('No test appears in two reports yet.', 'flask')]));
}
const activeIns = (e) => e.instructions.filter((i) => i.status === 'active');
function nextApptBlock() {
  const n = S.stats.followups[0];
  const req = S.elder.followups.filter((a) => stOf(a) === 'requested');
  return n ? el('div', { className: 'nextappt' }, el('b', { textContent: n.what }), el('span', { textContent: `${dayLabel(n.date)}${n.time ? `, ${clock(n.time)}` : ''}` }), badge(TYPE_TONE[n.type] || 'info', TYPE_WORD[n.type] || 'Visit'), n.note ? el('small', { textContent: n.note }) : null, req.length ? badge('warn', `${req.length} request from the family`) : null)
    : el('div', {}, empty('No appointment set. Choose one in the Care plan.', 'calendar'), req.length ? badge('warn', `${req.length} request from the family`) : null);
}
function renderOverview() {
  if (!S) return;
  scoreBox($('bodyBox'), S.stats.score.body, 'Needs a few days of data');
  scoreBox($('mindBox'), S.stats.score.mind, 'Needs a few days of data');
  labTrends($('hLabs'), S.labs);
  $('ovNext').replaceChildren(nextApptBlock());
  const ins = activeIns(S.elder);
  $('ovIns').replaceChildren(...(ins.length ? ins.slice(0, 4).map((i) => el('div', { className: 'row-item' }, el('div', { className: 'main' }, el('b', { textContent: i.text }), el('small', { textContent: `Given ${ago(i.at)}` })), badge(Date.now() - Date.parse(i.at) >= 7 * 86_400_000 ? 'warn' : 'info', 'Waiting'))) : [empty('No open instructions.', 'checkc')]));
  const open = S.elder.questions.filter((q) => !q.answer);
  $('hQs').replaceChildren(...(open.length ? open.map((q) => el('div', { className: 'row-item' }, el('div', { className: 'main' }, el('b', { textContent: q.text })), el('button', { className: 'btn soft sm', type: 'button', onclick: () => showTab('messages') }, 'Answer'))) : [empty('No open questions.', 'checkc')]));
  if (!hist) { for (const id of ['hAdh', 'hBp', 'hSugar', 'hMood', 'hEx', 'hBrain', 'hWeight']) $(id).replaceChildren(empty('Loading…', 'clock')); return; }
  const v = hist.vitals;
  $('hAdh').replaceChildren(dayBars(hist.adherence.map((d) => ({ day: d.day, value: d.pct, tip: d.total ? `${d.taken} of ${d.total} taken` : 'no reminders', color: d.pct >= 80 ? '#3fb76a' : d.pct >= 50 ? '#f0a53a' : '#e5534b' })), { max: 100 }));
  $('hBp').replaceChildren(v.bp.length ? bpChart(v) : empty('No blood pressure readings in this period.', 'pulse'));
  $('hSugar').replaceChildren(v.sugar.length ? sugarChart(v) : empty('No sugar readings in this period.', 'activity'));
  $('hWeight').replaceChildren(v.weight.length > 1 ? weightChart(v) : empty('Fewer than two weight readings.', 'activity'));
  $('hMood').replaceChildren(dayBars(hist.mood.map((d) => ({ day: d.day, value: d.mood, tip: d.mood === null ? 'no answer' : `mood ${d.mood.toFixed(1)}${d.sleep === 'poor' ? ', poor sleep' : ''}${d.lonely ? ', felt lonely' : ''}`, color: d.mood === null ? '' : moodColor(d.mood) })), { max: 5 }));
  $('hEx').replaceChildren(dayBars(hist.exercise.map((d) => ({ day: d.day, value: d.minutes || null, tip: d.minutes ? `${d.minutes} minutes` : 'none' })), { max: 15, color: '#0a84c6' }));
  $('hBrain').replaceChildren(dayBars(hist.brain.map((d) => ({ day: d.day, value: d.pct, tip: d.pct === null ? 'no game' : `${d.pct}% right` })), { max: 100, color: '#7c3aed' }));
}

// ---------- Doctor Dashboard: one patient at a glance ----------
const relDay = (dayStr) => { const n = Math.round((Date.parse(`${dayIST()}T12:00:00`) - Date.parse(`${dayStr}T12:00:00`)) / 86_400_000); return n <= 0 ? 'today' : n === 1 ? '1 day ago' : `${n} days ago`; };
const dayIST = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

// The front page: every patient on one screen, drawn as pictures (rings, bars, colours) and not sentences.
const DD_MOOD = { 1: '😢', 2: '🙁', 3: '😐', 4: '🙂', 5: '😄' };
const DD_LEVEL = { ok: 'Stable', watch: 'Keep an eye', high: 'Needs attention' };
const DD_COLOR = { ok: '#3f9b5a', watch: '#e29a2c', high: '#e0524a', none: '#e6ddd0' };
let ddFilter = 'all';
const ddMedColor = (v) => (v === null || v === undefined ? DD_COLOR.none : v >= 90 ? DD_COLOR.ok : v >= 60 ? '#f2a03d' : DD_COLOR.high);
const ddMoodColor = (m) => (!m ? DD_COLOR.none : m <= 2 ? DD_COLOR.high : m === 3 ? '#f2a03d' : DD_COLOR.ok);
const ddDay = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(uiLocale(), { weekday: 'short' });

// A small ring: `done` of `total`.
function ddRing(done, total, color) {
  const r = 15; const c = 2 * Math.PI * r; const f = total ? Math.min(1, done / total) : 0;
  return svg('svg', { viewBox: '0 0 40 40', class: 'dd-ring', 'aria-hidden': 'true' },
    svg('circle', { cx: 20, cy: 20, r, fill: 'none', stroke: '#efe6d9', 'stroke-width': 5 }),
    total ? svg('circle', { cx: 20, cy: 20, r, fill: 'none', stroke: color, 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-dasharray': `${(c * f).toFixed(1)} ${c.toFixed(1)}`, transform: 'rotate(-90 20 20)' }) : null,
    svg('text', { x: 20, y: 24, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, fill: '#1f2a44' }, total ? `${done}/${total}` : '–'));
}

// Seven bars: the share of medicines taken each day.
function ddWeekBars(week) {
  const W = 168; const H = 46; const gap = 8; const bw = (W - gap * 6) / 7;
  const kids = week.map((d, i) => {
    const x = i * (bw + gap); const h = d.meds === null ? 4 : Math.max(5, (H - 4) * d.meds / 100);
    return svg('g', {}, svg('title', {}, `${ddDay(d.day)}: ${d.meds === null ? 'no reminder' : `${d.meds}% taken`}`),
      svg('rect', { x, y: 0, width: bw, height: H - 4, rx: 4, fill: '#f6efe5' }),
      svg('rect', { x, y: H - 4 - h, width: bw, height: h, rx: 4, fill: ddMedColor(d.meds) }));
  });
  return svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'dd-week-svg', role: 'img', 'aria-label': 'Medicines taken each day this week' }, ...kids);
}

function ddCard(p) {
  const lv = p.attention.level; const sn = p.snap; const m = sn.meds; const ex = sn.exercise;
  const bp = p.vitals.bp; const sg = p.vitals.sugar;
  const open = () => pick(p.id, 'overview');
  const stat = (cls, top, label, title) => el('div', { className: `dd-stat ${cls || ''}`, title: title || label }, top, el('small', { textContent: label }));
  const reasons = p.attention.reasons.slice(0, 2);
  return el('article', { className: `dd-card ${lv}`, tabIndex: 0, role: 'button', ariaLabel: `Open ${p.name}`, onclick: open, onkeydown: (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); open(); } } },
    el('div', { className: 'dd-top' },
      el('span', { className: 'avatar', textContent: initial(p.name) }),
      el('div', { className: 'dd-who' }, el('h3', { textContent: p.name }), el('small', { textContent: [p.age ? `${p.age} yrs` : '', p.town].filter(Boolean).join(' · ') })),
      el('span', { className: `dd-pill ${lv}`, textContent: DD_LEVEL[lv] })),
    p.conditions && p.conditions.length ? el('div', { className: 'dd-conds' }, ...p.conditions.slice(0, 3).map((c) => el('span', { textContent: c }))) : null,
    el('div', { className: 'dd-stats' },
      stat('', el('span', { className: 'dd-emoji', textContent: sn.mood ? DD_MOOD[sn.mood] : '·' }), 'Mood', `Mood today: ${sn.mood ? DASH.moodWord(sn.mood, 'en') : 'not yet'}`),
      stat('', ddRing(m.taken, m.total, m.missed ? DD_COLOR.high : DD_COLOR.ok), 'Medicines', `Medicines today: ${m.taken} of ${m.total} taken`),
      stat(ex.done ? 'good' : '', el('span', { className: 'dd-ic' }, icon('dumbbell', 22)), ex.done ? `${ex.minutes} min` : 'Exercise', ex.done ? `Exercise done today: ${ex.minutes} minutes` : 'No exercise yet today'),
      stat(bp && bp.out ? 'bad' : '', el('b', { textContent: bp ? `${bp.sys}/${bp.dia}` : '–' }), 'BP', bp ? `Latest blood pressure ${bp.sys}/${bp.dia}${bp.out ? ' (outside the limits)' : ''}` : 'No blood pressure yet'),
      stat(sg && sg.out ? 'bad' : '', el('b', { textContent: sg ? String(sg.value) : '–' }), 'Sugar', sg ? `Latest sugar ${sg.value}${sg.out ? ' (outside the limits)' : ''}` : 'No sugar reading yet')),
    el('div', { className: 'dd-week' }, el('small', { textContent: 'Medicines taken, last 7 days' }), ddWeekBars(p.week),
      el('div', { className: 'dd-days' }, ...p.week.map((d) => el('i', { textContent: ddDay(d.day).charAt(0) })))),
    el('div', { className: 'dd-why' }, ...(reasons.length ? reasons.map((r) => el('span', { className: 'warn' }, icon('alert', 13), r.en)) : [el('span', { className: 'calm' }, icon('check', 13), 'All steady this week')])),
    el('div', { className: 'dd-foot' },
      el('span', { className: 'dd-next', title: p.next ? `${p.next.what}, ${shortDate(p.next.date)}${p.next.time ? ` at ${p.next.time}` : ''}` : 'No appointment set' }, icon('calendar', 14), p.next ? `${shortDate(p.next.date)} · ${p.next.what}` : 'No appointment'),
      p.fresh ? el('span', { className: 'dd-fam', title: 'New from the family in the last 2 days' }, icon('chat', 12), ` ${p.fresh} new`) : null,
      p.toReview ? el('span', { className: 'dd-count', textContent: `${p.toReview} to review` }) : null,
      el('span', { className: 'dd-open' }, 'Open', icon('arrow', 14))));
}

// What the family wrote or did, as a short list: icon, who, what, when. Click to open the right tab for that patient.
const FEED_ICON = { message: 'chat', question: 'info', appointment: 'calendar', reading: 'pulse', medicine: 'pill', report: 'flask', task: 'checkc', profile: 'user' };
const FEED_WORD = { message: 'Message', question: 'Question', appointment: 'Appointment', reading: 'Reading', medicine: 'Medicine', report: 'Report', task: 'Task done', profile: 'Details' };
const feedAgo = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${shortDate(iso)}`; };
function ddFeedList(list, withName) {
  if (!list.length) return empty('Nothing new from the family yet. When they write, enter a reading or change a medicine, it shows here.', 'users');
  return el('ul', { className: 'dd-feedlist' }, ...list.map((f) => el('li', {},
    el('button', { type: 'button', className: `dd-fi ${f.tone}`, onclick: () => pick(f.elderId, f.tab), title: `Open ${f.name}` },
      el('span', { className: 'ic' }, icon(FEED_ICON[f.kind] || 'info', 18)),
      el('span', { className: 'tx' }, el('b', { textContent: withName ? `${f.name} · ${FEED_WORD[f.kind] || ''}` : FEED_WORD[f.kind] || '' }), el('span', { textContent: f.text })),
      el('small', { textContent: feedAgo(f.at) })))));
}
function renderFamFeed() {
  const p = D?.people.find((x) => x.id === elderId);
  if (!p || !$('famFeed')) return;
  $('famFeed').replaceChildren(el('div', { className: 'ph' }, el('h2', { textContent: `From the family about ${p.name}` }), el('span', { className: 'dd-key', textContent: 'last 14 days' })), ddFeedList(p.feed, false));
}

let ddFbDone = false;
function renderDashboard() {
  if (!ddFbDone && $('ddFbHost')) { ddFbDone = true; feedbackBox($('ddFbHost'), () => elderId); }
  if (!D) return;
  const P = D.people;
  $('dashSub').textContent = `${P.length} patient${P.length === 1 ? '' : 's'} at a glance${D.doctor?.clinic ? ` · ${D.doctor.clinic}` : ''}`;
  $('dashDate').textContent = DASH.today(PL.lang);
  $('dashDoc').replaceChildren(DASH.avatar(D.doctor?.name || 'Dr', ''), el('span', {}, el('b', { textContent: D.doctor?.name || 'Doctor' })));
  $('dashDoc').firstChild.style.cssText = 'width:30px;height:30px;font-size:12px;background:#e9f0fc;color:#2a56ad';

  // The numbers across everyone.
  const need = P.filter((p) => p.attention.level !== 'ok').length;
  const high = P.filter((p) => p.attention.level === 'high').length;
  const taken = P.reduce((n, p) => n + p.snap.meds.taken, 0); const due = P.reduce((n, p) => n + p.snap.meds.total, 0);
  const exDone = P.filter((p) => p.snap.exercise.done).length;
  const waiting = D.counts.reports + D.counts.decisions + D.counts.emergencies;
  const kpi = (cls, ic, label, value, sub, extra, go) => el(go ? 'button' : 'div', { className: `dd-kpi ${cls}`, type: go ? 'button' : undefined, onclick: go },
    el('span', { className: 'ic' }, icon(ic, 24)), el('div', {}, el('small', { textContent: label }), el('b', { textContent: value }), sub ? el('small', { textContent: sub }) : null, extra || null));
  const bar = (pct, color) => el('div', { className: 'dd-bar' }, el('i', { style: `width:${pct}%;background:${color}` }));
  $('ddKpis').replaceChildren(
    kpi('blue', 'users', 'Patients', String(P.length), `${P.filter((p) => p.snap.mood).length} spoke today`),
    kpi(need ? 'red' : 'green', 'alert', 'Need attention', String(need), high ? `${high} urgent` : need ? 'keep an eye' : 'all steady'),
    kpi('blue', 'pill', 'Medicines today', due ? `${taken}/${due}` : '–', due ? `${Math.round((100 * taken) / due)}% taken` : 'none due', due ? bar(Math.round((100 * taken) / due), '#4a86d9') : null),
    kpi('green', 'dumbbell', 'Exercise today', `${exDone}/${P.length}`, 'did their routine', P.length ? bar(Math.round((100 * exDone) / P.length), '#3f9b5a') : null),
    kpi(waiting ? 'amber' : 'green', 'clipboard', 'Waiting for you', String(waiting), `${D.counts.reports} reports · ${D.counts.appointments} visits today`, null, () => showTab('today')));

  const fresh = D.feed.filter((f) => Date.now() - Date.parse(f.at) < 2 * 86_400_000).length;
  $('ddFeed').replaceChildren(el('div', { className: 'ph' }, el('h2', { textContent: 'Just in from the family' }), el('span', { className: `dd-key${fresh ? ' hot' : ''}`, textContent: fresh ? `${fresh} in the last 2 days` : 'last 14 days' })), ddFeedList(D.feed.slice(0, 6), true));
  renderFamFeed();

  // One card for every patient.
  const shown = P.filter((p) => ddFilter === 'all' || (ddFilter === 'need' ? p.attention.level !== 'ok' : p.attention.level === 'ok'));
  $('ddFilter').replaceChildren(segmented([{ value: 'all', label: `All ${P.length}` }, { value: 'need', label: `Need attention ${need}` }, { value: 'ok', label: `Stable ${P.length - need}` }], ddFilter, (v) => { ddFilter = v; renderDashboard(); }, 'Show'));
  $('ddCards').replaceChildren(...(shown.length ? shown.map(ddCard) : [empty('No patients in this group.', 'users')]));

  // Medicine adherence, the lowest first.
  const byAdh = P.slice().sort((a, b) => (a.adherence ?? 101) - (b.adherence ?? 101));
  $('ddAdh').replaceChildren(el('div', { className: 'ph' }, el('h2', { textContent: 'Medicines taken, last 7 days' }), el('span', { className: 'dd-key' }, el('i', { style: `background:${DD_COLOR.ok}` }), '90%+', el('i', { style: 'background:#f2a03d' }), '60–89', el('i', { style: `background:${DD_COLOR.high}` }), 'under 60')),
    el('div', { className: 'dd-hbars' }, ...byAdh.map((p) => el('button', { type: 'button', className: 'dd-hrow', onclick: () => pick(p.id, 'meds'), title: `Open ${p.name}'s medicines` },
      el('span', { className: 'n', textContent: p.name }),
      el('span', { className: 'track' }, el('i', { style: `width:${p.adherence ?? 0}%;background:${ddMedColor(p.adherence)}` })),
      el('b', { textContent: p.adherence === null ? '–' : `${p.adherence}%` })))));

  // How everyone feels today: a column for each mood, with the patients standing in it.
  const cols = [5, 4, 3, 2, 1, 0].map((m) => ({ m, list: P.filter((p) => (p.snap.mood || 0) === m) }));
  $('ddMood').replaceChildren(el('div', { className: 'ph' }, el('h2', { textContent: 'How everyone feels today' }), el('span', { className: 'dd-key', textContent: `${P.filter((p) => p.snap.mood).length} of ${P.length} spoke` })),
    el('div', { className: 'dd-moods' }, ...cols.map((c) => el('div', { className: 'dd-mcol' },
      el('div', { className: 'stack-av' }, ...c.list.map((p) => el('button', { type: 'button', className: 'avatar', textContent: initial(p.name), title: p.name, style: `background:${ddMoodColor(c.m)}22;color:${ddMoodColor(c.m)};border-color:${ddMoodColor(c.m)}`, onclick: () => pick(p.id, 'overview') }))),
      el('span', { className: 'dd-e', textContent: c.m ? DD_MOOD[c.m] : '💤' }),
      el('small', { textContent: c.m ? DASH.MOODS[c.m][0] : 'Not yet' })))));

  // The week for everyone: medicines, mood and exercise, one coloured square a day.
  const days = (P[0]?.week || []).map((d) => d.day);
  const heatRow = (p) => el('button', { type: 'button', className: 'dd-hr', onclick: () => pick(p.id, 'overview') },
    el('span', { className: 'n', textContent: p.name }),
    ...[['meds', (d) => ddMedColor(d.meds), (d) => (d.meds === null ? 'no reminder' : `${d.meds}% taken`)],
      ['mood', (d) => ddMoodColor(d.mood), (d) => (d.mood ? `mood ${DASH.MOODS[d.mood][0]}` : 'no mood')],
      ['ex', (d) => (d.exercise > 0 ? `rgba(63,155,90,${(0.3 + 0.7 * Math.min(1, d.exercise / 10)).toFixed(2)})` : DD_COLOR.none), (d) => (d.exercise ? `${d.exercise} min exercise` : 'no exercise')]]
      .map(([k, color, tip]) => el('span', { className: `dd-hgrp ${k}` }, ...p.week.map((d) => el('i', { title: `${p.name}, ${ddDay(d.day)}: ${tip(d)}`, style: `background:${color(d)}` })))));
  $('ddHeat').replaceChildren(el('div', { className: 'ph' }, el('h2', { textContent: 'The week for everyone' }), el('span', { className: 'dd-key' }, 'darker green is better · red needs a look · grey is no data')),
    el('div', { className: 'dd-heat' },
      el('div', { className: 'dd-hr head' }, el('span', { className: 'n' }),
        ...[['Medicines', 'meds'], ['Mood', 'mood'], ['Exercise', 'ex']].map(([t, k]) => el('span', { className: `dd-hgrp ${k}` }, el('small', { textContent: t }), el('span', { className: 'dd-hd' }, ...days.map((d) => el('i', { textContent: ddDay(d).charAt(0) })))))),
      ...P.map(heatRow)));
}

async function loadHistory() {
  if (!elderId) return;
  $('rangeSeg').replaceChildren(segmented([{ value: 7, label: '7 days' }, { value: 30, label: '30 days' }, { value: 90, label: '90 days' }], histDays, (n) => { histDays = n; hist = null; renderOverview(); loadHistory(); }, 'Period'));
  const id = elderId;
  try { const h = await get(`/api/elders/${id}/history?days=${histDays}`); if (id === elderId) { hist = h; renderOverview(); } } catch (e) { /* the next refresh tries again */ }
}


// ---- prescription, inside the consultation ----
const medKey = (m) => String(m.name || '').trim().toLowerCase();
const medLine = (m) => `${m.name}${m.dose ? `, ${m.dose}` : ''}${m.times?.length ? `, at ${m.times.join(' and ')}` : ''}`;
// What changed between two lists, in words the family can read.
function medDiff(before, after) {
  const b = new Map(before.map((m) => [medKey(m), m])), a = new Map(after.map((m) => [medKey(m), m]));
  const out = { added: [], changed: [], stopped: [] };
  for (const [k, m] of a) {
    const o = b.get(k);
    if (!o) out.added.push(m);
    else if (o.dose !== m.dose || o.times.join() !== m.times.join() || (o.food || 'any') !== (m.food || 'any')) out.changed.push(m);
  }
  for (const [k, m] of b) if (!a.has(k)) out.stopped.push(m);
  return out;
}
function prescriptionCard() {
  const list = el('div');
  const dupes = el('div', { className: 'notice-list' });
  const m = el('p', { className: 'status', role: 'status' });
  const tell = el('input', { type: 'checkbox', checked: true });
  const file = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true });
  list.replaceChildren(...S.elder.meds.map(medRow));
  dupes.replaceChildren(...dupeNotes(S.stats.duplicates));
  file.onchange = async () => {
    const f = file.files[0]; if (!f) return;
    msg2(m, 'Reading the prescription…');
    try {
      const { medicines, duplicates } = await sendPhoto(`/api/prescription?elder=${elderId}`, f);
      if (!medicines.length) throw new Error('No medicines found in this photo');
      const have = readMeds(list).filter((x) => x.name), names = new Set(have.map(medKey));
      list.replaceChildren(...[...have, ...medicines.filter((x) => !names.has(medKey(x)))].map(medRow));
      dupes.replaceChildren(...dupeNotes(duplicates));
      msg2(m, `Added ${medicines.length} draft line${medicines.length > 1 ? 's' : ''}. Check against the paper, then save.`);
    } catch (e) { msg2(m, e.message, false); }
    file.value = '';
  };
  const save = async () => {
    const before = S.elder.meds, rows = readMeds(list).filter((x) => x.name.trim());
    try {
      const out = await post(`/api/elders/${elderId}/schedule`, { meds: rows }, 'PUT');
      dupes.replaceChildren(...dupeNotes(out.duplicates));
      const d = medDiff(before, rows);
      const parts = [d.added.length && `Started: ${d.added.map(medLine).join('; ')}.`, d.changed.length && `Changed: ${d.changed.map(medLine).join('; ')}.`, d.stopped.length && `Stopped: ${d.stopped.map((x) => x.name).join(', ')}.`].filter(Boolean);
      if (!parts.length) { msg2(m, 'No change to save.'); return; }
      let sent = '';
      if (tell.checked) { const r = await post(`/api/elders/${elderId}/messages`, { text: `Medicine update from the doctor. ${parts.join(' ')}` }); sent = ` ${sentText(r)}`; }
      msg2(m, `Prescription saved. ${parts.join(' ')}${sent}`);
      tbody.replaceChildren(...rows.map(med));
      await reload();
    } catch (e) { msg2(m, e.message, false); }
  };
  const tbody = el('tbody');
  const med = (x) => el('tr', {}, el('td', { textContent: x.name }), el('td', { textContent: x.dose }), el('td', { textContent: x.times.join(', ') || 'when needed' }), el('td', { textContent: x.purpose || '–' }));
  tbody.replaceChildren(...S.elder.meds.map(med));
  return el('div', { className: 'card' },
    el('div', { className: 'card-head' }, el('div', {}, el('h2', {}, icon('pill'), 'Prescription'), el('p', { textContent: 'Add, change or stop a medicine. Write what it is for in simple words; the patient sees it and the call says it.' })),
      el('div', { className: 'btn-row no-print' }, el('button', { className: 'btn ghost sm', type: 'button', onclick: () => file.click() }, icon('camera', 15), 'From a photo'), file)),
    dupes,
    el('div', { className: 'no-print' }, list,
      el('div', { className: 'btn-row' }, el('button', { className: 'btn ghost sm', type: 'button', onclick: () => list.append(medRow()) }, icon('plus', 15), 'Add medicine'), el('button', { className: 'btn', type: 'button', onclick: save }, icon('check', 16), 'Save prescription')),
      el('label', { className: 'check' }, tell, el('span', { textContent: 'Tell the family what changed' })),
      el('p', { className: 'hint', textContent: goesText(familyOf(S.elder), S.elder.demo) }), m),
    el('div', { className: 'only-print table-wrap' }, el('table', { className: 'table' }, el('thead', {}, el('tr', {}, ...['Medicine', 'Dose', 'Times', 'What it is for'].map((h) => el('th', { textContent: h })))), tbody)));
}
function msg2(node, text, ok = true) { node.textContent = text; node.className = `status${ok ? ' ok' : ' bad'}`; }

// ---- Prescription: how the patient is doing, then medicines and exercises written together ----
// New patient (no medicines yet): write the first prescription. Existing patient: the same page updates what is there.
let rxDirty = false; // the doctor has typed something not saved yet: do not redraw over it
let rxEx = null; // exercise choices: { level, base, library, add: Set, remove: Set, saved }
let rxFig = null; // the one animated figure that previews a movement
let rxList = null; // the medicine rows on the page
let rxNote = ''; // result of the last save, kept across the redraw that follows it
const MOTION = () => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const RX_LEVEL = { ok: ['Steady', 'ok'], watch: ['Keep an eye', 'warn'], high: ['Needs attention', 'bad'] };
const MOOD_FACE = ['', '😞', '😕', '😐', '🙂', '😄'];

// A number that counts up to its value (or just shows it, when the person prefers less motion).
function countUp(node, to, suffix = '') {
  if (to === null || to === undefined) { node.textContent = '–'; return; }
  if (!MOTION()) { node.textContent = `${to}${suffix}`; return; }
  const t0 = performance.now();
  const step = (now) => { const k = Math.min(1, (now - t0) / 900); node.textContent = `${Math.round(to * (1 - (1 - k) ** 3))}${suffix}`; if (k < 1 && node.isConnected) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function rxRing(label, value, shown, color) {
  const r = 30; const c = 2 * Math.PI * r;
  const fg = svg('circle', { class: 'fg', cx: 36, cy: 36, r, 'stroke-dasharray': c.toFixed(1), 'stroke-dashoffset': c.toFixed(1), style: `--c:${color}` });
  const num = el('b', { textContent: '–' });
  const box = el('div', { className: 'rx-rc' }, el('div', { className: 'rx-ring' }, svg('svg', { viewBox: '0 0 72 72', 'aria-hidden': 'true' }, svg('circle', { class: 'bg', cx: 36, cy: 36, r }), fg), num), el('span', { textContent: label }));
  setTimeout(() => { if (value !== null) fg.setAttribute('stroke-dashoffset', (c * (1 - Math.min(1, Math.max(0, value)))).toFixed(1)); }, 60);
  if (typeof shown === 'number') countUp(num, shown); else num.textContent = shown ?? '–';
  return box;
}
function rxEcg() {
  const beat = 'h40 l6 -5 l6 5 h14 l5 5 l7 -30 l8 50 l6 -25 h14 l9 -9 l9 9';
  const d = `M0 32 ${beat} ${beat} ${beat} ${beat} h104`;
  return el('div', { className: 'rx-ecg', 'aria-hidden': 'true' }, svg('svg', { viewBox: '0 0 600 64', preserveAspectRatio: 'none' }, svg('path', { class: 'ghost', d }), svg('path', { class: 'beat', d, pathLength: 600 })));
}
function renderRxPulse() {
  const e = S.elder; const st = S.stats; const snap = st.snapshot; const [word, tone] = RX_LEVEL[snap.overall] || RX_LEVEL.ok;
  const box = $('rxPulse');
  box.className = `card rx-pulse ${snap.overall}`;
  const taken = snap.meds.total ? Math.round((100 * snap.meds.taken) / snap.meds.total) : null;
  const lastBp = st.vitals.bp[st.vitals.bp.length - 1]; const lastSugar = st.vitals.sugar[st.vitals.sugar.length - 1];
  const conds = e.profile.conditions ? e.profile.conditions.split(',').map((c) => c.trim()).filter(Boolean) : [];
  const vit = (label, v, text) => el('div', { className: `rx-vit ${v ? (v.out ? 'bad' : 'ok') : ''}` }, el('span', { textContent: label }), el('b', { textContent: v ? text : 'No reading yet' }), v ? badge(v.out ? 'bad' : 'ok', v.out ? 'Outside the limits' : 'In range') : null);
  const weekCol = (d, i) => {
    const bar = el('i', { className: 'bar', style: `--c:${d.meds === null ? '#d6dee7' : d.meds >= 80 ? '#3fb76a' : d.meds >= 50 ? '#f0a53a' : '#e5534b'}` });
    setTimeout(() => { bar.style.height = `${d.meds === null ? 6 : Math.max(8, d.meds)}%`; }, 80 + i * 70);
    return el('div', { className: 'rx-wd', title: `${ddDay(d.day)}: ${d.meds === null ? 'no reminders' : `${d.meds}% of medicines taken`}${d.exercise ? `, exercise ${d.exercise} min` : ''}` }, el('div', { className: 'barbox' }, bar), el('span', { className: 'face', textContent: d.mood ? MOOD_FACE[Math.round(d.mood)] : '·' }), el('small', { textContent: ddDay(d.day) }));
  };
  box.replaceChildren(
    el('div', { className: 'rx-top' },
      el('div', { className: 'rx-who' }, el('span', { className: 'avatar', textContent: initial(e.name) }), el('div', {}, el('b', { textContent: e.name }), el('small', { textContent: [e.age ? `${e.age} years` : '', e.town].filter(Boolean).join(' · ') || 'Patient summary' }))),
      el('div', { className: 'rx-status' }, el('span', { className: 'rx-live', 'aria-hidden': 'true' }), badge(tone, word)),
      rxEcg()),
    el('div', { className: 'rx-rings' },
      rxRing('Medicines today', taken === null ? null : taken / 100, snap.meds.total ? `${snap.meds.taken}/${snap.meds.total}` : '–', '#15803d'),
      rxRing('Mood today', snap.mood ? snap.mood / 5 : null, snap.mood ? MOOD_FACE[snap.mood] : '–', '#f2a03d'),
      rxRing('Exercise this week', Math.min(1, snap.exercise.days / 5), `${snap.exercise.days}/5`, '#0a84c6'),
      rxRing('Body score', st.score.body.score === null ? null : st.score.body.score / 100, st.score.body.score, '#0f766e'),
      rxRing('Mind score', st.score.mind.score === null ? null : st.score.mind.score / 100, st.score.mind.score, '#7c3aed')),
    el('div', { className: 'rx-mid' },
      el('div', {}, el('h3', { textContent: 'Conditions' }),
        el('div', { className: 'rx-pop' }, ...(conds.length ? conds : ['None written yet']).map((c, i) => { const b = badge(conds.length ? 'info' : '', c); b.style.setProperty('--i', i); return b; }), ...(e.profile.allergies ? [(() => { const b = badge('warn', `Allergies: ${e.profile.allergies}`); b.style.setProperty('--i', conds.length); return b; })()] : []))),
      el('div', {}, el('h3', { textContent: 'Latest readings' }), el('div', { className: 'rx-vits' }, vit('Blood pressure', lastBp, lastBp ? `${lastBp.sys}/${lastBp.dia}` : ''), vit('Sugar', lastSugar, lastSugar ? `${lastSugar.value} mg/dL` : ''))),
      el('div', {}, el('h3', { textContent: 'Needs your eye' }), st.attention.reasons.length ? el('ul', { className: 'rx-why' }, ...st.attention.reasons.map((r, i) => { const li = el('li', { textContent: r.en }); li.style.setProperty('--i', i); return li; })) : el('p', { className: 'hint', textContent: 'Nothing to flag this week.' }))),
    el('div', { className: 'rx-weekbox' }, el('h3', { textContent: 'Last 7 days · medicines taken, with the mood of each day' }), el('div', { className: 'rx-week' }, ...snap.week.map(weekCol))));
}

// ---- medicines ----
function rxChanges() {
  const rows = readMeds(rxList).filter((x) => x.name.trim());
  return { rows, d: medDiff(S.elder.meds, rows) };
}
const exSig = (x) => JSON.stringify([x.level, [...x.add].sort(), [...x.remove].sort()]);
const exDirty = () => rxEx && exSig(rxEx) !== exSig(rxEx.saved);
function rxTouched() {
  const { d } = rxChanges();
  rxDirty = Boolean(d.added.length || d.changed.length || d.stopped.length || exDirty());
  if (rxDirty) rxNote = '';
  paintRxSave();
}
function renderRxMeds() {
  const e = S.elder; const isNew = !e.meds.length;
  const dupes = el('div', { className: 'notice-list' });
  const msgBox = el('p', { className: 'status', role: 'status' });
  const file = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true });
  rxList = el('div');
  rxList.replaceChildren(...(isNew ? [medRow()] : e.meds.map(medRow)));
  dupes.replaceChildren(...dupeNotes(S.stats.duplicates));
  rxList.addEventListener('input', rxTouched);
  rxList.addEventListener('change', rxTouched);
  rxList.addEventListener('click', () => setTimeout(rxTouched, 0));
  file.onchange = async () => {
    const f = file.files[0]; if (!f) return;
    msg2(msgBox, 'Reading the prescription…');
    try {
      const { medicines, duplicates } = await sendPhoto(`/api/prescription?elder=${elderId}`, f);
      if (!medicines.length) throw new Error('No medicines found in this photo');
      const have = readMeds(rxList).filter((x) => x.name), names = new Set(have.map(medKey));
      rxList.replaceChildren(...[...have, ...medicines.filter((x) => !names.has(medKey(x)))].map(medRow));
      dupes.replaceChildren(...dupeNotes(duplicates));
      msg2(msgBox, `Added ${medicines.length} draft line${medicines.length > 1 ? 's' : ''}. Check them against the paper before you save.`);
      rxTouched();
    } catch (err) { msg2(msgBox, err.message, false); }
    file.value = '';
  };
  $('rxMeds').replaceChildren(
    el('div', { className: 'card-head' }, el('div', {}, el('h2', {}, icon('pill'), isNew ? 'First prescription' : 'Medicines'), el('p', { textContent: isNew ? 'Add each medicine with its dose, times and what it is for in simple words.' : 'Change a dose or time, add a new medicine, or take one out. Changes show below before you save.' })),
      el('div', { className: 'btn-row' }, el('button', { className: 'btn ghost sm', type: 'button', onclick: () => file.click() }, icon('camera', 15), 'From a photo'), file)),
    dupes, rxList, el('div', { className: 'btn-row' }, el('button', { className: 'btn ghost sm', type: 'button', onclick: () => { rxList.append(medRow()); rxTouched(); } }, icon('plus', 15), 'Add medicine')), msgBox);
}

// ---- exercises ----
const exName = (id) => rxEx.library.find((x) => x.id === id)?.name.en || id;
const isBreath = (x) => x.seconds === 60;
const baseMid = () => rxEx.base.filter((x) => !isBreath(x));
const inRoutine = () => {
  const mid = baseMid().filter((x) => !rxEx.remove.has(x.id)).map((x) => x.id);
  for (const id of rxEx.add) if (!mid.includes(id) && mid.length < 9) mid.push(id);
  return mid;
};
function setIn(id, on) {
  const base = baseMid().some((x) => x.id === id);
  if (on) { rxEx.remove.delete(id); if (!base) rxEx.add.add(id); } else { rxEx.add.delete(id); if (base) rxEx.remove.add(id); }
  rxTouched(); drawRxEx();
}
async function loadRxEx(level) {
  const id = elderId;
  const d = await get(`/api/elders/${id}/exercise-plan${level ? `?level=${level}` : ''}`);
  if (id !== elderId) return;
  const saved = { level: S.elder.level, add: new Set(d.plan.add), remove: new Set(d.plan.remove) };
  rxEx = level && rxEx ? { ...rxEx, level: d.level, base: d.base, library: d.library } : { level: d.level, base: d.base, library: d.library, add: new Set(d.plan.add), remove: new Set(d.plan.remove), saved };
}
function preview(id) {
  if (!rxFig) return;
  rxFig.set(id, 80);
  $('rxFigName').textContent = exName(id);
}
function drawRxEx() {
  if (!rxEx) return;
  if (rxFig) { rxFig.destroy(); rxFig = null; }
  const cur = inRoutine(); const out = baseMid().filter((x) => rxEx.remove.has(x.id));
  const free = rxEx.library.filter((x) => !cur.includes(x.id));
  const full = cur.length >= 9;
  const figBox = el('div', { className: 'rx-fig' });
  const minutes = Math.round((120 + cur.length * 80) / 60);
  const step = (id, i) => {
    const added = rxEx.add.has(id);
    return el('div', { className: 'rx-ex' },
      el('span', { className: 'n', textContent: i + 1 }),
      el('button', { className: 'name', type: 'button', onclick: () => preview(id) }, exName(id), added ? badge('accent', 'Added by you') : null),
      el('button', { className: 'btn ghost sm', type: 'button', 'aria-label': `Take out ${exName(id)}`, onclick: () => setIn(id, false) }, icon('x', 14), 'Take out'));
  };
  $('rxEx').replaceChildren(
    el('div', { className: 'card-head' }, el('div', {}, el('h2', {}, icon('dumbbell'), 'Daily exercises'), el('p', { textContent: 'Take movements out or put others in. Breathing stays at the start and the end. Press a name to watch it.' }))),
    segmented([{ value: 'seated', label: 'Seated' }, { value: 'standing', label: 'Standing with a chair' }], rxEx.level, async (v) => { rxEx.level = v; await loadRxEx(v); rxTouched(); drawRxEx(); }, 'Level'),
    cur.some((id) => rxEx.library.find((x) => x.id === id)?.level === 'standing') && rxEx.level === 'seated' ? el('div', { className: 'notice warn' }, icon('alert', 20), el('div', {}, el('b', { textContent: 'This patient is set to seated' }), el('span', { className: 't', textContent: 'A standing movement is in the routine. The patient will be asked to stand and hold a chair. Choose “Standing with a chair” if that is safe for them.' }))) : null,
    el('div', { className: 'rx-expane' },
      el('div', { className: 'rx-figwrap' }, figBox, el('small', { id: 'rxFigName', textContent: 'Press an exercise to watch it' })),
      el('div', { className: 'rx-exlist' },
        el('div', { className: 'rx-ex fixed' }, el('span', { className: 'n', textContent: '•' }), el('span', { className: 'name', textContent: 'Deep breathing (start)' })),
        ...cur.map(step),
        el('div', { className: 'rx-ex fixed' }, el('span', { className: 'n', textContent: '•' }), el('span', { className: 'name', textContent: 'Deep breathing (finish)' })),
        el('p', { className: 'hint', textContent: `About ${minutes} minutes today. The mix still changes day by day; what you take out stays out and what you add stays in.` }))),
    out.length ? el('div', { className: 'rx-out' }, el('h3', { textContent: 'Taken out' }), el('div', { className: 'rx-chips' }, ...out.map((x) => el('button', { className: 'rx-chip off', type: 'button', onclick: () => setIn(x.id, true) }, icon('plus', 13), x.name.en)))) : null,
    el('div', { className: 'rx-out' }, el('h3', { textContent: full ? 'The routine is full. Take one out to add another.' : 'Add an exercise' }), el('div', { className: 'rx-chips' }, ...free.map((x) => el('button', { className: 'rx-chip', type: 'button', disabled: full, title: x.level === 'standing' ? 'Standing, holding a chair' : 'Seated', onclick: () => setIn(x.id, true), onmouseenter: () => preview(x.id) }, icon('plus', 13), x.name.en, el('small', { textContent: x.level === 'standing' ? ' standing' : ' seated' }))))));
  rxFig = createFigure(figBox, { id: cur[0] || 'arms-up', secs: 80 });
  if (cur[0]) $('rxFigName').textContent = exName(cur[0]);
}
async function renderRxEx() {
  if (!rxEx) { try { await loadRxEx(); } catch (err) { $('rxEx').replaceChildren(empty(err.message, 'info')); return; } }
  drawRxEx();
}

// ---- save ----
function exWords() {
  const s = rxEx.saved; const bits = [];
  const cur = new Set(inRoutine());
  const was = new Set(baseMid().filter((x) => !s.remove.has(x.id)).map((x) => x.id)); for (const id of s.add) was.add(id);
  const added = [...cur].filter((id) => !was.has(id)); const gone = [...was].filter((id) => !cur.has(id));
  if (added.length) bits.push(`added ${added.map(exName).join(', ')}`);
  if (gone.length) bits.push(`taken out ${gone.map(exName).join(', ')}`);
  if (rxEx.level !== s.level) bits.push(`now ${rxEx.level === 'standing' ? 'standing with a chair' : 'seated'}`);
  return bits.length ? `Exercises: ${bits.join('; ')}.` : '';
}
let rxTell = true;
function paintRxSave() {
  if (!S || !rxList) return;
  const { d } = rxChanges();
  const chips = [...d.added.map((m) => badge('ok', `+ ${m.name}`)), ...d.changed.map((m) => badge('info', `~ ${m.name}`)), ...d.stopped.map((m) => badge('bad', `− ${m.name}`))];
  if (rxEx && exDirty()) chips.push(badge('accent', `Exercises: ${exWords().replace(/^Exercises: /, '').replace(/\.$/, '') || 'changed'}`));
  const tell = el('input', { type: 'checkbox', checked: rxTell, onchange: () => { rxTell = tell.checked; } });
  const stamp = rxNote ? el('p', { className: 'status ok rx-stamp', role: 'status' }, icon('check', 16), rxNote) : null;
  $('rxSave').replaceChildren(
    el('div', { className: 'rx-changes' }, el('b', { textContent: chips.length ? 'Ready to save' : 'No changes yet' }), el('div', { className: 'rx-chips' }, ...(chips.length ? chips : [el('span', { className: 'hint', textContent: 'Change a medicine or an exercise and it shows here.' })]))),
    el('label', { className: 'check' }, tell, el('span', { textContent: 'Tell the family what changed' })),
    el('p', { className: 'hint', textContent: goesText(familyOf(S.elder), S.elder.demo) }),
    el('div', { className: 'btn-row' }, el('button', { className: 'btn', type: 'button', disabled: !chips.length, onclick: saveRx }, icon('check', 16), S.elder.meds.length ? 'Update prescription' : 'Save prescription')),
    stamp);
}
async function saveRx() {
  const { rows, d } = rxChanges();
  const parts = [];
  try {
    if (d.added.length || d.changed.length || d.stopped.length) {
      await post(`/api/elders/${elderId}/schedule`, { meds: rows }, 'PUT');
      parts.push(...[d.added.length && `Started: ${d.added.map(medLine).join('; ')}.`, d.changed.length && `Changed: ${d.changed.map(medLine).join('; ')}.`, d.stopped.length && `Stopped: ${d.stopped.map((x) => x.name).join(', ')}.`].filter(Boolean));
    }
    if (exDirty()) {
      const words = exWords();
      await post(`/api/elders/${elderId}/exercise-plan`, { level: rxEx.level, add: [...rxEx.add], remove: [...rxEx.remove] }, 'PUT');
      if (words) parts.push(words);
    }
    let sent = '';
    if (rxTell && parts.length) { const r = await post(`/api/elders/${elderId}/messages`, { text: `Prescription update from the doctor. ${parts.join(' ')}` }); sent = ` ${sentText(r)}`; }
    rxNote = `Saved. ${parts.join(' ')}${sent}`;
    rxDirty = false; rxEx = null;
    await reload();
  } catch (err) { rxNote = ''; paintRxSave(); $('rxSave').append(el('p', { className: 'status bad', role: 'status', textContent: err.message })); }
}

function renderRx() {
  if (!S || !$('tab-rx').classList.contains('on')) return;
  const e = S.elder;
  const last = e.medLog[e.medLog.length - 1];
  $('rxMode').replaceChildren(e.meds.length ? el('span', { className: 'rx-mode old' }, icon('clipboard', 16), `Existing patient · ${e.meds.length} medicine${e.meds.length > 1 ? 's' : ''}${last ? ` · last changed ${ago(last.at)}` : ''}`) : el('span', { className: 'rx-mode new' }, icon('plus', 16), 'New patient · no prescription yet'));
  renderRxPulse();
  if (rxDirty) return; // keep what the doctor is typing
  renderRxMeds();
  paintRxSave();
  renderRxEx().then(paintRxSave);
}

// ---- consultation: one page for the patient in front of the doctor ----
const stat = (label, value, cls = '', sub = '') => el('div', { className: `stat ${cls}` }, el('b', { textContent: value }), el('span', { textContent: label }), sub ? el('small', { textContent: sub }) : null);
const today10 = () => new Date().toLocaleDateString(uiLocale(), { day: 'numeric', month: 'long', year: 'numeric' });
async function loadConsult() {
  if (!elderId || !S) return;
  const id = elderId;
  $('consultBody').replaceChildren(empty('Preparing the page…', 'clock'));
  try {
    const [c, h] = await Promise.all([get(`/api/elders/${id}/consult`), get(`/api/elders/${id}/history?days=30`)]);
    if (id !== elderId) return;
    consult = c; consultHist = h;
    renderConsult();
  } catch (e) { $('consultBody').replaceChildren(empty(e.message)); }
}
function renderConsult() {
  const { prep, since } = consult;
  const e = prep.elder;
  const p = e.profile || {};
  const daysAgo = Math.floor((Date.now() - Date.parse(since.from)) / 86_400_000);
  const days = Math.max(1, daysAgo);
  const labBox = el('div');
  const latest = S.labs.slice(-1);
  const out = [];
  out.push(el('div', { className: 'card' },
    el('div', { className: 'patient-head' }, el('span', { className: 'avatar lg', textContent: initial(e.name) }),
      el('div', { className: 'info' }, el('h2', { textContent: e.name }), el('p', { className: 'meta', textContent: [e.age ? `${e.age} years` : '', (I18N.langs.find((x) => x.code === e.lang)?.name || 'Hindi'), today10()].filter(Boolean).join(' · ') }),
        el('div', { className: 'chips', style: 'margin-top:8px' }, p.conditions ? badge('info', p.conditions) : null, p.allergies ? badge('warn', `Allergies: ${p.allergies}`) : null, p.bloodGroup ? badge('', `Blood group ${p.bloodGroup}`) : null)))));
  out.push(el('div', { className: 'card' }, el('div', { className: 'card-head' }, el('h2', { textContent: since.lastVisit ? `Since the last visit (${shortDate(since.lastVisit.at)}${daysAgo < 1 ? ', today' : `, ${daysAgo} day${daysAgo === 1 ? '' : 's'} ago`})` : `Last ${days} days (no visit recorded yet)` })),
    since.lastVisit?.note ? el('div', { className: 'docnote', textContent: `Last visit note: ${since.lastVisit.note}` }) : null,
    el('div', { className: 'cgrid' },
      stat('Medicines taken', since.adherence === null ? '–' : `${since.adherence}%`, since.adherence !== null && since.adherence < 80 ? 'warn' : '', `${since.doses} reminders`),
      stat('Readings outside limits', `${since.outOfRange}`, since.outOfRange ? 'warn' : '', `of ${since.readings} BP and sugar readings`),
      stat('New lab reports', `${since.labs.length}`, '', since.labs.join(', ')),
      stat('Side-effect answers', `${since.sideEffects.length}`, since.sideEffects.length ? 'warn' : '', since.sideEffects.join(', ')),
      stat('Mood', since.mood.avg === null ? '–' : `${since.mood.avg.toFixed(1)} of 5`, since.mood.lowDays ? 'warn' : '', since.mood.lowDays || since.mood.lonelyDays ? `low ${since.mood.lowDays} day(s), lonely ${since.mood.lonelyDays}` : 'steady'),
      stat('Exercise', `${since.exercise.days} days`, '', `${since.exercise.minutes} minutes`),
      stat('Medicine changes', `${since.medChanges.length}`, '', since.medChanges.map((m) => `${m.name} ${m.action}`).join(', ')))));
  out.push(el('div', { className: 'card' }, el('div', { className: 'card-head' }, el('h2', {}, icon('bell'), 'Flagged for this visit'), el('p', { textContent: 'Items still waiting for review.' })),
    ...(since.flags.length ? since.flags.map((i) => el('div', { className: 'row-item' }, el('div', { className: 'main' }, el('b', { textContent: i.title }), el('small', { textContent: i.detail || TYPE[i.type] })), badge(TONE[i.severity], TYPE[i.type]))) : [empty('Nothing flagged.', 'checkc')])));
  const ins = activeIns(S.elder);
  out.push(el('div', { className: 'cols' },
    el('div', { className: 'c6 card' }, el('div', { className: 'card-head' }, el('h2', {}, icon('calendar'), 'Next appointment')), nextApptBlock()),
    el('div', { className: 'c6 card' }, el('div', { className: 'card-head' }, el('h2', {}, icon('clipboard'), 'Instructions still open')), ...(ins.length ? ins.slice(0, 4).map((i) => el('div', { className: 'row-item' }, el('div', { className: 'main' }, el('b', { textContent: i.text }), el('small', { textContent: `Given ${ago(i.at)}` })))) : [empty('None open.', 'checkc')]))));
  out.push(el('div', { className: 'cols' },
    el('div', { className: 'c6 card' }, el('div', { className: 'card-head' }, el('h2', { textContent: 'Blood pressure, 30 days' })), consultHist.vitals.bp.length ? bpChart(consultHist.vitals) : empty('No readings.', 'pulse')),
    el('div', { className: 'c6 card' }, el('div', { className: 'card-head' }, el('h2', { textContent: 'Sugar, 30 days' })), consultHist.vitals.sugar.length ? sugarChart(consultHist.vitals) : empty('No readings.', 'activity'))));
  out.push(el('div', { className: 'card' }, el('div', { className: 'card-head' }, el('h2', { textContent: 'Medicines taken each day, 30 days' })),
    dayBars(consultHist.adherence.map((d) => ({ day: d.day, value: d.pct, tip: d.total ? `${d.taken} of ${d.total} taken` : 'no reminders', color: d.pct >= 80 ? '#3fb76a' : d.pct >= 50 ? '#f0a53a' : '#e5534b' })), { max: 100, h: 90 })));
  out.push(prescriptionCard());
  out.push(el('div', { className: 'card' }, el('div', { className: 'card-head' }, el('h2', { textContent: 'Latest lab report' })), labBox));
  const qbox = el('div');
  out.push(el('div', { className: 'card' }, el('div', { className: 'card-head' }, el('h2', { textContent: 'Questions from the family' })), qbox));

  // End the visit: one note, the next appointment and instructions go to the family as ONE summary.
  const note = el('textarea', { rows: 3, maxLength: 300, placeholder: 'A short note for the family (optional)', ariaLabel: 'Note after the visit' });
  const what = el('input', { maxLength: 60, placeholder: 'e.g. BP review', ariaLabel: 'Next appointment' });
  const type = el('select', { ariaLabel: 'Type' }, ...Object.entries(TYPE_WORD).map(([v, l]) => el('option', { value: v, textContent: l })));
  const date = el('input', { type: 'date', min: D?.today, ariaLabel: 'Next appointment date' });
  const time = el('input', { type: 'time', ariaLabel: 'Next appointment time' });
  const inputs = [1, 2, 3].map((n) => el('input', { maxLength: 200, placeholder: `Instruction ${n}${n === 1 ? ', e.g. Check BP every morning for a week' : ''}`, ariaLabel: `Instruction ${n}` }));
  const toPatient = el('input', { type: 'checkbox' });
  const m = el('p', { className: visitSaved ? 'status ok' : 'status', role: 'status', textContent: visitSaved });
  visitSaved = '';
  out.push(el('div', { className: 'card no-print' }, el('div', { className: 'card-head' }, el('h2', {}, icon('checkc'), 'End the visit'), el('p', { textContent: 'Saves today as the last visit and sends the family one summary.' })),
    el('div', { className: 'stack tight' },
      el('label', { className: 'field' }, el('span', { textContent: 'Note for the family' }), note),
      el('div', { className: 'form-row' }, el('label', { className: 'field' }, el('span', { textContent: 'Next appointment' }), what), el('label', { className: 'field', style: 'max-width:130px' }, el('span', { textContent: 'Type' }), type), el('label', { className: 'field', style: 'max-width:160px' }, el('span', { textContent: 'Date' }), date), el('label', { className: 'field', style: 'max-width:130px' }, el('span', { textContent: 'Time' }), time)),
      el('div', { className: 'field' }, el('span', { textContent: 'Instructions for the family' }), el('div', { className: 'stack tight' }, ...inputs)),
      el('label', { className: 'check' }, toPatient, "Also show the note on the patient's own screen"),
      el('p', { className: 'hint', textContent: goesText(familyOf(S.elder), S.elder.demo) }),
      el('div', { className: 'btn-row' }, el('button', { className: 'btn', type: 'button', onclick: async () => {
        try {
          const next = date.value ? { what: what.value, type: type.value, date: date.value, time: time.value } : undefined;
          const res = await post(`/api/elders/${elderId}/visits`, { note: note.value, toPatient: toPatient.checked, next, instructions: inputs.map((i) => i.value) });
          visitSaved = `Visit saved. ${res.delivery || res.goesTo?.length ? `Summary sent. ${sentText(res)}` : 'The next visit will start from today.'}`;
          await reload(); loadConsult();
        } catch (err) { m.textContent = err.message; m.className = 'status bad'; }
      } }, icon('check', 16), 'End visit'), el('button', { className: 'btn ghost', type: 'button', onclick: () => window.print() }, icon('printer', 16), 'Print'), m))));
  $('consultBody').replaceChildren(...out);
  if (latest.length) { renderLabs(labBox, latest, PL.lang, { speak: false, extra: libraryExtra }); } else labBox.append(empty('No confirmed lab report yet.', 'flask'));
  questionList(qbox);
}
$('printBtn').onclick = () => window.print();

// ---- render ----
let sig = {};
const changed = (k, d) => { const j = JSON.stringify([elderId, d]); if (sig[k] === j) return false; sig[k] = j; return true; };

async function loadDash() {
  try { D = await get('/api/doctor/today'); } catch (e) { return; }
  if (changed('dash', D)) { renderToday(); renderSchedule(); renderInbox(); renderDashboard(); }
  if (changed('people', D.people.map((p) => [p.id, p.name, p.demo]))) $('elderSel').replaceChildren(...D.people.map((x) => el('option', { value: x.id, textContent: `${x.name}${x.demo ? ' (sample)' : ''}` })));
  if (elderId) $('elderSel').value = elderId;
  $('docName').textContent = D.doctor.name;
  $('docClinic').textContent = D.doctor.clinic || 'Signed in';
}

async function load() {
  try {
    S = await get(`/api/state${elderId ? `?elder=${elderId}` : ''}`);
  } catch (e) {
    // The person may no longer exist (the sample data was made again): start from the first one.
    if (elderId) { elderId = ''; sessionStorage.removeItem('elder'); sig = {}; return load(); }
    return;
  }
  elderId = S.elder.id;
  sessionStorage.setItem('elder', elderId);
  if ($('tab-overview').classList.contains('on') && !hist) loadHistory();
  if ($('tab-consult').classList.contains('on') && !consult) loadConsult();
  if (D && elderId) $('elderSel').value = elderId;
  const e = S.elder;
  $('selAvatar').textContent = initial(e.name);
  $('pName').textContent = e.name;
  $('avatar').textContent = initial(e.name);
  $('pMeta').textContent = [e.age ? `${e.age} years` : '', e.town, `Calls in ${I18N.langs.find((x) => x.code === e.lang)?.name || 'Hindi'}`].filter(Boolean).join('  ·  ');
  $('pChips').replaceChildren(...(e.profile.conditions ? e.profile.conditions.split(',').map((c) => badge('info', c.trim())) : []), e.profile.allergies ? badge('warn', `Allergies: ${e.profile.allergies}`) : null, e.profile.bloodGroup ? badge('', `Blood group ${e.profile.bloodGroup}`) : null);
  $('pWhy').textContent = S.stats.attention.reasons.map((r) => r.en).join(' · ') || 'Nothing to flag this week';
  $('visitLink').href = `visit.html?e=${e.id}`;
  renderFamFeed();
  $('pendingBadge').hidden = !S.pendingCount;
  $('pendingBadge').textContent = S.pendingCount;

  if (changed('labs', [S.pendingLabs, S.labs])) {
    const keep = [...$('labEditors').children].filter((n) => !n.classList.contains('pending'));
    $('labEditors').replaceChildren(...S.pendingLabs.map(labEditor), ...keep);
    renderLabs($('labsBox'), S.labs, PL.lang, { speak: false, extra: libraryExtra, onDelete: async (lab) => { if (confirm('Delete this confirmed report?')) { await del(`/api/elders/${elderId}/labs/${lab.id}`).catch(() => {}); reload(); } } });
  }
  if (changed('meds', e.meds)) { $('meds').replaceChildren(...e.meds.map(medRow)); $('dupes').replaceChildren(...dupeNotes(S.stats.duplicates)); }
  if (changed('medlog', e.medLog)) renderMedLog();
  if (changed('vit', [S.stats.vitals])) {
    $('bpChart').replaceChildren(S.stats.vitals.bp.length ? bpChart(S.stats.vitals) : empty('No blood pressure readings yet.', 'pulse'));
    $('sugarChart').replaceChildren(S.stats.vitals.sugar.length ? sugarChart(S.stats.vitals) : empty('No sugar readings yet.', 'activity'));
    const rows = [...S.stats.vitals.bp.map((v) => ({ ...v, label: `BP ${v.sys}/${v.dia}` })), ...S.stats.vitals.sugar.map((v) => ({ ...v, label: `Sugar ${v.value}${v.when ? ` · ${String(v.when).replace('_', ' ')}` : ''}` })), ...(S.stats.vitals.weight || []).map((v) => ({ ...v, label: `Weight ${v.value} kg` }))].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10);
    $('dvlist').replaceChildren(...(rows.length ? rows.map((v) => el('div', { className: 'row-item' }, el('div', { className: 'main' }, el('b', { textContent: v.label }), el('small', { textContent: `${when(v.at)} · entered by ${v.by === 'doctor' ? 'you' : v.by === 'family' ? 'the family' : v.by || 'someone'}` })), v.out ? badge('bad', 'Outside the limits') : badge('ok', 'In range'))) : [empty('No readings yet.', 'pulse')]));
    const r = e.ranges;
    $('r_sysMax').value = r.bp.sysMax; $('r_diaMax').value = r.bp.diaMax; $('r_sysMin').value = r.bp.sysMin; $('r_diaMin').value = r.bp.diaMin;
    $('r_fastingMax').value = r.sugar.fastingMax; $('r_afterMax').value = r.sugar.afterMax; $('r_sugarMin').value = r.sugar.min;
  }
  if (changed('msgs', [e.messages, e.questions, e.contacts])) renderMessages();
  if (changed('plan', [e.followups, e.instructions, e.contacts, S.labs, S.stats.attention.reasons])) renderCarePlan();
  if (changed('rx', [e.meds, e.medLog, e.exercisePlan, e.level, e.profile, S.stats.attention, S.stats.score, S.stats.snapshot, S.stats.vitals])) renderRx();
  if (changed('over', [S.stats.score, S.labs, e.questions, e.instructions, e.followups])) renderOverview();
}

const refresh = () => Promise.all([load(), loadDash()]);

showTab(location.hash.slice(1) || 'dashboard');
refresh();
setInterval(refresh, 8000);
