// Camera form-check for the 10-minute exercise. Everything runs on the person's own phone or laptop:
// the picture is read by an on-device pose model (MediaPipe, served from /vendor), never recorded, never uploaded.
// Part 1 is plain maths on body points (testable in Node). Part 2 is the camera, the small picture and the spoken advice.
// It is a helper that points out common slips. It is not a medical check and it never replaces the "stop if it hurts" rule.

const COACH_TEXT = {
  hi: {
    frame: 'मैं आपका सिर और कंधे नहीं देख पा रही हूँ। कृपया कैमरे के सामने थोड़ा पीछे बैठिए।',
    slouch: 'थोड़ा सीधे बैठिए, सीना ऊपर रखिए।',
    uneven: 'दोनों कंधे बराबर रखिए, एक तरफ़ मत झुकिए।',
    armsUneven: 'दोनों हाथ एक साथ, एक ही ऊँचाई तक उठाइए।',
    armsBent: 'हाथ सीधे रखिए, कोहनी मत मोड़िए।',
    armsHigher: 'हाथ थोड़ा और ऊपर उठाइए, जितना आराम से हो सके।',
    bendMore: 'थोड़ा और बगल में झुकिए, आराम से।',
    bendLess: 'इतना ज़्यादा मत झुकिए, धीरे और थोड़ा-सा।',
    twistMore: 'कमर से थोड़ा और मुड़िए, आराम से।',
    turnHead: 'गर्दन थोड़ी और मोड़िए, धीरे से, झटका मत दीजिए।',
    liftKnee: 'घुटना थोड़ा और ऊपर उठाइए, एक-एक करके।',
    straighten: 'पैर पूरा सीधा कीजिए, आराम से।',
    standFully: 'पूरा खड़े होइए, फिर धीरे से बैठिए।',
    legOut: 'पैर थोड़ा और बगल में ले जाइए, सीधा रखकर।',
  },
  en: {
    frame: 'I cannot see your head and shoulders. Please sit a little further back from the camera.',
    slouch: 'Sit up a little straighter and lift your chest.',
    uneven: 'Keep both shoulders level. Do not lean to one side.',
    armsUneven: 'Raise both arms together, to the same height.',
    armsBent: 'Keep your arms straight. Do not bend your elbows.',
    armsHigher: 'Raise your arms a little higher, as far as is comfortable.',
    bendMore: 'Lean a little more to the side, gently.',
    bendLess: 'That is too far. Lean only a little, slowly.',
    twistMore: 'Turn a little more from the waist, gently.',
    turnHead: 'Turn your head a little more, slowly, with no jerking.',
    liftKnee: 'Lift your knee a little higher, one at a time.',
    straighten: 'Straighten your leg fully, nice and easy.',
    standFully: 'Stand up fully, then sit down slowly.',
    legOut: 'Take your leg a little further out to the side, keeping it straight.',
  },
};
const COACH_UI = {
  hi: { toggle: '📷 कैमरे से मेरी कसरत देखिए', on: 'कैमरा चालू है ✅', note: 'वीडियो सिर्फ़ इसी फ़ोन पर रहता है। कुछ रिकॉर्ड या भेजा नहीं जाता। यह सिर्फ़ मदद है, डॉक्टर नहीं।', loading: 'कैमरा तैयार हो रहा है…', good: '✅ आप सही कर रहे हैं', seeing: 'कैमरा देख रहा है', denied: 'कैमरा नहीं खुला। कोई बात नहीं, कसरत बिना कैमरे के जारी है।', off: 'कैमरा बंद करें', ready: 'कैमरा तैयार है। कसरत शुरू कीजिए।' },
  en: { toggle: '📷 Watch my form with the camera', on: 'Camera is on ✅', note: 'The video stays on this phone. Nothing is recorded or sent. It is only a helper, not a doctor.', loading: 'Getting the camera ready…', good: '✅ You are doing it right', seeing: 'Camera is watching', denied: 'The camera did not open. That is fine, the exercise goes on without it.', off: 'Turn camera off', ready: 'Camera is ready. Please start the exercise.' },
};

