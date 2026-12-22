// Everything the family portal and the doctor portal use.
import { normLang, isLang, langName } from '../lib/langs.js';
import express from 'express';
import multer from 'multer';
import QRCode from 'qrcode';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { db, save, newId, newElder, elderOf, firstElder, callsOf, ensureCodes, putUpload, getUpload, deleteUpload, encryptionOn, RETENTION_DAYS } from '../lib/store.js';
import { aiReady, parsePrescription, parseLab } from '../lib/claude.js';
import { phoneReady, whatsappReady, telegramReady } from '../lib/twilio.js';
import { computeStats, reportText, visitPrep, today } from '../lib/stats.js';
import { explainLab } from '../lib/labGlossary.js';
import { checkDuplicates } from '../lib/meds.js';
import { addVital } from '../lib/records.js';
import { notify, notifyDoctors } from '../lib/alerts.js';
import { audit } from '../lib/audit.js';
import { failed, succeeded, isLocked, codesLocked } from '../lib/guard.js';
import { CITIES, refreshWeather } from '../lib/weather.js';
import { addDemo, addDemoPeople, removeDemo, refreshDemoIfStale, topUpToday, ensureDemo } from '../lib/demo.js';
import { roleOf, isDemo, demoEnabled, startDemoSession, needFamily, needDoctor, openRead, withElder, limit, text, TIME, DATE, same } from '../lib/auth.js';

const env = process.env;
export const router = express.Router();

const masked = (phone) => (phone ? `••••${phone.slice(-3)}` : '');
const ROLES = ['family', 'neighbour', 'doctor'];

function publicElder(e, role) {
  const staff = role === 'family' || role === 'doctor';
  return {
    id: e.id, name: e.name, lang: e.lang, age: e.age, town: e.town, level: e.level, exercisePlan: e.exercisePlan, demo: Boolean(e.demo), consent: e.consent,
    profile: e.profile, ranges: e.ranges, meds: e.meds, followups: e.followups, instructions: e.instructions.slice(-30), notes: e.notes.slice(-5), questions: e.questions,
    pains: e.pains.slice(-20), memories: e.memories, brain: e.brain.slice(-30), sideEffects: e.sideEffects.slice(-10),
    weatherOverride: e.weatherOverride || '',
    messages: staff ? e.messages.slice(-40) : [],
    medLog: staff ? e.medLog.slice(-40) : [],
    visits: staff ? e.visits.slice(-5) : [],
    phone: role ? e.phone : masked(e.phone),
    contacts: role ? e.contacts : e.contacts.map((c) => ({ name: c.name, role: c.role })),
    code: staff ? e.code : '',
    links: staff ? { elder: `/elder.html?e=${e.id}&t=${e.token}`, card: `/card.html?t=${e.cardToken}` } : null,
  };
}

const ready = () => ({ ai: aiReady(), phone: phoneReady(), whatsapp: whatsappReady(), telegram: telegramReady() });

router.get('/state', openRead, (req, res) => {
  const role = roleOf(req);
  const sample = isDemo(req);
  const elder = elderOf(req.query.elder) || (sample ? db.elders.find((e) => e.demo) : null) || firstElder();
  const calls = callsOf(elder);
  const labs = elder.labs.slice().sort((a, b) => a.date.localeCompare(b.date));
  res.json({
    role,
    elders: db.elders.filter((e) => !sample || e.demo).map((e) => ({ id: e.id, name: e.name, demo: Boolean(e.demo) })),
    elder: publicElder(elder, role),
    // The doctor sees summaries and flags, never the calls themselves. Emergencies still show as alert text.
    calls: role === 'doctor' ? [] : calls.slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30),
    alerts: db.alerts.filter((a) => a.elderId === elder.id && (role !== 'doctor' || a.severity === 'high' || a.severity === 'urgent')).slice(-12).reverse(),
    stats: computeStats(elder, calls),
    labs: labs.filter((l) => l.status === 'confirmed').map(explainLab),
    pendingLabs: role === 'family' || role === 'doctor' ? labs.filter((l) => l.status === 'pending') : [],
    pendingCount: labs.filter((l) => l.status === 'pending').length,
    ready: ready(),
  });
});

