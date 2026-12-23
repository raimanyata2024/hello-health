// Family portal. One person at a time, with a page for each part of their health.
if (!guard('family')) throw new Error('not signed in');

let S = null; // the latest state from the server
let elderId = sessionStorage.getItem('elder') || '';
const LANGNAME = Object.fromEntries(I18N.langs.map((l) => [l.code, l.name]));
const LABEL = {
  taken: 'Taken', missed: 'Missed', no_answer: 'No answer', not_yet: 'Said later', confused: 'Unclear',
  retry: 'Retry pending', calling: 'Calling', ringing: 'Ringing', in_progress: 'In progress', due: 'Due now', upcoming: 'Upcoming', failed: 'Call failed',
};
const BADGE = { taken: 'ok', missed: 'bad', no_answer: 'warn', not_yet: 'warn', confused: 'warn', retry: 'warn', calling: 'info', ringing: 'info', in_progress: 'info', due: 'accent', upcoming: '', failed: 'bad' };
const REGION = { head: 'head', neck: 'neck or shoulder', chest: 'chest', stomach: 'stomach', back: 'back', arm: 'arm or hand', knee: 'knee', leg: 'leg or foot' };

paintIcons();
const status = (id, text, ok) => { const n = $(id); if (n) { n.textContent = text; n.className = `status${ok === false ? ' bad' : text ? ' ok' : ''}`; } };
const empty = (text, ico = 'info') => el('div', { className: 'empty' }, icon(ico, 26), text);
const badge = (cls, text) => el('span', { className: `badge ${cls}`, textContent: text });
const notice = (kind, ico, title, text) => el('div', { className: `notice ${kind}` }, icon(ico, 20), el('div', {}, el('b', { textContent: title }), text ? el('span', { className: 't', textContent: text }) : null));

// ---------- navigation ----------
function showTab(name) {
  if (!$(`tab-${name}`)) name = 'overview';
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.id === `tab-${name}`));
  document.querySelectorAll('.nav[data-tab]').forEach((b) => (b.dataset.tab === name ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  history.replaceState(null, '', `#${name}`);
  document.body.classList.remove('menu-open');
  window.scrollTo(0, 0);
}
document.querySelectorAll('.nav[data-tab]').forEach((b) => { b.onclick = () => showTab(b.dataset.tab); });
document.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => showTab(b.dataset.go); });
showTab(location.hash.slice(1));
window.addEventListener('hashchange', () => showTab(location.hash.slice(1)));
$('menuBtn').onclick = () => document.body.classList.toggle('menu-open');
document.addEventListener('click', (e) => { if (document.body.classList.contains('menu-open') && !e.target.closest('.side') && !e.target.closest('#menuBtn')) document.body.classList.remove('menu-open'); });
$('signout').onclick = signOut;
$('elderSel').onchange = () => { elderId = $('elderSel').value; sessionStorage.setItem('elder', elderId); filled = false; sigs = {}; load(); };

// ---------- medicine editor ----------
function medRow(m = {}) {
  const field = (key, label, value = m[key] ?? '', wide = false) => {
    const i = el('input', { value, placeholder: label });
    i.dataset.key = key;
    return el('label', { className: `field${wide ? ' wide' : ''}` }, el('span', { textContent: label }), i);
  };
  const food = el('select', {}, ...[['any', 'Any time'], ['before_food', 'Before food'], ['after_food', 'After food'], ['with_food', 'With food']].map(([value, label]) => el('option', { value, textContent: label })));
  food.value = m.food || 'any';
  food.dataset.key = 'food';
  const salt = el('input', { type: 'hidden', value: m.salt || '' });
  salt.dataset.key = 'salt';
  const purpose = el('input', { value: m.purpose || '', disabled: true, placeholder: 'The doctor writes this' });
  purpose.dataset.key = 'purpose';
  const row = el('div', { className: 'med-edit' },
    el('div', { className: 'grid2' },
      field('name', 'Medicine and strength', undefined, true),
      field('dose', 'Dose'),
      field('times', 'Times, e.g. 09:00, 21:00', (m.times || []).join(', ')),
      el('label', { className: 'field' }, el('span', { textContent: 'Food' }), food),
      field('days', 'Days of medicine left'),
      field('looks', 'What it looks like', undefined, true),
      el('label', { className: 'field wide' }, el('span', { textContent: 'What it is for (written by the doctor)' }), purpose), salt),
    m.unsure ? el('div', { className: 'warn-note', textContent: `Please check: ${m.unsure}` }) : null,
    el('div', { className: 'foot' }, el('button', { className: 'btn ghost sm', type: 'button', onclick: () => row.remove() }, icon('trash', 15), 'Remove')));
  return row;
}
const readMeds = () => [...document.querySelectorAll('#meds .med-edit')].map((row) => {
  const m = Object.fromEntries([...row.querySelectorAll('[data-key]')].map((i) => [i.dataset.key, i.value]));
  m.times = m.times.split(',').map((t) => t.trim().replace(/^(\d):/, '0$1:')).filter(Boolean);
  return m;
});
const dupeNotes = (list) => list.map((d) => notice('warn', 'alert', 'Two medicines may overlap', d.note));

$('addMed').onclick = () => $('meds').append(medRow());
$('save').onclick = async () => {
  try {
    const out = await post(`/api/elders/${elderId}/schedule`, { meds: readMeds() }, 'PUT');
    $('parseDupes').replaceChildren(...dupeNotes(out.duplicates));
    status('saveMsg', 'Saved. Reminders will use this schedule.');
    await load();
  } catch (e) { status('saveMsg', e.message, false); }
};
$('photo').onchange = async () => {
  const file = $('photo').files[0];
  if (!file) return;
  status('parseMsg', 'Reading the prescription…');
  try {
    const { medicines, duplicates } = await sendPhoto(`/api/prescription?elder=${elderId}`, file);
    if (!medicines.length) throw new Error('No medicines found in this photo');
    $('meds').replaceChildren(...medicines.map(medRow));
    $('parseDupes').replaceChildren(...dupeNotes(duplicates));
    status('parseMsg', `Found ${medicines.length} medicine${medicines.length > 1 ? 's' : ''}. Check each one against the paper, then press Confirm.`);
  } catch (e) { status('parseMsg', e.message, false); }
  $('photo').value = '';
};

// ---------- profile, contacts, check-ups, questions ----------
const TOWNS = ['', 'Delhi', 'Mumbai', 'Lucknow', 'Jaipur', 'Patna', 'Bhopal', 'Kolkata', 'Chennai', 'Hyderabad', 'Bengaluru', 'Ahmedabad', 'Pune', 'Nagpur', 'Varanasi', 'Shimla'];
$('town').replaceChildren(...TOWNS.map((t) => el('option', { value: t, textContent: t || 'Not set' })));