const PoseCoach = (() => {
  const LM = { nose: 0, lS: 11, rS: 12, lE: 13, rE: 14, lW: 15, rW: 16, lH: 23, rH: 24, lK: 25, rK: 26, lA: 27, rA: 28 };
  const deg = (r) => (r * 180) / Math.PI;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const angleAt = (a, b, c) => { // angle at b between a and c, degrees
    const v1 = { x: a.x - b.x, y: a.y - b.y }; const v2 = { x: c.x - b.x, y: c.y - b.y };
    const d = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y);
    if (!d) return 180;
    return deg(Math.acos(Math.max(-1, Math.min(1, (v1.x * v2.x + v1.y * v2.y) / d))));
  };

  // One snapshot of the body in plain numbers. Returns null if the shoulders are not both visible.
  function metrics(lm) {
    if (!Array.isArray(lm) || lm.length < 29) return null;
    const p = (i) => lm[i];
    const seen = (...ids) => ids.every((i) => (lm[i]?.visibility ?? 0) > 0.5);
    if (!seen(LM.lS, LM.rS)) return null;
    const sh = mid(p(LM.lS), p(LM.rS));
    const shoulderW = dist(p(LM.lS), p(LM.rS));
    if (shoulderW < 0.04) return null;
    const hips = seen(LM.lH, LM.rH);
    const hip = hips ? mid(p(LM.lH), p(LM.rH)) : null;
    const unit = hips ? dist(sh, hip) : shoulderW * 1.6;
    const m = { shoulderW, unit, hips, tilt: deg(Math.atan2(p(LM.lS).y - p(LM.rS).y, p(LM.lS).x - p(LM.rS).x)) };
    m.tilt = Math.abs(m.tilt) > 90 ? 180 - Math.abs(m.tilt) : Math.abs(m.tilt);
    if (hips) { m.lean = deg(Math.atan2(sh.x - hip.x, hip.y - sh.y)); m.hipY = hip.y; }
    if (seen(LM.nose)) m.noseOff = (p(LM.nose).x - sh.x) / shoulderW;
    for (const [side, S, E, W] of [['R', LM.rS, LM.rE, LM.rW], ['L', LM.lS, LM.lE, LM.lW]]) {
      if (seen(W)) m[`wrist${side}`] = (p(S).y - p(W).y) / unit; // 1 = a whole torso above the shoulder
      if (seen(S, E, W)) m[`elbow${side}`] = angleAt(p(S), p(E), p(W));
    }
    if (seen(LM.lK, LM.rK)) m.kneeDiff = (p(LM.lK).y - p(LM.rK).y) / unit;
    if (seen(LM.lA, LM.rA)) m.ankleSep = Math.abs(p(LM.lA).x - p(LM.rA).x) / unit;
    for (const [side, H, K, A] of [['R', LM.rH, LM.rK, LM.rA], ['L', LM.lH, LM.lK, LM.lA]]) if (seen(H, K, A)) m[`leg${side}`] = angleAt(p(H), p(K), p(A));
    return m;
  }

  // Helpers over the last few seconds: frames = [{ t (seconds), m }]
  const recent = (frames, now, secs) => frames.filter((f) => f.m && now - f.t <= secs);
  const vals = (fs, key) => fs.map((f) => f.m[key]).filter((v) => typeof v === 'number');
  const spread = (a) => (a.length ? Math.max(...a) - Math.min(...a) : null);
  const share = (fs, test) => (fs.length ? fs.filter((f) => test(f.m)).length / fs.length : 0);

  // Which slips to point out for this exercise right now. Most important first. Conservative on purpose:
  // a wrong correction is worse than a missed one, so each rule needs several seconds of the same thing.
  function evaluate(id, frames, now, elapsed) {
    const out = [];
    const last = recent(frames, now, 3);
    const win = recent(frames, now, 8);
    // The camera cannot see the person: say so, and give no other advice.
    const lastAll = frames.filter((f) => now - f.t <= 3);
    if (lastAll.length >= 6 && lastAll.filter((f) => !f.m).length / lastAll.length > 0.8) return ['frame'];
    if (last.length < 5) return out;
    const sideways = id === 'side-bend'; const moving = ['sit-stand', 'shoulder', 'side-bend', 'twist'].includes(id);
    if (!moving && share(last, (m) => m.hips && Math.abs(m.lean) > 18) > 0.8) out.push('slouch');
    if (!sideways && id !== 'shoulder' && share(last, (m) => m.tilt > 13) > 0.8) out.push('uneven');
    const long = win.length >= 24 && elapsed >= 12; // a full window of frames, and the step is well under way
    if (id === 'arms-up') {
      if (share(last, (m) => m.wristR != null && m.wristL != null && Math.abs(m.wristR - m.wristL) > 0.45 && Math.max(m.wristR, m.wristL) > 0.3) > 0.5) out.push('armsUneven');
      if (share(last, (m) => m.wristR > 0.5 && m.wristL > 0.5 && (m.elbowR < 135 || m.elbowL < 135)) > 0.6) out.push('armsBent');
      const hi = vals(win, 'wristR').concat(vals(win, 'wristL'));
      if (long && elapsed >= 16 && hi.length >= 20 && Math.max(...hi) < 0.25) out.push('armsHigher');
    }
    if (long && id === 'side-bend') { const l = vals(win, 'lean').map(Math.abs); if (l.length >= 20) { if (Math.max(...l) < 7) out.push('bendMore'); else if (Math.max(...l) > 38) out.push('bendLess'); } }
    if (long && id === 'twist') { const w = vals(win, 'shoulderW'); if (w.length >= 20 && spread(w) / Math.max(...w) < 0.12) out.push('twistMore'); }
    if (long && id === 'neck') { const n = vals(win, 'noseOff'); if (n.length >= 20 && spread(n) < 0.18) out.push('turnHead'); }
    if (long && (id === 'march-seated' || id === 'march-standing')) { const k = vals(win, 'kneeDiff'); if (k.length >= 20 && spread(k) < 0.08) out.push('liftKnee'); }
    if (long && id === 'leg-extend') { const a = vals(win, 'legR').concat(vals(win, 'legL')); if (a.length >= 20 && Math.max(...a) < 150) out.push('straighten'); }
    if (long && id === 'sit-stand') { const h = vals(win, 'hipY'); if (h.length >= 20 && spread(h) < 0.08) out.push('standFully'); }
    if (long && id === 'side-leg') { const s = vals(win, 'ankleSep'); if (s.length >= 20 && spread(s) < 0.3) out.push('legOut'); }
    return out;
  }

  return { LM, metrics, evaluate };
})();

