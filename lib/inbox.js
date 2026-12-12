// Everything that is waiting on the doctor, across patients. Built from the records, never from call text.
// Each item has a stable key, so "reviewed" sticks until newer data produces a new key.
import { db, callsOf } from './store.js';
import { computeStats, sparkSeries, today, apptStatus, upcomingFollowups, vitalOut } from './stats.js';
import { explainTest } from './labGlossary.js';

const DAY = 86_400_000;
const WEEK = (n = Date.now()) => Math.floor(n / (7 * DAY));
const RANK = { urgent: 3, high: 2, normal: 1 };

// Alerts that already have their own inbox item (or are not for the doctor) are skipped.
const OWN_ITEM = new Set(['vital', 'vitals', 'effect', 'lab', 'note', 'report', 'noanswer', 'message']);

export function inboxFor(elder, stats) {
  const items = [];
  const base = { elderId: elder.id, name: elder.name };
  // Items without a real timestamp (a standing condition, not an event) are dated by the day, so they stay stable between refreshes.
  const DAYTIME = `${today()}T12:00:00.000Z`;
  const add = (type, severity, key, at, title, detail = '') => items.push({ ...base, type, severity, key, at: at || DAYTIME, day: !at, title, detail });
  const now = Date.now();

  // Emergencies: the alert text only (SOS, self-harm words, strong pain), never the call.
  for (const a of db.alerts.filter((x) => x.elderId === elder.id && now - Date.parse(x.at) < 3 * DAY)) {
    if ((a.severity === 'urgent' || a.severity === 'high') && !OWN_ITEM.has(a.kind)) {
      add(a.severity === 'urgent' ? 'emergency' : 'alert', a.severity, `alert:${a.id}`, a.at, a.text.replace(/^[^\wऀ-ॿ]+/u, '').replace(/^Hello Health:\s*/, '').slice(0, 160));
    }
  }
  for (const l of elder.labs.filter((x) => x.status === 'pending')) add('lab', 'high', `lab:${l.id}`, l.at, `Lab report waiting: ${l.title}`, `${l.tests.length} values to check and confirm`);
  for (const x of elder.sideEffects.filter((e) => e.answer === 'yes' && now - Date.parse(e.at) < 14 * DAY)) add('effect', 'high', `effect:${x.id}`, x.at, `Possible side effect of ${x.medicine}`, x.question);
  const out = [...stats.vitals.bp, ...stats.vitals.sugar].filter((v) => v.out && now - Date.parse(v.at) < 7 * DAY).sort((a, b) => b.at.localeCompare(a.at));
  if (out.length) {
    const last = out[0];
    add('reading', out.length >= 3 ? 'high' : 'normal', `vital:${last.id}`, last.at, `${out.length} reading${out.length > 1 ? 's' : ''} outside the limits this week`, `Latest: ${last.kind === 'bp' ? `BP ${last.sys}/${last.dia}` : `sugar ${last.value} mg/dL`}`);
  }
  if (stats.voice.drift) add('conversation', 'normal', `drift:${WEEK()}`, null, 'Conversation changed from their usual', stats.voice.reasons.map((r) => r.en).join('; '));
  if (stats.mood.lowDays >= 2 || stats.mood.lonelyDays >= 2) add('mood', 'normal', `mood:${WEEK()}`, null, 'Low mood or loneliness this week', `Low mood on ${stats.mood.lowDays} day(s), lonely on ${stats.mood.lonelyDays}`);
  for (const q of elder.questions.filter((x) => !x.answer)) add('question', 'normal', `q:${q.id}`, q.at || null, 'Family question', q.text);
  for (const a of elder.followups.filter((x) => apptStatus(x) === 'requested')) add('request', 'normal', `appt:${a.id}`, a.at || null, `Appointment requested: ${a.what}`, `${a.date ? `Wanted ${a.date}` : 'No date given'}${a.note ? `. ${a.note}` : ''}`);
  for (const i of elder.instructions.filter((x) => x.status === 'active' && now - Date.parse(x.at) >= 7 * DAY)) add('instruction', 'normal', `ins:${i.id}`, null, 'Instruction not ticked by the family', `${i.text} (given ${Math.floor((now - Date.parse(i.at)) / DAY)} days ago)`);
  const lastDoctor = [...elder.messages].reverse().find((m) => m.from === 'doctor');
  const replies = elder.messages.filter((m) => m.from === 'family' && (!lastDoctor || m.at > lastDoctor.at));
  if (replies.length) add('reply', 'normal', `msg:${replies[replies.length - 1].id}`, replies[replies.length - 1].at, 'Family replied', replies[replies.length - 1].text.slice(0, 160));
  for (const d of stats.duplicates) add('overlap', 'normal', `dup:${d.note.slice(0, 60)}`, null, 'Two medicines may overlap', d.note);

  const seen = new Map(elder.reviews.map((r) => [r.key, r]));
  for (const it of items) {
    const r = seen.get(it.key);
    it.reviewed = Boolean(r);
    if (r) it.review = { at: r.at, note: r.note };
  }
  return items.sort((a, b) => RANK[b.severity] - RANK[a.severity] || b.at.localeCompare(a.at));
}