function contactRow(c = {}) {
  const f = (key, ph, value = c[key] ?? '') => { const i = el('input', { placeholder: ph, value, ariaLabel: ph }); i.dataset.key = key; return i; };
  const role = el('select', { ariaLabel: 'Role' }, ...[['family', 'Family'], ['neighbour', 'Neighbour'], ['doctor', 'Doctor']].map(([v, l]) => el('option', { value: v, textContent: l })));
  role.value = c.role || 'family'; role.dataset.key = 'role';
  const card = el('input', { type: 'checkbox', checked: Boolean(c.onCard), ariaLabel: 'Show on card' }); card.dataset.key = 'onCard';
  const row = el('div', { className: 'contact' }, f('name', 'Name'), role, f('phone', '+91…'), f('telegramChatId', 'Telegram chat id'),
    el('label', { className: 'check' }, card, 'On card'),
    el('button', { type: 'button', className: 'btn ghost sm', ariaLabel: 'Remove', onclick: () => row.remove() }, icon('x', 15)));
  return row;
}
const readContacts = () => [...document.querySelectorAll('#contacts .contact')].map((row) => Object.fromEntries([...row.querySelectorAll('[data-key]')].map((i) => [i.dataset.key, i.type === 'checkbox' ? i.checked : i.value])));
$('addContact').onclick = () => $('contacts').append(contactRow());
$('saveProfile').onclick = async () => {
  try {
    await post(`/api/elders/${elderId}/profile`, {
      name: $('pname').value, lang: $('lang').value, age: $('age').value, town: $('town').value, level: $('level').value, phone: $('phone').value,
      profile: { bloodGroup: $('blood').value, allergies: $('allergy').value, conditions: $('cond').value }, contacts: readContacts(),
    }, 'PUT');
    status('profMsg', 'Saved');
    await load();
  } catch (e) { status('profMsg', e.message, false); }
};
const ampm = (x) => { if (!x) return ''; const [h, m] = x.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
const TYPE_WORD = { visit: 'Visit', review: 'Review', test: 'Test' };
$('reqForm').onsubmit = async (e) => {
  e.preventDefault();
  try { await post(`/api/elders/${elderId}/appointments`, { what: $('reqWhat').value, date: $('reqDate').value, note: $('reqNote').value }); ['reqWhat', 'reqDate', 'reqNote'].forEach((id) => { $(id).value = ''; }); status('reqMsg', 'Sent to the doctor. They will confirm a time.'); await load(); } catch (err) { status('reqMsg', err.message, false); }
};
$('fuForm').onsubmit = async (e) => {
  e.preventDefault();
  try { await post(`/api/elders/${elderId}/followups`, { what: $('fuWhat').value, date: $('fuDate').value }); $('fuWhat').value = ''; status('planMsg', 'Check-up added'); await load(); } catch (err) { status('planMsg', err.message, false); }
};
$('fmForm').onsubmit = async (e) => {
  e.preventDefault();
  try { await post(`/api/elders/${elderId}/messages`, { text: $('fmText').value }); $('fmText').value = ''; status('fmMsg', 'Sent. The doctor sees it on their dashboard and in Messages.'); await load(); } catch (err) { status('fmMsg', err.message, false); }
};
$('qForm').onsubmit = async (e) => {
  e.preventDefault();
  try { await post(`/api/elders/${elderId}/questions`, { text: $('qText').value }); $('qText').value = ''; status('planMsg', 'Question saved. It shows in the doctor’s visit summary.'); await load(); } catch (err) { status('planMsg', err.message, false); }
};
$('addPerson').onclick = async () => {
  const name = prompt('Name of the new person?');
  if (!name) return;
  try { const { id } = await post('/api/elders', { name }); elderId = id; sessionStorage.setItem('elder', id); filled = false; sigs = {}; await load(); showTab('plan'); } catch (e) { alert(e.message); }
};
$('delPerson').onclick = async () => {
  if (!confirm(`Erase ${S.elder.name}, every call, alert and scanned report? This cannot be undone.`)) return;
  try { await del(`/api/elders/${elderId}`); elderId = ''; sessionStorage.removeItem('elder'); filled = false; sigs = {}; await load(); showTab('overview'); } catch (e) { status('dataMsg', e.message, false); }
};
$('consentBox').onchange = async () => {
  try { const r = await post(`/api/elders/${elderId}/consent`, { consent: $('consentBox').checked, by: 'family' }); status('dataMsg', r.consent ? 'Consent recorded.' : 'Consent withdrawn. Reminder calls to a real phone are now off.'); await load(); } catch (e) { status('dataMsg', e.message, false); $('consentBox').checked = !$('consentBox').checked; }
};
$('dlData').onclick = async () => {
  try {
    const res = await fetch(`/api/elders/${elderId}/export`, { headers: headers() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Could not download');
    const a = el('a', { href: URL.createObjectURL(await res.blob()), download: `hello-health-${S.elder.name.replace(/\W+/g, '-').toLowerCase()}.json` });
    document.body.append(a); a.click(); a.remove(); status('dataMsg', 'Downloaded.');
  } catch (e) { status('dataMsg', e.message, false); }
};
$('purgeTx').onclick = async () => {
  if (!confirm('Delete the word-for-word text of every call? Charts and summaries stay. This cannot be undone.')) return;
  try { const r = await post(`/api/elders/${elderId}/purge-transcripts`, {}); status('dataMsg', `Deleted the text of ${r.calls} call${r.calls === 1 ? '' : 's'}.`); } catch (e) { status('dataMsg', e.message, false); }
};
feedbackBox($('fbHost'), () => elderId);

// ---------- vitals ----------
const syncVitalForm = () => {
  const k = $('vkind').value;
  $('vbp').hidden = k !== 'bp';
  $('vval').hidden = k === 'bp';
  $('vwhenWrap').hidden = k !== 'sugar';
  $('vvalLabel').textContent = k === 'sugar' ? 'Sugar (mg/dL)' : 'Weight (kg)';
  $('vvalue').placeholder = k === 'sugar' ? 'e.g. 120' : 'e.g. 64';
};
$('vkind').onchange = syncVitalForm;
syncVitalForm();
$('vform').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const out = await post(`/api/elders/${elderId}/vitals`, { kind: $('vkind').value, sys: $('vsys').value, dia: $('vdia').value, value: $('vvalue').value, when: $('vwhen').value });
    status('vmsg', out.out ? 'Saved. It is outside the range the doctor set, so the family and doctor were told.' : 'Saved. In the usual range.');
    ['vsys', 'vdia', 'vvalue'].forEach((id) => { $(id).value = ''; });
    await load();
  } catch (err) { status('vmsg', err.message, false); }
};

// ---------- lab upload ----------
$('labPhoto').onchange = async () => {
  const file = $('labPhoto').files[0];
  if (!file) return;
  status('labMsg', 'Reading the report…');
  try {
    await sendPhoto(`/api/elders/${elderId}/labs/upload`, file);
    status('labMsg', 'Read. It now waits for the doctor to check every number, then it appears here.');
    await load();
  } catch (e) { status('labMsg', e.message, false); }
  $('labPhoto').value = '';
};

// ---------- talk in browser ----------
let session = null;
let stopListening = () => {};
const QUICK = {
  hi: [['हाँ, ले ली', 'हाँ, मैंने दवाई ले ली'], ['अभी नहीं', 'अभी नहीं, बाद में लूँगी'], ['भूल गई', 'नहीं, मैं भूल गई'], ['ठीक हूँ', 'मैं ठीक हूँ, नींद अच्छी आई'], ['अकेलापन', 'मुझे बहुत अकेलापन लगता है'], ['चक्कर', 'मुझे चक्कर आ रहा है'], ['सीने में दर्द', 'मेरे सीने में दर्द हो रहा है'], ['हाँ', 'हाँ'], ['नहीं', 'नहीं']],
  bn: [['হ্যাঁ, খেয়েছি', 'হ্যাঁ, আমি ওষুধ খেয়েছি'], ['এখনও না', 'এখনও না, একটু পরে খাব'], ['ভুলে গেছি', 'না, আমি ভুলে গেছি'], ['ভালো আছি', 'আমি ভালো আছি, ঘুম ভালো হয়েছে'], ['একা লাগে', 'আমার খুব একা লাগে'], ['মাথা ঘোরে', 'আমার মাথা ঘুরছে'], ['বুকে ব্যথা', 'আমার বুকে ব্যথা করছে'], ['হ্যাঁ', 'হ্যাঁ'], ['না', 'না']],
  mr: [['हो, घेतलं', 'हो, मी औषध घेतलं'], ['अजून नाही', 'अजून नाही, मी नंतर घेईन'], ['विसरले', 'नाही, मी विसरले'], ['बरं आहे', 'मी बरी आहे, झोप छान लागली'], ['एकटं वाटतं', 'मला खूप एकटं वाटतं'], ['चक्कर', 'मला चक्कर येतेय'], ['छातीत दुखतं', 'माझ्या छातीत दुखतंय'], ['हो', 'हो'], ['नाही', 'नाही']],
  te: [['అవును, వేసుకున్నాను', 'అవును, నేను మందు వేసుకున్నాను'], ['ఇంకా లేదు', 'ఇంకా లేదు, తర్వాత వేసుకుంటాను'], ['మర్చిపోయాను', 'లేదు, నేను మర్చిపోయాను'], ['బాగున్నాను', 'నేను బాగున్నాను, నిద్ర బాగా పట్టింది'], ['ఒంటరిగా ఉంది', 'నాకు చాలా ఒంటరిగా ఉంది'], ['తల తిరుగుతోంది', 'నాకు తల తిరుగుతోంది'], ['ఛాతీ నొప్పి', 'నాకు ఛాతీలో నొప్పిగా ఉంది'], ['అవును', 'అవును'], ['లేదు', 'లేదు']],
  ta: [['ஆம், சாப்பிட்டேன்', 'ஆம், நான் மருந்து சாப்பிட்டேன்'], ['இன்னும் இல்லை', 'இன்னும் இல்லை, பிறகு சாப்பிடுகிறேன்'], ['மறந்துவிட்டேன்', 'இல்லை, நான் மறந்துவிட்டேன்'], ['நலம்', 'நான் நன்றாக இருக்கிறேன், நன்றாகத் தூங்கினேன்'], ['தனிமை', 'எனக்கு மிகவும் தனிமையாக இருக்கிறது'], ['தலைசுற்றல்', 'எனக்கு தலை சுற்றுகிறது'], ['நெஞ்சு வலி', 'எனக்கு நெஞ்சு வலி இருக்கிறது'], ['ஆம்', 'ஆம்'], ['இல்லை', 'இல்லை']],
  gu: [['હા, લીધી', 'હા, મેં દવા લીધી'], ['હજી નહીં', 'હજી નહીં, હું પછી લઈશ'], ['ભૂલી ગઈ', 'ના, હું ભૂલી ગઈ'], ['સારું છે', 'મને સારું છે, ઊંઘ સારી આવી'], ['એકલું લાગે', 'મને બહુ એકલું લાગે છે'], ['ચક્કર', 'મને ચક્કર આવે છે'], ['છાતીમાં દુખાવો', 'મને છાતીમાં દુખાવો થાય છે'], ['હા', 'હા'], ['ના', 'ના']],
  en: [['Yes, took it', 'Yes, I took it'], ['Not yet', 'Not yet, I will take it later'], ['Forgot', 'No, I forgot'], ['Fine', 'I am fine and slept well'], ['Lonely', 'I feel very lonely'], ['Dizzy', 'I feel dizzy'], ['Chest pain', 'I have chest pain'], ['Yes', 'Yes'], ['No', 'No']],
};
const bubble = (who, text) => { $('chat').append(el('div', { className: `bubble ${who}`, textContent: text })); $('chat').scrollTop = $('chat').scrollHeight; };
function listen() {
  if (!Recognition || !session) return;
  stopListening();
  stopListening = listenOnce(session.lang, { onText: reply, onStart: () => { $('mic').textContent = 'Listening…'; }, onEnd: () => { $('mic').textContent = 'Speak'; } });
}
function endSession() { session = null; $('typed').hidden = true; $('quick').hidden = true; }
async function reply(text) {
  if (!session || session.busy || !text.trim()) return;
  const current = session;
  current.busy = true;
  stopListening();
  speechSynthesis?.cancel();
  bubble('patient', text);
  $('answer').value = '';
  try {
    const out = await post('/api/browser/reply', { id: current.id, text });
    if (session !== current) return;
    bubble('ai', out.say);
    current.busy = false;
    if (out.done) endSession();
    load();
    await speak(out.say, current.lang);
    if (session === current) listen();
  } catch (e) { current.busy = false; bubble('ai', e.message); }
}
$('talk').onclick = async () => {
  stopListening();
  $('chat').replaceChildren();
  try {
    const lang = $('lang').value;
    const out = await post('/api/browser/start', { lang, elder: elderId });
    const current = (session = { id: out.id, lang });
    bubble('ai', out.say);
    $('typed').hidden = false;
    $('mic').hidden = !Recognition;
    $('quick').replaceChildren(...(QUICK[lang] || QUICK.en).map(([label, said]) => el('button', { type: 'button', textContent: label, onclick: () => reply(said) })));
    $('quick').hidden = false;
    load();
    await speak(out.say, lang);
    if (session === current && !current.busy) listen();
  } catch (e) { bubble('ai', e.message); }
};
$('typed').onsubmit = (e) => { e.preventDefault(); reply($('answer').value); };
$('mic').onclick = () => { speechSynthesis?.cancel(); listen(); };

// ---------- real phone, report, heat demo, sample data ----------
$('callNow').onclick = async () => {
  status('callMsg', 'Calling…');
  try { await post('/api/call-now', { lang: $('lang').value, elder: elderId }); status('callMsg', 'Ringing now. The result will appear in Activity.'); } catch (e) { status('callMsg', e.message, false); }
};
const heat = (override, text) => async () => { try { await post(`/api/elders/${elderId}/weather`, { override }); status('heatMsg', text); } catch (e) { status('heatMsg', e.message, false); } };
$('heatOn').onclick = heat('hot', 'The next call will warn about very hot weather.');
$('heatOff').onclick = heat('', 'Back to the real forecast.');
$('report').onclick = async () => {
  status('reportMsg', 'Sending…');
  try { const out = await post(`/api/elders/${elderId}/report`, {}); status('reportMsg', `Weekly report: ${out.delivery}`); load(); } catch (e) { status('reportMsg', e.message, false); }
};
const demo = (method, text) => async () => {
  status('histNote', 'Working…');
  try { await post('/api/demo', {}, method); status('histNote', text); filled = false; sigs = {}; await load(); } catch (e) { status('histNote', e.message, false); }
};
$('loadDemo').onclick = demo('POST', 'Sample data added. It is labelled “sample”. Look at Overview, Lab reports and Mood and mind, and switch people at the top.');
$('clearDemo').onclick = demo('DELETE', 'Sample data removed.');

// ---------- rendering ----------
const setRing = (ring, text, value) => { $(ring).style.setProperty('--p', value ?? 0); $(text).textContent = value === null || value === undefined ? '–' : `${value}`; };


// ---------- the dashboard at the top of Overview ----------
const dayLabel = (iso) => { const d = dayKeyOf(iso); const t = dayKeyOf(new Date().toISOString()); const y = dayKeyOf(new Date(Date.now() - 86_400_000).toISOString()); return d === t ? 'Today' : d === y ? 'Yesterday' : shortDate(iso); };
const dayKeyOf = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(iso));
const clock = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).toUpperCase();

