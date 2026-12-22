// What an older person's own page can do. The secret link (their token) is the key.
// They can add their own answers. They can never change medicines, reports or settings.
import express from 'express';
import { save, newId, callsOf } from '../lib/store.js';
import { computeStats, elderView, dayKey } from '../lib/stats.js';
import { explainLab } from '../lib/labGlossary.js';
import { companionReply } from '../lib/claude.js';
import { gameFor, ask as askGame, score as scoreGame, praise, needsPhaseA, recallWords } from '../lib/brain.js';
import { QUESTIONS } from '../lib/memories.js';
import { tidyMemory } from '../lib/claude.js';
import { routineFor, cleanIds } from '../lib/exercises.js';
import { notify } from '../lib/alerts.js';
import { REGIONS, regionOf } from '../lib/pain.js';
import { elderAuth, limit, text } from '../lib/auth.js';
import { normLang } from '../lib/langs.js';
import { REGION } from '../lib/i18n/view.js';
import { P } from '../lib/i18n/index.js';

// An answer given with no internet is sent later with the time it was really given. Only believe a time from the last 3 days.
const stampOf = (req) => {
  const t = Date.parse(req.body?.at);
  return Number.isFinite(t) && t <= Date.now() + 5 * 60 * 1000 && Date.now() - t < 72 * 3600 * 1000 ? new Date(t) : new Date();
};

export const router = express.Router();

// A memory-book question in the elder's language (English if there is none).
const memoryText = (qi, lang) => QUESTIONS[qi][lang] || P[lang]?.mem[qi] || QUESTIONS[qi].en;

router.get('/exercises', (req, res) => {
  const level = req.query.level === 'standing' ? 'standing' : 'seated';
  // `add` and `remove` carry the doctor's changes for this patient. Only real exercise names are used.
  const ids = (v) => cleanIds(String(v || '').split(','));
  res.json(routineFor(level, normLang(req.query.lang), undefined, { add: ids(req.query.add), remove: ids(req.query.remove) }));
});

router.get('/regions', (req, res) => res.json(REGIONS.map(({ id, hi, en }) => ({ id, hi, en, ...Object.fromEntries(Object.entries(REGION).map(([l, v]) => [l, v[id]])) }))));

router.get('/elder/:id/home', elderAuth, (req, res) => {
  const e = req.elder;
  const calls = callsOf(e);
  const s = computeStats(e, calls);
  const note = e.notes[e.notes.length - 1] || null;
  res.json({
    name: e.name, lang: e.lang, level: e.level, exercisePlan: { add: e.exercisePlan?.add || [], remove: e.exercisePlan?.remove || [] },
    meds: e.meds.map((m) => ({ name: m.name, dose: m.dose, times: m.times, food: m.food, looks: m.looks, purpose: m.purpose })),
    timeline: s.timeline,
    streak: s.streak,
    adherence: s.adherence,
    view: elderView(e, s),
    score: { body: s.score.body.score, mind: s.score.mind.score },
    labs: e.labs.filter((l) => l.status === 'confirmed').sort((a, b) => a.date.localeCompare(b.date)).map(explainLab),
    vitals: { bp: s.vitals.bp.slice(-14), sugar: s.vitals.sugar.slice(-14), ranges: e.ranges },
    followups: s.followups,
    instructions: e.instructions.filter((i) => i.status === 'active').slice(-5).map((i) => ({ id: i.id, text: i.text, at: i.at })),
    note: note && { text: note.text, at: note.at },
    // Their own family's numbers, so the help screen can still offer a phone call when there is no internet.
    family: (e.contacts || []).filter((c) => c.role === 'family' && c.phone).slice(0, 3).map((c) => ({ name: c.name, phone: c.phone })),
    exercise: s.exercise,
    memories: e.memories.length,
    today: dayKey(new Date()),
    snap: s.snapshot,
  });
});

// "How are you feeling?" with five big faces.
router.post('/elder/:id/mood', elderAuth, limit(30), (req, res) => {
  const e = req.elder;
  const mood = Math.min(5, Math.max(1, Math.round(Number(req.body.mood)) || 3));
  const sleep = ['good', 'poor'].includes(req.body.sleep) ? req.body.sleep : 'unknown';
  const when = stampOf(req);
  e.moods.push({ id: newId(), at: when.toISOString(), date: dayKey(when), mood, sleep, lonely: false, distress: false, source: 'app' });
  save();
  if (mood === 1) notify(e, `💛 Hello Health: ${e.name} marked feeling very low today. A call or visit would help.`, { severity: 'high', kind: 'mood' });
  res.json({ ok: true });
});

router.post('/elder/:id/pain', elderAuth, limit(30), (req, res) => {
  const e = req.elder;
  const region = regionOf(req.body.region);
  if (!region) return res.status(400).json({ error: 'Choose where it hurts' });
  const level = Math.min(5, Math.max(1, Math.round(Number(req.body.level)) || 2));
  e.pains.push({ id: newId(), at: stampOf(req).toISOString(), region: region.id, level, source: 'app' });
  save();
  if (level >= 4) notify(e, `🩹 Hello Health: ${e.name} reported strong pain (${level} of 5) in the ${region.en.toLowerCase()}. Please check on them.`, { severity: 'high', kind: 'pain' });
  res.json({ ok: true });
});

