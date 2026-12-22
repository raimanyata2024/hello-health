// One conversation engine for both phone calls and "Talk in browser".
// A call is a short list of steps (medicine, then a few gentle extras). Each step asks one thing and reads one answer.
import { db, save, newId, elderOf } from './store.js';
import { lines } from './script.js';
import { P } from './i18n/index.js';
import { classifyReply, safetyCheck, yesNo, tidyMemory } from './claude.js';
import { notify } from './alerts.js';
import { gameFor, ask as askGame, score as scoreGame, praise, needsPhaseA, dayKey } from './brain.js';
import { effectQuestion } from './sideEffects.js';
import { memoryQuestion } from './memories.js';
import { weatherKind } from './weather.js';
import { upcomingFollowups } from './stats.js';
import { featuresOf } from './voiceTrend.js';
import { regionFrom } from './pain.js';

const RETRY_MINUTES = { not_yet: 15, no_answer: 10 };

export const findCall = (id) => db.calls.find((c) => c.id === id);

// Extras (exercise, word game, memory) happen once a day, in the first real phone call. A browser test always gets them.
function firstCallOfDay(elder, mode) {
  if (mode !== 'phone') return true;
  const t = dayKey(new Date());
  return !db.calls.some((c) => c.elderId === elder.id && c.mode === 'phone' && !c.demo && c.attempt === 1 && c.extras && c.status !== 'no_answer' && c.status !== 'failed' && dayKey(new Date(c.at)) === t);
}

export function startCall(elder, { time, mode, lang, attempt = 1 }) {
  let meds = elder.meds.filter((m) => m.times.includes(time));
  if (!meds.length) meds = elder.meds;
  if (!meds.length) throw new Error('Add a medicine first');

  const call = {
    id: newId(),
    elderId: elder.id,
    at: new Date().toISOString(),
    time,
    mode,
    lang: lang || elder.lang,
    attempt,
    status: 'ringing',
    symptoms: [],
    severity: 'none',
    transcript: [],
    meds: meds.map((m) => m.name),
    done: false,
  };

  const extras = attempt === 1 && firstCallOfDay(elder, mode);
  const plan = ['took'];
  if (attempt === 1) {
    const eff = effectQuestion(elder);
    if (eff) { plan.push('effect'); call.effect = eff; }
  }
  if (extras) {
    call.game = gameFor(dayKey(new Date()));
    const recall = needsPhaseA(call.game);
    if (recall) plan.push('brainA');
    plan.push('mood', 'exercise');
    const mem = memoryQuestion(elder, call.game.n);
    if (mem) { plan.push('memory'); call.memory = mem; }
    plan.push(recall ? 'brainB' : 'brain');
    call.extras = true;
  } else {
    plan.push('mood');
  }
  call.plan = plan;
  call.step = 'took';

  const keys = mode === 'phone';
  const weather = extras ? weatherKind(elder) : null;
  const greet = lines.greet(call.lang, { name: elder.name, meds, time, keys });
  call.opening = weather ? `${lines.weather(call.lang, weather)} ${greet}` : greet;
  call.transcript.push({ who: 'ai', text: call.opening });
  db.calls.push(call);
  save();
  return call;
}

function askFor(call, step) {
  const { lang } = call;
  const keys = call.mode === 'phone';
  switch (step) {
    case 'effect': return lines.effectAsk(lang, call.effect, keys);
    case 'mood': return lines.moodAsk(lang, keys);
    case 'exercise': return lines.exerciseAsk(lang, keys);
    case 'brainA': return askGame(call.game, lang, 'a');
    case 'brain':
    case 'brainB': return askGame(call.game, lang, 'b');
    case 'memory': return lines.memoryAsk(lang, call.memory);
    default: return lines.repeatQuestion(lang, keys);
  }
}