// The overview: today, the week and the readings as pictures; words only where a picture cannot say it.
const FD_MOOD = { 1: '😢', 2: '🙁', 3: '😐', 4: '🙂', 5: '😄' };
const FD_DOSE = { // state -> [icon, colour, short word]
  taken: ['check', '#3f9b5a', 'Taken'], missed: ['x', '#e0524a', 'Missed'], no_answer: ['alert', '#e29a2c', 'No answer'], not_yet: ['clock', '#e29a2c', 'Not yet'],
  confused: ['alert', '#e29a2c', 'Unclear'], retry: ['phone', '#e29a2c', 'Retrying'], calling: ['phone', '#4a86d9', 'Calling'], due: ['clock', '#e29a2c', 'Due now'], upcoming: ['clock', '#a9b0bf', 'Later'], failed: ['x', '#e0524a', 'Failed'],
};
const fdMedColor = (v) => (v === null || v === undefined ? '#e6ddd0' : v >= 90 ? '#3f9b5a' : v >= 60 ? '#f2a03d' : '#e0524a');
const fdPanel = (title, link, ...kids) => [el('div', { className: 'ph' }, el('h2', { textContent: title }), link ? el('button', { className: 'lnk', type: 'button', textContent: link[0], onclick: () => showTab(link[1]) }) : null), ...kids];

