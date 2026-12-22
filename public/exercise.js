// The 10-minute routine: an animated person (figure.js), a big timer, spoken steps, encouragement, Pause / Next / Stop.

// Spoken encouragement, said between the instructions so the person keeps going.
const CHEERS = {
  hi: ['आप बहुत अच्छा कर रहे हैं, करते रहिए!', 'शाबाश! आप कर सकते हैं, बस ऐसे ही करते रहिए।', 'वाह, बहुत बढ़िया! थोड़ा और, करते रहिए।', 'हिम्मत रखिए, आप कर सकते हैं। करते रहिए!', 'बिल्कुल सही! आराम से, करते रहिए।', 'बहुत अच्छे! आप कमाल कर रहे हैं, करते रहिए।'],
  en: ['You are doing very well. Keep going!', 'Well done! You can do it. Just keep going.', 'Wonderful! A little more, keep going.', 'Stay with it. You can do it. Keep going!', 'That is exactly right. Nice and easy, keep going.', 'Very good! You are doing great. Keep it up!'],
};

const EX_TEXT = {
  hi: { start: 'शुरू करें', pause: '⏸ रुकें', resume: '▶ चलिए', next: 'आगे ⏭', stop: '✋ रोकें', done: 'शाबाश! आज की 10 मिनट कसरत पूरी हुई', why: 'क्या हुआ? कारण बताइए', dizzy: '😵 चक्कर आया', pain: '😣 दर्द हुआ', breathless: '😮‍💨 साँस फूली', tired: '😴 बस थक गया', ok: 'कोई बात नहीं। आराम कीजिए। परिवार को बता दिया गया है।', okTired: 'कोई बात नहीं, जितना हुआ बहुत अच्छा है।', step: 'कसरत', of: 'में से', minutes: 'मिनट' },
  en: { start: 'Start', pause: '⏸ Pause', resume: '▶ Resume', next: 'Next ⏭', stop: '✋ Stop', done: 'Well done! Today’s 10 minutes are done', why: 'What happened?', dizzy: '😵 Felt dizzy', pain: '😣 Had pain', breathless: '😮‍💨 Out of breath', tired: '😴 Just tired', ok: 'That is fine. Please rest. Your family has been told.', okTired: 'That is fine. What you did is good.', step: 'Exercise', of: 'of', minutes: 'minutes' },
};

