// What the doctor's workspace adds: the work queue and inbox, appointments, instructions, charts over time, messages and the consultation page.
// The doctor sees summaries and flags, never call transcripts.
import express from 'express';
import { db, save, newId, callsOf } from '../lib/store.js';
import { workQueue, inboxFor } from '../lib/inbox.js';
import { computeStats, historySeries, visitPrep, dayKey, today, apptStatus } from '../lib/stats.js';
import { notify, notifyDoctors, familyNames } from '../lib/alerts.js';
import { LIBRARY, routine, planWorks, cleanIds } from '../lib/exercises.js';
import { roleOf, isDemo, needDoctor, needFamily, withElder, text, TIME, DATE } from '../lib/auth.js';

export const router = express.Router();
const DAY = 86_400_000;
const avg = (a) => (a.length ? a.reduce((n, x) => n + x, 0) / a.length : null);

// ---- the work queue (front screen) and the inbox ----
router.get('/doctor/today', needDoctor, (req, res) => {
  const sample = isDemo(req);
  const q = workQueue((e) => !sample || e.demo);
  const name = sample ? 'Dr. Meera Iyer' : process.env.DOCTOR_NAME || 'Doctor';
  res.json({ ...q, doctor: { name, clinic: sample ? 'Iyer Clinic, Varanasi' : process.env.CLINIC_NAME || '' } });
});

router.post('/doctor/reviews', needDoctor, (req, res) => {
  const e = db.elders.find((x) => x.id === req.body.elder);
  const key = text(req.body.key, 120);
  if (!e || !key) return res.status(400).json({ error: 'Choose an item to mark reviewed' });
  e.reviews = e.reviews.filter((r) => r.key !== key);
  e.reviews.push({ key, at: new Date().toISOString(), note: text(req.body.note, 160) });
  e.reviews = e.reviews.slice(-200);
  save();
  res.json({ ok: true });
});

router.post('/doctor/reviews/undo', needDoctor, (req, res) => {
  const e = db.elders.find((x) => x.id === req.body.elder);
  if (!e) return res.status(400).json({ error: 'Person not found' });
  e.reviews = e.reviews.filter((r) => r.key !== req.body.key);
  save();
  res.json({ ok: true });
});

// ---- exercises: the doctor takes movements out of a patient's daily routine or puts others in ----
// The list to choose from, and what today's routine is for this patient (with and without the doctor's changes).
router.get('/elders/:id/exercise-plan', needFamily, withElder, (req, res) => {
  const e = req.elder;
  const plan = e.exercisePlan || {};
  const level = ['seated', 'standing'].includes(req.query.level) ? req.query.level : e.level;
  const pick = (list) => list.map((x) => ({ id: x.id, anim: x.anim, level: x.level, seconds: x.seconds, name: x.name }));
  const day = new Date().getDay();
  res.json({
    level,
    plan: { add: plan.add || [], remove: plan.remove || [] },
    library: LIBRARY,
    base: pick(routine(level, day)), // today's routine before any change by the doctor
    today: pick(routine(level, day, plan)),
  });
});

router.put('/elders/:id/exercise-plan', needDoctor, withElder, async (req, res) => {
  const e = req.elder;
  const level = ['seated', 'standing'].includes(req.body.level) ? req.body.level : e.level;
  const remove = cleanIds(req.body.remove);
  const add = cleanIds(req.body.add).filter((id) => !remove.includes(id));
  if (!planWorks(level, { add, remove })) return res.status(400).json({ error: 'Keep at least one movement between the breathing parts' });
  const before = routine(e.level, new Date().getDay(), e.exercisePlan || {}).map((x) => x.id);
  e.level = level;
  e.exercisePlan = { add, remove, at: new Date().toISOString(), by: 'doctor' };
  const after = routine(e.level, new Date().getDay(), e.exercisePlan).map((x) => x.id);
  save();
  res.json({ ok: true, changed: before.join() !== after.join(), today: after.length });
});

// ---- history for the charts: 7, 30 or 90 days ----
router.get('/elders/:id/history', needFamily, withElder, (req, res) => {
  const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
  res.json(historySeries(req.elder, callsOf(req.elder), days));
});