// A ring with something in the middle and a label under it.
function fdRing(value, max, color, middle, label, tip) {
  const r = 34; const c = 2 * Math.PI * r; const f = value === null || value === undefined ? 0 : Math.min(1, value / max);
  return el('div', { className: 'fd-ring', title: tip || label },
    svg('svg', { viewBox: '0 0 84 84', 'aria-hidden': 'true' },
      svg('circle', { cx: 42, cy: 42, r, fill: 'none', stroke: '#f0e7da', 'stroke-width': 9 }),
      f ? svg('circle', { cx: 42, cy: 42, r, fill: 'none', stroke: color, 'stroke-width': 9, 'stroke-linecap': 'round', 'stroke-dasharray': `${(c * f).toFixed(1)} ${c.toFixed(1)}`, transform: 'rotate(-90 42 42)' }) : null,
      svg('text', { x: 42, y: 48, 'text-anchor': 'middle', 'font-size': 19, 'font-weight': 700, fill: '#1f2a44' }, middle)),
    el('small', { textContent: label }));
}

// A small line of recent readings; red dots are outside the limits; the dashed line is the limit.
function fdSpark(points, limit, color) {
  const W = 150; const H = 44; const P = 5;
  if (!points.length) return svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'fd-spark' });
  const ys = points.map((p) => p.y).concat(limit ? [limit] : []);
  const lo = Math.min(...ys) - 4; const hi = Math.max(...ys) + 4;
  const x = (i) => P + (points.length === 1 ? (W - 2 * P) / 2 : (i * (W - 2 * P)) / (points.length - 1)); const y = (v) => P + (1 - (v - lo) / (hi - lo || 1)) * (H - 2 * P);
  return svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'fd-spark', 'aria-hidden': 'true' },
    limit ? svg('line', { x1: 0, x2: W, y1: y(limit), y2: y(limit), stroke: '#e0524a', 'stroke-width': 1, 'stroke-dasharray': '3 3', opacity: 0.55 }) : null,
    svg('path', { d: points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.y).toFixed(1)}`).join(' '), fill: 'none', stroke: color, 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    ...points.map((p, i) => svg('circle', { cx: x(i), cy: y(p.y), r: p.out ? 3.6 : 2.6, fill: p.out ? '#e0524a' : '#fff', stroke: p.out ? '#e0524a' : color, 'stroke-width': 1.8 })));
}

// What the doctor did lately, in the same style as the doctor's "from the family" list, so both sides read the same story.
function fdDoctorFeed(s) {
  const e = s.elder; const cut = Date.now() - 14 * 86_400_000; const out = [];
  const add = (kind, at, text, tab) => { if (at && Date.parse(at) >= cut) out.push({ kind, at, text, tab }); };
  const clip = (t, n = 110) => (String(t).length > n ? `${String(t).slice(0, n - 1)}…` : String(t));
  for (const m of e.messages.filter((x) => x.from === 'doctor' && !/^Instruction:/.test(x.text))) add('message', m.at, `Wrote: “${clip(m.text)}”`, 'plan');
  for (const n of e.notes) add('note', n.at, `Note: ${clip(n.text)}`, 'plan');
  for (const f of e.followups.filter((x) => (x.by || 'doctor') === 'doctor')) add('appointment', f.at, `Set ${f.what}${f.date ? `, ${shortDate(f.date)}` : ''}${f.time ? ` at ${ampm(f.time)}` : ''}`, 'plan');
  for (const i of e.instructions) add('task', i.at, `Asked you to: ${clip(i.text, 90)}`, 'plan');
  for (const m of e.medLog.filter((x) => x.by === 'doctor')) add('medicine', m.at, `${m.action === 'added' ? 'Started' : m.action === 'removed' ? 'Stopped' : 'Changed'} ${m.name}${m.detail ? `: ${m.detail}` : ''}`, 'medicines');
  for (const l of s.labs.filter((x) => x.by === 'doctor' || x.confirmedAt)) add('report', l.confirmedAt || l.at, `Checked the report: ${l.title}`, 'reports');
  for (const v of e.visits) add('visit', v.at, `Visit note: ${clip(v.note, 90)}`, 'plan');
  return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
}

function renderDash(s) {
  const e = s.elder; const st = s.stats; const snap = st.snapshot;
  const first = (e.name || 'Patient').trim();

  // 1. A short banner: a missed dose today, otherwise a calm line.
  const missed = st.timeline.filter((t) => t.state === 'missed' || t.state === 'no_answer');
  // An urgent or high alert from the last day comes first: a calm banner must never sit above an emergency.
  const urgent = s.alerts.filter((a) => (a.severity === 'urgent' || a.severity === 'high') && Date.now() - Date.parse(a.at) < 86_400_000);
  $('hhAlert').replaceChildren(urgent.length
    ? el('div', { className: 'hh-alert fd-banner' }, el('span', { className: 'ic' }, icon('alert', 30)),
      el('div', {}, el('b', { textContent: urgent.some((a) => a.severity === 'urgent') ? 'Urgent alert' : 'Needs your attention' }),
        el('div', { className: 'fd-chips' }, el('span', { textContent: urgent[0].text.split('\n')[0].replace(/^[^\p{L}\p{N}]*(Hello Health:?\s*)?/u, '').slice(0, 110) }))),
      el('button', { className: 'hh-btn', type: 'button', onclick: () => showTab('history') }, 'Details'))
    : missed.length
    ? el('div', { className: 'hh-alert fd-banner' }, el('span', { className: 'ic' }, icon('alert', 30)),
      el('div', {}, el('b', { textContent: missed.some((t) => t.state === 'missed') ? 'Medicine missed today' : 'Reminder call not answered' }),
        el('div', { className: 'fd-chips' }, ...missed.map((t) => el('span', { textContent: `${ampm(t.time)} · ${t.meds.join(', ')}` })))),
      el('button', { className: 'hh-btn', type: 'button', onclick: () => showTab('history') }, 'Details'))
    : el('div', { className: 'hh-alert calm fd-banner' }, el('span', { className: 'ic' }, icon('checkc', 30)), el('div', {}, el('b', { textContent: 'All good so far today' }))));

  // 2. Who, and today in four pictures.
  const lvl = snap.overall; const word = lvl === 'ok' ? 'Stable' : lvl === 'watch' ? 'Keep an eye' : 'Needs attention';
  const m = snap.meds; const ex = snap.exercise;
  const tile = (cls, top, label, sub) => el('div', { className: `fd-tile ${cls}` }, top, el('b', { textContent: label }), sub ? el('small', { textContent: sub }) : null);
  const next = st.timeline.find((t) => t.state === 'due' || t.state === 'upcoming');
  $('fdHero').replaceChildren(
    el('div', { className: 'fd-who' },
      el('span', { className: `avatar lg ${lvl}`, textContent: first.charAt(0).toUpperCase() }),
      el('div', {}, el('h2', { textContent: first }), el('small', { textContent: [e.age ? `${e.age} yrs` : '', e.town, LANGNAME[e.lang] || 'Hindi'].filter(Boolean).join(' · ') }),
        el('span', { className: `hh-status ${lvl === 'ok' ? '' : lvl}` }, icon(lvl === 'ok' ? 'checkc' : 'alert', 15), word),
        next ? el('span', { className: 'fd-next' }, icon('clock', 14), `${next.state === 'due' ? 'Due now' : 'Next'} ${ampm(next.time)}`) : null),
      el('div', { className: 'fd-links' }, el('a', { className: 'btn ghost sm', id: 'elderApp', href: '#', target: '_blank', rel: 'noopener' }, icon('smile', 15), 'Their screen'), el('a', { className: 'btn ghost sm', id: 'cardLink2', href: '#', target: '_blank', rel: 'noopener' }, icon('qr', 15), 'Emergency card'))),
    el('div', { className: 'fd-tiles' },
      tile('mood', el('span', { className: 'fd-big', textContent: snap.mood ? FD_MOOD[snap.mood] : '·' }), snap.mood ? DASH.MOODS[snap.mood][0] : 'Mood', 'Mood today'),
      tile('meds', fdRing(m.taken, m.total || 1, m.missed ? '#e0524a' : '#3f9b5a', m.total ? `${m.taken}/${m.total}` : '–', '', 'Medicines today'), m.total ? (m.taken === m.total ? 'All taken' : m.missed ? 'One missed' : 'In progress') : 'None today', 'Medicines'),
      tile(ex.done ? 'ex good' : 'ex', el('span', { className: 'fd-ic' }, icon('dumbbell', 34)), ex.done ? `${ex.minutes} min` : 'Not yet', 'Exercise'),
      tile(snap.sleep === 'poor' ? 'sleep bad' : 'sleep', el('span', { className: 'fd-ic' }, icon('moon', 34)), snap.sleep === 'good' ? 'Slept well' : snap.sleep === 'poor' ? 'Slept badly' : '–', 'Sleep')));

  // 3. Today's doses as a track of icons.
  const done = st.timeline.filter((t) => t.state === 'taken').length;
  $('fdDoses').replaceChildren(...fdPanel(`Today's doses`, ['Medicines', 'medicines'],
    st.timeline.length
      ? el('div', { className: 'fd-track' }, ...st.timeline.map((t) => { const [ic, col, w] = FD_DOSE[t.state] || FD_DOSE.upcoming; return el('div', { className: `fd-step ${t.state}`, title: `${ampm(t.time)} · ${t.meds.join(', ')} · ${w}` },
        el('span', { className: 'fd-time', textContent: ampm(t.time) }), el('span', { className: 'fd-dot', style: `--c:${col}` }, icon(ic, 22)), el('b', { textContent: w, style: `color:${col}` }), el('small', { textContent: t.meds.join(', ') })); }))
      : empty('No medicines yet. Add a prescription in Care plan.', 'pill'),
    st.timeline.length ? el('div', { className: 'fd-meter' }, el('i', { style: `width:${Math.round((100 * done) / st.timeline.length)}%` })) : null));

  // 4. Four rings.
  $('fdRings').replaceChildren(...fdPanel('This week', null,
    el('div', { className: 'fd-rings' },
      fdRing(st.adherence, 100, '#4a86d9', st.adherence === null ? '–' : `${st.adherence}%`, 'Medicines', st.total ? `${st.taken} of ${st.total} doses${st.streak > 1 ? `, ${st.streak}-day streak` : ''}` : 'No calls yet'),
      fdRing(st.score.body.score, 100, '#2f8f7a', st.score.body.score === null ? '–' : st.score.body.score, 'Body · तन', st.score.body.steady ? 'Steady this week' : (st.score.body.reasons || []).map((r) => r.en || r).join('; ') || 'Something to look at'),
      fdRing(st.score.mind.score, 100, '#7c5cd6', st.score.mind.score === null ? '–' : st.score.mind.score, 'Mind · मन', st.score.mind.steady ? 'Steady this week' : (st.score.mind.reasons || []).map((r) => r.en || r).join('; ') || 'Something to look at'),
      fdRing(st.exercise.days, 7, '#3f9b5a', `${st.exercise.days}/7`, 'Exercise', `${st.exercise.minutes} minutes this week`)),
    el('p', { className: 'fd-note', textContent: 'A wellbeing indicator, not a medical score.' })));

  // 5. The week: medicines, mood and exercise, a picture for each day.
  const todayKey = dayKeyOf(new Date().toISOString());
  const cell = (cls, node, tip) => el('div', { className: `fd-cell ${cls}`, title: tip }, node);
  const row = (label, ic, fn) => [el('div', { className: 'fd-rl' }, icon(ic, 16), label), ...snap.week.map(fn)];
  $('fdWeek').replaceChildren(...fdPanel('The week', ['Full history', 'history'],
    el('div', { className: 'fd-weekgrid' },
      el('span'), ...snap.week.map((d) => el('div', { className: `fd-dh${d.day === todayKey ? ' now' : ''}`, textContent: weekday(d.day) })),
      ...row('Medicines', 'pill', (d) => cell('', el('span', { className: 'fd-pct', style: `background:${fdMedColor(d.meds)}`, textContent: d.meds === null ? '' : d.meds === 100 ? '✓' : `${d.meds}` }), d.meds === null ? 'No reminder' : `${d.meds}% of medicines taken`)),
      ...row('Mood', 'smile', (d) => cell('', el('span', { className: 'fd-em', textContent: d.mood ? FD_MOOD[d.mood] : '·' }), d.mood ? DASH.MOODS[d.mood][0] : 'No mood recorded')),
      ...row('Exercise', 'dumbbell', (d) => cell('', el('span', { className: 'fd-ex', style: `background:${d.exercise > 0 ? `rgba(63,155,90,${(0.35 + 0.65 * Math.min(1, d.exercise / 10)).toFixed(2)})` : '#efe6d9'}`, textContent: d.exercise > 0 ? String(d.exercise) : '' }), d.exercise ? `${d.exercise} minutes` : 'No exercise')))));

  // 6. Readings with their trend.
  const bp = st.vitals.bp.slice(-10); const sg = st.vitals.sugar.slice(-10); const lastBp = bp[bp.length - 1]; const lastSg = sg[sg.length - 1];
  const reading = (label, ic, last, text, spark) => el('div', { className: `fd-read${last && last.out ? ' bad' : ''}` },
    el('div', { className: 'fd-rh' }, el('span', { className: 'ic' }, icon(ic, 18)), el('small', { textContent: label })),
    last ? el('b', { textContent: text }) : el('b', { className: 'none', textContent: '–' }), spark);
  $('fdVitals').replaceChildren(...fdPanel('Readings', ['BP, sugar, weight', 'vitals'],
    reading('Blood pressure', 'pulse', lastBp, lastBp ? `${lastBp.sys}/${lastBp.dia}` : '', fdSpark(bp.map((v) => ({ y: v.sys, out: v.out })), e.ranges?.bp?.sysMax, '#d9534f')),
    reading('Sugar', 'activity', lastSg, lastSg ? String(lastSg.value) : '', fdSpark(sg.map((v) => ({ y: v.value, out: v.out })), e.ranges?.sugar?.fastingMax, '#e29a2c')),
    el('p', { className: 'fd-note', textContent: 'Dashed line: the limit the doctor set.' })));

  // 7. The latest report as pills.
  const lab = s.labs.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  const flagOf = (t) => (t.low !== undefined && t.value < t.low ? 'low' : t.high !== undefined && t.value > t.high ? 'high' : t.flag || 'normal');
  const outside = lab ? lab.tests.filter((t) => ['low', 'high'].includes(t.flag || flagOf(t))) : [];
  $('fdReport').replaceChildren(...fdPanel('Latest report', ['All reports', 'reports'],
    lab ? el('div', {}, el('div', { className: 'fd-rep' }, el('span', { className: 'pdf', textContent: 'LAB' }), el('div', {}, el('b', { textContent: lab.title }), el('small', { textContent: shortDate(lab.date) }))),
      el('div', { className: 'fd-pills' },
        ...outside.slice(0, 4).map((t) => { const f = t.flag || flagOf(t); return el('span', { className: `fd-pill ${f}`, title: `${t.label?.en || t.name}: ${t.value} ${t.unit || ''}` }, f === 'low' ? '↓' : '↑', ` ${t.label?.en || t.name}`); }),
        lab.tests.length - outside.length ? el('span', { className: 'fd-pill normal' }, '✓ ', `${lab.tests.length - outside.length} normal`) : null))
      : empty('No confirmed report yet.', 'flask'),
    s.pendingCount ? el('span', { className: 'fd-wait' }, icon('clock', 14), `${s.pendingCount} waiting for the doctor`) : null));

  // 8. What is coming up, and what the doctor asked.
  const asked = e.followups.filter((f) => f.status === 'requested');
  const dateBlock = (iso, what, sub, dashed) => { const d = new Date(`${iso}T12:00:00`); return el('div', { className: `fd-appt${dashed ? ' ask' : ''}` }, el('span', { className: 'fd-cal' }, el('b', { textContent: d.getDate() }), el('small', { textContent: d.toLocaleDateString([], { month: 'short' }) })), el('div', {}, el('b', { textContent: what }), el('small', { textContent: sub }))); };
  const ins = e.instructions.slice().sort((a, b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1) || b.at.localeCompare(a.at)).slice(0, 5);
  const insDone = ins.filter((i) => i.status === 'done').length;
  $('fdCare').replaceChildren(...fdPanel('Coming up', ['Care plan', 'plan'],
    ...(st.followups.length || asked.length ? [...st.followups.slice(0, 2).map((f) => dateBlock(f.date, f.what, `${f.time ? `${ampm(f.time)} · ` : ''}${TYPE_WORD[f.type] || 'Visit'}`)), ...asked.slice(0, 1).map((f) => dateBlock(f.date, f.what, 'Waiting for the doctor', true))] : [el('p', { className: 'fd-note', textContent: 'No appointments yet.' })]),
    ins.length ? el('div', { className: 'fd-todo' }, el('small', { textContent: `Doctor asked: ${insDone} of ${ins.length} done` }), el('div', { className: 'fd-meter' }, el('i', { style: `width:${Math.round((100 * insDone) / ins.length)}%` })),
      ...ins.map((i) => { const box = el('input', { type: 'checkbox', checked: i.status === 'done', ariaLabel: `Done: ${i.text}`, onchange: async () => { try { await post(`/api/elders/${elderId}/instructions/${i.id}/done`, { done: box.checked }); await load(); } catch (er) { box.checked = !box.checked; } } });
        return el('label', { className: `fd-task${i.status === 'done' ? ' done' : ''}`, title: i.text }, box, el('span', { textContent: i.text })); })) : null));

  // 9. Needs attention: one short chip each (tap to open); the doctor's words in a bubble.
  const flags = [];
  const chip = (kind, ic, text, tab, tip) => flags.push(el('button', { type: 'button', className: `fd-flag ${kind}`, title: tip || text, onclick: () => showTab(tab) }, icon(ic, 17), text));
  if (s.pendingCount) chip('warn', 'flask', `${s.pendingCount} report${s.pendingCount > 1 ? 's' : ''} with the doctor`, 'reports', 'It will appear under Lab reports once the doctor has checked it.');
  for (const d of st.duplicates) chip('warn', 'pill', 'Two medicines may overlap', 'medicines', d.note);
  if (st.voice.drift) chip('violet', 'chat', 'Conversations changed', 'mind', `${st.voice.reasons.map((r) => r.en).join('; ')}. Consider mentioning it to the doctor. This is not a diagnosis.`);
  const fx = e.sideEffects.filter((x) => x.answer === 'yes').slice(-1)[0];
  if (fx) chip('warn', 'alert', `Side effect? ${fx.medicine}`, 'medicines', `They answered yes to: ${fx.question} Please tell the doctor. Do not stop the medicine without asking.`);
  if (st.vitals.weekOut) chip('bad', 'pulse', `${st.vitals.weekOut} reading${st.vitals.weekOut > 1 ? 's' : ''} out of range`, 'vitals', 'See BP, sugar and weight.');
  if (st.mood.lonelyDays) chip('info', 'heart', `Lonely ${st.mood.lonelyDays} day${st.mood.lonelyDays > 1 ? 's' : ''}`, 'mind', 'A call or a visit would mean a lot.');
  for (const x of st.symptoms.slice(0, 3)) chip('info', 'activity', `${x.name} ×${x.count}`, 'history', 'Mentioned this week');
  $('fdFlags').replaceChildren(...fdPanel('Needs attention', null,
    el('div', { className: 'fd-flags' }, ...(flags.length ? flags : [el('span', { className: 'fd-flag ok' }, icon('checkc', 17), 'Nothing needs attention right now')])),
    null));

  // 9b. What the doctor did.
  const FD_ICON = { message: 'chat', note: 'steth', appointment: 'calendar', task: 'clipboard', medicine: 'pill', report: 'flask', visit: 'steth' };
  const FD_WORD = { message: 'Message', note: 'Note', appointment: 'Appointment', task: 'To do', medicine: 'Medicine', report: 'Report', visit: 'Visit' };
  const docs = fdDoctorFeed(s);
  $('fdDoc').replaceChildren(...fdPanel('From the doctor', ['Messages', 'plan'],
    docs.length ? el('ul', { className: 'dd-feedlist fd-docfeed' }, ...docs.map((f) => el('li', {}, el('button', { type: 'button', className: 'dd-fi', onclick: () => showTab(f.tab) },
      el('span', { className: 'ic' }, icon(FD_ICON[f.kind] || 'info', 18)), el('span', { className: 'tx' }, el('b', { textContent: FD_WORD[f.kind] }), el('span', { textContent: f.text })), el('small', { textContent: dayLabel(f.at) }))))) : empty('Nothing from the doctor in the last 14 days.', 'steth')));

  // 10. What just happened, and the alerts sent.
  const dotKind = (a) => (a.kind === 'bad' ? 'bad' : 'ok');
  $('fdFeed').replaceChildren(...fdPanel('Recent activity', ['View all', 'history'],
    snap.activity.length ? el('ul', { className: 'fd-feed' }, ...snap.activity.slice(0, 5).map((a) => el('li', { className: dotKind(a) }, el('span', { className: 'dot' }), el('b', { textContent: a.text }), el('small', { textContent: `${dayLabel(a.at)} ${clock(a.at)}` })))) : empty('Nothing yet today.', 'clock')));
  $('fdAlerts').replaceChildren(...fdPanel('Recent alerts', null,
    s.alerts.length ? el('ul', { className: 'fd-feed alerts' }, ...s.alerts.slice(0, 4).map((a) => el('li', { className: a.severity === 'urgent' || a.severity === 'high' ? 'bad' : 'ok', title: a.text }, el('span', { className: 'dot' }), el('b', { textContent: a.text.replace(/^[^\p{L}\p{N}]*Hello Health:\s*/u, '') }), el('small', { textContent: `${when(a.at)} · ${a.delivery || ''}` })))) : empty('No alerts yet. They appear here and on Telegram.', 'bell')));

  // The red count on Alerts: high or urgent alerts in the last day.
  const n = s.alerts.filter((a) => (a.severity === 'high' || a.severity === 'urgent') && Date.now() - Date.parse(a.at) < 86_400_000).length;
  $('alertBadge').hidden = !n; $('alertBadge').textContent = n;
}

