// The elder's own screen. Big buttons, Hindi or English, everything can be read aloud.
// They can only add their own answers here. Medicines, reports and settings are changed by family and the doctor.
const q = new URLSearchParams(location.search);
// The private link carries the person and a code. It is kept on this phone, so the installed app opens with no link and no internet.
if (q.get('e') && q.get('t')) OFFLINE.remember(q.get('e'), q.get('t'));
const ID = q.get('e') || OFFLINE.remembered()?.e;
const TOKEN = q.get('t') || OFFLINE.remembered()?.t;
let H = null;
let lang = I18N.isLang(localStorage.getItem('elderLang')) ? localStorage.getItem('elderLang') : '';
let view = 'home';
let cleanup = () => {};

const t = (hi, en) => I18N.t(lang, hi, en);
const tf = (hi, en, ...v) => I18N.tf(lang, hi, en, ...v);
const setLang = (l) => { lang = l; localStorage.setItem('elderLang', lang); document.documentElement.lang = lang; };
const eapi = (path, options = {}) => api(path, { ...options, headers: { 'Content-Type': 'application/json', 'x-elder-token': TOKEN } });
const noNet = () => new Error(t('इंटरनेट की ज़रूरत है। थोड़ी देर बाद फिर कोशिश कीजिए।', 'This needs the internet. Please try again later.'));
const eget = (p) => eapi(p).catch((e) => { throw OFFLINE.isNetworkError(e) ? noNet() : e; });
// With no internet, a mood, pain, exercise or help answer is saved on the phone and sent later with its real time.
const SAVEABLE = /\/(mood|pain|exercise|sos)$/;
const epost = (p, body) => eapi(p, { method: 'POST', body: JSON.stringify(body) }).catch((e) => {
  if (!OFFLINE.isNetworkError(e)) throw e;
  if (!SAVEABLE.test(p)) throw noNet();
  OFFLINE.add(ID, p, body);
  if (/exercise$/.test(p) && H?.snap && body.minutes > 0) { H.snap.exercise = { ...(H.snap.exercise || {}), done: true }; OFFLINE.keep(ID, H); }
  updateBar();
  return { ok: true, queued: true };
});

// The strip at the top: no internet, answers waiting, answers just sent.
let stale = false;
let flash = '';
function updateBar() {
  const bar = $('offlineBar');
  const n = OFFLINE.pending(ID);
  const parts = [];
  if (stale || navigator.onLine === false) parts.push(t('इंटरनेट नहीं है। आपकी सहेजी हुई जानकारी दिख रही है।', 'No internet. Showing your saved information.'));
  if (n) parts.push(tf('इस फ़ोन में {0} जवाब सहेजे हैं। इंटरनेट आते ही भेज दिए जाएँगे।', 'Saved on this phone: {0}. They will be sent when the internet is back.', n));
  if (flash) parts.push(flash);
  bar.hidden = !parts.length;
  bar.textContent = parts.join(' ');
}
async function syncSaved() {
  if (!OFFLINE.pending(ID)) return;
  const sent = await OFFLINE.flush(ID, (path, body) => eapi(path, { method: 'POST', body: JSON.stringify(body) }));
  if (sent) { flash = t('सहेजे हुए जवाब भेज दिए गए।', 'Your saved answers were sent.'); setTimeout(() => { flash = ''; updateBar(); }, 8000); }
}
const root = $('view');
const speakBtn = (text) => el('button', { className: 'ghost small', type: 'button', textContent: t('🔊 सुनिए', '🔊 Read aloud'), onclick: () => speak(text, lang) });
const rest = (label, onclick, cls = 'big') => el('button', { className: cls, type: 'button', textContent: label, onclick });

function go(name) {
  cleanup(); cleanup = () => {};
  speechSynthesis?.cancel();
  view = name;
  window.scrollTo(0, 0);
  render();
}
$('back').onclick = () => go(GROUP[view] ? 'health' : 'home');
$('menuBtn').onclick = () => document.body.classList.toggle('menu-open');
$('helpBtn').onclick = () => { document.body.classList.remove('menu-open'); go('sos'); };
$('langBtn').onclick = () => go('settings');

