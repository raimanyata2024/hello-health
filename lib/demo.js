// Made-up people and history so every screen has something real-looking to show in a demo.
// Everything here is flagged demo:true and can be removed in one click. The same numbers appear on every run.
import crypto from 'node:crypto';
import { db as liveDb, newElder } from './store.js';

// The sample people get the same ids, links and codes on every copy of the server (a hosted site may run several copies),
// so a page opened on one copy keeps working on another. Entry ids count up from a fixed start for each person.
let seq = 0;
const newId = () => `s${(seq++).toString(36)}`;
const fixed = (name, salt, n) => crypto.createHash('sha256').update(`hh-sample|${salt}|${name}`).digest('hex').slice(0, n);
const identity = (name) => ({
  id: `demo-${fixed(name, 'id', 10)}`, token: fixed(name, 'token', 24), cardToken: fixed(name, 'card', 24),
  code: String(1000 + (parseInt(fixed(name, 'code', 8), 16) % 9000)),
});
import { dayKey } from './stats.js';
import { QUESTIONS } from './memories.js';

const DAY = 86_400_000;
const daysAgo = (n) => dayKey(new Date(Date.now() - n * DAY));
const daysAhead = (n) => dayKey(new Date(Date.now() + n * DAY));
// Sample entries are never dated in the future, whatever time of day it is.
const atTime = (day, hhmm) => new Date(Math.min(new Date(`${day}T${hhmm}:00+05:30`).getTime(), Date.now() - 60000)).toISOString();
const wobble = (i, spread) => (((i * 37 + 11) % 17) / 16 - 0.5) * 2 * spread;

// ---------- small builders ----------
const med = (name, salt, times, purpose, looks, o = {}) => ({ id: newId(), name, dose: '1 tablet', times, food: 'any', days: 90, looks, salt, purpose, startDate: daysAgo(20), ...o });
const contact = (name, role, phone, onCard = false) => ({ name, role, phone, onCard, telegramChatId: '' });

const SAY = {
  hi: { took: 'हाँ, मैंने दवाई ले ली', missed: 'नहीं, मैं भूल गई', fine: 'मैं ठीक हूँ, नींद अच्छी आई', low: 'आज मन ठीक नहीं है', lonely: 'मुझे बहुत अकेलापन लगता है', ex: 'हाँ, कसरत कर ली' },
  en: { took: 'Yes, I took it', missed: 'No, I forgot', fine: 'I am fine and slept well', low: 'I am not feeling good today', lonely: 'I feel very lonely', ex: 'Yes, I did my exercise' },
};
const ASK = {
  hi: (e, meds) => `नमस्ते ${e.name} जी। दवाई का समय हो गया है। ${meds.join(', ')}। क्या आपने दवाई ले ली?`,
  en: (e, meds) => `Namaste ${e.name}. It is time for your medicine: ${meds.join(', ')}. Did you take it?`,
};

function mkCall(elder, n, time, status, extra = {}) {
  const day = daysAgo(n);
  const meds = elder.meds.filter((m) => m.times.includes(time)).map((m) => m.name);
  const names = meds.length ? meds : elder.meds.map((m) => m.name);
  const L = elder.lang === 'en' ? 'en' : 'hi';
  const t = [{ who: 'ai', text: ASK[L](elder, names) }];
  if (status === 'no_answer') t.push({ who: 'ai', text: 'Reminder call (no answer).' });
  else {
    t.push({ who: 'patient', text: status === 'missed' ? SAY[L].missed : SAY[L].took });
    if (extra.symptoms?.length) t.push({ who: 'patient', text: L === 'hi' ? 'थोड़ा चक्कर आ रहा है' : 'I feel a little dizzy' });
    if (extra.lonely) t.push({ who: 'patient', text: SAY[L].lonely });
    else if (extra.mood !== false && time < '12:00') t.push({ who: 'patient', text: SAY[L].fine }, { who: 'patient', text: SAY[L].ex });
  }
  return {
    id: `demo-${elder.id}-${n}-${time}`,
    elderId: elder.id,
    at: atTime(day, time),
    time, mode: 'phone', lang: elder.lang, attempt: 1, step: 'mood',
    plan: ['took', 'mood'],
    status,
    symptoms: extra.symptoms || [],
    severity: extra.symptoms?.length ? 'mild' : 'none',
    transcript: t,
    meds: names,
    done: true, demo: true,
    features: status === 'no_answer' ? null : extra.features || null,
    lonely: Boolean(extra.lonely),
  };
}

const vital = (kind, n, fields) => ({ id: newId(), at: atTime(daysAgo(n), kind === 'sugar' ? '08:00' : '09:30'), kind, by: kind === 'bp' ? 'family' : 'family', demo: true, ...fields });
const mood = (n, m, sleep, lonely = false) => ({ id: newId(), at: atTime(daysAgo(n), '09:20'), date: daysAgo(n), mood: m, sleep, lonely, distress: false, demo: true });
const brain = (n, game, score, max) => ({ id: newId(), at: atTime(daysAgo(n), '09:25'), date: daysAgo(n), game, score, max, source: 'call', demo: true });
const exercise = (n, minutes) => ({ id: newId(), at: atTime(daysAgo(n), '10:00'), date: daysAgo(n), minutes, source: 'app', demo: true });
const pain = (n, region, level) => ({ id: newId(), at: atTime(daysAgo(n), '17:00'), region, level, source: 'app', demo: true });
const test = (name, value, unit, low, high) => ({ name, value, unit, low, high });
const lab = (n, title, tests, note = '', status = 'confirmed', o = {}) => ({ id: newId(), at: atTime(daysAgo(n), '12:00'), date: daysAgo(n), title, status, tests, note, source: 'typed', ...(status === 'confirmed' ? { by: 'doctor', confirmedAt: atTime(daysAgo(n), '14:00') } : {}), ...o, demo: true });
const weight = (n, value) => vital('weight', n, { value });
const note = (n, text) => ({ id: newId(), at: atTime(daysAgo(n), '13:00'), text, by: 'doctor', demo: true });
// Appointments: ahead > 0 is the future, 0 is today, below 0 is the past. `status` is where it stands.
const kindOf = (what) => (/test|x-ray|profile|scan/i.test(what) ? 'test' : /review/i.test(what) ? 'review' : 'visit');
const appt = (what, ahead, time = '', status = 'upcoming', o = {}) => ({
  id: newId(), what, date: ahead >= 0 ? daysAhead(ahead) : daysAgo(-ahead), time, type: o.type || kindOf(what), status,
  by: status === 'requested' ? 'family' : 'doctor', at: atTime(daysAgo(status === 'requested' ? 1 : 6), status === 'requested' ? '19:20' : '12:00'), note: '', ...o, demo: true,
});
const follow = (what, ahead) => appt(what, ahead);
// What the doctor asked the family to do. `done` is how many days ago it was ticked (leave out for still open).
const instr = (n, text, o = {}) => ({
  id: newId(), at: atTime(daysAgo(n), '13:30'), text, by: 'doctor',
  status: o.done !== undefined ? 'done' : 'active',
  ...(o.done !== undefined ? { doneAt: atTime(daysAgo(o.done), '19:00'), doneBy: 'family' } : {}),
  ...(o.ref ? { ref: { type: o.ref[0], label: o.ref[1] } } : {}),
  demo: true,
});
const memory = (n, qi, lang, answer, title, chapter) => ({ id: newId(), at: atTime(daysAgo(n), '09:40'), qi, question: QUESTIONS[qi], answer, lang, title, chapter, demo: true });
const effect = (n, medicine, question, answer) => ({ id: newId(), at: atTime(daysAgo(n), '09:30'), medicine, question, answer, demo: true });
const alertAt = (db, elder, n, hhmm, severity, kind, text) => {
  const a = { id: newId(), at: atTime(daysAgo(n), hhmm), elderId: elder.id, severity, kind, text, delivery: 'Telegram sent', demo: true };
  db.alerts.push(a);
  return a;
};

function addCalls(db, e, days, slotPlan, fn) {
  for (let n = days; n >= 1; n--) {
    for (const [j, time] of slotPlan.entries()) {
      const spec = fn(n, j, time);
      if (spec) db.calls.push(mkCall(e, n, time, spec.status, spec));
    }
  }
}