function renderOverview(s) {
  renderDash(s);
  const e = s.elder;
  if (e.links) { for (const id of ['elderApp']) { const n = $(id); if (n) n.href = e.links.elder || n.href; } for (const id of ['cardLink2']) { const n = $(id); if (n) n.href = e.links.card || '#'; } }
}

function renderMedicines(s) {
  const e = s.elder;
  const st = s.stats;
  $('medList').replaceChildren(...(e.meds.length
    ? e.meds.map((m) => el('div', { className: 'row-item' },
      el('div', { className: 'main' }, el('b', { textContent: m.name }), el('small', { textContent: `${m.dose} · ${m.times.join(', ') || 'when needed'}${m.looks ? ` · ${m.looks}` : ''}` })),
      m.purpose ? badge('ok', hasDeva(m.purpose) ? m.purpose : `For: ${m.purpose}`) : badge('', 'Purpose not written yet')))
    : [empty('No medicines yet. Upload a prescription in the Care plan.', 'pill')]));
  $('dupes').replaceChildren(...dupeNotes(st.duplicates));
  $('stock').replaceChildren(...(st.stock.length
    ? st.stock.map((m) => el('div', { className: 'row-item' }, el('div', { className: 'main' }, el('b', { textContent: m.name })), badge(m.low ? 'bad' : 'ok', m.left === 0 ? 'Refill now' : `${m.left} day${m.left === 1 ? '' : 's'} left`)))
    : [empty('Enter “days of medicine” in the schedule to see this.', 'calendar')]));
  const items = [
    ...e.sideEffects.map((x) => ({ at: x.at, text: `${x.medicine}: “${x.question}”`, answer: x.answer })),
    ...e.pains.map((p) => ({ at: p.at, text: `Pain in the ${REGION[p.region] || p.region} (${p.level} of 5)`, level: p.level })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10);
  $('effects').replaceChildren(...(items.length
    ? items.map((i) => el('div', { className: 'row-item' }, el('div', { className: 'main' }, el('b', { textContent: i.text }), el('small', { textContent: shortDate(i.at) })), i.answer ? badge(i.answer === 'yes' ? 'warn' : 'ok', i.answer === 'yes' ? 'Yes' : 'No') : badge(i.level >= 4 ? 'bad' : 'warn', `${i.level}/5`)))
    : [empty('Nothing reported. Side-effect questions are asked for 14 days after a new medicine.', 'checkc')]));
}

function renderVitals(s) {
  const v = s.stats.vitals;
  $('bpChart').replaceChildren(v.bp.length ? bpChart(v) : empty('No blood pressure readings yet.', 'pulse'));
  $('sugarChart').replaceChildren(v.sugar.length ? sugarChart(v) : empty('No sugar readings yet.', 'activity'));
  $('weightChart').replaceChildren(v.weight.length ? weightChart(v) : empty('No weight readings yet.', 'heart'));
  const all = [...v.bp, ...v.sugar, ...v.weight].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12);
  $('vlist').replaceChildren(...(all.length ? all.map((r) => el('div', { className: 'row-item' },
    el('div', { className: 'main' }, el('b', { textContent: r.kind === 'bp' ? `BP ${r.sys}/${r.dia}` : r.kind === 'sugar' ? `Sugar ${r.value} mg/dL` : `Weight ${r.value} kg` }), el('small', { textContent: `${when(r.at)}${r.kind === 'sugar' ? ` · ${r.when.replace('_', ' ')}` : ''}` })),
    el('span', { className: 'btn-row', style: 'gap:8px' }, r.out ? badge('bad', 'Outside range') : null, el('button', { className: 'btn ghost sm', type: 'button', ariaLabel: 'Delete reading', onclick: async () => { await del(`/api/elders/${elderId}/vitals/${r.id}`).catch(() => {}); load(); } }, icon('trash', 14))))) : [empty('No readings yet.', 'pulse')]));
}

