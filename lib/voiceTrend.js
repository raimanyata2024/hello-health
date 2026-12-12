// "आवाज़ से पहचान": has the way this person talks changed from THEIR OWN usual?
// It only compares a person with themselves (answer length, needing things repeated, searching for words, the word game).
// It never labels a condition. A drift only says: "worth mentioning to the doctor".

const REPEAT = /\b(what|pardon|repeat|sorry|once more)\b|क्या\s*\?|फिर से|दोबारा|समझ नहीं|सुना नहीं|क्या बोला|क्या कहा/i;
const HESITATE = /\b(um+|uh+|hmm+|er+)\b|याद नहीं आ रहा|क्या कहते हैं|वो क्या|वह क्या|क्या नाम|\.\.\.|…|what do you call/i;

const words = (t) => String(t).trim().split(/\s+/).filter(Boolean).length;
const median = (a) => {
  const s = a.slice().sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null;
};
const mean = (a) => (a.length ? a.reduce((n, x) => n + x, 0) / a.length : null);

// From one finished call. Key presses carry no words, so they are ignored.
export function featuresOf(call) {
  const said = (call.transcript || []).filter((t) => t.who === 'patient' && !t.key);
  if (!said.length) return null;
  const rep = (call.silences || 0) + said.filter((t) => REPEAT.test(t.text)).length;
  const hes = said.filter((t) => HESITATE.test(t.text)).length;
  return { w: Math.round((10 * said.reduce((n, t) => n + words(t.text), 0)) / said.length) / 10, rep, hes };
}

const DAY = 86_400_000;

export function voiceTrend(elder, calls, now = Date.now()) {
  const withF = calls
    .filter((c) => c.done && c.features)
    .map((c) => ({ t: Date.parse(c.at), f: c.features }))
    .sort((a, b) => a.t - b.t);
  const recent = withF.filter((x) => now - x.t <= 5 * DAY);
  const base = withF.filter((x) => now - x.t > 5 * DAY && now - x.t <= 33 * DAY);
  const brain = (elder.brain || []).map((b) => ({ t: Date.parse(b.date), frac: b.score / b.max })).filter((b) => Number.isFinite(b.t));
  const bRecent = brain.filter((b) => now - b.t <= 5 * DAY);
  const bBase = brain.filter((b) => now - b.t > 5 * DAY && now - b.t <= 33 * DAY);

  const out = { ready: false, drift: false, reasons: [], recentCalls: recent.length, baselineCalls: base.length };
  if (base.length >= 4 && recent.length >= 3) {
    out.ready = true;
    const bw = median(base.map((x) => x.f.w));
    const rw = median(recent.map((x) => x.f.w));
    const bPain = mean(base.map((x) => x.f.rep + x.f.hes));
    const rPain = mean(recent.map((x) => x.f.rep + x.f.hes));
    out.words = { usual: bw, now: rw };
    if (bw >= 2 && rw < bw * 0.6) out.reasons.push({ en: 'Answers are shorter than their usual', hi: 'जवाब उनके सामान्य से छोटे हैं' });
    if (rPain >= bPain + 1 && rPain >= 1.5) out.reasons.push({ en: 'Needs things repeated, or searches for words, more than usual', hi: 'बात दोहरानी पड़ती है या शब्द ढूँढते हैं, सामान्य से ज़्यादा' });
  }
  if (bBase.length >= 3 && bRecent.length >= 3) {
    out.ready = true;
    const b = mean(bBase.map((x) => x.frac));
    const r = mean(bRecent.map((x) => x.frac));
    out.brain = { usual: Math.round(b * 100), now: Math.round(r * 100) };
    if (r < b - 0.34) out.reasons.push({ en: 'The daily word game scores are lower than their usual', hi: 'रोज़ के शब्द-खेल में अंक उनके सामान्य से कम हैं' });
  }
  out.drift = out.reasons.length > 0;
  return out;
}