// ---- sign-in ----
// Each portal has its own PIN. A PIN only works for the portal it belongs to.
router.post('/login', limit(60), (req, res) => {
  if (isLocked(req.ip)) return res.status(429).json({ error: 'Too many wrong tries. Please wait 15 minutes.' });
  const role = String(req.body.role || '');
  const wanted = { family: env.APP_PIN, doctor: env.DOCTOR_PIN }[role];
  if (!wanted) return res.status(400).json({ error: 'This sign-in is not set up yet. Add its PIN to the .env file.' });
  if (!same(req.body.pin, wanted)) { failed(req.ip, 'pin'); return res.status(401).json({ error: 'That PIN is not right' }); }
  succeeded(req.ip);
  audit(req, `signed in as ${role}`, null);
  save();
  res.json({ ok: true, role });
});

// An older person signs in with their own 4-digit code (turn this off with ELDER_CODE_LOGIN=0; the personal link still works).
router.post('/elder-login', limit(60), (req, res) => {
  if (env.ELDER_CODE_LOGIN === '0') return res.status(403).json({ error: 'Please use the link your family sent you.' });
  if (isLocked(req.ip) || codesLocked()) return res.status(429).json({ error: 'Too many wrong tries. Please wait 15 minutes.' });
  const code = String(req.body.code || '').trim();
  const e = /^\d{4}$/.test(code) ? db.elders.find((x) => same(code, x.code)) : null;
  if (!e) { failed(req.ip, 'code'); return res.status(401).json({ error: 'That code is not right. Ask your family for your 4-digit code.' }); }
  succeeded(req.ip);
  res.json({ ok: true, id: e.id, token: e.token, name: e.name, lang: e.lang });
});

// One click, no PIN: a demo sign-in that is fenced in to the sample people (see demoScope in lib/auth.js).
const DEMO_START = { family: 'Savitri Devi', doctor: 'Savitri Devi', elder: 'Savitri Devi' };
router.post('/demo-login', limit(40), (req, res) => {
  if (!demoEnabled()) return res.status(400).json({ error: 'The demo is turned off on this server' });
  const role = String(req.body.role || '');
  if (!DEMO_START[role]) return res.status(400).json({ error: 'Choose who you want to try' });
  if (!db.elders.some((e) => e.demo)) { addDemoPeople(db); ensureCodes(); save(); }
  else if (refreshDemoIfStale(db)) { ensureCodes(); save(); }
  if (topUpToday(db)) save();
  const start = db.elders.find((e) => e.demo && e.name === DEMO_START[role]) || db.elders.find((e) => e.demo);
  if (role === 'elder') return res.json({ ok: true, id: start.id, token: start.token, name: start.name, lang: start.lang });
  res.json({ ok: true, role, pin: startDemoSession(role), elder: start.id });
});

// A demo visitor can put the sample people back to how they started (this is the only thing that does).
router.post('/demo-reset', limit(10), (req, res) => {
  if (!isDemo(req)) return res.status(403).json({ error: 'Only the demo can be restarted' });
  refreshDemoIfStale(db, true); topUpToday(db);
  ensureCodes();
  save();
  res.json({ ok: true });
});

// What the sign-in page may say about itself (never a PIN, unless DEMO_HINTS=1 for a judged demo).
router.get('/login-info', (req, res) => {
  const hints = env.DEMO_HINTS === '1';
  res.json({
    ready: { family: Boolean(env.APP_PIN), doctor: Boolean(env.DOCTOR_PIN) },
    demo: demoEnabled(),
    hints: hints ? { family: env.APP_PIN, doctor: env.DOCTOR_PIN, elders: db.elders.map((e) => ({ name: e.name, code: e.code, demo: Boolean(e.demo) })) } : null,
  });
});

// ---- people ----
router.post('/elders', needFamily, (req, res) => {
  const name = text(req.body.name, 40);
  if (!name) return res.status(400).json({ error: 'Enter a name' });
  const e = newElder({ name, lang: normLang(req.body.lang), town: CITIES[req.body.town] ? req.body.town : '' });
  db.elders.push(e);
  ensureCodes();
  save();
  res.json({ id: e.id });
});