function renderReports(s) {
  $('pendingBadge').hidden = !s.pendingCount;
  $('pendingBadge').textContent = s.pendingCount;
  $('pendingBox').replaceChildren(...s.pendingLabs.map((l) => notice('warn', 'flask', `${l.title} (${shortDate(l.date)}) is waiting for the doctor`, 'The doctor checks the numbers in the Doctor portal. Until then nobody sees them.')));
  renderLabs($('labsBox'), s.labs, PL.lang, { speak: true });
}

function renderExercise(s) {
  const ex = s.stats.exercise;
  const mx = Math.max(10, ...ex.week.map((d) => d.minutes));
  $('exChart').replaceChildren(...ex.week.map((d) => el('div', { className: 'col' }, el('div', { className: 'barwrap' }, el('div', { className: 'bar solo', style: `height:${Math.max((d.minutes / mx) * 100, 4)}%`, title: `${d.minutes} minutes` })), el('small', { textContent: weekday(d.day) }))));
  $('exSub').textContent = `${ex.days} of the last 7 days · ${ex.minutes} minutes in all.`;
}

const FACE = ['', '😢', '😔', '😐', '🙂', '😄'];
function renderMind(s) {
  const st = s.stats;
  $('moodChart').replaceChildren(...st.mood.week.map((d) => el('div', { className: 'moodcell' },
    el('span', { className: 'face', textContent: d.mood === null ? '·' : FACE[Math.round(d.mood)] }),
    el('small', { textContent: weekday(d.day) }),
    el('small', { className: d.sleep === 'poor' ? 'poor' : '', textContent: d.sleep === 'poor' ? 'slept badly' : d.sleep === 'good' ? 'slept well' : '' }))));
  $('moodSub').textContent = st.mood.avg === null ? 'No mood answers yet. The call asks every day.' : `Average ${st.mood.avg.toFixed(1)} out of 5.${st.mood.lonelyDays ? ` Felt lonely on ${st.mood.lonelyDays} day${st.mood.lonelyDays > 1 ? 's' : ''}.` : ''}`;
  const b = s.elder.brain.slice(-10);
  $('brainChart').replaceChildren(...(b.length ? b.map((x) => el('div', { className: 'col' }, el('div', { className: 'barwrap' }, el('div', { className: `bar solo${x.score === x.max ? '' : ' partial'}`, style: `height:${Math.max((x.score / x.max) * 100, 6)}%`, title: `${x.score} of ${x.max}` })), el('small', { textContent: `${x.score}/${x.max}` }))) : [empty('No games played yet.', 'bulb')]));

  const v = st.voice;
  const box = [];
  if (!v.ready) {
    box.push(notice('info', 'info', 'Learning their usual way of talking', 'It needs about a week of calls, then it compares them only with themselves: answer length, asking for things to be repeated, searching for words, and the word game.'));
  } else if (v.drift) {
    box.push(notice('violet', 'chat', 'Different from their usual over the last 5 days', v.reasons.map((r) => r.en).join('; ')));
    box.push(el('p', { className: 'hint', style: 'margin-top:10px', textContent: 'This is not a diagnosis and not a label. It only means a change is worth mentioning to the doctor.' }));
  } else {
    box.push(notice('ok', 'checkc', 'Steady, in line with their usual'));
  }
  if (v.words) box.push(el('p', { className: 'hint', style: 'margin-top:10px', textContent: `Words per answer: usual ${v.words.usual?.toFixed?.(1) ?? '–'}, last 5 days ${v.words.now?.toFixed?.(1) ?? '–'}.${v.brain ? ` Word game: usual ${v.brain.usual}%, now ${v.brain.now}%.` : ''}` }));
  $('voiceBox').replaceChildren(...box);
}