async function alert(call, headline, severity = 'normal') {
  const elder = elderOf(call.elderId);
  if (!elder) return;
  const heard = call.transcript.filter((t) => t.who === 'patient').map((t) => `"${t.text}"`).join(' ');
  const text = `${headline}\nMedicine: ${call.meds.join(', ')} (${call.time} dose)${heard ? `\n${elder.name} said: ${heard}` : ''}`;
  await notify(elder, text, { severity, callId: call.id });
}

// Decide who needs to know, once per call.
export function finish(call) {
  if (call.done) return;
  call.done = true;
  const elder = elderOf(call.elderId);
  const name = elder?.name || 'Patient';
  if (call.status === 'ringing' || call.status === 'in_progress') call.status = 'no_answer';
  const retry = RETRY_MINUTES[call.status];
  const willRetry = retry && call.attempt === 1 && call.mode === 'phone';
  if (willRetry) call.retryAt = Date.now() + retry * 60_000;
  call.features = featuresOf(call);

  const problems = [];
  if (call.status === 'missed') problems.push('missed the medicine');
  if (call.status === 'confused') problems.push('gave an unclear answer about the medicine');
  if (!willRetry && call.status === 'no_answer' && call.mode === 'phone') problems.push('did not answer the reminder call');
  if (!willRetry && call.status === 'not_yet') problems.push('has still not taken the medicine');
  if (call.symptoms.length && !call.urgentSent) problems.push(`reported ${call.symptoms.join(', ')}`);
  if (call.lonely && !call.urgentSent) problems.push('said they feel lonely');
  if (call.distress && !call.urgentSent) problems.push('sounded very low');
  save();
  if (problems.length) alert(call, `⚠️ Hello Health: ${name} ${problems.join(' and ')}.`, call.distress ? 'high' : 'normal');
}

function say(call, text, done) {
  call.transcript.push({ who: 'ai', text });
  save();
  return { say: text, done };
}

const nextStep = (call) => call.plan[call.plan.indexOf(call.step) + 1] || null;

// What to say when the list of steps is over.
function closing(call, elder) {
  let text = lines.goodbye(call.lang, call);
  if (call.severity !== 'urgent' && !call.distress) {
    const f = upcomingFollowups(elder).find((x) => x.daysLeft <= 1);
    if (f) text = `${lines.followup(call.lang, f)} ${text}`;
  }
  return text;
}

