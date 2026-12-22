import 'dotenv/config';
import express from 'express';
import twilio from 'twilio';
import { db, save, elderOf, firstElder, encryptionOn, reseal, pruneOld, RETENTION_DAYS } from './lib/store.js';
import { voices, lines, digitsAsText } from './lib/script.js';
import { normLang } from './lib/langs.js';
import { speech, ttsReady } from './lib/tts.js';
import { phoneReady, placeCall, keyOk, callKey } from './lib/twilio.js';
import { findCall, startCall, finish, handleReply } from './lib/conversation.js';
import { refreshWeather } from './lib/weather.js';
import { aiReady } from './lib/claude.js';
import { needFamily, limit, demoScope, roleOf, same, pinGuard } from './lib/auth.js';
import { auditWrites } from './lib/audit.js';
import { router as family } from './routes/family.js';
import { router as doctor } from './routes/doctor.js';
import { router as elderRoutes } from './routes/elder.js';
import { startBot } from './lib/telegram-bot.js';

const env = process.env;
const app = express();
app.set('trust proxy', 1);
// Browser protections: no framing, no guessing file types, scripts only from this site, and nothing sent to other sites.
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob: data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(self), geolocation=(), microphone=(self)',
    ...(req.secure ? { 'Strict-Transport-Security': 'max-age=15552000' } : {}),
  });
  next();
});
app.use(express.json({ limit: '200kb' }));
// Pages and scripts are re-checked on every load and data is never cached, so a change always shows up (also through a tunnel).
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.use(express.static('public', { setHeaders: (res) => res.set('Cache-Control', 'no-cache') }));

app.use('/api', pinGuard);
app.use('/api', auditWrites);
app.use('/api', demoScope);

// For a hosting platform's health check, and for the About page. Never anything secret or personal.
const started = Date.now();
const publicStatus = () => ({
  ok: true,
  uptimeMinutes: Math.round((Date.now() - started) / 60000),
  encryptedAtRest: encryptionOn(),
  transcriptRetentionDays: RETENTION_DAYS,
  voiceReady: ttsReady(),
  phoneReady: phoneReady(),
  telegramReady: Boolean(env.TELEGRAM_BOT_TOKEN),
  aiReady: aiReady(),
  people: { sample: db.elders.filter((e) => e.demo).length, real: db.elders.filter((e) => !e.demo).length },
});
app.get('/healthz', (req, res) => res.json({ ok: true }));
app.get('/api/status', (req, res) => res.json(publicStatus()));
// Spoken audio for the browser screens. Anyone signed in (a PIN, a demo, or an elder's own link) may ask for it.
app.get('/api/tts/status', (req, res) => res.json({ ready: ttsReady() }));
app.post('/api/tts', limit(240), async (req, res) => {
  const elderKey = req.get('x-elder-token');
  const allowed = roleOf(req) || (elderKey && db.elders.some((e) => same(elderKey, e.token)));
  if (!allowed) return res.status(401).json({ error: 'Please sign in first' });
  try {
    const wav = await speech(req.body?.text, req.body?.lang);
    res.set('Content-Type', 'audio/wav').set('Cache-Control', 'private, max-age=86400').send(wav);
  } catch (e) {
    res.status(503).json({ error: 'The voice is not available right now' });
  }
});
app.use('/api', family);
app.use('/api', doctor);
app.use('/api', elderRoutes);

const nowHHMM = () =>
  new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: env.TZ_NAME || 'Asia/Kolkata' }).format(new Date());

const nextDoseTime = (elder) => {
  const times = elder.meds.flatMap((m) => m.times).sort();
  return times.find((t) => t >= nowHHMM()) || times[0] || nowHHMM();
};

async function ring(elder, { time, lang, attempt }) {
  if (!elder.demo && !elder.consent) throw new Error('Consent is not recorded for this person yet. Tick it in Care plan, then try again.');
  const call = startCall(elder, { time, lang, attempt, mode: 'phone' });
  try {
    await placeCall(elder.phone, call.id);
  } catch (err) {
    call.status = 'failed';
    call.done = true;
    save();
    throw err;
  }
  return call;
}

const pickElder = (id) => elderOf(id) || firstElder();