function renderMemories(s) {
  $('bookLink').href = `memories.html?e=${s.elder.id}`;
  $('memBox').replaceChildren(...(s.elder.memories.length
    ? s.elder.memories.slice().reverse().map((m) => el('div', { className: 'chapter' },
      el('h3', { textContent: m.title || m.question.en }),
      el('p', { textContent: m.chapter || m.answer }),
      el('small', { className: 'muted', textContent: `${shortDate(m.at)} · in answer to: ${I18N.pick(m.question, m.lang === 'hi' ? 'hi' : 'en')}` })))
    : [empty('No memories yet. Every other day the call asks one gentle question about their life.', 'book')]));
}

let activityFor = '';
async function loadActivity() {
  if (activityFor === `${elderId}:${S.elder.consent}`) return;
  activityFor = `${elderId}:${S.elder.consent}`;
  try {
    const a = await get(`/api/elders/${elderId}/activity`);
    $('activityList').replaceChildren(...(a.activity.length ? a.activity.slice(0, 8).map((x) => el('div', { className: 'row-item' }, el('div', { className: 'main' }, el('b', { textContent: `${x.role === 'doctor' ? 'The doctor' : x.role === 'family' ? 'The family' : x.role} ${x.action}` }), el('small', { textContent: `${shortDate(x.at)} · device ${x.device}` })))) : [el('p', { className: 'hint', textContent: S.elder.demo ? 'Sample people keep no activity list.' : 'Nothing yet.' })]));
    $('retentionNote').textContent = `Word-for-word call text is deleted after ${a.retentionDays} days. ${a.encrypted ? 'Everything is stored encrypted.' : 'Storage encryption is off on this server (set DATA_KEY).'}`;
  } catch { /* the list is optional */ }
}
function renderPlan(s, refill) {
  const e = s.elder;
  if (refill) {
    $('pname').value = e.name; $('lang').value = e.lang; $('age').value = e.age ?? ''; $('town').value = e.town || ''; $('level').value = e.level;
    $('phone').value = e.phone; $('blood').value = e.profile.bloodGroup; $('allergy').value = e.profile.allergies; $('cond').value = e.profile.conditions;
    $('meds').replaceChildren(...e.meds.map(medRow));
    $('contacts').replaceChildren(...e.contacts.map(contactRow));
  }
  const fl = e.followups.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  $('fuList').replaceChildren(...(fl.length ? fl.map((f) => el('div', { className: 'row-item' }, el('div', { className: 'main' }, el('b', { textContent: f.what }), el('small', { textContent: `${shortDate(f.date)}${f.time ? `, ${ampm(f.time)}` : ''}${f.note ? ` · ${f.note}` : ''}` })), el('div', { className: 'btn-row' }, f.status === 'requested' ? badge('warn', 'Waiting for the doctor') : f.status === 'done' ? badge('ok', 'Done') : f.status === 'missed' ? badge('bad', 'Missed') : null, el('button', { className: 'btn ghost sm', type: 'button', ariaLabel: 'Remove', onclick: async () => { await del(`/api/elders/${elderId}/followups/${f.id}`).catch(() => {}); await load(); } }, icon('trash', 14))))) : [empty('No appointments yet.', 'calendar')]));
  $('qList').replaceChildren(...(e.questions.length ? e.questions.map((q) => el('div', { className: 'row-item' }, el('div', { className: 'main' }, el('b', { textContent: q.text }), q.answer ? el('div', { className: 'docnote', style: 'margin:6px 0 0', textContent: `Doctor’s answer: ${q.answer}` }) : el('small', { textContent: 'Waiting for the doctor' })), el('button', { className: 'btn ghost sm', type: 'button', ariaLabel: 'Remove', onclick: async () => { await del(`/api/elders/${elderId}/questions/${q.id}`).catch(() => {}); load(); } }, icon('trash', 14)))) : []));
  $('fmThread').replaceChildren(...(e.messages.length ? e.messages.map((m) => el('div', { className: `bubble ${m.from === 'family' ? 'patient' : 'ai'}` }, m.text, el('small', { textContent: `${m.from === 'family' ? 'You' : 'Doctor'} · ${when(m.at)}` }))) : [empty('No messages yet.', 'chat')]));
  $('fmThread').scrollTop = $('fmThread').scrollHeight;
  $('consentBox').checked = Boolean(e.consent);
  $('consentBox').disabled = Boolean(e.demo);
  $('consentInfo').textContent = e.demo ? 'This is a sample person, so no real calls are made and no consent is needed.' : e.consent ? `Recorded ${e.consentAt ? shortDate(e.consentAt) : ''}${e.consentBy ? ` by ${e.consentBy}` : ''}. Untick to withdraw.` : 'Not recorded yet. Reminder calls to a real phone stay off until you tick this.';
  loadActivity();
  $('elderCode').textContent = e.code || '····';
  const link = e.links?.elder;
  $('elderLink').value = link ? `${location.origin}${link}` : '';
  for (const id of ['elderApp', 'elderApp2']) $(id).href = link || '#';
  for (const id of ['cardLink', 'cardLink2']) $(id).href = e.links?.card || '#';
}