async function load() {
  await syncSaved().catch(() => {});
  try {
    H = await eapi(`/api/elder/${ID}/home`);
    OFFLINE.keep(ID, H);
    stale = false;
  } catch (e) {
    // No internet: show what was saved the last time it worked.
    const kept = OFFLINE.isNetworkError(e) ? OFFLINE.kept(ID) : null;
    if (!kept) throw e;
    H = kept.data;
    stale = true;
  }
  updateBar();
  if (!lang) lang = I18N.norm(H.lang);
  document.documentElement.lang = lang;
}

const NAV = [['home', 'home', 'होम', 'Home'], ['health', 'heart', 'मेरी सेहत', 'My Health'], ['exercise', 'dumbbell', 'कसरत', 'Exercises'], ['meds', 'pill', 'दवाइयाँ', 'Medicines'], ['reports', 'file', 'रिपोर्ट', 'Reports'], ['game', 'gamepad', 'खेल', 'Games'], ['settings', 'sliders', 'सेटिंग', 'Settings']];
const GROUP = { vitals: 'health', mood: 'health', talk: 'health', breathe: 'health', memory: 'health', pain: 'health' };
function drawNav() {
  const cur = GROUP[view] || view;
  $('nav').replaceChildren(...NAV.map(([to, ic, hi, en]) => el('button', { className: 'nav', type: 'button', onclick: () => { document.body.classList.remove('menu-open'); go(to); } }, icon(ic, 20), t(hi, en))));
  [...$('nav').children].forEach((b, i) => { if (NAV[i][0] === cur) b.setAttribute('aria-current', 'page'); });
  $('helpTxt').textContent = t('मदद चाहिए? यहाँ दबाइए', 'Need Help? Call Us');
}

function setTitle(text) {
  $('title').textContent = text;
  $('back').hidden = NAV.some((n) => n[0] === view);
  $('backTxt').textContent = t('वापस', 'Back');
  $('langBtn').textContent = I18N.langs.find((x) => x.code === lang)?.native || 'English';
  drawNav();
  updateBar();
}