// Erase a person completely: their record, every call, alert and uploaded scan. This cannot be undone.
router.delete('/elders/:id', needFamily, withElder, (req, res) => {
  if (db.elders.length < 2) return res.status(400).json({ error: 'Keep at least one person' });
  for (const l of req.elder.labs) deleteUpload(l.image);
  audit(req, 'erased a person and all their data', req.elder);
  db.elders = db.elders.filter((e) => e.id !== req.elder.id);
  db.calls = db.calls.filter((c) => c.elderId !== req.elder.id);
  db.alerts = db.alerts.filter((a) => a.elderId !== req.elder.id);
  db.feedback = db.feedback.filter((f) => f.elderId !== req.elder.id);
  save();
  res.json({ ok: true });
});

// ---- consent, your data, activity ----
// Consent is written down: who agreed, when. Real phone calls to a person do not start without it.
router.put('/elders/:id/consent', needFamily, withElder, (req, res) => {
  const on = req.body.consent === true;
  req.elder.consent = on;
  req.elder.consentAt = on ? new Date().toISOString() : '';
  req.elder.consentBy = on ? text(req.body.by, 60) || (roleOf(req) === 'doctor' ? 'the doctor' : 'family') : '';
  audit(req, on ? 'recorded consent' : 'withdrew consent', req.elder);
  save();
  res.json({ ok: true, consent: on, consentAt: req.elder.consentAt, consentBy: req.elder.consentBy });
});

// Everything we hold about one person, as a file they can keep. Sign-in codes and links are left out.
router.get('/elders/:id/export', needFamily, withElder, (req, res) => {
  const { token, cardToken, code, ...person } = req.elder;
  const data = {
    exportedAt: new Date().toISOString(),
    note: 'Everything Hello Health holds about this person. Scanned report photos are not included in this file.',
    person,
    calls: callsOf(req.elder),
    alerts: db.alerts.filter((a) => a.elderId === req.elder.id),
    feedback: db.feedback.filter((f) => f.elderId === req.elder.id),
  };
  audit(req, 'downloaded all data', req.elder);
  save();
  res.set({ 'Content-Disposition': `attachment; filename="hello-health-${req.elder.name.replace(/[^\w]+/g, '-').toLowerCase()}.json"`, 'Cache-Control': 'no-store' }).json(data);
});

// Remove the word-for-word text of every call for this person now (summaries and charts stay).
router.post('/elders/:id/purge-transcripts', needFamily, withElder, (req, res) => {
  let n = 0;
  for (const c of callsOf(req.elder)) if (c.transcript?.length) { c.transcript = []; c.purged = true; n++; }
  audit(req, `deleted the text of ${n} call(s)`, req.elder);
  save();
  res.json({ ok: true, calls: n });
});

// Who did what (never the content). Newest first.
router.get('/elders/:id/activity', needFamily, withElder, (req, res) => {
  res.json({ activity: db.audit.filter((a) => a.elderId === req.elder.id).slice(-60).reverse(), retentionDays: RETENTION_DAYS, encrypted: encryptionOn() });
});

// A short rating and comment from whoever is using it, kept with the person it is about.
router.post('/feedback', limit(30), needFamily, (req, res) => {
  const rating = Math.round(Number(req.body.rating));
  if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ error: 'Choose 1 to 5 stars' });
  const e = elderOf(req.body.elder) || null;
  db.feedback.push({ id: newId(), at: new Date().toISOString(), elderId: e?.id || '', from: roleOf(req), demo: isDemo(req) || Boolean(e?.demo), rating, comment: text(req.body.comment, 300) });
  save();
  res.json({ ok: true });
});