// ---- appointments: the doctor sets them, the family can ask for one ----
const TYPES = ['visit', 'test', 'review'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const when = (a) => {
  const d = new Date(`${a.date}T12:00:00Z`);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${a.time ? `, ${a.time}` : ''}`;
};
const typeWord = { visit: 'visit', test: 'test', review: 'review' };

// Say something to the family: it goes in the thread and is sent as a message. Returns who it reaches.
async function tellFamily(elder, msgText, telegramText, kind = 'message') {
  const msg = { id: newId(), at: new Date().toISOString(), from: 'doctor', text: msgText };
  elder.messages.push(msg);
  elder.messages = elder.messages.slice(-100);
  save();
  const entry = await notify(elder, telegramText, { kind });
  msg.delivery = entry.delivery;
  save();
  return { delivery: entry.delivery, goesTo: familyNames(elder) };
}

const cleanAppt = (b) => ({
  what: text(b.what, 60),
  date: b.date,
  time: TIME.test(b.time || '') ? b.time : '',
  type: TYPES.includes(b.type) ? b.type : 'visit',
  note: text(b.note, 200),
});

router.post('/elders/:id/appointments', needFamily, withElder, async (req, res) => {
  const a = cleanAppt(req.body);
  if (!DATE.test(a.date || '') || a.date < today()) return res.status(400).json({ error: 'Choose a date that has not passed' });
  const doctor = roleOf(req) === 'doctor';
  a.what = a.what || (a.type === 'test' ? 'Test' : a.type === 'review' ? 'Review' : 'Doctor visit');
  const appt = { id: newId(), ...a, status: doctor ? 'upcoming' : 'requested', by: doctor ? 'doctor' : 'family', at: new Date().toISOString() };
  req.elder.followups.push(appt);
  save();
  if (!doctor) {
    const delivery = await notifyDoctors(req.elder, `📅 Hello Health: the family of ${req.elder.name} asked for an appointment: ${a.what} on ${when(a)}${a.note ? `. ${a.note}` : ''}`);
    return res.json({ ok: true, appointment: appt, delivery });
  }
  const out = await tellFamily(req.elder, `Next appointment: ${a.what}, ${when(a)}.${a.note ? ` ${a.note}` : ''}`, `📅 Hello Health: ${req.elder.name}'s next appointment is ${a.what} on ${when(a)}.${a.note ? `\n${a.note}` : ''}`, 'appointment');
  res.json({ ok: true, appointment: appt, ...out });
});

router.patch('/elders/:id/appointments/:aid', needDoctor, withElder, async (req, res) => {
  const a = req.elder.followups.find((x) => x.id === req.params.aid);
  if (!a) return res.status(404).json({ error: 'Appointment not found' });
  const before = { date: a.date, time: a.time || '', status: apptStatus(a) };
  const b = req.body;
  if (b.date !== undefined) { if (!DATE.test(b.date)) return res.status(400).json({ error: 'Choose a valid date' }); a.date = b.date; }
  if (b.time !== undefined) a.time = TIME.test(b.time) ? b.time : '';
  if (b.type !== undefined && TYPES.includes(b.type)) a.type = b.type;
  if (b.note !== undefined) a.note = text(b.note, 200);
  if (['upcoming', 'done', 'missed'].includes(b.status)) a.status = b.status;
  if (!a.by) a.by = 'doctor';
  save();
  const moved = a.date !== before.date || (a.time || '') !== before.time;
  let out = {};
  if (before.status === 'requested' && a.status === 'upcoming') {
    out = await tellFamily(req.elder, `Appointment confirmed: ${a.what}, ${when(a)}.`, `📅 Hello Health: the doctor confirmed ${req.elder.name}'s appointment: ${a.what} on ${when(a)}.`, 'appointment');
  } else if (moved && a.status === 'upcoming') {
    out = await tellFamily(req.elder, `Appointment moved: ${a.what} is now ${when(a)}.`, `📅 Hello Health: ${req.elder.name}'s appointment "${a.what}" is now on ${when(a)}.`, 'appointment');
  } else if (a.status === 'missed' && before.status !== 'missed') {
    out = await tellFamily(req.elder, `We missed ${req.elder.name} at the appointment on ${when(a)}. Please book another time.`, `📅 Hello Health: ${req.elder.name} did not come to the appointment on ${when(a)}. Please book another time.`, 'appointment');
  }
  res.json({ ok: true, ...out });
});