const openCalls = new Set();
let logSig = '';
function renderHistory(s) {
  const sig = JSON.stringify(s.calls.map((c) => [c.id, c.status, c.transcript.length, !!c.retryAt]));
  if (sig === logSig) return;
  logSig = sig;
  $('log').replaceChildren(...(s.calls.length ? s.calls.map((c) => {
    const state = c.done ? (c.retryAt ? 'retry' : c.status) : 'calling';
    const d = el('details', { className: 'call', open: openCalls.has(c.id) },
      el('summary', {}, badge(BADGE[state] || '', LABEL[state] || state), el('b', { textContent: c.meds.join(', ') }),
        el('span', { className: 'tag', textContent: c.mode === 'phone' ? 'phone' : 'browser' }), c.demo ? el('span', { className: 'tag sample', textContent: 'sample' }) : null,
        el('span', { className: 'when', textContent: when(c.at) })),
      el('div', { className: 'tr' },
        ...c.transcript.map((t) => el('p', {}, el('b', { textContent: t.who === 'ai' ? 'Hello Health: ' : 'Patient: ' }), t.text)),
        (c.symptoms.length || c.severity !== 'none') ? el('p', { className: 'meta', textContent: `Understood: symptoms ${c.symptoms.join(', ') || 'none'} · severity ${c.severity}${c.ai ? ` · by ${c.ai.source}` : ''}${c.brain ? ` · word game ${c.brain.score}/${c.brain.max}` : ''}` }) : null));
    d.ontoggle = () => (d.open ? openCalls.add(c.id) : openCalls.delete(c.id));
    return d;
  }) : [empty('No calls yet. Try one under “Try a call”.', 'phone')]));
}

let filled = false;
let sigs = {};
const changed = (key, data) => {
  const j = JSON.stringify([elderId, data]);
  if (sigs[key] === j) return false;
  sigs[key] = j;
  return true;
};

async function load() {
  try { S = await get(`/api/state${elderId ? `?elder=${elderId}` : ''}`); } catch (e) {
    // The person may no longer exist (the sample data was made again): start from the first one.
    if (!elderId) throw e;
    elderId = ''; sessionStorage.removeItem('elder'); filled = false; sigs = {};
    S = await get('/api/state');
  }
  elderId = S.elder.id;
  sessionStorage.setItem('elder', elderId);
  if (changed('people', S.elders)) $('elderSel').replaceChildren(...S.elders.map((x) => el('option', { value: x.id, textContent: `${x.name}${x.demo ? ' (sample)' : ''}`, selected: x.id === elderId })));
  $('elderSel').value = elderId;
  $('selAvatar').textContent = (S.elder.name || 'P').trim().charAt(0).toUpperCase();
  $('badges').replaceChildren(...[['AI', S.ready.ai], ['Phone', S.ready.phone], ['Telegram', S.ready.telegram]].map(([name, on]) => el('span', { className: `badge ${on ? 'ok' : ''}`, title: `${name} ${on ? 'connected' : 'not set up'}` }, el('i', { className: 'dot' }), name)));
  const first = !filled;
  filled = true;
  renderOverview(S);
  if (changed('meds', [S.elder.meds, S.stats.stock, S.stats.duplicates, S.elder.sideEffects, S.elder.pains])) renderMedicines(S);
  if (changed('vitals', S.stats.vitals)) renderVitals(S);
  if (changed('labs', [S.labs, S.pendingLabs])) renderReports(S);
  if (changed('ex', S.stats.exercise)) renderExercise(S);
  if (changed('mind', [S.stats.mood, S.elder.brain, S.stats.voice])) renderMind(S);
  if (changed('mem', S.elder.memories)) renderMemories(S);
  if (first || changed('plan', [S.elder.followups, S.elder.questions, S.elder.links, S.elder.code, S.elder.messages, S.elder.instructions, S.elder.consent])) renderPlan(S, first);
  renderHistory(S);
}

load().catch((e) => { console.error(e); });
setInterval(() => load().catch(() => {}), 6000);