// Everything the family wrote or did for one person, newest first, so the doctor sees it on the front page and in the patient's overview.
// kind picks the icon and the tab it opens; tone: bad (outside the limits), warn, or ok.
export function familyFeed(elder, days = 14) {
  const cut = Date.now() - days * DAY;
  const out = [];
  const add = (kind, tone, at, text, tab) => { if (at && Date.parse(at) >= cut) out.push({ elderId: elder.id, name: elder.name, kind, tone, at, text, tab }); };
  const shortText = (t, n = 110) => (String(t).length > n ? `${String(t).slice(0, n - 1)}…` : String(t));
  for (const m of elder.messages.filter((x) => x.from === 'family')) add('message', 'ok', m.at, `Wrote: “${shortText(m.text)}”`, 'messages');
  for (const q of elder.questions) add('question', q.answer ? 'ok' : 'warn', q.at, `${q.answer ? 'Asked (answered)' : 'Asked'}: ${shortText(q.text)}`, 'messages');
  for (const a of elder.followups.filter((x) => (x.by || 'doctor') === 'family' || x.status === 'requested')) add('appointment', a.status === 'requested' ? 'warn' : 'ok', a.at, `${a.status === 'requested' ? 'Asked for' : 'Added'} ${a.what}${a.date ? `, ${a.date}` : ''}`, 'careplan');
  for (const v of elder.vitals.filter((x) => x.by === 'family')) {
    const label = v.kind === 'bp' ? `BP ${v.sys}/${v.dia}` : v.kind === 'sugar' ? `Sugar ${v.value}${v.when ? ` (${String(v.when).replace('_', ' ')})` : ''}` : `Weight ${v.value} kg`;
    add('reading', vitalOut(v, elder.ranges) ? 'bad' : 'ok', v.at, `Entered ${label}${vitalOut(v, elder.ranges) ? ', outside the limits' : ''}`, 'vitals');
  }
  for (const m of elder.medLog.filter((x) => x.by === 'family')) add('medicine', 'warn', m.at, `${m.action === 'added' ? 'Added' : m.action === 'removed' ? 'Removed' : 'Changed'} ${m.name}${m.detail ? `: ${m.detail}` : ''}`, 'meds');
  for (const l of elder.labs.filter((x) => x.source === 'scan' && x.by !== 'doctor')) add('report', l.status === 'pending' ? 'warn' : 'ok', l.at, `Uploaded a report: ${l.title}${l.status === 'pending' ? ' (to confirm)' : ''}`, 'labs');
  for (const i of elder.instructions.filter((x) => x.status === 'done' && x.doneBy === 'family')) add('task', 'ok', i.doneAt, `Ticked: ${shortText(i.text, 80)}`, 'careplan');
  for (const l of elder.familyLog || []) add('profile', 'warn', l.at, l.text, 'overview');
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

const outside = (lab) => lab.tests.filter((t) => ['low', 'high'].includes(explainTest(t).flag)).length;
const conditionsOf = (e) => (e.profile.conditions || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 3);
const apptRow = (e, a) => ({ id: a.id, elderId: e.id, name: e.name, age: e.age, what: a.what, date: a.date, time: a.time || '', type: a.type || 'visit', status: apptStatus(a), note: a.note || '', by: a.by || 'doctor' });

// The doctor's front screen: what is waiting on them today. `only` limits whose patients (a demo sign-in sees sample people only).
export function workQueue(only = () => true) {
  const t = today();
  const weekEnd = new Date(Date.parse(`${t}T12:00:00Z`) + 14 * DAY).toISOString().slice(0, 10);
  const people = [];
  const inbox = [];
  const reports = [];
  const appts = [];
  const following = [];
  const recent = [];
  const feed = [];
  for (const e of db.elders.filter(only)) {
    const s = computeStats(e, callsOf(e));
    const items = inboxFor(e, s);
    inbox.push(...items);
    for (const l of e.labs) {
      const row = { elderId: e.id, name: e.name, age: e.age, labId: l.id, title: l.title, date: l.date, at: l.at, status: l.status, tests: l.tests.length, outside: outside(l), unsure: l.tests.filter((x) => x.unsure).length, scanned: l.source === 'scan' || Boolean(l.image), hasImage: Boolean(l.image) };
      if (l.status === 'pending') reports.push(row);
      if (row.hasImage) recent.push(row);
    }
    for (const a of e.followups) appts.push(apptRow(e, a));
    for (const i of e.instructions.filter((x) => x.status === 'active')) following.push({ elderId: e.id, name: e.name, id: i.id, text: i.text, at: i.at, days: Math.floor((Date.now() - Date.parse(i.at)) / DAY) });
    const next = upcomingFollowups(e)[0];
    const open = items.filter((i) => !i.reviewed);
    const fam = familyFeed(e);
    feed.push(...fam);
    people.push({
      id: e.id, name: e.name, age: e.age, town: e.town, demo: Boolean(e.demo), lang: e.lang,
      conditions: conditionsOf(e), allergies: e.profile.allergies || '',
      attention: s.attention, score: s.score,
      spark: sparkSeries(e),
      // What the overview cards and charts draw: today, the week, the latest readings.
      snap: { mood: s.snapshot.mood, sleep: s.snapshot.sleep, meds: s.snapshot.meds, exercise: s.snapshot.exercise, game: s.snapshot.game },
      week: s.snapshot.week,
      adherence: s.adherence, streak: s.streak,
      exercise: { days: s.exercise.days, minutes: s.exercise.minutes },
      vitals: { bp: s.vitals.bp.slice(-1)[0] || null, sugar: s.vitals.sugar.slice(-1)[0] || null, weekOut: s.vitals.weekOut },
      effects: e.sideEffects.filter((x) => x.answer === 'yes' && Date.now() - Date.parse(x.at) < 7 * DAY).length,
      pendingLabs: e.labs.filter((l) => l.status === 'pending').length,
      medCount: e.meds.length,
      feed: fam.slice(0, 8),
      fresh: fam.filter((x) => Date.now() - Date.parse(x.at) < 2 * DAY).length,
      toReview: open.length,
      lastVisit: e.visits.length ? e.visits[e.visits.length - 1].at : null,
      next: next ? { what: next.what, date: next.date, time: next.time || '', type: next.type } : null,
    });
  }
  const open = inbox.filter((i) => !i.reviewed);
  const ahead = appts.filter((a) => a.status === 'upcoming' && a.date >= t && a.date <= weekEnd).sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  const todays = ahead.filter((a) => a.date === t);
  return {
    today: t,
    counts: { reports: reports.length, decisions: open.filter((i) => !['lab', 'emergency'].includes(i.type)).length, emergencies: open.filter((i) => i.type === 'emergency').length, appointments: todays.length },
    emergencies: open.filter((i) => i.type === 'emergency'),
    reports: reports.sort((a, b) => b.at.localeCompare(a.at)),
    decisions: open.filter((i) => i.type !== 'lab' && i.type !== 'emergency'),
    requests: appts.filter((a) => a.status === 'requested'),
    todays,
    upcoming: ahead, // the next 14 days
    overdue: appts.filter((a) => a.status === 'upcoming' && a.date < t).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6),
    following: following.sort((a, b) => b.days - a.days),
    recent: recent.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6),
    people: people.sort((a, b) => b.attention.score - a.attention.score),
    feed: feed.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 25),
    inbox: inbox.sort((a, b) => Number(a.reviewed) - Number(b.reviewed) || RANK[b.severity] - RANK[a.severity] || b.at.localeCompare(a.at)),
  };
}