export async function handleReply(call, said, { key = false } = {}) {
  if (call.done) return { say: '', done: true };
  const elder = elderOf(call.elderId);
  if (!elder) return { say: '', done: true };
  const text = String(said || '').trim().slice(0, 500);
  const lang = call.lang;
  const keys = call.mode === 'phone';

  if (!text) {
    call.stepSilences = { ...call.stepSilences };
    call.stepSilences[call.step] = (call.stepSilences[call.step] || 0) + 1;
    call.silences = (call.silences || 0) + 1;
    if (call.stepSilences[call.step] < 2) return say(call, call.step === 'took' ? lines.repeatQuestion(lang, keys) : lines.sorry(lang) + askFor(call, call.step), false);
    const answeredMedicine = call.status !== 'ringing' && call.status !== 'in_progress';
    const reply = say(call, answeredMedicine ? lines.goodbye(lang, call) : lines.noAnswer(lang), true);
    finish(call);
    return reply;
  }

  call.transcript.push({ who: 'patient', text, ...(key ? { key: true } : {}) });
  const step = call.step;
  let ack = '';

  if (step === 'took' || step === 'mood') {
    // Twilio trial gives our server 5 seconds to answer; browser mode can wait longer.
    const question = step === 'took' ? 'Have you taken your medicine?' : 'How are you feeling today, and how did you sleep?';
    const r = await classifyReply(text, question, keys ? 3200 : 9000);
    call.ai = r;
    call.symptoms = [...new Set([...call.symptoms, ...r.symptoms])];
    if (r.severity === 'urgent' || call.severity === 'none') call.severity = r.severity;
    if (step === 'took') {
      call.status = r.status;
      if (r.status === 'confused' && !call.repeated && r.severity !== 'urgent') {
        call.repeated = true;
        return say(call, lines.repeatQuestion(lang, keys), false);
      }
      ack = lines.ackTook(lang, call.status);
    } else {
      call.lonely = call.lonely || r.lonely;
      call.distress = call.distress || r.distress;
      call.selfHarm = call.selfHarm || r.symptoms.includes('thoughts of self-harm');
      elder.moods.push({ id: newId(), at: new Date().toISOString(), date: dayKey(new Date()), mood: r.mood, sleep: r.sleep, lonely: r.lonely, distress: r.distress, callId: call.id });
      if (r.symptoms.some((s) => /pain/i.test(s))) {
        const region = regionFrom(text);
        if (region) elder.pains.push({ id: newId(), at: new Date().toISOString(), region: region.id, level: 3, source: 'call', callId: call.id });
      }
      ack = lines.ackMood(lang, call);
    }
  } else {
    const safe = safetyCheck(text);
    if (safe.urgent) {
      call.severity = 'urgent';
      call.symptoms = [...new Set([...call.symptoms, safe.selfHarm ? 'thoughts of self-harm' : 'possible emergency'])];
      call.selfHarm = call.selfHarm || safe.selfHarm;
    } else if (step === 'effect') {
      const answer = yesNo(text);
      elder.sideEffects.push({ id: newId(), at: new Date().toISOString(), medicine: call.effect.medicine, question: call.effect.q[lang], answer, callId: call.id });
      if (answer === 'yes') {
        notify(elder, `💊 Hello Health: ${elder.name} said "yes" when asked about ${call.effect.medicine}: "${call.effect.q.en}"\nThis may be a side effect of a medicine started recently. Please tell the doctor. Do not stop the medicine without asking.`, { severity: 'high', callId: call.id });
      }
      ack = lines.ackEffect(lang, answer);
    } else if (step === 'exercise') {
      const answer = yesNo(text);
      if (answer === 'yes') elder.exercise.push({ id: newId(), date: dayKey(new Date()), minutes: 10, source: 'call' });
      ack = lines.ackExercise(lang, answer);
    } else if (step === 'brainA') {
      ack = P[lang] ? P[lang].ok : lang === 'hi' ? 'बहुत अच्छा।' : 'Very good.';
    } else if (step === 'brain' || step === 'brainB') {
      const s = scoreGame(call.game, text, lang);
      call.brain = s;
      elder.brain.push({ id: newId(), at: new Date().toISOString(), date: dayKey(new Date()), game: call.game.id, score: s.score, max: s.max, callId: call.id, source: 'call' });
      ack = praise(lang, s);
    } else if (step === 'memory') {
      const entry = { id: newId(), at: new Date().toISOString(), qi: call.memory.qi, question: { hi: call.memory.hi, en: call.memory.en }, answer: text, lang, title: '', chapter: '' };
      elder.memories.push(entry);
      ack = lines.ackMemory(lang);
      tidyMemory(call.memory[lang], text, lang).then((out) => {
        if (out) { entry.title = out.title; entry.chapter = out.chapter; save(); }
      });
    }
  }

  if (call.severity === 'urgent') {
    call.urgentSent = true;
    const what = call.selfHarm ? 'said something that suggests they may harm themselves' : `reported ${call.symptoms.join(', ')}`;
    alert(call, `🚨 URGENT: ${elder.name} ${what}. Please call them now.`, 'urgent');
    const reply = say(call, lines.goodbye(lang, call), true);
    finish(call);
    return reply;
  }

  const next = nextStep(call);
  if (!next) {
    const reply = say(call, `${ack} ${closing(call, elder)}`.trim(), true);
    finish(call);
    return reply;
  }
  call.step = next;
  return say(call, `${ack} ${askFor(call, next)}`.trim(), false);
}
