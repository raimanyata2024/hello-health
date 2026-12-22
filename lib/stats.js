import { VIEW } from './i18n/view.js';
import { fill } from './i18n/index.js';
// Everything the screens show, worked out from one person's records and their calls.
import { checkDuplicates } from './meds.js';
import { voiceTrend } from './voiceTrend.js';
import { explainLab } from './labGlossary.js';

const tz = () => process.env.TZ_NAME || 'Asia/Kolkata';
export const dayKey = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: tz() }).format(d);
const hhmm = (d) => new Intl.DateTimeFormat('en-GB', { timeZone: tz(), hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
const DAY = 86_400_000;
const FINAL = ['taken', 'missed', 'no_answer', 'not_yet', 'confused'];

export const today = () => dayKey(new Date());

export function lastDays(n) {
  return Array.from({ length: n }, (_, i) => dayKey(new Date(Date.now() - (n - 1 - i) * DAY)));
}

const avg = (a) => (a.length ? a.reduce((n, x) => n + x, 0) / a.length : null);
const pct = (x) => Math.round(Math.max(0, Math.min(100, x)));

// ---- vitals ----
// Outside the range the doctor (or family) set. Never a diagnosis.
export function vitalOut(v, ranges) {
  if (v.kind === 'bp') {
    const r = ranges.bp;
    return v.sys > r.sysMax || v.dia > r.diaMax || v.sys < r.sysMin || v.dia < r.diaMin;
  }
  if (v.kind === 'sugar') {
    const r = ranges.sugar;
    if (v.value < r.min) return true;
    return v.value > (v.when === 'fasting' ? r.fastingMax : r.afterMax);
  }
  return false;
}

export function vitalsSummary(elder) {
  const out = { bp: [], sugar: [], weight: [], outCount: 0, total: 0, weekOut: 0, weekTotal: 0 };
  const cutoff = Date.now() - 14 * DAY;
  const weekCut = Date.now() - 7 * DAY;
  for (const v of elder.vitals.slice().sort((a, b) => a.at.localeCompare(b.at))) {
    if (!out[v.kind]) continue;
    const bad = vitalOut(v, elder.ranges);
    out[v.kind].push({ ...v, out: bad });
    const t = Date.parse(v.at);
    if (v.kind !== 'weight' && t >= cutoff) {
      out.total++;
      if (bad) out.outCount++;
    }
    if (v.kind !== 'weight' && t >= weekCut) {
      out.weekTotal++;
      if (bad) out.weekOut++;
    }
  }
  out.ranges = elder.ranges;
  return out;
}

// ---- exercise, mood, brain ----
function exerciseWeek(elder) {
  const days = lastDays(7);
  const week = days.map((day) => ({ day, minutes: elder.exercise.filter((e) => e.date === day && !e.stoppedReason).reduce((n, e) => n + (e.minutes || 0), 0) }));
  return { week, days: week.filter((d) => d.minutes >= 5).length, minutes: week.reduce((n, d) => n + d.minutes, 0) };
}

function moodWeek(elder) {
  const days = lastDays(7);
  const week = days.map((day) => {
    const m = elder.moods.filter((x) => x.date === day);
    const sleeps = m.map((x) => x.sleep).filter((s) => s && s !== 'unknown');
    return { day, mood: m.length ? Math.round(avg(m.map((x) => x.mood))) : null, sleep: sleeps.length ? (sleeps.includes('poor') ? 'poor' : 'good') : null, lonely: m.some((x) => x.lonely) };
  });
  const moods = week.map((d) => d.mood).filter((x) => x !== null);
  return { week, avg: avg(moods), lowDays: week.filter((d) => d.mood !== null && d.mood <= 2).length, lonelyDays: week.filter((d) => d.lonely).length };
}

// ---- the Tan-Mann (body and mind) score ----
// Each part is 0 to 100 with a plain reason for what pulled it down. A wellbeing indicator, not a medical score.
function combine(parts) {
  const have = parts.filter((p) => p.value !== null);
  if (!have.length) return { score: null, reasons: [], steady: true };
  const weight = have.reduce((n, p) => n + p.w, 0);
  const score = pct(have.reduce((n, p) => n + p.value * p.w, 0) / weight);
  const weak = have.filter((p) => p.value < 70 && p.reason).sort((a, b) => a.value - b.value).slice(0, 3);
  return { score, reasons: weak.map((p) => p.reason), steady: !weak.length };
}

function tanMann(elder, calls, base) {
  const vit = base.vitals;
  const ex = base.exercise;
  const w7 = Date.now() - 7 * DAY;
  const symptomCalls = calls.filter((c) => c.done && Date.parse(c.at) >= w7).reduce((n, c) => n + (c.symptoms?.length ? 1 : 0), 0);
  const pains = elder.pains.filter((p) => Date.parse(p.at) >= w7).length;
  const effects = elder.sideEffects.filter((s) => s.answer === 'yes' && Date.parse(s.at) >= w7).length;
  const issues = symptomCalls + pains + effects;
  const hasCalls = calls.some((c) => c.done);

  const body = combine([
    { w: 40, value: base.adherence, reason: { en: `Medicines taken ${base.adherence}% of the time`, hi: `दवाइयाँ ${base.adherence}% बार ली गईं` } },
    { w: 20, value: vit.total ? pct(100 * (1 - vit.outCount / vit.total)) : null, reason: { en: `${vit.outCount} of ${vit.total} readings outside the set range`, hi: `${vit.total} में से ${vit.outCount} माप तय सीमा से बाहर` } },
    { w: 20, value: elder.exercise.length || ex.days ? pct((ex.days / 5) * 100) : null, reason: { en: `Exercised on ${ex.days} of the last 7 days`, hi: `पिछले 7 दिनों में ${ex.days} दिन कसरत की` } },
    { w: 20, value: hasCalls || pains ? pct(100 - 25 * issues) : null, reason: { en: `${issues} symptom, pain or possible side effect mentions this week`, hi: `इस हफ़्ते ${issues} बार लक्षण, दर्द या दवा के असर की बात आई` } },
  ]);

  const md = base.mood;
  const sleeps = md.week.map((d) => d.sleep).filter(Boolean);
  const brainRecent = elder.brain.filter((b) => Date.parse(b.date) >= w7);
  const voice = base.voice;
  const mind = combine([
    { w: 40, value: md.avg === null ? null : pct(((md.avg - 1) / 4) * 100), reason: { en: `Mood was low on ${md.lowDays} day${md.lowDays === 1 ? '' : 's'}${md.lonelyDays ? ` and they felt lonely on ${md.lonelyDays}` : ''}`, hi: `मन ${md.lowDays} दिन उदास रहा${md.lonelyDays ? `, ${md.lonelyDays} दिन अकेलापन लगा` : ''}` } },
    { w: 10, value: sleeps.length ? pct((100 * sleeps.filter((s) => s === 'good').length) / sleeps.length) : null, reason: { en: 'Sleep was poor on several nights', hi: 'कई रातों में नींद ठीक नहीं आई' } },
    { w: 25, value: brainRecent.length ? pct((100 * avg(brainRecent.map((b) => b.score / b.max)))) : null, reason: { en: 'Word-game scores were low this week', hi: 'इस हफ़्ते शब्द-खेल में अंक कम रहे' } },
    { w: 25, value: voice.ready ? (voice.drift ? 40 : 100) : null, reason: { en: 'Conversations changed from their usual', hi: 'बातचीत उनके सामान्य से बदली है' } },
  ]);
  return { body, mind };
}

// ---- who needs attention first (for the doctor's patient list) ----
function attention(elder, calls, s) {
  const reasons = [];
  let n = 0;
  const w7 = Date.now() - 7 * DAY;
  const recent = calls.filter((c) => c.done && Date.parse(c.at) >= w7);
  const missed = recent.filter((c) => c.status === 'missed').length;
  const none = recent.filter((c) => c.status === 'no_answer').length;
  const urgent = recent.filter((c) => c.severity === 'urgent').length;
  if (urgent) { n += 5 * urgent; reasons.push({ en: `${urgent} urgent call${urgent > 1 ? 's' : ''}`, hi: `${urgent} ज़रूरी कॉल` }); }
  if (missed) { n += 2 * missed; reasons.push({ en: `${missed} missed dose${missed > 1 ? 's' : ''}`, hi: `${missed} खुराक छूटी` }); }
  if (none) { n += none; reasons.push({ en: `${none} unanswered call${none > 1 ? 's' : ''}`, hi: `${none} कॉल का जवाब नहीं` }); }
  if (s.vitals.weekOut) { n += 3; reasons.push({ en: `${s.vitals.weekOut} reading${s.vitals.weekOut > 1 ? 's' : ''} outside the set range`, hi: `${s.vitals.weekOut} माप तय सीमा से बाहर` }); }
  if (s.mood.lowDays) { n += s.mood.lowDays; reasons.push({ en: `low mood ${s.mood.lowDays} day${s.mood.lowDays > 1 ? 's' : ''}`, hi: `${s.mood.lowDays} दिन मन उदास` }); }
  if (s.voice.drift) { n += 3; reasons.push({ en: 'conversation changed from their usual', hi: 'बातचीत सामान्य से बदली' }); }
  const effects = elder.sideEffects.filter((x) => x.answer === 'yes' && Date.parse(x.at) >= w7).length;
  if (effects) { n += 2 * effects; reasons.push({ en: 'possible medicine side effect', hi: 'दवा के असर का संकेत' }); }
  if (elder.labs.some((l) => l.status === 'pending')) { n += 1; reasons.push({ en: 'lab report waiting for the doctor', hi: 'डॉक्टर की जाँच का इंतज़ार' }); }
  const level = n >= 8 ? 'high' : n >= 3 ? 'watch' : 'ok';
  return { score: n, level, reasons: reasons.slice(0, 4) };
}


// ---- today at a glance: the same few facts for the patient, the family and the doctor ----
export const MOOD_WORD = { 1: { en: 'Very low', hi: 'बहुत उदास' }, 2: { en: 'Low', hi: 'उदास' }, 3: { en: 'Okay', hi: 'ठीक' }, 4: { en: 'Good', hi: 'अच्छा' }, 5: { en: 'Happy', hi: 'खुश' } };
const BAD_CALL = ['missed', 'not_yet', 'confused', 'no_answer'];
function snapshot(elder, calls, s) {
  const t = today();
  const ms = elder.moods.filter((m) => m.date === t);
  const sleeps = ms.map((m) => m.sleep).filter((x) => x && x !== 'unknown');
  const tl = s.timeline;
  const meds = { total: tl.length, taken: tl.filter((x) => x.state === 'taken').length, missed: tl.filter((x) => BAD_CALL.includes(x.state)).length };
  const exToday = elder.exercise.filter((e) => e.date === t && !e.stoppedReason).reduce((n, e) => n + (e.minutes || 0), 0);
  const games = elder.brain.filter((b) => b.date === t);
  const game = games.length ? games[games.length - 1] : null;
  const week = s.week.map((d, i) => {
    const n = d.taken + d.missed + d.other;
    return { day: d.day, mood: s.mood.week[i]?.mood ?? null, exercise: s.exercise.week[i]?.minutes ?? 0, meds: n ? Math.round((100 * d.taken) / n) : null };
  });
  // What happened lately, newest first: calls, mood, exercise and the word game.
  const since = dayKey(new Date(Date.now() - DAY));
  const items = [];
  for (const c of calls.filter((x) => x.done && !x.retryAt && FINAL.includes(x.status) && dayKey(new Date(x.at)) >= since)) {
    const names = (c.meds || []).join(', ');
    items.push({ at: c.at, kind: c.status === 'taken' ? 'ok' : 'bad', text: c.status === 'taken' ? `Medicine taken${names ? ` (${names})` : ''}` : c.status === 'no_answer' ? 'Reminder call not answered' : `Medicine not taken${names ? ` (${names})` : ''}` });
  }
  for (const m of elder.moods.filter((x) => x.date >= since && x.mood)) items.push({ at: m.at, kind: m.mood <= 2 ? 'bad' : 'ok', text: `Mood: ${MOOD_WORD[Math.round(m.mood)]?.en || 'Okay'}${m.sleep === 'good' ? ', slept well' : m.sleep === 'poor' ? ', slept badly' : ''}` });
  for (const e of elder.exercise.filter((x) => x.date >= since)) items.push({ at: e.at || `${e.date}T12:00:00+05:30`, kind: e.stoppedReason ? 'bad' : 'ok', text: e.stoppedReason ? `Exercise stopped (${e.stoppedReason})` : `Exercise completed${e.minutes ? ` (${e.minutes} min)` : ''}` });
  for (const b of elder.brain.filter((x) => x.date >= since)) items.push({ at: b.at || `${b.date}T12:00:00+05:30`, kind: 'ok', text: `Word game: ${b.score} of ${b.max}` });
  items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return {
    mood: ms.length ? Math.round(avg(ms.map((x) => x.mood))) : null,
    sleep: sleeps.length ? (sleeps.includes('poor') ? 'poor' : 'good') : null,
    meds,
    exercise: { done: exToday > 0, minutes: exToday, days: s.exercise.days },
    game: game ? { score: game.score, max: game.max } : null,
    overall: s.attention.level, // ok, watch or high
    week,
    activity: items.slice(0, 6),
  };
}

export function computeStats(elder, calls) {
  const days = lastDays(7);
  const byDay = Object.fromEntries(days.map((d) => [d, { day: d, taken: 0, missed: 0, other: 0 }]));
  const symptoms = {};

  // Only finished calls count; a call waiting for its retry is not an outcome yet.
  const done = calls.filter((c) => c.done && !c.retryAt && FINAL.includes(c.status));
  for (const c of done) {
    const bucket = byDay[dayKey(new Date(c.at))];
    if (!bucket) continue;
    bucket[c.status === 'taken' ? 'taken' : c.status === 'missed' ? 'missed' : 'other']++;
    for (const s of c.symptoms || []) symptoms[s] = (symptoms[s] || 0) + 1;
  }

  const week = days.map((d) => byDay[d]);
  const taken = week.reduce((n, d) => n + d.taken, 0);
  const total = week.reduce((n, d) => n + d.taken + d.missed + d.other, 0);

  // Days in a row where every reminder was answered "taken". A day with no calls yet (today) is skipped.
  let streak = 0;
  for (let i = week.length - 1; i >= 0; i--) {
    const d = week[i];
    if (d.taken + d.missed + d.other === 0) {
      if (i === week.length - 1) continue;
      break;
    }
    if (d.missed || d.other) break;
    streak++;
  }

  const now = hhmm(new Date());
  const t = today();
  const times = [...new Set(elder.meds.flatMap((m) => m.times))].sort();
  const timeline = times.map((time) => {
    const meds = elder.meds.filter((m) => m.times.includes(time)).map((m) => m.name);
    const call = [...calls].reverse().find((c) => c.time === time && dayKey(new Date(c.at)) === t);
    let state;
    if (call) state = !call.done ? 'calling' : call.retryAt ? 'retry' : call.status;
    else state = time <= now ? 'due' : 'upcoming';
    return { time, meds, state };
  });

  const stock = elder.meds
    .filter((m) => m.days > 0)
    .map((m) => {
      const started = Date.parse(m.startDate) || Date.now();
      const left = m.days - Math.floor((Date.now() - started) / DAY);
      return { name: m.name, left: Math.max(left, 0), low: left <= 3 };
    });

  const adherence = total ? Math.round((100 * taken) / total) : null;
  const base = {
    week, taken, total, adherence, streak, timeline, stock,
    symptoms: Object.entries(symptoms).sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count })),
    vitals: vitalsSummary(elder),
    exercise: exerciseWeek(elder),
    mood: moodWeek(elder),
    voice: voiceTrend(elder, calls),
    duplicates: checkDuplicates(elder.meds),
    followups: upcomingFollowups(elder),
  };
  base.score = tanMann(elder, calls, base);
  base.attention = attention(elder, calls, base);
  base.snapshot = snapshot(elder, calls, base);
  return base;
}