if (typeof module !== 'undefined') module.exports = { PoseCoach, COACH_TEXT, COACH_UI };

// ───────── Part 2: the camera (browser only) ─────────
let poseLoading = null;
function loadPoseLibrary() {
  poseLoading ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'vendor/mediapipe-pose/pose.js';
    s.onload = () => resolve(window.Pose);
    s.onerror = () => { poseLoading = null; reject(new Error('pose model missing')); };
    document.head.append(s);
  });
  return poseLoading;
}

// Starts the camera and the pose model inside `box`. Returns { setStep(id), pause(bool), stop() } or throws if the camera is refused.
// `say(text)` speaks a correction; `busy()` says if the instruction voice is talking right now.
async function startCoach(box, { lang, say, busy, hold = {} }) {
  // `hold` lets the caller cancel while the camera is still starting: hold.cancelled = true, then hold.release() switches the camera off at once.
  const U = I18N.part('coachUi', lang, COACH_UI); const T = I18N.part('coach', lang, COACH_TEXT);
  const video = el('video', { autoplay: true, muted: true, playsInline: true, className: 'coachvideo' });
  video.muted = true; video.setAttribute('playsinline', '');
  const msg = el('div', { className: 'coachmsg', textContent: U.loading });
  box.replaceChildren(el('div', { className: 'coachview' }, video), msg);
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } }, audio: false });
  const release = () => stream.getTracks().forEach((t) => t.stop());
  hold.release = release;
  if (hold.cancelled) { release(); throw new Error('cancelled'); }
  video.srcObject = stream;
  let Pose;
  try { Pose = await loadPoseLibrary(); } catch (e) { release(); throw e; }
  if (hold.cancelled) { release(); throw new Error('cancelled'); }
  const pose = new Pose({ locateFile: (f) => `vendor/mediapipe-pose/${f}` });
  pose.setOptions({ modelComplexity: 0, smoothLandmarks: true, enableSegmentation: false, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
  let stepId = null; let stepAt = Date.now(); let paused = true; let dead = false; let frames = []; let lastSpoke = 0; const said = {};

  pose.onResults((res) => {
    if (dead) return;
    const now = Date.now() / 1000;
    const lm = res.poseLandmarks || null;
    // The person sees only their own live picture. The body points are used for checking, never drawn on top.
    if (paused) return;
    frames.push({ t: now, m: PoseCoach.metrics(lm) });
    frames = frames.filter((f) => now - f.t <= 10);
    const elapsed = (Date.now() - stepAt) / 1000;
    const issues = elapsed >= 6 ? PoseCoach.evaluate(stepId, frames, now, elapsed) : [];
    if (!issues.length) { msg.className = 'coachmsg ok'; msg.textContent = U.good; return; }
    const key = issues[0];
    msg.className = 'coachmsg warn'; msg.textContent = `👀 ${T[key]}`;
    // Speak only between the instructions, not on top of them, and not too often or the same thing twice in a row.
    if (!busy() && now - lastSpoke > 14 && now - (said[key] || 0) > 30) { lastSpoke = now; said[key] = now; say(T[key]); }
  });

  let busyNow = false;
  const loop = async () => {
    if (dead) return;
    if (video.readyState >= 2 && !busyNow) { busyNow = true; try { await pose.send({ image: video }); } catch { /* skip a frame */ } busyNow = false; }
    setTimeout(loop, 110); // about 8 pictures a second is plenty for slow exercises and easy on old phones
  };
  try { await pose.initialize(); } catch (e) { release(); throw e; } // never leave the camera on if the model will not load
  if (hold.cancelled) { release(); try { pose.close(); } catch { /* ignore */ } throw new Error('cancelled'); }
  msg.textContent = U.ready;
  loop();
  return {
    setStep(id) { stepId = id; stepAt = Date.now(); frames = []; },
    pause(p) { paused = p; if (p) { frames = []; } },
    go() { paused = false; stepAt = Date.now(); frames = []; },
    stop() { dead = true; release(); try { pose.close(); } catch { /* ignore */ } },
  };
}