// ---------- the person already on screen: Kamla ----------
export function addDemo(db, elder) {
  seq = 900_000;
  removeDemo(db);
  const slots = [...new Set(elder.meds.flatMap((m) => m.times))].sort().slice(0, 2);
  const times = slots.length ? slots : ['09:00', '21:00'];

  // Fill the profile only where the family has not written anything.
  if (!elder.age) elder.age = 68;
  if (!elder.town) elder.town = 'Lucknow';
  if (!elder.profile.bloodGroup) elder.profile = { bloodGroup: 'B+', allergies: 'Sulpha drugs', conditions: 'Diabetes, high blood pressure' };
  if (!elder.contacts.length) elder.contacts = [contact('Anita (daughter)', 'family', '+919810000001', true), contact('Dr. A. Sharma', 'doctor', '+919810000002', true), contact('Sunita (neighbour)', 'neighbour', '+919810000003')];

  // 30 days of calls: mostly taken, a few misses and one no-answer streak, with feature numbers for the conversation watch.
  addCalls(db, elder, 30, times, (n, j) => {
    const missed = (n === 3 && j === 1) || n === 11 || n === 19 || (n === 26 && j === 0);
    const none = (n === 5 && j === 0) || n === 16;
    const status = none ? 'no_answer' : missed ? 'missed' : 'taken';
    return { status, symptoms: n === 3 && j === 1 ? ['dizziness'] : n === 12 && j === 0 ? ['knee pain'] : [], features: { w: 4.6 + wobble(n * 2 + j, 0.9), rep: n % 6 === 0 ? 1 : 0, hes: n % 9 === 0 ? 1 : 0 }, mood: j === 0 };
  });

  for (let n = 29; n >= 0; n--) {
    const high = n <= 1;
    elder.vitals.push(vital('bp', n, high ? { sys: 150 + (1 - n) * 2, dia: 94 } : { sys: Math.round(130 + wobble(n, 7) - (n > 14 ? -4 : 0)), dia: Math.round(83 + wobble(n + 3, 4)) }));
    if (n % 2 === 0) elder.vitals.push(vital('sugar', n, { value: Math.round((n < 3 ? 124 : n > 20 ? 135 : 120) + wobble(n, 12)), when: 'fasting' }));
    if (n % 5 === 0) elder.vitals.push(vital('sugar', n, { value: Math.round(165 + wobble(n, 18)), when: 'after_food' }));
    if (n % 10 === 0) elder.vitals.push(vital('weight', n, { value: +(64.9 - (30 - n) * 0.03).toFixed(1) }));
  }

  for (let n = 29; n >= 0; n--) {
    elder.moods.push(mood(n, n === 3 ? 2 : n === 5 || n === 17 ? 3 : n % 7 === 0 ? 5 : 4, n === 3 || n === 17 ? 'poor' : 'good', n === 3));
    if (n % 3 !== 2 && n !== 4) elder.exercise.push(exercise(n, n % 2 ? 10 : 8));
    elder.brain.push(brain(n, ['recall', 'fruits', 'countdown', 'proverb', 'weekday'][n % 5], n % 6 === 0 ? 2 : 3, 3));
  }
  elder.sideEffects.push(effect(3, 'Amlodipine', 'क्या पैरों या टखनों में सूजन है?', 'yes'), effect(20, 'Metformin', 'क्या पेट में गड़बड़ी या जी मिचलाना है?', 'no'));
  elder.pains.push(pain(12, 'knee', 3), pain(8, 'knee', 2), pain(2, 'back', 2));

  elder.labs.push(
    lab(170, 'Blood sugar and kidney check', [test('HbA1c', 8.6, '%', 4, 5.6), test('Fasting glucose', 156, 'mg/dL', 70, 99), test('Hemoglobin', 10.8, 'g/dL', 12, 15), test('Creatinine', 1.0, 'mg/dL', 0.6, 1.3), test('LDL cholesterol', 128, 'mg/dL', 0, 100), test('TSH', 3.4, 'mIU/L', 0.4, 4)]),
    lab(110, 'Blood sugar and kidney check', [test('HbA1c', 8.1, '%', 4, 5.6), test('Fasting glucose', 142, 'mg/dL', 70, 99), test('Hemoglobin', 11.2, 'g/dL', 12, 15), test('Creatinine', 1.0, 'mg/dL', 0.6, 1.3), test('LDL cholesterol', 118, 'mg/dL', 0, 100), test('TSH', 3.2, 'mIU/L', 0.4, 4)], 'Better than last time. Keep walking daily.'),
    lab(55, 'Blood sugar and kidney check', [test('HbA1c', 7.8, '%', 4, 5.6), test('Fasting glucose', 134, 'mg/dL', 70, 99), test('Hemoglobin', 11.5, 'g/dL', 12, 15), test('Creatinine', 1.1, 'mg/dL', 0.6, 1.3), test('LDL cholesterol', 110, 'mg/dL', 0, 100), test('TSH', 3.1, 'mIU/L', 0.4, 4), test('Vitamin D', 22, 'ng/mL', 30, 100)]),
    lab(6, 'Blood sugar and kidney check', [test('HbA1c', 7.4, '%', 4, 5.6), test('Fasting glucose', 128, 'mg/dL', 70, 99), test('Hemoglobin', 11.8, 'g/dL', 12, 15), test('Creatinine', 1.1, 'mg/dL', 0.6, 1.3), test('LDL cholesterol', 104, 'mg/dL', 0, 100), test('TSH', 3.0, 'mIU/L', 0.4, 4), test('Vitamin D', 26, 'ng/mL', 30, 100)], 'Sugar is coming down. Continue the same medicines and walk a little every day.'),
  );
  elder.followups.push(appt('Eye check-up', 1, '11:30', 'upcoming', { type: 'test' }), appt('HbA1c test', 80, '08:30'), appt('Doctor visit', 12, '10:00'));
  elder.instructions.push(instr(5, 'Walk 10 minutes after dinner, as long as you feel steady.'), instr(18, 'Check fasting sugar twice a week and tell us if it is above 180.', { done: 15 }), instr(40, 'Keep both feet clean and dry; look for cuts or blisters every night.', { done: 38 }));
  elder.notes.push(note(55, 'Sugar is improving. Please get a vitamin D test next time.'), note(6, 'Sugar is coming down. Continue the same medicines and walk a little every day.'));
  elder.questions.push({ id: newId(), text: 'Why do her ankles swell in the evening?', demo: true }, { id: newId(), text: 'Can she walk 20 minutes instead of 10?', demo: true });
  elder.memories.push(
    memory(24, 0, 'hi', 'हमारा गाँव नदी के किनारे था। सुबह हम सब नदी पर नहाने जाते थे और शाम को आम के बाग़ में खेलते थे।', 'नदी किनारे का गाँव', 'मेरा गाँव नदी के किनारे था। हर सुबह हम सब नदी पर नहाने जाते थे और शाम को आम के बाग़ में खेलते थे। वो दिन आज भी बहुत याद आते हैं।'),
    memory(18, 1, 'hi', 'मेरी शादी सर्दियों में हुई थी, लाल साड़ी पहनी थी और पूरा गाँव आया था।', 'शादी का दिन', 'मेरी शादी सर्दियों में हुई। मैंने लाल साड़ी पहनी थी और पूरा गाँव बारात देखने आया था।'),
    memory(12, 2, 'hi', 'दीवाली, क्योंकि घर में दिए जलते हैं और सब बच्चे इकट्ठा होते हैं।', 'मेरा प्यारा त्योहार', 'दीवाली मेरा सबसे प्यारा त्योहार है। घर में दिए जलते हैं और सारे बच्चे और पोते-पोतियाँ एक साथ आते हैं।'),
    memory(6, 5, 'hi', 'मैं आलू की सब्ज़ी और पूरी बहुत अच्छी बनाती हूँ। पहले आलू भूनती हूँ फिर मसाले डालती हूँ।', 'मेरी आलू की सब्ज़ी', 'आलू की सब्ज़ी और पूरी मैं बहुत अच्छी बनाती हूँ। पहले आलू भूनती हूँ, फिर मसाले डालती हूँ, और ऊपर से हरा धनिया।'),
  );
  for (const [n, sev, kind, hhmm, text] of [
    [1, 'high', 'vitals', '09:35', '⚠️ Hello Health: blood pressure 152/94 for Kamla is above the range the doctor set.'],
    [3, 'high', 'symptom', '21:05', '⚠️ Hello Health: Kamla reported dizziness. Medicine: Metformin 500 mg, Atorvastatin 10 mg (21:00 dose).'],
    [3, 'normal', 'missed', '21:20', '⚠️ Hello Health: Kamla did not take the 21:00 medicine.'],
    [6, 'normal', 'lab', '13:10', '🧪 Hello Health: the doctor confirmed the lab report "Blood sugar and kidney check" for Kamla. See the Body tab.'],
    [7, 'normal', 'report', '08:00', '📋 Hello Health weekly report for Kamla. Doses taken: 12 of 14 (86%). Exercise: 5 days this week. This is a reminder summary, not medical advice.'],
    [16, 'normal', 'noanswer', '09:25', '⚠️ Hello Health: Kamla did not answer the reminder call.'],
  ]) alertAt(db, elder, n, hhmm, sev, kind, text);

  // The other people, so the doctor's patient list have something to sort.
  addDemoPeople(db);
}