router.delete('/elders/:id/appointments/:aid', needDoctor, withElder, (req, res) => {
  req.elder.followups = req.elder.followups.filter((x) => x.id !== req.params.aid);
  save();
  res.json({ ok: true });
});

// ---- instructions: what the doctor asks the family to do; the family ticks them off ----
router.post('/elders/:id/instructions', needDoctor, withElder, async (req, res) => {
  const t = text(req.body.text, 200);
  if (!t) return res.status(400).json({ error: 'Write the instruction first' });
  const ref = req.body.ref?.label ? { type: text(req.body.ref.type, 20), label: text(req.body.ref.label, 80) } : undefined;
  const ins = { id: newId(), at: new Date().toISOString(), text: t, status: 'active', by: 'doctor', ...(ref ? { ref } : {}) };
  req.elder.instructions.push(ins);
  req.elder.instructions = req.elder.instructions.slice(-60);
  save();
  const out = await tellFamily(req.elder, `Instruction: ${t}`, `🩺 Hello Health: the doctor asked for ${req.elder.name}:\n${t}\nTick it in the family portal when it is done.`, 'instruction');
  res.json({ ok: true, instruction: ins, ...out });
});

router.post('/elders/:id/instructions/:iid/done', needFamily, withElder, (req, res) => {
  const i = req.elder.instructions.find((x) => x.id === req.params.iid);
  if (!i) return res.status(404).json({ error: 'Instruction not found' });
  const done = req.body.done !== false;
  i.status = done ? 'done' : 'active';
  if (done) { i.doneAt = new Date().toISOString(); i.doneBy = roleOf(req); } else { delete i.doneAt; delete i.doneBy; }
  save();
  res.json({ ok: true });
});

router.delete('/elders/:id/instructions/:iid', needDoctor, withElder, (req, res) => {
  req.elder.instructions = req.elder.instructions.filter((x) => x.id !== req.params.iid);
  save();
  res.json({ ok: true });
});

// ---- messages between the doctor and the family ----
router.get('/elders/:id/messages', needFamily, withElder, (req, res) => res.json({ messages: req.elder.messages.slice(-60), goesTo: familyNames(req.elder) }));

router.post('/elders/:id/messages', needFamily, withElder, async (req, res) => {
  const t = text(req.body.text, 300);
  if (!t) return res.status(400).json({ error: 'Write the message first' });
  const from = roleOf(req) === 'doctor' ? 'doctor' : 'family';
  const msg = { id: newId(), at: new Date().toISOString(), from, text: t };
  if (from === 'doctor' && req.body.toPatient) {
    msg.toPatient = true;
    req.elder.notes.push({ id: newId(), at: msg.at, text: t, by: 'doctor' });
  }
  req.elder.messages.push(msg);
  req.elder.messages = req.elder.messages.slice(-100);
  save();
  msg.delivery = from === 'doctor'
    ? (await notify(req.elder, `💬 Hello Health: the doctor wrote about ${req.elder.name}:\n${t}`, { kind: 'message' })).delivery
    : await notifyDoctors(req.elder, `💬 Hello Health: the family of ${req.elder.name} wrote:\n${t}`);
  save();
  res.json({ ok: true, delivery: msg.delivery });
});

// The doctor answers one of the family's questions. It shows next to the question and in the message thread.
router.post('/elders/:id/questions/:qid/answer', needDoctor, withElder, async (req, res) => {
  const q = req.elder.questions.find((x) => x.id === req.params.qid);
  const t = text(req.body.text, 300);
  if (!q) return res.status(404).json({ error: 'Question not found' });
  if (!t) return res.status(400).json({ error: 'Write the answer first' });
  q.answer = t;
  q.answeredAt = new Date().toISOString();
  req.elder.messages.push({ id: newId(), at: q.answeredAt, from: 'doctor', text: `Re: ${q.text}\n${t}`, replyTo: q.id });
  save();
  const entry = await notify(req.elder, `💬 Hello Health: the doctor answered your question about ${req.elder.name}.\n“${q.text}”\n${t}`, { kind: 'message' });
  res.json({ ok: true, delivery: entry.delivery });
});