router.put('/elders/:id/profile', needFamily, withElder, (req, res) => {
  const e = req.elder;
  const b = req.body;
  const was = { name: e.name, age: e.age, lang: e.lang, town: e.town, level: e.level, phone: e.phone, profile: { ...e.profile }, contacts: JSON.stringify(e.contacts) };
  const name = text(b.name, 40);
  if (name) e.name = name;
  if (isLang(b.lang)) e.lang = b.lang;
  if (b.age === '' || b.age === null) e.age = null;
  else if (Number.isInteger(Number(b.age)) && Number(b.age) >= 1 && Number(b.age) <= 120) e.age = Number(b.age);
  if (b.town === '' || CITIES[b.town]) { e.town = b.town || ''; if (e.town) refreshWeather(e.town); }
  if (['seated', 'standing'].includes(b.level)) e.level = b.level;
  if (b.profile) e.profile = { bloodGroup: text(b.profile.bloodGroup, 6), allergies: text(b.profile.allergies, 120), conditions: text(b.profile.conditions, 160) };
  const phone = text(b.phone, 20).replace(/[\s-]/g, '');
  if (roleOf(req) && b.phone !== undefined && (phone === '' || /^\+\d{8,15}$/.test(phone))) e.phone = phone;
  if (Array.isArray(b.contacts)) {
    e.contacts = b.contacts.slice(0, 6).map((c) => ({
      name: text(c.name, 40),
      role: ROLES.includes(c.role) ? c.role : 'family',
      phone: text(c.phone, 20).replace(/[\s-]/g, ''),
      onCard: Boolean(c.onCard),
      telegramChatId: /^-?\d{5,15}$/.test(text(c.telegramChatId, 20)) ? text(c.telegramChatId, 20) : '',
    })).filter((c) => c.name);
  }
  // The doctor sees what the family changed about the person.
  if (roleOf(req) !== 'doctor') {
    const said = [];
    if (e.name !== was.name) said.push(`name is now ${e.name}`);
    if (e.age !== was.age) said.push(`age is now ${e.age ?? 'blank'}`);
    if (e.lang !== was.lang) said.push(`calls now in ${langName(e.lang)}`);
    if (e.town !== was.town) said.push(`town is now ${e.town || 'blank'}`);
    if (e.level !== was.level) said.push(`exercise level: ${e.level}`);
    if (e.phone !== was.phone) said.push('changed the phone number');
    if ((e.profile.allergies || '') !== (was.profile.allergies || '')) said.push(`allergies: ${e.profile.allergies || 'none'}`);
    if ((e.profile.conditions || '') !== (was.profile.conditions || '')) said.push(`conditions: ${e.profile.conditions || 'none'}`);
    if ((e.profile.bloodGroup || '') !== (was.profile.bloodGroup || '')) said.push(`blood group: ${e.profile.bloodGroup || 'blank'}`);
    if (JSON.stringify(e.contacts) !== was.contacts) said.push('changed the care circle');
    if (said.length) {
      e.familyLog = [...(e.familyLog || []), { id: newId(), at: new Date().toISOString(), text: `Updated details: ${said.join('; ')}` }].slice(-40);
      void notifyDoctors(e, `📝 Hello Health: the family updated ${e.name}'s details: ${said.join('; ')}`).catch(() => {});
    }
  }
  save();
  res.json({ ok: true });
});

// ---- medicines ----
const cleanMeds = (elder, list, role) => {
  const prev = new Map(elder.meds.map((m) => [m.name.toLowerCase(), m]));
  return (Array.isArray(list) ? list : []).slice(0, 20).map((m) => {
    const old = prev.get(text(m.name).toLowerCase());
    return {
      id: newId(),
      name: text(m.name),
      dose: text(m.dose) || '1 tablet',
      times: [...new Set((m.times || []).map((t) => text(t, 5)).filter((t) => TIME.test(t)))].sort(),
      food: ['before_food', 'after_food', 'with_food'].includes(m.food) ? m.food : 'any',
      days: Math.max(0, parseInt(m.days, 10) || 0),
      looks: text(m.looks, 40),
      salt: text(m.salt, 40).toLowerCase(),
      // Only a doctor writes "what is this medicine for". A family edit keeps what the doctor wrote.
      purpose: role === 'doctor' ? text(m.purpose, 60) : old?.purpose || '',
      startDate: old?.startDate || today(),
    };
  }).filter((m) => m.name);
};

// Who changed which medicine, and when.
function logMedChanges(elder, before, after, by) {
  const key = (m) => m.name.toLowerCase();
  const old = new Map(before.map((m) => [key(m), m]));
  const now = new Map(after.map((m) => [key(m), m]));
  const log = (action, name, detail = '') => elder.medLog.push({ id: newId(), at: new Date().toISOString(), by, action, name, detail });
  for (const [k, m] of now) {
    const o = old.get(k);
    if (!o) { log('added', m.name, `${m.dose}, ${m.times.join(', ')}`); continue; }
    const diff = [];
    if (o.dose !== m.dose) diff.push(`dose ${o.dose} → ${m.dose}`);
    if (o.times.join() !== m.times.join()) diff.push(`times ${o.times.join(', ')} → ${m.times.join(', ')}`);
    if (o.food !== m.food) diff.push('food instruction');
    if ((o.purpose || '') !== (m.purpose || '')) diff.push('purpose');
    if (diff.length) log('changed', m.name, diff.join('; '));
  }
  for (const [k, o] of old) if (!now.has(k)) log('removed', o.name);
  elder.medLog = elder.medLog.slice(-100);
}