app.post('/api/call-now', needFamily, async (req, res) => {
  const elder = pickElder(req.body.elder);
  if (!elder.demo && !elder.consent) return res.status(403).json({ error: 'Consent is not recorded for this person yet. Tick it in Care plan, then try again.' });
  if (!phoneReady()) return res.status(503).json({ error: 'Twilio and BASE_URL are not set in .env' });
  if (!elder.phone) return res.status(400).json({ error: 'Save a phone number first' });
  try {
    await ring(elder, { time: nextDoseTime(elder), lang: req.body.lang });
    res.json({ ok: true });
  } catch (err) {
    console.error('Call failed:', err.message);
    res.status(502).json({ error: err.message });
  }
});

// ---- Talk in browser ----
app.post('/api/browser/start', limit(20), needFamily, (req, res) => {
  try {
    const elder = pickElder(req.body.elder);
    const lang = normLang(req.body.lang) ;
    const call = startCall(elder, { time: nextDoseTime(elder), lang, mode: 'browser' });
    call.status = 'in_progress';
    save();
    res.json({ id: call.id, say: call.opening });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/browser/reply', limit(80), async (req, res) => {
  const call = findCall(req.body.id);
  if (!call || call.mode !== 'browser') return res.status(404).json({ error: 'Call not found' });
  if (call.status === 'in_progress' && !req.body.text) call.status = 'ringing';
  res.json(await handleReply(call, req.body.text));
});

// ---- Twilio webhooks ----
const fromTwilio = [
  express.urlencoded({ extended: false }),
  (req, res, next) => {
    const url = `${(env.BASE_URL || '').replace(/\/$/, '')}${req.originalUrl}`;
    const signed = req.get('x-twilio-signature') && twilio.validateRequest(env.TWILIO_AUTH_TOKEN, req.get('x-twilio-signature'), url, req.body || {});
    const ok = env.TWILIO_AUTH_TOKEN && (signed || keyOk(req.query.id, req.query.k));
    ok ? next() : res.sendStatus(403);
  },
];

const HINTS = {
  hi: { took: 'हाँ, नहीं, ले ली, नहीं ली, ठीक हूँ, चक्कर, दर्द', mood: 'ठीक हूँ, अच्छा, नहीं, चक्कर, दर्द, अकेला, नींद', yn: 'हाँ, नहीं, हो गई, अभी नहीं' },
  en: { took: 'yes, no, taken, not yet, fine, dizzy, pain', mood: 'fine, good, not well, dizzy, pain, lonely, sleep', yn: 'yes, no, done, not yet' },
  bn: { took: 'হ্যাঁ, না, খেয়েছি, খাইনি, ভালো আছি, মাথা ঘোরা, ব্যথা', mood: 'ভালো, ভালো না, মাথা ঘোরা, ব্যথা, একা, ঘুম', yn: 'হ্যাঁ, না, হয়েছে, এখনও না' },
  mr: { took: 'हो, नाही, घेतलं, घेतली नाही, बरा आहे, चक्कर, दुखतं', mood: 'बरं, बरं नाही, चक्कर, दुखतं, एकटं, झोप', yn: 'हो, नाही, झालं, अजून नाही' },
  te: { took: 'అవును, లేదు, వేసుకున్నాను, వేసుకోలేదు, బాగున్నాను, తల తిరుగుతోంది, నొప్పి', mood: 'బాగుంది, బాగోలేదు, తల తిరుగుతోంది, నొప్పి, ఒంటరిగా, నిద్ర', yn: 'అవును, లేదు, అయింది, ఇంకా లేదు' },
  ta: { took: 'ஆம், இல்லை, சாப்பிட்டேன், சாப்பிடவில்லை, நன்றாக இருக்கிறேன், தலை சுற்றல், வலி', mood: 'நன்றாக, சரியில்லை, தலை சுற்றல், வலி, தனிமை, தூக்கம்', yn: 'ஆம், இல்லை, முடிந்தது, இன்னும் இல்லை' },
  gu: { took: 'હા, ના, લીધી, લીધી નથી, સારું છે, ચક્કર, દુખાવો', mood: 'સારું, સારું નથી, ચક્કર, દુખાવો, એકલું, ઊંઘ', yn: 'હા, ના, થઈ ગયું, હજી નથી' },
};

function twiml(res, call, say, done) {
  const response = new twilio.twiml.VoiceResponse();
  const { voice, twilioLang } = voices[call.lang];
  if (done) {
    response.say({ voice, language: twilioLang }, say);
    response.hangup();
  } else {
    const hints = HINTS[call.lang] || HINTS.en;
    const gather = response.gather({
      input: 'speech dtmf',
      numDigits: 1,
      language: twilioLang,
      speechTimeout: 'auto',
      timeout: call.step === 'memory' ? 12 : 8,
      hints: call.step === 'took' ? hints.took : call.step === 'mood' ? hints.mood : ['effect', 'exercise'].includes(call.step) ? hints.yn : undefined,
      ...(env.SPEECH_MODEL ? { speechModel: env.SPEECH_MODEL } : {}),
      action: `${env.BASE_URL.replace(/\/$/, '')}/voice/answer?id=${call.id}&k=${callKey(call.id)}`,
      method: 'POST',
      actionOnEmptyResult: true,
    });
    gather.say({ voice, language: twilioLang }, say);
  }
  res.type('text/xml').send(response.toString());
}

app.post('/voice/start', fromTwilio, (req, res) => {
  console.log('[voice] start', req.query.id);
  const call = findCall(req.query.id);
  if (!call) return res.sendStatus(404);
  twiml(res, call, call.opening, false);
});

app.post('/voice/answer', fromTwilio, async (req, res) => {
  const call = findCall(req.query.id);
  if (!call) return res.sendStatus(404);
  const spoken = req.body?.SpeechResult;
  const digit = req.body?.Digits;
  console.log('[voice] answer', req.query.id, call.step, JSON.stringify({ said: spoken, confidence: req.body?.Confidence, digit }));
  const keyed = !spoken && Boolean(digit);
  const reply = await handleReply(call, spoken || digitsAsText(call.lang, call.step, digit), { key: keyed });
  twiml(res, call, reply.say || lines.noAnswer(call.lang), reply.done);
});

// Fires when the call ends for any reason, including no answer or hang-up.
app.post('/voice/status', fromTwilio, (req, res) => {
  const call = findCall(req.query.id);
  console.log('[voice] ended', req.query.id, req.body?.CallStatus, req.body?.CallDuration + 's');
  if (call) finish(call);
  res.sendStatus(204);
});

// ---- Scheduler ----
// A hosted serverless copy has no clock that keeps running, so the reminder calls only run on a server that stays up.
const serverless = Boolean(env.VERCEL);
if (!serverless) {
  const fired = new Set();
  setInterval(() => {
    // Close calls nobody finished (browser tab closed, phone never reported back).
    for (const call of db.calls) if (!call.done && Date.now() - Date.parse(call.at) > 10 * 60_000) finish(call);
    if (!phoneReady()) return;
    const now = nowHHMM();
    for (const elder of db.elders) {
      if (!elder.phone || elder.demo || !elder.consent) continue;
      const key = `${elder.id} ${new Date().toDateString()} ${now}`;
      if (!fired.has(key) && elder.meds.some((m) => m.times.includes(now))) {
        fired.add(key);
        ring(elder, { time: now }).catch((e) => console.error('Scheduled call failed:', e.message));
      }
    }
    for (const call of db.calls.filter((c) => c.retryAt && c.retryAt <= Date.now())) {
      const elder = elderOf(call.elderId);
      delete call.retryAt;
      save();
      if (elder?.phone) ring(elder, { time: call.time, lang: call.lang, attempt: 2 }).catch((e) => console.error('Retry call failed:', e.message));
    }
  }, 20_000);

  // Heat and cold warnings: look up each town's forecast now and every few hours.
  const warmWeather = () => [...new Set(db.elders.map((e) => e.town).filter(Boolean))].forEach(refreshWeather);
  warmWeather();
  setInterval(warmWeather, 3 * 3600_000);


}

app.use((err, req, res, next) => {
  console.error(err.message);
  res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 500).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Photo must be under 5 MB' : 'Server error' });
});

// Once a day: drop the word-for-word text of old calls.
export default app;

if (!serverless) {
  setInterval(() => { if (pruneOld()) save(); }, 24 * 3600_000);
  process.on('unhandledRejection', (err) => console.error('Unhandled error:', err?.message || err));
  const server = app.listen(env.PORT || 3000, () => {
    console.log(`Hello Health on http://localhost:${server.address().port}`);
    if (encryptionOn()) { reseal(); console.log('Data and uploaded scans are encrypted at rest.'); }
    else console.log('Data is stored as plain text. Set DATA_KEY in .env to encrypt it.');
    startBot();
  });
  // A stop request (Ctrl-C or a host restart) writes everything first.
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { try { save(); } finally { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); } });
}