// Appointments that are still ahead (not done, missed or only requested). Older entries had a date only; they read as all-day visits.
export const apptStatus = (f) => f.status || 'upcoming';
export function upcomingFollowups(elder) {
  const t = today();
  return elder.followups
    .filter((f) => f.date >= t && apptStatus(f) === 'upcoming')
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''))
    .map((f) => ({ ...f, status: 'upcoming', type: f.type || 'visit', daysLeft: Math.round((Date.parse(`${f.date}T12:00:00Z`) - Date.parse(`${t}T12:00:00Z`)) / DAY) }));
}

// What an older person sees: short, kind, in their language.
export function elderView(elder, s) {
  const bp = s.vitals.bp.filter((v) => Date.parse(v.at) >= Date.now() - 7 * DAY);
  const sugar = s.vitals.sugar.filter((v) => Date.parse(v.at) >= Date.now() - 7 * DAY);
  const say = (list, hiName, enName, key) => {
    if (!list.length) return null;
    const out = list.filter((v) => v.out).length;
    // The other five languages come from lib/i18n/view.js.
    const more = Object.fromEntries(Object.entries(VIEW).map(([l, v]) => [l, fill(out ? v.out : v.fine, { name: v[key], n: out })]));
    return out
      ? { ok: false, ...more, hi: `आपका ${hiName} इस हफ़्ते ${out} बार ज़्यादा-कम रहा। डॉक्टर और परिवार को बताया गया है।`, en: `Your ${enName} was outside the set range ${out} time${out > 1 ? 's' : ''} this week. Your doctor and family know.` }
      : { ok: true, ...more, hi: `आपका ${hiName} इस हफ़्ते ठीक रहा ✅`, en: `Your ${enName} was fine this week ✅` };
  };
  return { bp: say(bp, 'BP', 'blood pressure', 'bp'), sugar: say(sugar, 'शुगर', 'sugar', 'sugar') };
}