const VIEWS = {
  home() {
    setTitle(t('मेरा स्वास्थ्य', 'My Health Home'));
    const S = H.snap || {};
    const todayDone = !!S.exercise?.done;
    const nextDose = H.timeline.find((x) => x.state === 'due' || x.state === 'upcoming');
    const next = H.followups[0];
    const ampm = (x) => { if (!x) return ''; const [h, m] = x.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? t('सुबह', 'am') : t('बाद', 'pm')}`; };
    const dayWord = (f) => (f.daysLeft === 0 ? t('आज', 'today') : f.daysLeft === 1 ? t('कल', 'tomorrow') : new Date(`${f.date}T12:00:00`).toLocaleDateString(I18N.bcp(lang), { weekday: 'long', day: 'numeric', month: 'short' }));
    const D = DASH;
    const meds = S.meds || { total: 0, taken: 0, missed: 0 };
    const mins = S.exercise?.minutes || 0;

    const fig = el('div', { style: 'display:grid;place-items:center' });
    const homeFig = createFigure(fig, { id: 'arms-up' });
    const prevClean = cleanup; cleanup = () => { prevClean(); homeFig.destroy(); };
    const ring = el('div', { className: 'hh-ring', style: `--p:${Math.min(100, mins * 10)}` }, el('span', {}, todayDone ? '✓' : '10:00', el('small', { textContent: todayDone ? t(`${mins} मिनट हुई`, `${mins} min done`) : t('मिनट', 'Minutes') })));
    const routine = el('div', { className: 'hh-panel' },
      el('div', { className: 'ph' }, el('h2', { textContent: t('आज की सेहत दिनचर्या', 'Today’s Health Routine' ) }), el('button', { className: 'lnk', type: 'button', textContent: t('पूरा देखें', 'View Details'), onclick: () => go('exercise') })),
      el('div', { className: 'hh-routine', style: `--p:${Math.min(100, mins * 10)}` },
        fig,
        el('div', {}, el('h3', { textContent: t('कुर्सी की कसरत (10 मिनट)', 'Chair Exercises (10 min)') }),
          el('p', { textContent: t('चलते हुए आकृति के साथ-साथ करते जाइए', 'Follow the movements along with the animated guide') }),
          el('button', { className: 'hh-btn', type: 'button', onclick: () => go('exercise') }, icon('dumbbell', 18), todayDone ? t('फिर से करें', 'Do it again') : t('शुरू करें', 'Start'))),
        ring, el('i', { className: 'hh-prog' })));

    const row = (ok, text, right) => el('li', {}, el('span', { className: 'ic', style: ok ? '' : 'background:#fdeeda;color:#c77d0b' }, icon(ok ? 'check' : 'clock', 16)), el('span', { textContent: text }), right || null);
    const call = el('div', { className: 'hh-panel' },
      el('div', { className: 'ph' }, el('h2', { textContent: t('आज के फ़ोन का सार', 'Daily Call Summary') }), el('button', { className: 'lnk', type: 'button', textContent: t('पूरा देखें', 'View Details'), onclick: () => go('meds') })),
      el('ul', { className: 'hh-list' },
        row(meds.total > 0 && meds.taken === meds.total, !meds.total ? t('आज कोई दवाई नहीं', 'No medicines today') : meds.taken === meds.total ? t('सब दवाइयाँ ली गईं', 'All medicines taken') : t(`${meds.taken}/${meds.total} दवाइयाँ ली गईं`, `${meds.taken} of ${meds.total} medicines taken`)),
        row(!!S.mood, `${t('मूड', 'Mood')}: ${D.moodWord(S.mood, lang)}`),
        row(todayDone, `${t('कसरत', 'Exercise')}: ${todayDone ? t('हो गई', 'Done') : t('अभी नहीं', 'Not yet')}`),
        row(!!S.game, `${t('शब्द खेल', 'Word Game')}: ${S.game ? `${S.game.score}/${S.game.max}` : t('अभी नहीं', 'Not yet')}`, S.game ? el('span', { className: 'chk', style: 'color:#e29a2c' }, icon('star', 18)) : null)));

    const glance = el('div', { className: 'hh-panel' },
      el('div', { className: 'ph' }, el('h2', { textContent: t('एक नज़र में मेरी सेहत', 'Your Health at a Glance') }), el('button', { className: 'lnk', type: 'button', textContent: t('मेरा BP और शुगर', 'BP & sugar'), onclick: () => go('vitals') })),
      el('div', { className: 'hh-chartbox' }, D.trend(S.week || [], lang), D.legend(lang)));

    const remind = el('div', { className: 'hh-panel hh-reminder' },
      el('h2', {}, icon('bell', 18), t('याद दिलाना', 'Reminder')),
      nextDose
        ? el('div', { className: 'big' }, el('span', { className: 'ic' }, icon('pill', 24)), el('div', {}, el('b', { textContent: t('अगली दवाई', 'Next medicine') }), el('div', { textContent: `${ampm(nextDose.time)} · ${nextDose.meds.join(', ')}` })))
        : el('div', { className: 'big' }, el('span', { className: 'ic' }, icon('check', 24)), el('div', {}, el('b', { textContent: t('आज की सब दवाइयाँ हो गईं', 'All of today’s medicines are done') }), el('div', { className: 'muted', textContent: t('शाबाश!', 'Well done!') }))));

    const notes = [
      H.note && el('div', { className: 'info doc' }, el('b', { textContent: t('🩺 डॉक्टर का संदेश', '🩺 Message from your doctor') }), H.note.text),
      next && el('div', { className: `info${next.daysLeft <= 2 ? ' warn' : ''}` }, el('b', { textContent: t('📅 अगली मुलाक़ात', '📅 Next appointment') }), `${next.what}: ${dayWord(next)}${next.time ? `, ${ampm(next.time)}` : ''}`),
      H.instructions?.length ? el('div', { className: 'info doc' }, el('b', { textContent: t('🩺 डॉक्टर ने कहा है', '🩺 Your doctor asked you to') }), ...H.instructions.map((i) => el('div', { textContent: `• ${i.text}`, style: 'margin-top:6px' }))) : null,
    ].filter(Boolean);

    root.replaceChildren(
      el('div', { className: 'hh-head' }, D.avatar(H.name),
        el('div', {}, el('h1', { textContent: `${D.greeting(lang)}, ${`${H.name} ${t('जी', 'ji')}`.trim()}!` }), el('p', { textContent: t('स्वस्थ रहिए, आप बहुत अच्छा कर रही हैं!', 'Stay healthy, you’re doing great!') })),
        el('div', { className: 'right' }, el('span', { className: 'hh-date' }, icon('calendar', 16), D.today(lang)),
          el('button', { className: 'hh-bell', type: 'button', ariaLabel: t('सूचना', 'Notifications'), onclick: () => (notes.length ? notes[0].scrollIntoView({ behavior: 'smooth' }) : null) }, icon('bell', 20), notes.length ? el('i', { className: 'dot' }) : null))),
      D.tiles(S, lang),
      el('div', { className: 'hh-grid' }, routine, call),
      el('div', { className: 'hh-grid' }, glance, remind),
      ...notes,
      rest(t('🆘 मदद चाहिए', '🆘 I need help'), () => go('sos'), 'sos'));
  },

  // The rest of "My Health": everything that used to be a tile.
  health() {
    setTitle(t('मेरी सेहत', 'My Health'));
    const tile = (icn, hi, en, to, sub) => el('button', { className: 'tile', type: 'button', onclick: () => go(to) }, el('span', { className: 'ic', textContent: icn }), el('span', { textContent: t(hi, en) }), sub && el('small', { textContent: sub }));
    root.replaceChildren(
      el('p', { className: 'sub', textContent: t('अपनी सेहत से जुड़ी हर चीज़ यहाँ है', 'Everything about your health is here') }),
      el('div', { className: 'moretiles' },
        tile('❤️', 'मेरा BP और शुगर', 'My BP and sugar', 'vitals'),
        tile('🙂', 'मैं कैसा हूँ', 'How I feel', 'mood'),
        tile('💬', 'बात करें', 'Talk to Saathi', 'talk'),
        tile('🌬️', 'गहरी साँस', 'Calm breathing', 'breathe'),
        tile('📖', 'मेरी यादें', 'My memories', 'memory', H.memories ? `${H.memories}` : ''),
        tile('🩹', 'कहाँ दर्द है', 'Where it hurts', 'pain')));
  },

  settings() {
    setTitle(t('सेटिंग', 'Settings'));
    root.replaceChildren(
      el('div', { className: 'card' }, el('h2', { textContent: t('भाषा', 'Language') }),
        el('div', { className: 'langlist' }, ...I18N.langs.map((l) => rest(l.native, () => { setLang(l.code); go('settings'); }, lang === l.code ? 'big' : 'big alt')))),
      ...(OFFLINE.canInstall() ? [el('div', { className: 'card' }, el('h2', { textContent: t('इस फ़ोन पर ऐप की तरह रखें', 'Install on this phone') }), el('p', { textContent: t('बिना इंटरनेट भी खुलेगा।', 'It also opens without internet.') }), rest(t('ऐप लगाएँ', 'Install'), () => OFFLINE.install().then(() => go('settings'))))] : []),
      el('div', { className: 'card' }, el('h2', { textContent: t('मेरा कोड', 'Signed in as') }), el('p', { textContent: H.name })),
      el('button', { className: 'leave', type: 'button', textContent: t('बाहर निकलें', 'Sign out'), onclick: () => { ['hhElder', 'hhQueue', `hhHome:${ID}`].forEach((k) => localStorage.removeItem(k)); location.replace('/'); } }));
  },

  meds() {
    setTitle(t('मेरी दवाई', 'My medicines'));
    const FOOD = { before_food: t('खाने से पहले', 'before food'), after_food: t('खाने के बाद', 'after food'), with_food: t('खाने के साथ', 'with food'), any: '' };
    root.replaceChildren(
      ...(H.meds.length ? H.meds.map((m) => {
        const line = `${m.name}. ${m.purpose ? tf('यह {0}।', 'This is {0}.', m.purpose) : ''} ${m.times.join(', ')} ${FOOD[m.food]}`;
        return el('div', { className: 'card med' },
          el('div', { className: 'nm', textContent: m.name }),
          m.purpose ? el('div', { className: 'why', textContent: (lang === 'hi' ? `किसलिए: ${m.purpose}` : lang === 'en' || !hasDeva(m.purpose) ? tf('', 'For: {0}', m.purpose) : m.purpose) }) : el('div', { className: 'muted', textContent: t('यह किसलिए है, डॉक्टर से पूछिए', 'Ask your doctor what it is for') }),
          el('div', { textContent: `⏰ ${m.times.join(', ') || t('ज़रूरत पर', 'when needed')} ${FOOD[m.food] ? `· ${FOOD[m.food]}` : ''}` }),
          m.looks && el('div', { className: 'muted', textContent: tf('दिखती है: {0}', 'Looks like: {0}', m.looks) }),
          speakBtn(line));
      }) : [el('p', { className: 'empty', textContent: t('अभी कोई दवाई नहीं जुड़ी है', 'No medicines added yet') })]),
      el('p', { className: 'muted', textContent: t('दवाई बदलने के लिए डॉक्टर से पूछिए।', 'Please ask your doctor before changing any medicine.') }));
  },

  reports() {
    setTitle(t('मेरी रिपोर्ट', 'My reports'));
    const box = el('div');
    root.replaceChildren(el('p', { className: 'sub', textContent: t('हर रिपोर्ट को डॉक्टर ने जाँचा है। हरा हिस्सा ठीक सीमा है।', 'Your doctor checked each report. The green part is the usual range.') }), box);
    renderLabs(box, H.labs, lang, { speak: true, big: true });
  },

  vitals() {
    setTitle(t('मेरा BP और शुगर', 'My BP and sugar'));
    const sentence = (s) => s && el('div', { className: `card${s.ok ? '' : ' warnbox'}` }, el('h2', { textContent: I18N.pick(s, lang) }), speakBtn(I18N.pick(s, lang)));
    const any = H.view.bp || H.view.sugar;
    root.replaceChildren(
      ...(any ? [sentence(H.view.bp), sentence(H.view.sugar)] : [el('p', { className: 'empty', textContent: t('अभी कोई नाप नहीं है। परिवार या डॉक्टर नाप जोड़ेंगे।', 'No readings yet. Your family or doctor will add them.') })]),
      H.vitals.bp.length ? el('div', { className: 'card' }, el('h2', { textContent: t('BP का चार्ट', 'Blood pressure chart') }), bpChart(H.vitals)) : null,
      H.vitals.sugar.length ? el('div', { className: 'card' }, el('h2', { textContent: t('शुगर का चार्ट', 'Sugar chart') }), sugarChart(H.vitals)) : null,
      el('p', { className: 'muted', textContent: t('लाल बिंदु का मतलब है कि नाप तय सीमा से बाहर थी। डॉक्टर को बता दिया गया है।', 'A red dot means that reading was outside the limit. Your doctor knows.') }));
  },

  exercise() {
    setTitle(t('10 मिनट कसरत', '10-minute exercise'));
    const box = el('div');
    const days = H.exercise.week;
    root.replaceChildren(
      el('p', { className: 'sub', textContent: t(H.level === 'seated' ? 'कुर्सी पर बैठकर' : 'कुर्सी पकड़कर, खड़े होकर', H.level === 'seated' ? 'Sitting on a chair' : 'Standing, holding a chair') }),
      box,
      el('div', { className: 'card' }, el('h2', { textContent: t(`इस हफ़्ते ${H.exercise.days} दिन ✅`, `${H.exercise.days} days this week ✅`) }),
        el('div', { className: 'week' }, ...days.map((d) => el('div', {}, el('b', { className: d.minutes ? 'on' : '', textContent: d.minutes ? '✓' : '' }), new Date(`${d.day}T12:00:00`).toLocaleDateString(I18N.bcp(lang), { weekday: 'short' }))))));
    runExercise(box, { level: H.level, plan: H.exercisePlan, lang, send: (reason, minutes) => epost(`/api/elder/${ID}/exercise`, { minutes, stoppedReason: reason }).then(load), onDone: () => go('home') }).then((fn) => { cleanup = fn; });
  },

  mood() {
    setTitle(t('मैं कैसा हूँ', 'How I feel'));
    let mood = 0; let sleep = '';
    const faces = ['😢', '😔', '😐', '🙂', '😄'];
    const out = el('div');
    const faceBtns = faces.map((f, i) => el('button', { type: 'button', textContent: f, ariaLabel: `${i + 1}`, onclick: () => { mood = i + 1; faceBtns.forEach((b, j) => b.classList.toggle('on', j === i)); } }));
    const sleepBtns = [['good', t('😴 नींद अच्छी आई', '😴 Slept well')], ['poor', t('😩 नींद ठीक नहीं आई', '😩 Slept badly')]].map(([v, l]) => el('button', { type: 'button', textContent: l, onclick: () => { sleep = v; sleepBtns.forEach((b) => b.classList.toggle('on', b.dataset.v === v)); } }));
    sleepBtns.forEach((b, i) => { b.dataset.v = i ? 'poor' : 'good'; });
    root.replaceChildren(el('h2', { textContent: t('आज आप कैसा महसूस कर रहे हैं?', 'How are you feeling today?') }), el('div', { className: 'faces' }, ...faceBtns),
      el('h2', { textContent: t('नींद कैसी रही?', 'How did you sleep?') }), el('div', { className: 'choice' }, ...sleepBtns),
      el('div', { className: 'row' }, rest(t('भेजें', 'Done'), async () => {
        if (!mood) { out.textContent = t('पहले कोई चेहरा चुनिए', 'Please pick a face first'); return; }
        await epost(`/api/elder/${ID}/mood`, { mood, sleep: sleep || 'unknown' }).catch(() => {});
        out.replaceChildren(el('div', { className: 'card' }, el('h2', { textContent: mood <= 2 ? t('धन्यवाद। मैं आपके साथ हूँ। परिवार को भी बता दिया है।', 'Thank you. I am with you. Your family knows too.') : t('बहुत अच्छा! धन्यवाद।', 'Lovely! Thank you.') }),
          mood <= 2 && el('p', { textContent: t('अगर मन बहुत भारी लगे तो Tele-MANAS 14416 पर मुफ़्त बात कर सकते हैं।', 'If your heart feels heavy, you can talk for free on Tele-MANAS 14416.') }),
          mood <= 2 && el('a', { className: 'big', href: 'tel:14416', style: 'display:block;text-align:center;text-decoration:none', textContent: t('📞 14416 पर बात करें', '📞 Call 14416') })));
      })), out);
  },

  game() {
    setTitle(t('दिमाग़ी कसरत', 'Brain game'));
    const box = el('div', {}, el('p', { className: 'empty', textContent: '…' }));
    root.replaceChildren(box);
    eget(`/api/elder/${ID}/brain`).then((g) => {
      const ask = () => {
        const input = el('textarea', { rows: 2, placeholder: t('यहाँ बोलिए या लिखिए', 'Speak or type here'), ariaLabel: 'Answer' });
        const out = el('div');
        const mic = Recognition ? el('button', { className: 'big alt', type: 'button', textContent: t('🎙️ बोलकर बताइए', '🎙️ Say it'), onclick: () => listenOnce(lang, { onText: (x) => { input.value = x; } }) }) : null;
        box.replaceChildren(el('h2', { textContent: g.question }), speakBtn(g.question), input, el('div', { className: 'row' }, mic, rest(t('जवाब दीजिए', 'Answer'), async () => {
          const r = await epost(`/api/elder/${ID}/brain`, { text: input.value }).catch((e) => ({ praise: e.message }));
          out.replaceChildren(el('div', { className: 'card' }, el('h2', { textContent: r.praise }), r.max ? el('p', { className: 'muted', textContent: t(`${r.score} में से ${r.max} सही`, `${r.score} of ${r.max} right`) }) : null));
          speak(r.praise, lang);
        })), out);
        speak(g.question, lang);
      };
      if (g.words) {
        box.replaceChildren(el('h2', { textContent: t('ये शब्द याद कर लीजिए', 'Remember these words') }), el('div', { className: 'words' }, ...g.words.map((w) => el('span', { textContent: w }))), rest(t('याद कर लिए', 'I remember them'), ask));
        speak(g.words.join(', '), lang);
      } else ask();
    }).catch((e) => { box.replaceChildren(el('p', { className: 'empty', textContent: e.message })); });
  },

  talk() {
    setTitle(t('साथी से बात करें', 'Talk to Saathi'));
    const history = [];
    const chat = el('div', { className: 'chat' });
    const input = el('input', { type: 'text', placeholder: t('यहाँ लिखिए', 'Type here'), ariaLabel: 'Message' });
    const add = (who, text) => { history.push({ who, text }); chat.append(el('div', { className: `bub ${who === 'ai' ? 'ai' : 'me'}`, textContent: text })); chat.scrollTop = chat.scrollHeight; };
    const send = async (text) => {
      if (!text.trim()) return;
      add('me', text); input.value = '';
      const r = await epost(`/api/elder/${ID}/chat`, { text, history: history.slice(0, -1) }).catch((e) => ({ reply: e.message }));
      add('ai', r.reply); speak(r.reply, lang);
    };
    const mic = Recognition ? el('button', { className: 'big alt', type: 'button', textContent: t('🎙️ बोलिए', '🎙️ Speak'), onclick: () => listenOnce(lang, { onText: send }) }) : null;
    root.replaceChildren(chat, input, el('div', { className: 'row' }, mic, rest(t('भेजें', 'Send'), () => send(input.value))));
    input.onkeydown = (e) => { if (e.key === 'Enter') send(input.value); };
    add('ai', tf('नमस्ते {0} जी! आज आप क्या कर रहे थे?', 'Namaste {0}! What have you been up to today?', H.name));
    cleanup = () => speechSynthesis?.cancel();
  },

  breathe() {
    setTitle(t('गहरी साँस', 'Calm breathing'));
    const orb = el('div', { className: 'orb', textContent: '' });
    const clock = el('div', { className: 'count', style: 'text-align:center' });
    let left = 180; let phase = 'out'; let n = 0; let timer = null;
    const cycle = () => {
      phase = phase === 'in' ? 'out' : 'in';
      orb.className = `orb ${phase}`;
      orb.textContent = phase === 'in' ? t('अंदर', 'In') : t('बाहर', 'Out');
      speak(phase === 'in' ? t('साँस अंदर', 'Breathe in') : t('साँस बाहर', 'Breathe out'), lang);
      n += 1;
    };
    const stop = () => { clearInterval(timer); speechSynthesis?.cancel(); };
    cleanup = stop;
    root.replaceChildren(el('p', { className: 'sub', textContent: t('आराम से बैठिए। गोले के साथ साँस लीजिए: 4 गिनती अंदर, 6 गिनती बाहर।', 'Sit comfortably. Breathe with the circle: in for 4, out for 6.') }),
      el('div', { className: 'breath' }, orb), clock,
      rest(t('शुरू करें', 'Start'), (e) => {
        e.target.hidden = true;
        cycle();
        let sec = 0;
        timer = setInterval(() => {
          sec += 1; left -= 1;
          clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
          if (phase === 'in' && sec % 10 === 4) cycle();
          else if (phase === 'out' && sec % 10 === 0) cycle();
          if (left <= 0) { stop(); orb.className = 'orb'; orb.textContent = '🙏'; speak(t('बहुत अच्छा। अब आराम महसूस हो रहा होगा।', 'Very good. You should feel calmer now.'), lang); }
        }, 1000);
      }));
  },

  memory() {
    setTitle(t('मेरी यादें', 'My memories'));
    const box = el('div', {}, el('p', { className: 'empty', textContent: '…' }));
    root.replaceChildren(box);
    eget(`/api/elder/${ID}/memory`).then((m) => {
      if (m.question === null) { box.replaceChildren(el('p', { className: 'empty', textContent: t('आपने सारे सवाल पूरे कर लिए। बहुत सुंदर यादें हैं!', 'You have answered every question. Beautiful memories!') })); return; }
      const input = el('textarea', { rows: 5, placeholder: t('यहाँ बोलिए या लिखिए', 'Speak or type here'), ariaLabel: 'Your story' });
      const mic = Recognition ? el('button', { className: 'big alt', type: 'button', textContent: t('🎙️ बोलकर बताइए', '🎙️ Tell it aloud'), onclick: () => listenOnce(lang, { onText: (x) => { input.value = `${input.value} ${x}`.trim(); } }) }) : null;
      const out = el('div');
      box.replaceChildren(el('h2', { textContent: m.question }), speakBtn(m.question), input, el('div', { className: 'row' }, mic, rest(t('सहेजें', 'Save'), async () => {
        try { await epost(`/api/elder/${ID}/memory`, { qi: m.qi, text: input.value }); out.replaceChildren(el('div', { className: 'card' }, el('h2', { textContent: t('धन्यवाद! यह याद आपकी किताब में जुड़ गई 📖', 'Thank you! This memory is added to your book 📖') }))); await load(); } catch (e) { out.textContent = e.message; }
      })), out);
      speak(m.question, lang);
    }).catch((e) => { box.replaceChildren(el('p', { className: 'empty', textContent: e.message })); });
  },

  pain() {
    setTitle(t('कहाँ दर्द है', 'Where it hurts'));
    let region = ''; let level = 0;
    const out = el('div');
    const regionBox = el('div', { className: 'choice' });
    const levelBox = el('div', { className: 'faces' });
    const levels = ['😐', '🙁', '😣', '😖', '😭'];
    levels.forEach((f, i) => levelBox.append(el('button', { type: 'button', textContent: f, ariaLabel: `${i + 1}`, onclick: () => { level = i + 1; [...levelBox.children].forEach((b, j) => b.classList.toggle('on', j === i)); } })));
    root.replaceChildren(el('h2', { textContent: t('कहाँ दर्द है?', 'Where does it hurt?') }), regionBox, el('h2', { textContent: t('कितना दर्द है?', 'How much?') }), levelBox,
      rest(t('भेजें', 'Send'), async () => {
        if (!region || !level) { out.textContent = t('जगह और दर्द दोनों चुनिए', 'Please choose both'); return; }
        await epost(`/api/elder/${ID}/pain`, { region, level }).catch(() => {});
        out.replaceChildren(el('div', { className: 'card' }, el('h2', { textContent: level >= 4 ? t('परिवार को बता दिया गया है। अगर बहुत तेज़ है तो 108 पर फ़ोन कीजिए।', 'Your family has been told. If it is very strong, call 108.') : t('लिख लिया। डॉक्टर के लिए यह जानकारी काम आएगी।', 'Noted. This will help your doctor.') })));
      }), out);
    eget('/api/regions').then((list) => regionBox.replaceChildren(...list.map((r) => el('button', { type: 'button', textContent: I18N.pick(r, lang), onclick: (e) => { region = r.id; [...regionBox.children].forEach((b) => b.classList.toggle('on', b === e.currentTarget)); } }))));
  },

  sos() {
    setTitle(t('मदद', 'Help'));
    const out = el('div', { className: 'sosbox' });
    root.replaceChildren(el('div', { className: 'sosbox' },
      el('h2', { textContent: t('क्या परिवार को अभी बुलाएँ?', 'Call your family right now?') }),
      rest(t('🆘 हाँ, मदद भेजें', '🆘 Yes, send help'), async (e) => {
        e.currentTarget.disabled = true;
        const pos = await new Promise((res) => (navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => res(p.coords), () => res(null), { timeout: 4000 }) : res(null)));
        const sent = await epost(`/api/elder/${ID}/sos`, pos ? { lat: pos.latitude, lon: pos.longitude } : {}).catch(() => null);
        // Be honest: with no internet the family has NOT been told yet. The request is saved, and a phone call is offered right now.
        const told = sent && !sent.queued;
        const headline = told ? t('परिवार को खबर दे दी गई है।', 'Your family has been told.')
          : sent ? t('इंटरनेट नहीं है। आपकी मदद की माँग सहेज ली गई है, इंटरनेट आते ही परिवार को भेज दी जाएगी। अभी फ़ोन कीजिए:', 'No internet. Your request is saved and goes to your family as soon as the internet is back. Please call now:')
          : t('खबर नहीं जा सकी। अभी फ़ोन कीजिए:', 'The message could not be sent. Please call now:');
        const call = (href, label) => el('a', { className: 'big', href, style: 'display:block;text-decoration:none', textContent: label });
        out.replaceChildren(el('div', { className: 'card' }, el('h2', { textContent: headline }), told && el('p', { textContent: t('अगर बहुत ज़रूरी है तो अभी 108 पर फ़ोन कीजिए।', 'If it is very urgent, call 108 now.') })),
          call('tel:108', t('📞 108 पर फ़ोन करें', '📞 Call 108')),
          ...(told ? [] : (H.family || []).map((c) => call(`tel:${c.phone}`, `📞 ${c.name}`))));
        speak(headline, lang);
      }, 'sos'),
      rest(t('नहीं, वापस जाएँ', 'No, go back'), () => go('home'), 'big alt'), out));
  },
};

function render() { (VIEWS[view] || VIEWS.home)(); }

(async () => {
  const back = () => el('a', { className: 'big', href: '/?role=elder', style: 'display:block;text-align:center;text-decoration:none', textContent: 'कोड डालिए · Enter your code' });
  if (!ID || !TOKEN) { root.replaceChildren(el('p', { className: 'empty', textContent: 'यह लिंक पूरा नहीं है। This link is not complete.' }), back()); return; }
  window.addEventListener('offline', updateBar);
  window.addEventListener('online', async () => { await load().catch(() => {}); if (view === 'home') render(); });
  OFFLINE.onChange(() => { if (view === 'settings') render(); });
  // A weak line can drop without the phone noticing: try again every minute while something is waiting.
  setInterval(() => { if (stale || OFFLINE.pending(ID)) load().then(() => { if (view === 'home') render(); }).catch(() => {}); }, 60000);
  try { await load(); } catch (e) { root.replaceChildren(el('p', { className: 'empty', textContent: 'यह लिंक काम नहीं करता। This link does not work. Please use your 4-digit code or ask your family for a new link.' }), back()); return; }
  render();
})();