router.post('/elder/:id/exercise', elderAuth, limit(30), (req, res) => {
  const e = req.elder;
  const stopped = ['dizzy', 'pain', 'breathless', 'tired'].includes(req.body.stoppedReason) ? req.body.stoppedReason : '';
  const minutes = Math.min(30, Math.max(0, Math.round(Number(req.body.minutes)) || 0));
  const when = stampOf(req);
  e.exercise.push({ id: newId(), at: when.toISOString(), date: dayKey(when), minutes, source: 'app', ...(stopped ? { stoppedReason: stopped } : {}) });
  save();
  if (stopped && stopped !== 'tired') {
    const word = { dizzy: 'dizzy', pain: 'in pain', breathless: 'short of breath' }[stopped];
    notify(e, `🏃 Hello Health: ${e.name} stopped today's exercise because they felt ${word}. Please check on them.`, { severity: 'high', kind: 'exercise' });
  }
  res.json({ ok: true });
});

router.post('/elder/:id/sos', elderAuth, limit(6), async (req, res) => {
  const e = req.elder;
  const lat = Number(req.body.lat);
  const lon = Number(req.body.lon);
  const where = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? `\nLocation: https://maps.google.com/?q=${lat.toFixed(5)},${lon.toFixed(5)}` : '';
  const ago = Math.round((Date.now() - stampOf(req).getTime()) / 60000);
  const late = ago >= 2 ? `\n(Pressed ${ago} minutes ago. The phone had no internet until now.)` : '';
  await notify(e, `🆘 URGENT: ${e.name} pressed the help button. Please call them now. If you cannot reach them, call 108.${where}${late}`, { severity: 'urgent', kind: 'sos' });
  res.json({ ok: true });
});

// ---- Saathi, a short warm chat ----
const lastLow = new Map();
router.post('/elder/:id/chat', elderAuth, limit(40), async (req, res) => {
  const e = req.elder;
  const input = text(req.body.text, 300);
  if (!input) return res.status(400).json({ error: 'Say something first' });
  const out = await companionReply(Array.isArray(req.body.history) ? req.body.history.slice(-6) : [], input, e.lang);
  // Repeat alerts of the same kind are limited, but a more serious one is never held back by a milder one earlier.
  const sev = out.selfHarm ? 'urgent' : out.distress ? 'high' : out.lonely ? 'normal' : null;
  const gap = sev === 'urgent' ? 5 * 60_000 : 30 * 60_000;
  if (sev && Date.now() - (lastLow.get(`${e.id}:${sev}`) || 0) > gap) {
    lastLow.set(`${e.id}:${sev}`, Date.now());
    const what = out.selfHarm ? 'said something that suggests they may harm themselves' : out.distress ? 'sounds very low' : 'said they feel lonely';
    notify(e, `${out.selfHarm ? '🚨 URGENT' : '💛 Hello Health'}: while chatting, ${e.name} ${what}: "${input}". Please call them.`, { severity: sev, kind: 'mood' });
  }
  res.json({ reply: out.reply });
});

// ---- the daily word game (same scoring as in the call) ----
router.get('/elder/:id/brain', elderAuth, (req, res) => {
  const lang = req.elder.lang;
  const game = gameFor(dayKey(new Date()));
  res.json({ game: game.id, words: needsPhaseA(game) ? recallWords(game, lang) : null, question: askGame(game, lang, 'b').replace(/^(अब एक छोटा सा खेल। |Now a little game\. |এখন একটা ছোট খেলা। |आता एक छोटासा खेळ\. |ఇప్పుడు ఒక చిన్న ఆట\. |இப்போது ஒரு சிறிய விளையாட்டு\. |હવે એક નાની રમત\. )/, '') });
});

router.post('/elder/:id/brain', elderAuth, limit(30), (req, res) => {
  const e = req.elder;
  const game = gameFor(dayKey(new Date()));
  const s = scoreGame(game, text(req.body.text, 300), e.lang);
  e.brain.push({ id: newId(), at: new Date().toISOString(), date: dayKey(new Date()), game: game.id, score: s.score, max: s.max, source: 'app' });
  save();
  res.json({ ...s, praise: praise(e.lang, s) });
});

// ---- memories ----
router.get('/elder/:id/memory', elderAuth, (req, res) => {
  const e = req.elder;
  const done = new Set(e.memories.map((m) => m.qi));
  const qi = QUESTIONS.findIndex((_, i) => !done.has(i));
  res.json(qi === -1 ? { question: null } : { qi, question: memoryText(qi, e.lang) });
});

router.post('/elder/:id/memory', elderAuth, limit(20), (req, res) => {
  const e = req.elder;
  const qi = Number(req.body.qi);
  const answer = text(req.body.text, 600);
  if (!QUESTIONS[qi] || !answer) return res.status(400).json({ error: 'Tell your story first' });
  const entry = { id: newId(), at: new Date().toISOString(), qi, question: { ...QUESTIONS[qi], ...Object.fromEntries(Object.entries(P).map(([l, v]) => [l, v.mem[qi]])) }, answer, lang: e.lang, title: '', chapter: '' };
  e.memories.push(entry);
  save();
  tidyMemory(memoryText(qi, e.lang), answer, e.lang).then((out) => {
    if (out) { entry.title = out.title; entry.chapter = out.chapter; save(); }
  });
  res.json({ ok: true });
});