export function reportText(elder, s) {
  const lines = [`📋 Hello Health weekly report for ${elder.name}`];
  lines.push(s.total ? `Doses taken: ${s.taken} of ${s.total} (${s.adherence}%)` : 'No reminder calls were completed this week.');
  const missed = s.week.reduce((n, d) => n + d.missed, 0);
  const other = s.week.reduce((n, d) => n + d.other, 0);
  if (missed) lines.push(`Missed: ${missed}`);
  if (other) lines.push(`No answer or unclear: ${other}`);
  if (s.streak) lines.push(`Current streak: ${s.streak} day${s.streak > 1 ? 's' : ''} with every dose taken`);
  if (s.symptoms.length) lines.push(`Symptoms mentioned: ${s.symptoms.map((x) => `${x.name} (${x.count}×)`).join(', ')}`);
  const low = s.stock.filter((m) => m.low);
  if (low.length) lines.push(`Running low: ${low.map((m) => `${m.name} (${m.left} day${m.left === 1 ? '' : 's'} left)`).join(', ')}`);
  if (s.vitals.weekTotal) lines.push(`BP and sugar readings: ${s.vitals.weekTotal - s.vitals.weekOut} of ${s.vitals.weekTotal} within the set range`);
  lines.push(`Exercise: ${s.exercise.days} day${s.exercise.days === 1 ? '' : 's'} this week (${s.exercise.minutes} minutes)`);
  if (s.mood.avg !== null) lines.push(`Mood this week: ${s.mood.avg.toFixed(1)} out of 5${s.mood.lonelyDays ? `, lonely on ${s.mood.lonelyDays} day${s.mood.lonelyDays > 1 ? 's' : ''}` : ''}`);
  if (s.voice.drift) lines.push(`Conversation: ${s.voice.reasons.map((r) => r.en.toLowerCase()).join('; ')}. Consider mentioning it to the doctor.`);
  const next = s.followups[0];
  if (next) lines.push(`Next appointment: ${next.what} on ${next.date}${next.time ? ` at ${next.time}` : ''}`);
  if (s.score.body.score !== null || s.score.mind.score !== null) lines.push(`Tan-Mann score: body ${s.score.body.score ?? '–'}, mind ${s.score.mind.score ?? '–'} (out of 100)`);
  lines.push('This is a reminder summary, not medical advice.');
  return lines.join('\n');
}