router.put('/elders/:id/schedule', needFamily, withElder, (req, res) => {
  const before = req.elder.meds;
  req.elder.meds = cleanMeds(req.elder, req.body.meds, roleOf(req));
  logMedChanges(req.elder, before, req.elder.meds, roleOf(req) === 'doctor' ? 'doctor' : 'family');
  save();
  res.json({ ok: true, duplicates: checkDuplicates(req.elder.meds) });
});

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const IMAGES = ['image/jpeg', 'image/png', 'image/webp'];

// A draft only. Nothing is scheduled until a person checks it and saves.
router.post('/prescription', limit(10), needFamily, upload.single('photo'), async (req, res) => {
  if (!aiReady()) return res.status(503).json({ error: 'Photo reading needs an AI key. You can type the medicines in.' });
  const type = req.file?.mimetype;
  if (!IMAGES.includes(type)) return res.status(400).json({ error: 'Upload a JPG, PNG or WEBP photo' });
  try {
    const medicines = await parsePrescription(req.file.buffer, type);
    const e = elderOf(req.query.elder);
    // A medicine that is already on the schedule (same name) is the same line again, not a duplicate to warn about.
    const have = new Set((e?.meds || []).map((m) => m.name.toLowerCase()));
    const fresh = medicines.filter((m) => !have.has(String(m.name).toLowerCase()));
    res.json({ medicines, duplicates: e ? checkDuplicates([...e.meds, ...fresh]) : checkDuplicates(medicines) });
  } catch (err) {
    console.error('Prescription parse failed:', err.message);
    res.status(502).json({ error: 'Could not read the photo. Try again or type the medicines in.' });
  }
});

// ---- vitals (entered by family or doctor, never by the elder) ----
router.post('/elders/:id/vitals', needFamily, withElder, async (req, res) => {
  try {
    const { entry, out } = await addVital(req.elder, req.body, roleOf(req));
    res.json({ ok: true, entry, out });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/elders/:id/vitals/:vid', needFamily, withElder, (req, res) => {
  req.elder.vitals = req.elder.vitals.filter((v) => v.id !== req.params.vid);
  save();
  res.json({ ok: true });
});

router.put('/elders/:id/ranges', needDoctor, withElder, (req, res) => {
  const n = (v, lo, hi, fallback) => (Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : fallback);
  const b = req.body.bp || {};
  const s = req.body.sugar || {};
  const cur = req.elder.ranges;
  req.elder.ranges = {
    bp: { sysMax: n(b.sysMax, 90, 250, cur.bp.sysMax), diaMax: n(b.diaMax, 50, 150, cur.bp.diaMax), sysMin: n(b.sysMin, 60, 140, cur.bp.sysMin), diaMin: n(b.diaMin, 30, 100, cur.bp.diaMin) },
    sugar: { fastingMax: n(s.fastingMax, 80, 400, cur.sugar.fastingMax), afterMax: n(s.afterMax, 100, 500, cur.sugar.afterMax), min: n(s.min, 40, 100, cur.sugar.min) },
  };
  save();
  res.json({ ok: true });
});

// ---- lab reports: anyone with a PIN can add a photo; only the doctor confirms the numbers ----
router.post('/elders/:id/labs/upload', limit(10), needFamily, withElder, upload.single('photo'), async (req, res) => {
  if (!aiReady()) return res.status(503).json({ error: 'Photo reading needs an AI key. The doctor can type the values in.' });
  const type = req.file?.mimetype;
  if (!IMAGES.includes(type)) return res.status(400).json({ error: 'Upload a JPG, PNG or WEBP photo' });
  try {
    const draft = await parseLab(req.file.buffer, type);
    if (!draft.tests.length) return res.status(422).json({ error: 'No test results found in this photo' });
    const id = newId();
    const file = `${id}.${type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg'}`;
    putUpload(file, req.file.buffer);
    const now = new Date().toISOString();
    const lab = { id, at: now, readAt: now, date: draft.date || today(), title: draft.title || 'Lab report', status: 'pending', tests: draft.tests, note: '', source: 'scan', image: file, by: roleOf(req) || 'family' };
    req.elder.labs.push(lab);
    save();
    res.json({ lab });
  } catch (err) {
    console.error('Lab parse failed:', err.message);
    res.status(502).json({ error: 'Could not read the report. Try again, or the doctor can type the values in.' });
  }
});

const cleanTests = (list) =>
  (Array.isArray(list) ? list : []).slice(0, 60).map((t) => {
    const num = (v) => (v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) ? '' : Number(v));
    return { name: text(t.name, 60), value: Number(t.value), unit: text(t.unit, 14), low: num(t.low), high: num(t.high) };
  }).filter((t) => t.name && Number.isFinite(t.value));