// Runs the routine inside `box`. `send(reason, minutes)` reports to the server. `onDone()` returns to the app.
async function runExercise(box, { level, plan, lang, send, onDone }) {
  const X = I18N.part('ex', lang, EX_TEXT);
  const CH = I18N.part('cheers', lang, CHEERS);
  let routine;
  try { routine = await api(`/api/exercises?level=${level}&lang=${lang}${plan?.add?.length ? `&add=${plan.add.join(',')}` : ''}${plan?.remove?.length ? `&remove=${plan.remove.join(',')}` : ''}`); } catch (e) { box.replaceChildren(el('p', { className: 'empty', textContent: e.message })); return () => {}; }
  const total = routine.seconds;
  let idx = 0; let left = 0; let spent = 0; let paused = false; let timer = null; let lineAt = 0; let dead = false; let cheered = [false, false]; let cheerN = Math.floor(Math.random() * 6);
  let wantCam = false; let camOff = false; let coach = null; const hold = {}; const CU = I18N.part('coachUi', lang, COACH_UI);
  const say = (t) => { if (!dead) speak(t, lang); };
  // Get the voice for every sentence ready while the person reads the list.
  prewarmVoice([routine.safety, X.done, ...CH, ...routine.steps.flatMap((s) => [`${s.name}. ${s.lines[0]}`, ...s.lines.slice(1)])], lang);

  let fig = null;
  const stopCam = () => { camOff = true; hold.cancelled = true; hold.release?.(); coach?.stop(); coach = null; }; // camOff also stops a camera that is still starting up
  const cleanup = () => { dead = true; clearInterval(timer); speechSynthesis?.cancel(); fig?.destroy(); stopCam(); };

  function intro() {
    box.replaceChildren(
      el('div', { className: 'safety', textContent: `⚠️ ${routine.safety}` }),
      el('p', { className: 'muted', textContent: `${routine.steps.length} ${X.step} · 10 ${X.minutes}` }),
      el('ol', { className: 'muted' }, ...routine.steps.map((s) => el('li', { textContent: s.name }))),
      navigator.mediaDevices?.getUserMedia ? el('label', { className: 'camopt' }, el('input', { type: 'checkbox', onchange: (e) => { wantCam = e.target.checked; } }), el('span', {}, el('b', { textContent: CU.toggle }), el('small', { textContent: CU.note }))) : null,
      el('button', { className: 'big', style: 'width:100%', textContent: X.start, onclick: () => { say(routine.safety); setTimeout(() => begin(), 200); } }));
  }

  function begin() {
    const stage = el('div', { className: 'stage' });
    const figBox = el('div', { className: 'figbox' });
    stage.append(figBox);
    fig = createFigure(figBox, { id: routine.steps[0].id, secs: routine.steps[0].seconds });
    const name = el('div', { className: 'stepname' });
    const count = el('div', { className: 'count' });
    const line = el('div', { className: 'line' });
    const bar = el('i');
    const pauseBtn = el('button', { className: 'big alt', textContent: X.pause });
    const counter = el('div', { className: 'muted' });
    const cheer = el('div', { className: 'cheer' });
    stage.append(counter, name, count, line, cheer);
    const camBox = el('div', { className: 'coach' });
    camBox.hidden = !wantCam;
    box.replaceChildren(stage, camBox, el('div', { className: 'progress' }, bar),
      el('div', { className: 'row' }, pauseBtn, el('button', { className: 'big alt', textContent: X.next, onclick: () => next() })),
      el('button', { className: 'ghost', style: 'width:100%', textContent: X.stop, onclick: () => halt() }));

    const show = () => {
      const s = routine.steps[idx];
      fig.set(s.id, s.seconds);
      coach?.setStep(s.id);
      counter.textContent = `${idx + 1} ${X.of} ${routine.steps.length}`;
      name.textContent = s.name;
      line.textContent = s.lines[0];
      lineAt = 0; cheered = [false, false]; cheer.textContent = '';
      left = s.seconds;
      count.textContent = left;
      say(`${s.name}. ${s.lines[0]}`);
    };
    const tick = () => {
      if (paused) return;
      left -= 1; spent += 1;
      const s = routine.steps[idx];
      const per = s.seconds / s.lines.length;
      const want = Math.min(s.lines.length - 1, Math.floor((s.seconds - left) / per));
      if (want !== lineAt) { lineAt = want; line.textContent = s.lines[want]; say(s.lines[want]); }
      // between the instructions: after the 1st and 2nd line has been said, cheer the person on
      const el_ = s.seconds - left;
      [0.62, 1.62].forEach((k, i) => { if (!cheered[i] && el_ >= Math.round(per * k) && el_ < per * (k + 0.38)) { cheered[i] = true; const c = CH[cheerN++ % CH.length]; cheer.textContent = `💪 ${c}`; say(c); setTimeout(() => { if (cheer.textContent.endsWith(c)) cheer.textContent = ''; }, 6000); } });
      count.textContent = Math.max(left, 0);
      bar.style.width = `${Math.min(100, (spent / total) * 100)}%`;
      if (left <= 0) next();
    };
    function next() {
      idx += 1;
      if (idx >= routine.steps.length) return finish();
      show();
    }
    pauseBtn.onclick = () => { paused = !paused; coach?.pause(paused); fig.pause(paused); pauseBtn.textContent = paused ? X.resume : X.pause; if (paused) speechSynthesis?.cancel(); };
    show();
    count.textContent = left;
    timer = setInterval(tick, 1000);
    if (wantCam) {
      // The exercise starts at once; the camera joins as soon as it is ready. If it is refused, the exercise just goes on.
      startCoach(camBox, { lang, hold, say: (t) => say(t), busy: () => !!voiceAudio || !!speechSynthesis?.speaking })
        .then((c) => { if (dead || camOff) return c.stop(); coach = c; c.setStep(routine.steps[idx].id); if (!paused) c.go(); })
        .catch(() => { if (!camOff) camBox.replaceChildren(el('p', { className: 'muted', textContent: CU.denied })); });
    }
  }

  async function finish() {
    clearInterval(timer); stopCam();
    const mins = Math.max(1, Math.round(spent / 60));
    say(X.done);
    try { await send('', mins); } catch { /* shown below anyway */ }
    box.replaceChildren(el('div', { className: 'card', style: 'text-align:center' }, el('div', { style: 'font-size:4rem', textContent: '🎉' }), el('h2', { textContent: X.done }), el('p', { className: 'muted', textContent: `${mins} ${X.minutes}` })), el('button', { className: 'big', style: 'width:100%', textContent: 'OK', onclick: onDone }));
  }

  function halt() {
    paused = true; clearInterval(timer); speechSynthesis?.cancel(); stopCam();
    const mins = Math.round(spent / 60);
    const pick = async (reason) => {
      try { await send(reason, mins); } catch { /* ignore */ }
      const msg = reason === 'tired' ? X.okTired : X.ok;
      say(msg);
      box.replaceChildren(el('div', { className: 'card' }, el('h2', { textContent: msg })), el('button', { className: 'big', style: 'width:100%', textContent: 'OK', onclick: onDone }));
    };
    box.replaceChildren(el('h2', { textContent: X.why }), el('div', { className: 'choice' }, ...['dizzy', 'pain', 'breathless', 'tired'].map((r) => el('button', { textContent: X[r], onclick: () => pick(r) }))));
  }

  intro();
  return cleanup;
}