// What a doctor wants before a visit, in one place.
export function visitPrep(elder, calls) {
  const s = computeStats(elder, calls);
  return {
    elder: { name: elder.name, age: elder.age, lang: elder.lang, profile: elder.profile },
    stats: s,
    meds: elder.meds.map((m) => ({ name: m.name, dose: m.dose, times: m.times, purpose: m.purpose || '', startDate: m.startDate })),
    labs: elder.labs.filter((l) => l.status === 'confirmed').sort((a, b) => b.date.localeCompare(a.date)).map(explainLab),
    effects: elder.sideEffects.filter((x) => x.answer === 'yes').slice(-5),
    pains: elder.pains.slice(-8),
    notes: elder.notes.slice(-3),
    questions: elder.questions,
    instructions: elder.instructions.filter((i) => i.status === 'active'),
    appointments: upcomingFollowups(elder),
  };
}


// Longer history for the doctor's charts: one point per day, summarised. No call text, only counts and scores.
export function historySeries(elder, calls, n) {
  const days = lastDays(n);
  const done = calls.filter((c) => c.done && !c.retryAt && FINAL.includes(c.status));
  const adherence = days.map((day) => {
    const list = done.filter((c) => dayKey(new Date(c.at)) === day);
    const taken = list.filter((c) => c.status === 'taken').length;
    return { day, taken, total: list.length, pct: list.length ? Math.round((100 * taken) / list.length) : null };
  });
  const mood = days.map((day) => {
    const m = elder.moods.filter((x) => x.date === day);
    return { day, mood: m.length ? Math.round(avg(m.map((x) => x.mood))) : null, sleep: m.some((x) => x.sleep === 'poor') ? 'poor' : m.some((x) => x.sleep === 'good') ? 'good' : null, lonely: m.some((x) => x.lonely) };
  });
  const exercise = days.map((day) => ({ day, minutes: elder.exercise.filter((e) => e.date === day && !e.stoppedReason).reduce((t, e) => t + (e.minutes || 0), 0) }));
  const brain = days.map((day) => {
    const b = elder.brain.filter((x) => x.date === day);
    return { day, pct: b.length ? Math.round(100 * avg(b.map((x) => x.score / x.max))) : null };
  });
  const cut = days[0];
  const vit = vitalsSummary(elder);
  const within = (list) => list.filter((v) => dayKey(new Date(v.at)) >= cut);
  return { days: n, adherence, mood, exercise, brain, vitals: { bp: within(vit.bp), sugar: within(vit.sugar), weight: within(vit.weight), ranges: elder.ranges } };
}

// Short series for the little pictures on a patient card.
export function sparkSeries(elder) {
  const vit = vitalsSummary(elder);
  const m = moodWeek(elder);
  return {
    bp: vit.bp.slice(-14).map((v) => ({ y: v.sys, out: v.out, at: v.at, label: `${v.sys}/${v.dia}` })),
    sugar: vit.sugar.slice(-14).map((v) => ({ y: v.value, out: v.out, at: v.at, label: `${v.value}` })),
    mood: m.week.map((d) => ({ y: d.mood, day: d.day })),
  };
}