// Add a report by typing it in (doctor), or confirm a pending one after checking every value.
router.post('/elders/:id/labs', needDoctor, withElder, async (req, res) => {
  const tests = cleanTests(req.body.tests);
  if (!tests.length) return res.status(400).json({ error: 'Add at least one test with a value' });
  const lab = { id: newId(), at: new Date().toISOString(), date: DATE.test(req.body.date) ? req.body.date : today(), title: text(req.body.title, 60) || 'Lab report', status: 'confirmed', tests, note: text(req.body.note, 300), by: 'doctor', source: 'typed', confirmedAt: new Date().toISOString() };
  req.elder.labs.push(lab);
  save();
  notify(req.elder, `🧪 Hello Health: a new lab report "${lab.title}" was added for ${req.elder.name}. See the Body tab.`, { kind: 'lab' });
  res.json({ ok: true, lab });
});

router.put('/elders/:id/labs/:lid', needDoctor, withElder, (req, res) => {
  const lab = req.elder.labs.find((l) => l.id === req.params.lid);
  if (!lab) return res.status(404).json({ error: 'Report not found' });
  const tests = cleanTests(req.body.tests);
  if (!tests.length) return res.status(400).json({ error: 'Add at least one test with a value' });
  const wasPending = lab.status === 'pending';
  Object.assign(lab, { tests, title: text(req.body.title, 60) || lab.title, date: DATE.test(req.body.date) ? req.body.date : lab.date, note: text(req.body.note, 300), status: 'confirmed', by: 'doctor', confirmedAt: new Date().toISOString() });
  save();
  if (wasPending) notify(req.elder, `🧪 Hello Health: the doctor confirmed the lab report "${lab.title}" for ${req.elder.name}. See the Body tab.`, { kind: 'lab' });
  res.json({ ok: true });
});

// The scanned copy of a report, for the doctor and the family only (never the patient's own link).
router.get('/elders/:id/labs/:lid/image', needFamily, withElder, (req, res) => {
  const lab = req.elder.labs.find((l) => l.id === req.params.lid);
  if (!lab?.image) return res.status(404).json({ error: 'There is no scan for this report' });
  // Sample people keep their scans in the samples folder; real uploads live next to the data file.
  const sample = /^sample:([\w.-]+)$/.exec(lab.image);
  const type = { png: 'image/png', webp: 'image/webp' }[lab.image.split('.').pop()] || 'image/jpeg';
  try {
    const bytes = sample ? fs.readFileSync(new URL(`../samples/${sample[1]}`, import.meta.url)) : getUpload(lab.image);
    audit(req, 'viewed a lab scan', req.elder);
    res.set({ 'Cache-Control': 'private, no-store', 'Content-Type': sample ? 'image/png' : type }).send(bytes);
  } catch {
    res.status(404).json({ error: 'The scan file is missing' });
  }
});

router.delete('/elders/:id/labs/:lid', needDoctor, withElder, (req, res) => {
  deleteUpload(req.elder.labs.find((l) => l.id === req.params.lid)?.image);
  req.elder.labs = req.elder.labs.filter((l) => l.id !== req.params.lid);
  save();
  res.json({ ok: true });
});