// ---- consultation page: what changed since the last visit ----
function sinceLast(elder, calls) {
  const last = elder.visits[elder.visits.length - 1] || null;
  const from = last ? Date.parse(last.at) : Date.now() - 30 * DAY;
  const days = Math.min(90, Math.max(7, Math.ceil((Date.now() - from) / DAY)));
  const h = historySeries(elder, calls, days);
  const cut = dayKey(new Date(from));
  const after = (x) => Date.parse(x.at) > from;
  const doses = h.adherence.filter((d) => d.day >= cut);
  const total = doses.reduce((n, d) => n + d.total, 0);
  const taken = doses.reduce((n, d) => n + d.taken, 0);
  const vitals = elder.vitals.filter(after);
  const stats = computeStats(elder, calls);
  const moods = h.mood.filter((d) => d.day >= cut && d.mood !== null);
  const ex = h.exercise.filter((d) => d.day >= cut);
  return {
    from: new Date(from).toISOString(),
    lastVisit: last,
    adherence: total ? Math.round((100 * taken) / total) : null,
    doses: total,
    readings: vitals.filter((v) => v.kind !== 'weight').length,
    outOfRange: [...stats.vitals.bp, ...stats.vitals.sugar].filter((v) => v.out && after(v)).length,
    labs: elder.labs.filter((l) => l.status === 'confirmed' && after(l)).map((l) => l.title),
    sideEffects: elder.sideEffects.filter((x) => x.answer === 'yes' && after(x)).map((x) => x.medicine),
    mood: { avg: avg(moods.map((d) => d.mood)), lowDays: moods.filter((d) => d.mood <= 2).length, lonelyDays: h.mood.filter((d) => d.day >= cut && d.lonely).length },
    exercise: { days: ex.filter((d) => d.minutes >= 5).length, minutes: ex.reduce((n, d) => n + d.minutes, 0) },
    medChanges: elder.medLog.filter(after),
    flags: inboxFor(elder, stats).filter((i) => !i.reviewed),
  };
}

router.get('/elders/:id/consult', needDoctor, withElder, (req, res) => {
  const calls = callsOf(req.elder);
  res.json({ prep: visitPrep(req.elder, calls), since: sinceLast(req.elder, calls), messages: req.elder.messages.slice(-20), goesTo: familyNames(req.elder) });
});

// End of visit: one form. A note, the next appointment and instructions go to the family as ONE summary.
router.post('/elders/:id/visits', needDoctor, withElder, async (req, res) => {
  const e = req.elder;
  const note = text(req.body.note, 300);
  const now = new Date().toISOString();
  const lines = [];
  if (note) lines.push(note);

  let appt = null;
  if (req.body.next?.date) {
    const a = cleanAppt(req.body.next);
    if (!DATE.test(a.date || '') || a.date < today()) return res.status(400).json({ error: 'Choose a date for the next appointment that has not passed' });
    a.what = a.what || 'Doctor visit';
    appt = { id: newId(), ...a, status: 'upcoming', by: 'doctor', at: now };
    e.followups.push(appt);
    lines.push(`Next appointment: ${a.what}, ${when(a)}.${a.note ? ` ${a.note}` : ''}`);
  }
  const todo = (Array.isArray(req.body.instructions) ? req.body.instructions : []).map((x) => text(x, 200)).filter(Boolean).slice(0, 6);
  for (const t of todo) e.instructions.push({ id: newId(), at: now, text: t, status: 'active', by: 'doctor', ref: { type: 'visit', label: 'After the visit' } });
  if (todo.length) lines.push(`Please do:\n${todo.map((t) => `• ${t}`).join('\n')}`);
  e.instructions = e.instructions.slice(-60);

  e.visits.push({ id: newId(), at: now, note });
  e.visits = e.visits.slice(-30);
  if (note && req.body.toPatient) e.notes.push({ id: newId(), at: now, text: note, by: 'doctor' });
  save();
  let out = { delivery: '', goesTo: familyNames(e) };
  if (lines.length) out = await tellFamily(e, `After the visit:\n${lines.join('\n')}`, `📝 Hello Health: after the visit, the doctor wrote about ${e.name}:\n${lines.join('\n')}`, 'message');
  res.json({ ok: true, appointment: appt, instructions: todo.length, ...out });
});