// The six sample people on their own, for the one-click demo on a fresh install. Leaves the real person untouched.
// Each one is a small clinic story: a condition, medicines, reports, a week of numbers, appointments, instructions and messages.
// The doctor, the family and the patient screens all read the same record, so they always agree.
// Bump this when the sample people change, so a server that already has the old ones refreshes them at the next demo sign-in.
export const DEMO_VERSION = 3;
// Called when a sample sign-in arrives on a copy of the server that has not built the sample people yet (a hosted site runs several).
export function ensureDemo() {
  let changed = false;
  if (!liveDb.elders.some((e) => e.demo)) { addDemoPeople(liveDb); changed = true; }
  else if (refreshDemoIfStale(liveDb)) changed = true;
  if (topUpToday(liveDb)) changed = true;
  return changed;
}

export function addDemoPeople(db) {
  db.demoVersion = DEMO_VERSION;
  db.demoDay = daysAgo(0); // the sample days are counted from this day
  for (const [i, make] of [ramPrasad, sitaDevi, mohanLal, savitriDevi, abdulKarim, lakshmiIyer].entries()) {
    seq = (i + 1) * 100_000;
    const e = make(db);
    snapshotSeed(e);
    db.elders.push(e);
  }
  topUpToday(db);
}


// ---- today ----
// The sample history stops at yesterday, so "today" is added for every time of day that has already passed. It is topped up at each
// demo sign-in, so the screens always show a day in progress: calls made, mood, exercise and the word game.
const nowHM = () => new Intl.DateTimeFormat('en-GB', { timeZone: process.env.TZ_NAME || 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
const TODAY_PLAN = {
  'Savitri Devi': { missed: ['09:00'], mood: 4, sleep: 'good', exercise: 10, game: [3, 5] },
  'Ram Prasad': { mood: 3, sleep: 'poor', exercise: 0, game: [2, 5] },
  'Mohan Lal': { mood: 2, sleep: 'poor', exercise: 0 },
  'Sita Devi': { mood: 4, sleep: 'good', exercise: 10, game: [4, 5] },
  'Abdul Karim': { mood: 4, sleep: 'good', exercise: 10, game: [4, 5] },
  'Lakshmi Iyer': { mood: 5, sleep: 'good', exercise: 10, game: [5, 5] },
};
export function topUpToday(db) {
  const now = nowHM();
  let changed = false;
  for (const e of db.elders.filter((x) => x.demo)) {
    const plan = TODAY_PLAN[e.name] || { mood: 4, sleep: 'good', exercise: 10 };
    const times = [...new Set(e.meds.flatMap((m) => m.times))].sort();
    for (const time of times) {
      if (time > now) continue;
      const id = `demo-${e.id}-0-${time}`;
      if (db.calls.some((c) => c.id === id)) continue;
      const missed = (plan.missed || []).includes(time);
      db.calls.push(mkCall(e, 0, time, missed ? 'missed' : 'taken', { features: { w: 4.2, rep: 0, hes: 0 } }));
      if (missed) alertAt(db, e, 0, time, 'high', 'missed', `💊 Hello Health: ${e.name} did not take ${e.meds.filter((m) => m.times.includes(time)).map((m) => m.name).join(', ')} at ${time}.`);
      changed = true;
    }
    const t = daysAgo(0);
    if (now >= '09:20' && !e.moods.some((m) => m.date === t && m.demo)) { e.moods.push(mood(0, plan.mood, plan.sleep)); changed = true; }
    if (plan.game && now >= '09:25' && !e.brain.some((b) => b.date === t && b.demo)) { e.brain.push(brain(0, 'words', plan.game[0], plan.game[1])); changed = true; }
    if (plan.exercise && now >= '10:00' && !e.exercise.some((x) => x.date === t && x.demo)) { e.exercise.push({ ...exercise(0, plan.exercise), at: atTime(t, '10:00') }); changed = true; }
  }
  return changed;
}

// The sample people are dated from the day they were made ("today's appointments", "last 30 days").
// So they are made again on a new day, or when the sample changes, or when asked for (force). Edits on the real person are kept.
export function refreshDemoIfStale(db, force = false) {
  if (!db.elders.some((e) => e.demo)) return false;
  if (!force && db.demoVersion === DEMO_VERSION && db.demoDay === daysAgo(0)) return false;
  const real = db.elders.find((e) => !e.demo);
  const keptKamla = real && real.vitals.some((v) => v.demo);
  // Same people keep their id, secret link and code, so open pages and saved links keep working.
  const keep = new Map(db.elders.filter((e) => e.demo).map((e) => [e.name, { id: e.id, token: e.token, cardToken: e.cardToken, code: e.code }]));
  removeDemo(db);
  if (keptKamla) addDemo(db, real); else addDemoPeople(db);
  for (const e of db.elders.filter((x) => x.demo)) {
    const k = keep.get(e.name); if (!k) continue;
    const was = e.id;
    Object.assign(e, Object.fromEntries(Object.entries(k).filter(([, v]) => v)));
    // The calls and alerts were made under the new id; move them to the id the person keeps, or their history would be lost.
    if (e.id !== was) { for (const c of db.calls) if (c.elderId === was) { c.elderId = e.id; c.id = c.id.replace(`demo-${was}-`, `demo-${e.id}-`); } for (const a of db.alerts) if (a.elderId === was) a.elderId = e.id; }
  }
  return true;
}

// The doctor's side of one person: medicine history, visits and the family thread. Arrays of [days ago, ...].
function story(e, { log = [], visits = [], say = [] }) {
  const at = (n, hhmm = '11:00') => atTime(daysAgo(n), hhmm);
  for (const [n, by, action, name, detail] of log) e.medLog.push({ id: newId(), at: at(n), by, action, name, detail, demo: true });
  for (const [n, text] of visits) e.visits.push({ id: newId(), at: at(n, '10:30'), note: text, demo: true });
  for (const [n, from, text, extra] of say) e.messages.push({ id: newId(), at: at(n, '18:30'), from, text, demo: true, ...(extra || {}) });
}

// Remember how the sample day started, so the next doctor demo sign-in can put it back.
function snapshotSeed(e) {
  for (const a of e.followups) a.seed = { status: a.status, date: a.date, time: a.time };
  for (const i of e.instructions) i.seed = { status: i.status, doneAt: i.doneAt, doneBy: i.doneBy };
  for (const q of e.questions) { q.seedAnswer = q.answer ?? null; q.seedAt = q.answeredAt ?? null; }
}

// A new demo visitor gets the day as it was first set up, whatever the last visitor did.
export function resetDemoDay() {
  for (const e of liveDb.elders.filter((x) => x.demo)) {
    e.reviews = e.reviews.filter((r) => r.demo);
    e.followups = e.followups.filter((a) => a.demo);
    for (const a of e.followups) if (a.seed) Object.assign(a, a.seed);
    e.instructions = e.instructions.filter((i) => i.demo);
    for (const i of e.instructions) if (i.seed) { i.status = i.seed.status; if (i.seed.doneAt) { i.doneAt = i.seed.doneAt; i.doneBy = i.seed.doneBy; } else { delete i.doneAt; delete i.doneBy; } }
    e.messages = e.messages.filter((m) => m.demo);
    e.visits = e.visits.filter((v) => v.demo);
    e.notes = e.notes.filter((n) => n.demo);
    for (const q of e.questions) {
      if (q.seedAnswer) { q.answer = q.seedAnswer; q.answeredAt = q.seedAt; } else { delete q.answer; delete q.answeredAt; }
    }
    // A report that was confirmed in an earlier session comes back as waiting.
    if (!e.labs.some((l) => l.status === 'pending')) {
      e.labs = e.labs.filter((l) => !l.seedKey);
      const again = PENDING[e.name]?.();
      if (again) e.labs.push(again);
    }
  }
}
export const ensureDemoLab = resetDemoDay;

const base = (o) => newElder({ demo: true, ...identity(o.name), ...o });

// ---- the two reports that are waiting for the doctor: scanned and read by AI, not yet checked ----
const scanned = (title, tests, image, o = {}) => lab(0, title, tests, '', 'pending', { source: 'scan', image: `sample:${image}`, readAt: atTime(daysAgo(0), '07:50'), seedKey: 'pending', ...o });
const t = (name, value, unit, low, high, unsure = '') => ({ ...test(name, value, unit, low, high), ...(unsure ? { unsure } : {}) });
const sugarLabPending = () => scanned('Sugar and kidney check', [t('HbA1c', 7.7, '%', 4, 5.6), t('Fasting glucose', 118, 'mg/dL', 70, 99), t('Post-prandial glucose', 196, 'mg/dL', 0, 140), t('Creatinine', 0.9, 'mg/dL', 0.6, 1.3), t('Urea', 38, 'mg/dL', 15, 40, 'Smudged on the photo. Check it against the scan.'), t('Hemoglobin', 13.1, 'g/dL', 13, 17)], 'scan-abdul-karim.png');
const lipidLabPending = () => scanned('Lipid profile', [t('Total cholesterol', 214, 'mg/dL', 0, 200), t('LDL cholesterol', 128, 'mg/dL', 0, 100), t('HDL cholesterol', 46, 'mg/dL', 40, 60), t('Triglycerides', 162, 'mg/dL', 0, 150, 'Smudged on the photo. Check it against the scan.'), t('Non-HDL cholesterol', 168, 'mg/dL', 0, 130)], 'scan-savitri-devi.png');
const PENDING = { 'Abdul Karim': sugarLabPending, 'Savitri Devi': lipidLabPending };

// 1. Hypertension: BP creeping up for eight days and the conversation has changed. Visit today at 10:30.
function ramPrasad(db) {
  const e = base({
    name: 'Ram Prasad', age: 74, town: 'Varanasi', lang: 'hi', phone: '+919820000011',
    profile: { bloodGroup: 'B+', allergies: 'None known', conditions: 'High blood pressure (8 years), mild kidney strain' },
    contacts: [contact('Vikas (son)', 'family', '+919820000012', true), contact('Dr. Meera Iyer', 'doctor', '+919820000013', true)],
    meds: [med('Telmisartan 40 mg', 'telmisartan', ['09:00'], 'BP के लिए', 'white round', { startDate: daysAgo(40) }), med('Aspirin 75 mg', 'aspirin', ['21:00'], 'दिल की सुरक्षा के लिए', 'small pink', { food: 'after_food' })],
  });
  for (let n = 29; n >= 1; n--) {
    const drifting = n <= 4;
    db.calls.push(mkCall(e, n, '09:00', n === 2 ? 'missed' : 'taken', { features: drifting ? { w: 1.8, rep: 2, hes: 1 } : { w: 5.4 + wobble(n, 0.8), rep: n % 7 === 0 ? 1 : 0, hes: 0 } }));
    e.brain.push(brain(n, 'recall', drifting ? 1 : 3, 3));
    e.moods.push(mood(n, drifting ? 3 : 4, 'good'));
    if (n <= 8) e.vitals.push(vital('bp', n, { sys: 150 + (8 - n), dia: 94 + ((8 - n) % 3) }));
    else if (n % 2) e.vitals.push(vital('bp', n, { sys: Math.round(134 + wobble(n, 5)), dia: Math.round(84 + wobble(n, 3)) }));
    if (n % 3) e.exercise.push(exercise(n, 10));
    if (n % 10 === 0) e.vitals.push(weight(n, +(71.4 + wobble(n, 0.4)).toFixed(1)));
  }
  e.labs.push(
    lab(175, 'Heart and kidney check', [test('Total cholesterol', 236, 'mg/dL', 0, 200), test('LDL cholesterol', 152, 'mg/dL', 0, 100), test('Creatinine', 1.2, 'mg/dL', 0.6, 1.3), test('Potassium', 4.3, 'mmol/L', 3.5, 5.1)], 'Cholesterol is high. Start with food changes and daily walking.'),
    lab(90, 'Heart and kidney check', [test('Total cholesterol', 218, 'mg/dL', 0, 200), test('LDL cholesterol', 138, 'mg/dL', 0, 100), test('Creatinine', 1.2, 'mg/dL', 0.6, 1.3), test('Potassium', 4.4, 'mmol/L', 3.5, 5.1)], 'Better. Kidney values are steady on the BP tablet.'),
    lab(12, 'Heart and kidney check', [test('Total cholesterol', 196, 'mg/dL', 0, 200), test('LDL cholesterol', 112, 'mg/dL', 0, 100), test('Creatinine', 1.2, 'mg/dL', 0.6, 1.3), test('Potassium', 4.5, 'mmol/L', 3.5, 5.1)], 'Cholesterol is improving. BP needs a review at the next visit.'),
  );
  e.notes.push(note(12, 'Cholesterol is improving. BP needs a review at the next visit.'));
  e.followups.push(appt('BP review', 0, '10:30', 'upcoming', { type: 'review', note: 'Bring the BP diary and all medicine strips.' }), appt('Lipid profile', 6, '08:30', 'upcoming', { type: 'test', note: 'Fasting for 10 hours.' }), appt('Doctor visit', 28, '10:30'), appt('Doctor visit', -18, '10:30', 'done'), appt('Doctor visit', -75, '10:00', 'done'));
  e.instructions.push(
    instr(3, 'Check BP every morning before the tablet and write it in the diary, for 7 days.', { ref: ['flag', 'BP above the limit'] }),
    instr(12, 'Cut down salt: no pickle or papad for two weeks.', { done: 9, ref: ['lab', 'Heart and kidney check'] }),
    instr(18, 'Walk 10 minutes after breakfast every day.'),
    instr(40, 'Bring all medicine strips to the next visit.', { done: 30 }),
  );
  e.questions.push({ id: newId(), at: atTime(daysAgo(1), '20:10'), text: 'He has been quieter and repeats questions. Is this something to worry about?', demo: true });
  e.memories.push(memory(15, 3, 'hi', 'मैंने रेलवे में क्लर्क की नौकरी शुरू की थी, पहली तनख्वाह 90 रुपये थी।', 'पहली नौकरी', 'मैंने रेलवे में क्लर्क की नौकरी से शुरुआत की। पहली तनख्वाह सिर्फ़ 90 रुपये थी, लेकिन मैंने पूरा महीना मिठाई बाँटी।'), memory(9, 9, 'hi', 'मुझे आज भी "लग जा गले" बहुत पसंद है।', 'पुराना गाना', 'आज भी "लग जा गले" सुनता हूँ तो आँखें भर आती हैं।'));
  story(e, {
    log: [[400, 'doctor', 'added', 'Aspirin 75 mg', '1 tablet, 21:00'], [75, 'doctor', 'added', 'Telmisartan 20 mg', '1 tablet, 09:00'], [40, 'doctor', 'changed', 'Telmisartan 40 mg', 'dose 20 mg → 40 mg'], [14, 'family', 'changed', 'Aspirin 75 mg', 'reminder time moved to after dinner']],
    visits: [[18, 'BP 148/92 in the clinic. Tablet continued. Home BP diary every morning.'], [75, 'BP 152/96. Started Telmisartan 20 mg. Salt reduced.']],
    say: [[30, 'family', 'Vikas: his morning BP was 156/96 on Sunday. Should I give the tablet earlier?'], [29, 'doctor', 'Keep the usual time. Note the evening reading too and we will review at the visit.'], [3, 'doctor', 'Instruction: Check BP every morning before the tablet and write it in the diary, for 7 days.'], [1, 'family', 'Vikas: Papa has been quiet for the last few days and asked the same thing twice at dinner.']],
  });
  alertAt(db, e, 1, '09:40', 'high', 'vitals', '⚠️ Hello Health: blood pressure 157/96 for Ram Prasad is above the range the doctor set.');
  alertAt(db, e, 1, '10:00', 'normal', 'drift', '💬 Hello Health: Ram Prasad\'s conversations have changed from their usual over the last 5 days. Consider mentioning it to the doctor.');
  return e;
}

// 2. Diabetes, lives alone: sugar improving on paper, but lonely this week and missing doses.
function sitaDevi(db) {
  const e = base({
    name: 'Sita Devi', age: 79, town: 'Jaipur', lang: 'hi', phone: '+919820000021',
    profile: { bloodGroup: 'O+', allergies: 'Penicillin', conditions: 'Type 2 diabetes (12 years), mild anaemia' },
    contacts: [contact('Rajesh (son, in Pune)', 'family', '+919820000022', true), contact('Neha (daughter, in Delhi)', 'family', '+919820000024'), contact('Neighbour Meena', 'neighbour', '+919820000023', true)],
    meds: [med('Metformin 500 mg', 'metformin', ['09:00', '21:00'], 'शुगर के लिए', 'white round', { food: 'after_food', days: 30, startDate: daysAgo(25) }), med('Vitamin B12 1500 mcg', 'methylcobalamin', ['13:00'], 'कमज़ोरी और B12 के लिए', 'small red', { food: 'after_food', startDate: daysAgo(38) })],
  });
  for (let n = 29; n >= 1; n--) {
    const low = n <= 6;
    db.calls.push(mkCall(e, n, '09:00', low && n % 2 ? 'missed' : 'taken', { lonely: low, features: { w: 5 + wobble(n, 0.6), rep: 0, hes: 0 } }));
    e.moods.push(mood(n, low ? (n % 2 ? 1 : 2) : 4, low ? 'poor' : 'good', low));
    e.brain.push(brain(n, 'fruits', 3, 3));
    if (n % 2 === 0) e.vitals.push(vital('sugar', n, { value: Math.round(126 + wobble(n, 14)), when: 'fasting' }));
    if (n === 2) e.vitals.push(vital('sugar', n, { value: 182, when: 'after_food' }));
    else if (n % 3 === 0) e.vitals.push(vital('sugar', n, { value: Math.round(158 + wobble(n, 18)), when: 'after_food' }));
    if (n % 10 === 0) e.vitals.push(weight(n, +(58.2 + wobble(n, 0.3)).toFixed(1)));
    if (!low && n % 2) e.exercise.push(exercise(n, 10));
  }
  e.labs.push(
    lab(170, 'Sugar and blood check', [test('HbA1c', 8.6, '%', 4, 5.6), test('Fasting glucose', 162, 'mg/dL', 70, 99), test('Hemoglobin', 10.9, 'g/dL', 12, 15), test('Creatinine', 0.8, 'mg/dL', 0.6, 1.1)], 'Sugar is high. Diet changes and a daily walk first.'),
    lab(110, 'Sugar and blood check', [test('HbA1c', 8.1, '%', 4, 5.6), test('Fasting glucose', 148, 'mg/dL', 70, 99), test('Hemoglobin', 11.0, 'g/dL', 12, 15), test('Creatinine', 0.8, 'mg/dL', 0.6, 1.1)], 'Slowly better. Continue Metformin.'),
    lab(40, 'Sugar and blood check', [test('HbA1c', 7.8, '%', 4, 5.6), test('Fasting glucose', 134, 'mg/dL', 70, 99), test('Hemoglobin', 11.1, 'g/dL', 12, 15), test('Vitamin B12', 180, 'pg/mL', 200, 900)], 'B12 is low. Starting a daily B12 tablet.'),
    lab(6, 'Sugar and blood check', [test('HbA1c', 7.4, '%', 4, 5.6), test('Fasting glucose', 122, 'mg/dL', 70, 99), test('Hemoglobin', 11.2, 'g/dL', 12, 15), test('Vitamin B12', 290, 'pg/mL', 200, 900)], 'Sugar is better. Haemoglobin is still a little low; we will recheck after two months of B12.'),
  );
  e.notes.push(note(40, 'B12 is low. Starting a daily B12 tablet.'), note(6, 'Sugar is better. Haemoglobin is still a little low; we will recheck after two months of B12.'));
  e.followups.push(appt('Sugar review', 0, '16:30', 'upcoming', { type: 'review', note: 'Bring the sugar diary.' }), appt('Doctor visit', 9, '11:00'), appt('HbA1c test', 75, '08:00', 'upcoming', { type: 'test' }), appt('Doctor visit', -25, '10:30', 'done'), appt('Eye check-up', -10, '11:30', 'missed', { type: 'test', note: 'Could not travel; to be rebooked.' }));
  e.instructions.push(
    instr(4, 'Walk for 10 minutes after lunch and after dinner.', { ref: ['flag', 'Sugar after food is high'] }),
    instr(6, 'Check fasting sugar on Monday and Thursday. Tell us if it is above 180.', { done: 2 }),
    instr(20, 'Take dinner before 8 pm and keep the rice portion small.', { done: 18 }),
    instr(38, 'Take the B12 tablet after lunch every day.', { done: 36 }),
  );
  e.memories.push(memory(20, 4, 'hi', 'मेरी माँ रोज़ सुबह तुलसी को जल देती थीं और भजन गाती थीं।', 'माँ की सुबह', 'मेरी माँ हर सुबह तुलसी को जल देती थीं और भजन गाती थीं। वो आवाज़ आज भी मेरे कानों में है।'), memory(10, 7, 'hi', 'बच्चों से कहूँगी कि बड़ों का आदर करो और रोज़ थोड़ा समय साथ बिताओ।', 'पोते-पोतियों के लिए', 'मैं अपने पोते-पोतियों से कहना चाहती हूँ: बड़ों का आदर करो और रोज़ थोड़ा समय अपनों के साथ बिताओ।'));
  story(e, {
    log: [[900, 'doctor', 'added', 'Metformin 500 mg', '1 tablet, 09:00 and 21:00'], [38, 'doctor', 'added', 'Vitamin B12 1500 mcg', '1 tablet, 13:00'], [21, 'family', 'changed', 'Metformin 500 mg', 'reminder time adjusted']],
    visits: [[25, 'Sugar improving. B12 tablet started. Walk after meals.']],
    say: [[16, 'family', 'Rajesh: her sugar after lunch was 182 today. Is that all right?'], [15, 'doctor', 'A little high but not alarming. A 10 minute walk after meals will help. Recheck on Sunday.'], [4, 'doctor', 'Instruction: Walk for 10 minutes after lunch and after dinner.'], [2, 'family', 'Neha: Amma sounds low on the phone and has skipped a few morning tablets.'], [1, 'doctor', 'Thank you. The clinic nurse will call her today. Please also ask Meena to look in on her in the evening.']],
  });
  alertAt(db, e, 1, '09:30', 'normal', 'mood', '💛 Hello Health: Sita Devi said they feel lonely. Please call them.');
  alertAt(db, e, 3, '09:35', 'normal', 'mood', '💛 Hello Health: Sita Devi sounded low and said they feel lonely. Please call them.');
  return e;
}

// 3. High cholesterol and knee arthritis. Pressed the SOS button yesterday (a false alarm); the family wants an earlier appointment.
function mohanLal(db) {
  const e = base({
    name: 'Mohan Lal', age: 82, town: 'Kanpur', lang: 'hi', phone: '+919820000031',
    profile: { bloodGroup: 'A+', allergies: 'Aspirin (stomach upset)', conditions: 'High cholesterol, knee arthritis' },
    contacts: [contact('Anil (son)', 'family', '+919820000032', true), contact('Dr. Meera Iyer', 'doctor', '+919820000033', true)],
    meds: [med('Atorvastatin 10 mg', 'atorvastatin', ['21:00'], 'कोलेस्ट्रॉल के लिए', 'pink oval', { days: 30, startDate: daysAgo(26) })],
  });
  for (let n = 29; n >= 1; n--) {
    db.calls.push(mkCall(e, n, '21:00', n === 14 ? 'missed' : 'taken', { mood: false, features: { w: 6 + wobble(n, 0.7), rep: 0, hes: 0 } }));
    e.moods.push(mood(n, n % 6 === 0 ? 4 : 5, 'good'));
    e.brain.push(brain(n, 'countdown', 4, 5));
    if (n % 3) e.exercise.push(exercise(n, 8));
    if (n % 2 === 0) e.vitals.push(vital('bp', n, { sys: Math.round(124 + wobble(n, 4)), dia: Math.round(79 + wobble(n, 3)) }));
    if (n % 10 === 0) e.vitals.push(weight(n, +(66.5 + wobble(n, 0.3)).toFixed(1)));
  }
  e.pains.push(pain(20, 'knee', 2), pain(9, 'knee', 3), pain(4, 'knee', 3), pain(1, 'knee', 3));
  e.labs.push(
    lab(150, 'Lipid profile', [test('Total cholesterol', 248, 'mg/dL', 0, 200), test('LDL cholesterol', 164, 'mg/dL', 0, 100), test('HDL cholesterol', 41, 'mg/dL', 40, 60), test('Triglycerides', 190, 'mg/dL', 0, 150)], 'Cholesterol is high. Starting Atorvastatin 10 mg at night.'),
    lab(20, 'Lipid profile', [test('Total cholesterol', 205, 'mg/dL', 0, 200), test('LDL cholesterol', 131, 'mg/dL', 0, 100), test('HDL cholesterol', 44, 'mg/dL', 40, 60), test('Triglycerides', 150, 'mg/dL', 0, 150)], 'Cholesterol is coming down. Continue the tablet every night.'),
  );
  e.notes.push(note(150, 'Cholesterol is high. Starting Atorvastatin 10 mg at night.'), note(20, 'Cholesterol is coming down. Continue the tablet every night.'));
  e.followups.push(appt('Doctor visit', 14, '10:00'), appt('Lipid profile', 70, '08:30', 'upcoming', { type: 'test' }), appt('Doctor visit', -20, '10:30', 'done'),
    appt('Earlier appointment', 2, '', 'requested', { type: 'visit', note: 'Anil: knee pain at night, and the SOS scare yesterday. Can we come earlier?' }));
  e.instructions.push(
    instr(1, 'Keep the phone and the help button near the bed at night.'),
    instr(6, 'Warm compress on the knee for 10 minutes in the evening.'),
    instr(20, 'Take the tablet at the same time every night, after dinner.', { done: 18 }),
    instr(20, 'Use the ground-floor room and avoid stairs when the knee hurts.', { done: 12 }),
  );
  e.memories.push(
    memory(26, 0, 'hi', 'मैं कानपुर में गंगा किनारे पला-बढ़ा। हम रोज़ शाम को घाट पर बैठते थे।', 'गंगा किनारे का बचपन', 'मैं कानपुर में गंगा के किनारे बड़ा हुआ। हर शाम हम घाट पर बैठते थे और नावें आते-जाते देखते थे।'),
    memory(20, 3, 'hi', 'मैंने 1978 में कपड़ा मिल में जूनियर इंजीनियर की नौकरी शुरू की।', 'मेरी पहली नौकरी', '1978 में मैंने कपड़ा मिल में जूनियर इंजीनियर के तौर पर काम शुरू किया। रोज़ साइकिल से जाता था और किताबों से ज़्यादा मज़दूरों से सीखा।'),
    memory(8, 7, 'hi', 'जिज्ञासु रहो और दयालु रहो। दोनों में कुछ ख़र्च नहीं होता।', 'पोते-पोतियों के लिए सीख', 'मेरे पोते-पोतियों से मैं कहता हूँ: जिज्ञासु रहो और दयालु रहो। दोनों में कुछ ख़र्च नहीं होता, और दोनों बहुत आगे ले जाते हैं।'),
  );
  story(e, {
    log: [[150, 'doctor', 'added', 'Atorvastatin 10 mg', '1 tablet, 21:00'], [60, 'family', 'changed', 'Atorvastatin 10 mg', 'reminder time moved to 21:00']],
    visits: [[20, 'Cholesterol coming down. Knee pain mild; warm compress and gentle walking.']],
    say: [[9, 'family', 'Anil: he has been taking the tablet late at night. Does it matter?'], [8, 'doctor', 'Same time every night is what matters. Keep it after dinner.'], [1, 'family', 'Anil: Papa pressed the help button by mistake in his sleep. We called and he is fine, but the knee pain is worrying us.']],
  });
  alertAt(db, e, 1, '07:10', 'urgent', 'sos', '🚨 Hello Health: Mohan Lal pressed the SOS button. The family was called.');
  return e;
}

// 4. Two blood-pressure medicines of the same kind from two doctors, strong knee pain, and a lipid report waiting.
function savitriDevi(db) {
  const e = base({
    name: 'Savitri Devi', age: 82, town: 'Delhi', lang: 'hi', phone: '+919820000041',
    profile: { bloodGroup: 'AB+', allergies: 'None known', conditions: 'High blood pressure, knee arthritis' },
    contacts: [contact('Mukesh (son)', 'family', '+919820000042', true), contact('Dr. R. Khan', 'doctor', '+919820000043', true), contact('Kavita (neighbour)', 'neighbour', '+919820000044')],
    meds: [med('Losartan 50 mg', 'losartan', ['09:00'], 'BP के लिए', 'white oval'), med('Telmisartan 40 mg', 'telmisartan', ['21:00'], 'BP के लिए', 'white round', {}), med('Calcium 500 mg', 'calcium', ['13:00'], 'हड्डियों के लिए', 'big white', { food: 'after_food' })],
  });
  for (let n = 29; n >= 1; n--) {
    db.calls.push(mkCall(e, n, '09:00', n % 9 === 0 ? 'missed' : 'taken', { features: { w: 4.2 + wobble(n, 0.8), rep: n % 5 === 0 ? 1 : 0, hes: 0 } }));
    db.calls.push(mkCall(e, n, '21:00', n === 7 ? 'no_answer' : 'taken', { mood: false, features: { w: 4 + wobble(n, 0.8), rep: 0, hes: 0 } }));
    e.moods.push(mood(n, n % 5 === 0 ? 3 : 4, 'good'));
    e.brain.push(brain(n, 'weekday', n % 4 === 0 ? 0 : 1, 1));
    e.vitals.push(vital('bp', n, { sys: Math.round(138 + wobble(n, 9)), dia: Math.round(85 + wobble(n, 4)) }));
    if (n % 3 === 0) e.exercise.push(exercise(n, 10));
    if (n % 10 === 0) e.vitals.push(weight(n, +(54.8 + wobble(n, 0.3)).toFixed(1)));
  }
  e.pains.push(pain(15, 'knee', 3), pain(10, 'knee', 3), pain(6, 'knee', 4), pain(3, 'knee', 2), pain(1, 'back', 2));
  e.labs.push(
    lab(190, 'Bone and kidney check', [test('Calcium', 8.6, 'mg/dL', 8.5, 10.5), test('Vitamin D', 12, 'ng/mL', 30, 100), test('Creatinine', 1.3, 'mg/dL', 0.6, 1.3), test('Uric acid', 7.2, 'mg/dL', 2.5, 7)], 'Vitamin D is very low. Weekly supplement and morning sun.'),
    lab(40, 'Bone and kidney check', [test('Calcium', 8.7, 'mg/dL', 8.5, 10.5), test('Vitamin D', 16, 'ng/mL', 30, 100), test('Creatinine', 1.3, 'mg/dL', 0.6, 1.3), test('Uric acid', 6.8, 'mg/dL', 2.5, 7)], 'Vitamin D is low. Take the supplement weekly and sit in the morning sun for a while.'),
    lipidLabPending(),
  );
  e.notes.push(note(190, 'Vitamin D is very low. Weekly supplement and morning sun.'), note(40, 'Vitamin D is low. Take the supplement weekly and sit in the morning sun for a while.'));
  e.followups.push(appt('Lipid profile review', 1, '10:00', 'upcoming', { type: 'review' }), appt('Knee X-ray', 6, '09:30', 'upcoming', { type: 'test' }), appt('Doctor visit', 15, '10:30'), appt('Doctor visit', -33, '10:30', 'done'));
  e.instructions.push(
    instr(2, 'Bring both BP medicine strips and the old prescriptions to the next visit.', { ref: ['flag', 'Two similar BP medicines'] }),
    instr(8, 'Use the knee cap and avoid stairs on days when the pain is above 3.'),
    instr(40, 'Sit in the morning sun for 15 minutes and take the Vitamin D weekly.', { done: 30, ref: ['lab', 'Bone and kidney check'] }),
    instr(30, 'Drink at least 8 glasses of water a day in the heat.', { done: 25 }),
  );
  e.questions.push({ id: newId(), at: atTime(daysAgo(20), '17:40'), text: 'Are two BP tablets needed, or can they be combined?', demo: true });
  e.memories.push(memory(14, 2, 'hi', 'होली, क्योंकि पूरा मोहल्ला हमारे आँगन में आता था और हम गुझिया बनाते थे।', 'होली का आँगन', 'होली मेरा सबसे पसंदीदा त्योहार था। पूरा मोहल्ला हमारे आँगन में आता और हम सब मिलकर गुझिया बनाते थे।'));
  e.weatherOverride = 'hot';
  const q = e.questions[0];
  q.answer = 'They work differently, so please do not stop either. I will review the combination at the next visit.';
  q.answeredAt = atTime(daysAgo(19), '17:00');
  story(e, {
    log: [[500, 'doctor', 'added', 'Losartan 50 mg', '1 tablet, 09:00'], [300, 'doctor', 'added', 'Calcium 500 mg', '1 tablet, 13:00'], [140, 'doctor', 'added', 'Telmisartan 40 mg', '1 tablet, 21:00 (from a second doctor)']],
    visits: [[33, 'BP 142/88. Knee pain on stairs. Vitamin D weekly. Review both BP tablets at the next visit.']],
    say: [[20, 'family', 'Mukesh: are two BP tablets needed, or can they be combined?'], [19, 'doctor', `Re: ${q.text}\n${q.answer}`, { replyTo: q.id }], [8, 'doctor', 'Instruction: Use the knee cap and avoid stairs on days when the pain is above 3.'], [1, 'family', 'Mukesh: the lipid report is uploaded. Her knee is troubling her again in the evenings.'], [1, 'doctor', 'Noted. I will go through the report at tomorrow\'s 10:00 review and write to you after that.']],
  });
  alertAt(db, e, 2, '09:30', 'normal', 'duplicate', '💊 Hello Health: Losartan 50 mg and Telmisartan 40 mg are both a blood pressure medicine of the same kind. Please confirm with the doctor that both are meant.');
  alertAt(db, e, 6, '17:05', 'high', 'pain', '🩹 Hello Health: Savitri Devi reported strong pain (4 of 5) in the knee. Please check on them.');
  return e;
}

// 5. A new sugar medicine, a side-effect "yes", and a sugar and kidney report waiting. Visit today at 11:15.
function abdulKarim(db) {
  const e = base({
    name: 'Abdul Karim', age: 71, town: 'Lucknow', lang: 'hi', phone: '+919820000051', level: 'standing',
    profile: { bloodGroup: 'O-', allergies: 'None known', conditions: 'Type 2 diabetes (9 years)' },
    contacts: [contact('Imran (son)', 'family', '+919820000052', true), contact('Dr. Meera Iyer', 'doctor', '+919820000053', true)],
    meds: [med('Metformin 500 mg', 'metformin', ['09:00', '21:00'], 'शुगर के लिए', 'white round', { food: 'after_food' }), med('Glimepiride 1 mg', 'glimepiride', ['09:00'], 'शुगर के लिए', 'small green', { startDate: daysAgo(6) })],
  });
  for (let n = 29; n >= 1; n--) {
    db.calls.push(mkCall(e, n, '09:00', n === 8 ? 'missed' : 'taken', { features: { w: 5 + wobble(n, 0.7), rep: 0, hes: 0 } }));
    e.moods.push(mood(n, n % 4 === 0 ? 3 : 4, 'good'));
    e.brain.push(brain(n, 'proverb', n % 5 === 0 ? 1 : 2, 2));
    if (n % 2 === 0) e.vitals.push(vital('sugar', n, { value: Math.round((n < 8 ? 112 : 150) + wobble(n, 12)), when: 'fasting' }));
    if (n % 4 === 1) e.vitals.push(vital('sugar', n, { value: Math.round((n < 8 ? 168 : 192) + wobble(n, 16)), when: 'after_food' }));
    if (n % 10 === 0) e.vitals.push(weight(n, +(77.6 - (30 - n) * 0.02 + wobble(n, 0.3)).toFixed(1)));
    if (n % 2) e.exercise.push(exercise(n, 10));
  }
  e.sideEffects.push(effect(3, 'Glimepiride', 'क्या हाथ काँपते हैं या पसीना आता है?', 'yes'));
  e.labs.push(
    lab(160, 'Sugar check', [test('HbA1c', 9.1, '%', 4, 5.6), test('Fasting glucose', 176, 'mg/dL', 70, 99), test('Creatinine', 0.9, 'mg/dL', 0.6, 1.3)], 'Sugar is high. Diet and walking first, review in two months.'),
    lab(70, 'Sugar check', [test('HbA1c', 8.9, '%', 4, 5.6), test('Fasting glucose', 168, 'mg/dL', 70, 99), test('Creatinine', 0.9, 'mg/dL', 0.6, 1.3)], 'Still high. I will review the medicines at the next visit.'),
    sugarLabPending(),
  );
  e.notes.push(note(160, 'Sugar is high. Diet and walking first, review in two months.'), note(7, 'Sugar is still above target. Adding Glimepiride 1 mg in the morning. Tell us if hands shake or you sweat.'));
  e.followups.push(appt('Sugar and kidney review', 0, '11:15', 'upcoming', { type: 'review', note: 'Bring the sugar diary and the new report.' }), appt('Diabetic foot check', 2, '12:00'), appt('Eye check-up', 45, '10:00', 'upcoming', { type: 'test' }), appt('Doctor visit', -7, '11:00', 'done'), appt('Doctor visit', -70, '10:30', 'done'));
  e.instructions.push(
    instr(3, 'Keep sugar or a sweet biscuit in your pocket when you walk. Sit down and tell us if your hands shake or you sweat.', { ref: ['flag', 'Glimepiride side effect'] }),
    instr(5, 'Check fasting sugar every morning for two weeks and write it down.'),
    instr(7, 'Look at both feet every night for cuts or blisters.', { done: 4 }),
    instr(30, 'Walk 20 minutes after dinner.', { done: 20 }),
  );
  e.memories.push(memory(11, 6, 'hi', 'बच्चों को साइकिल सिखाते समय मैं खुद गिर गया था और सब हँस पड़े।', 'साइकिल की सीख', 'अपने बेटे को साइकिल सिखाते समय मैं खुद गिर पड़ा। सब हँस पड़े और मैं भी बहुत हँसा। वो दिन मेरी सबसे प्यारी यादों में है।'));
  story(e, {
    log: [[900, 'doctor', 'added', 'Metformin 500 mg', '1 tablet, 09:00 and 21:00'], [7, 'doctor', 'added', 'Glimepiride 1 mg', '1 tablet, 09:00'], [50, 'family', 'changed', 'Metformin 500 mg', 'reminder time adjusted']],
    visits: [[7, 'Sugar above target. Added Glimepiride 1 mg. Side-effect questions in the daily call.'], [70, 'Sugar high. Diet and walking. Review in two months.']],
    say: [[5, 'doctor', 'Please upload the latest sugar and kidney report when it is ready.'], [3, 'family', 'Imran: Abba said his hands were shaking this morning and he was sweating.'], [3, 'doctor', 'Instruction: Keep sugar or a sweet biscuit in your pocket when you walk. Sit down and tell us if your hands shake or you sweat.'], [1, 'family', 'Imran: the new report is uploaded. He felt thirsty at night.']],
  });
  alertAt(db, e, 3, '09:40', 'high', 'effect', '🩹 Hello Health: Abdul Karim answered "yes" to a side-effect question about Glimepiride (hands shaking or sweating). Please tell the doctor. Do not stop the medicine without asking.');
  return e;
}

// 6. Rheumatoid arthritis and thyroid; doing well. English speaker with a rich memory book. Visit today at 12:00.
function lakshmiIyer(db) {
  const e = base({
    name: 'Lakshmi Iyer', age: 76, town: 'Chennai', lang: 'en', phone: '+919820000061', level: 'standing',
    profile: { bloodGroup: 'A-', allergies: 'Ibuprofen', conditions: 'Rheumatoid arthritis, hypothyroidism' },
    contacts: [contact('Ramesh (son, in Bengaluru)', 'family', '+919820000062', true), contact('Dr. Meera Iyer', 'doctor', '+919820000063', true)],
    meds: [med('Thyroxine 50 mcg', 'thyroxine', ['07:00'], 'for the thyroid', 'tiny white', { food: 'before_food' }), med('Calcium 500 mg', 'calcium', ['13:00'], 'for bones', 'big white', { food: 'after_food' }), med('Paracetamol 650 mg', 'paracetamol', [], 'for pain when needed', 'white capsule-shaped', { days: 0 })],
  });
  for (let n = 29; n >= 1; n--) {
    db.calls.push(mkCall(e, n, '07:00', n === 13 ? 'missed' : 'taken', { features: { w: 6.2 + wobble(n, 0.8), rep: 0, hes: 0 } }));
    e.moods.push(mood(n, n % 8 === 0 ? 3 : 5, 'good'));
    e.brain.push(brain(n, 'fruits', 3, 3));
    if (n % 7 !== 0) e.exercise.push(exercise(n, 10));
    if (n % 4 === 0) e.pains.push(pain(n, n % 8 === 0 ? 'knee' : 'back', n % 8 === 0 ? 3 : 2));
    if (n % 10 === 0) e.vitals.push(weight(n, +(61.2 + wobble(n, 0.3)).toFixed(1)));
    if (n % 3 === 0) e.vitals.push(vital('bp', n, { sys: Math.round(126 + wobble(n, 5)), dia: Math.round(78 + wobble(n, 3)) }));
  }
  e.pains.push(pain(2, 'back', 4));
  e.labs.push(
    lab(160, 'Thyroid check', [test('TSH', 6.8, 'mIU/L', 0.4, 4), test('Vitamin D', 24, 'ng/mL', 30, 100), test('Calcium', 9.0, 'mg/dL', 8.5, 10.5)], 'TSH is high. Starting Thyroxine 25 mcg.'),
    lab(95, 'Thyroid check', [test('TSH', 4.6, 'mIU/L', 0.4, 4), test('Vitamin D', 28, 'ng/mL', 30, 100), test('Calcium', 9.2, 'mg/dL', 8.5, 10.5)], 'TSH is a little high. Raising Thyroxine to 50 mcg.'),
    lab(35, 'Thyroid check', [test('TSH', 3.8, 'mIU/L', 0.4, 4), test('Vitamin D', 31, 'ng/mL', 30, 100), test('Calcium', 9.3, 'mg/dL', 8.5, 10.5)], 'Better. Continue the same dose and recheck in 6 weeks.'),
    lab(5, 'Thyroid check', [test('TSH', 3.0, 'mIU/L', 0.4, 4), test('Vitamin D', 34, 'ng/mL', 30, 100), test('Calcium', 9.4, 'mg/dL', 8.5, 10.5)], 'Thyroid is in the usual range now. Continue the same dose.'),
  );
  e.notes.push(note(95, 'TSH is a little high. Raising Thyroxine to 50 mcg.'), note(5, 'Thyroid is in the usual range now. Continue the same dose.'));
  e.followups.push(appt('Physiotherapy check', 0, '12:00', 'upcoming', { type: 'visit', note: 'Knee and back exercises.' }), appt('Physiotherapy session', 3, '16:00'), appt('Thyroid test', 90, '08:00', 'upcoming', { type: 'test' }), appt('Doctor visit', -9, '11:30', 'done'), appt('Doctor visit', -40, '11:00', 'done'));
  e.instructions.push(
    instr(6, 'Keep a short pain diary on the days the knee or back hurts.'),
    instr(9, 'Gentle stretching for 10 minutes every morning.', { done: 3 }),
    instr(95, 'Take Thyroxine on an empty stomach, 30 minutes before tea or breakfast.', { done: 90, ref: ['lab', 'Thyroid check'] }),
    instr(40, 'Continue the physiotherapy exercises three times a week.', { done: 30 }),
  );
  e.questions.push({ id: newId(), at: atTime(daysAgo(2), '19:00'), text: 'Is swimming safe for her knees?', demo: true });
  e.memories.push(
    memory(28, 0, 'en', 'I grew up in a house in Mylapore with a big courtyard and a jasmine tree.', 'The house in Mylapore', 'I grew up in a house in Mylapore with a big courtyard and a jasmine tree. Every morning my grandmother made kolams at the door.'),
    memory(24, 1, 'en', 'It was a three-day wedding, I wore a nine-yard silk saree.', 'My wedding', 'My wedding went on for three days. I wore a nine-yard silk saree in deep maroon and my husband forgot the words of a mantra.'),
    memory(19, 2, 'en', 'Pongal, because the whole family cooks together in the open.', 'Pongal at home', 'Pongal is my favourite. The whole family cooks together in the open courtyard and the first rice that boils over means good luck.'),
    memory(14, 5, 'en', 'Lemon rice. I temper it with mustard, curry leaves and roasted peanuts.', 'My lemon rice', 'My lemon rice is famous in the family. Mustard, curry leaves, a few roasted peanuts, and turmeric, never too sour.'),
    memory(9, 9, 'en', 'Kurai Onrum Illai, sung by M. S. Subbulakshmi.', 'The song I still love', 'Kurai Onrum Illai, sung by M. S. Subbulakshmi. I have heard it a thousand times and it still makes me feel safe.'),
    memory(4, 7, 'en', 'Learn something new every year, however small.', 'Advice for my grandchildren', 'Learn something new every year, however small. I learnt to use a smartphone at 74, and it brought my grandchildren closer.'),
  );
  story(e, {
    log: [[160, 'doctor', 'added', 'Thyroxine 25 mcg', '1 tablet, 07:00'], [95, 'doctor', 'changed', 'Thyroxine 50 mcg', 'dose 25 mcg → 50 mcg'], [400, 'doctor', 'added', 'Calcium 500 mg', '1 tablet, 13:00'], [30, 'family', 'changed', 'Calcium 500 mg', 'moved to after lunch']],
    visits: [[9, 'Walking well after physiotherapy. Thyroid settling. Continue the same plan.'], [40, 'TSH slowly improving. Joint pain manageable with paracetamol when needed.']],
    say: [[12, 'family', 'Ramesh: she is walking well after the physiotherapy. Anything else we should try?'], [11, 'doctor', 'Gentle stretching in the morning is enough for now. Continue the physiotherapy.'], [2, 'family', 'Ramesh: Amma had a strong backache on Thursday. It settled with rest and paracetamol. She also asked about swimming.'], [1, 'doctor', 'Glad it settled. We will look at it at the physiotherapy check today.']],
  });
  const a = alertAt(db, e, 2, '16:40', 'high', 'pain', '🩹 Hello Health: Lakshmi Iyer reported strong pain (4 of 5) in the back. Please check on them.');
  e.reviews.push({ key: `alert:${a.id}`, at: atTime(daysAgo(1), '09:10'), note: 'Called Ramesh. Settled with rest and paracetamol. Reviewing at the physiotherapy visit.', demo: true });
  return e;
}

export function removeDemo(db) {
  db.elders = db.elders.filter((e) => !e.demo);
  for (const e of db.elders) {
    for (const k of ['vitals', 'labs', 'followups', 'pains', 'moods', 'memories', 'brain', 'exercise', 'sideEffects', 'notes', 'questions', 'medLog', 'messages', 'visits', 'reviews', 'instructions']) e[k] = e[k].filter((x) => !x.demo);
    e.weatherOverride = e.weatherOverride === 'hot' && e.demo ? '' : e.weatherOverride;
  }
  db.calls = db.calls.filter((c) => !c.demo);
  db.alerts = db.alerts.filter((a) => !a.demo);
}