// ---- check-ups, doctor notes, questions for the doctor ----
router.post('/elders/:id/followups', needFamily, withElder, (req, res) => {
  const what = text(req.body.what, 60);
  if (!what || !DATE.test(req.body.date)) return res.status(400).json({ error: 'Enter what it is and a date' });
  req.elder.followups.push({ id: newId(), what, date: req.body.date, at: new Date().toISOString(), by: 'family' });
  save();
  res.json({ ok: true });
});
router.delete('/elders/:id/followups/:fid', needFamily, withElder, (req, res) => {
  req.elder.followups = req.elder.followups.filter((f) => f.id !== req.params.fid);
  save();
  res.json({ ok: true });
});

router.post('/elders/:id/notes', needDoctor, withElder, (req, res) => {
  const t = text(req.body.text, 300);
  if (!t) return res.status(400).json({ error: 'Write a note first' });
  req.elder.notes.push({ id: newId(), at: new Date().toISOString(), text: t, by: 'doctor' });
  save();
  notify(req.elder, `📝 Hello Health: a note from the doctor for ${req.elder.name}:\n${t}`, { kind: 'note' });
  res.json({ ok: true });
});

router.post('/elders/:id/questions', needFamily, withElder, (req, res) => {
  const t = text(req.body.text, 160);
  if (!t) return res.status(400).json({ error: 'Write the question first' });
  req.elder.questions.push({ id: newId(), at: new Date().toISOString(), text: t });
  save();
  res.json({ ok: true });
});
router.delete('/elders/:id/questions/:qid', needFamily, withElder, (req, res) => {
  req.elder.questions = req.elder.questions.filter((q) => q.id !== req.params.qid);
  save();
  res.json({ ok: true });
});

router.put('/elders/:id/memories/:mid', needFamily, withElder, (req, res) => {
  const m = req.elder.memories.find((x) => x.id === req.params.mid);
  if (!m) return res.status(404).json({ error: 'Memory not found' });
  m.title = text(req.body.title, 80);
  m.chapter = text(req.body.chapter, 600);
  save();
  res.json({ ok: true });
});

// ---- reports and summaries ----
router.get('/elders/:id/visit', needFamily, withElder, (req, res) => res.json(visitPrep(req.elder, callsOf(req.elder))));

router.post('/elders/:id/report', limit(6), needFamily, withElder, async (req, res) => {
  const body = reportText(req.elder, computeStats(req.elder, callsOf(req.elder)));
  const entry = await notify(req.elder, body, { kind: 'report' });
  entry.report = true;
  save();
  res.json({ text: body, delivery: entry.delivery });
});

router.post('/elders/:id/weather', needFamily, withElder, (req, res) => {
  req.elder.weatherOverride = ['hot', 'cold'].includes(req.body.override) ? req.body.override : '';
  save();
  res.json({ ok: true });
});

// ---- sample data for demos ----
router.post('/demo', needFamily, (req, res) => {
  addDemo(db, firstElder());
  ensureCodes();
  save();
  res.json({ ok: true });
});
router.delete('/demo', needFamily, (req, res) => {
  removeDemo(db);
  save();
  res.json({ ok: true });
});

// ---- public emergency card (read only, no PIN: it is meant for an ambulance crew or a neighbour) ----
const byCard = (token) => {
  if (process.env.VERCEL && !db.elders.some((e) => e.demo)) { ensureDemo(); ensureCodes(); save(); } // a hosted copy that has not built the sample people yet
  return db.elders.find((e) => same(token, e.cardToken));
};

router.get('/card/:token', (req, res) => {
  const e = byCard(req.params.token);
  if (!e) return res.status(404).json({ error: 'Card not found' });
  res.json({
    name: e.name, age: e.age, profile: e.profile,
    meds: e.meds.map((m) => ({ name: m.name, dose: m.dose, times: m.times })),
    contacts: e.contacts.filter((c) => c.onCard && c.phone).map((c) => ({ name: c.name, role: c.role, phone: c.phone })),
  });
});

router.get('/card/:token/qr.svg', async (req, res) => {
  const e = byCard(req.params.token);
  if (!e) return res.sendStatus(404);
  const base = (env.BASE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const svg = await QRCode.toString(`${base}/card.html?t=${e.cardToken}`, { type: 'svg', margin: 1, width: 220 });
  res.type('image/svg+xml').send(svg);
});

