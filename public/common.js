// Small helpers shared by every page (family portal, doctor portal, elder app).
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
  return node;
};

// An empty value (null, undefined, false) means "nothing to show", never the words "null" or "undefined".
const _replaceChildren = Element.prototype.replaceChildren;
Element.prototype.replaceChildren = function replaceChildren(...nodes) {
  return _replaceChildren.apply(this, nodes.filter((n) => n !== null && n !== undefined && n !== false));
};

// The signed-in PIN and role live in this browser tab only.
const getPin = () => sessionStorage.getItem('pin') || '';
const setPin = (v) => sessionStorage.setItem('pin', v);
const getRole = () => sessionStorage.getItem('role') || '';
const headers = () => ({ 'Content-Type': 'application/json', 'x-app-pin': getPin() });
const HOME_OF = { family: '/family.html', doctor: '/doctor.html' };

// Send people back to the sign-in page unless they are signed in with the right portal's PIN.
function guard(...roles) {
  if (!getPin() || !roles.includes(getRole())) {
    const to = HOME_OF[getRole()];
    location.replace(getPin() && to ? to : '/');
    return false;
  }
  return true;
}
function signOut() {
  ['pin', 'role', 'elder', 'demo'].forEach((k) => sessionStorage.removeItem(k));
  location.replace('/');
}

async function api(url, options) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  // A PIN that stopped working (for example after a restart with new PINs) sends the person back to sign in.
  if (res.status === 401 && getPin() && /sign in|PIN/i.test(data.error || '') && !location.pathname.endsWith('/') && !location.pathname.endsWith('index.html')) signOut();
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}
const get = (url) => api(url, { headers: headers() });
const post = (url, body, method = 'POST') => api(url, { method, headers: headers(), body: JSON.stringify(body) });
const del = (url) => api(url, { method: 'DELETE', headers: headers() });
function sendPhoto(url, file) {
  const form = new FormData();
  form.append('photo', file);
  return api(url, { method: 'POST', headers: { 'x-app-pin': getPin() }, body: form });
}

const uiLocale = () => (typeof PL !== 'undefined' && PL.lang !== 'en' ? PL.bcp() : []);
const when = (iso) => new Date(iso).toLocaleString(uiLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const shortDate = (d) => new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString(uiLocale(), { day: 'numeric', month: 'short' });
const weekday = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(uiLocale(), { weekday: 'short' });

// ---- speech (browser only; Chrome has the best Hindi) ----
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

// The clear voice comes from the server (Gemini text-to-speech, kept on disk). If it is slow or off, the browser's own voice steps in.
let voiceAudio = null;
let voiceDone = null; // finishes the promise of the sentence being played, if it is stopped
let voiceRun = 0;
let voiceOffUntil = 0;
const voiceCache = new Map();
const nativeCancel = window.speechSynthesis ? speechSynthesis.cancel.bind(speechSynthesis) : null;
function stopSpeaking() {
  voiceRun += 1;
  if (voiceAudio) { voiceAudio.pause(); voiceAudio = null; }
  const finish = voiceDone;
  voiceDone = null;
  if (nativeCancel) nativeCancel();
  if (finish) finish();
}
if (window.speechSynthesis) speechSynthesis.cancel = stopSpeaking; // every old "cancel speech" call now stops both voices

function voiceFor(text, lang) {
  const key = `${lang}|${text}`;
  if (voiceCache.has(key)) return voiceCache.get(key);
  if (Date.now() < voiceOffUntil) return Promise.resolve(null);
  const elderKey = typeof TOKEN !== 'undefined' && TOKEN ? TOKEN : '';
  const job = fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-app-pin': getPin(), 'x-elder-token': elderKey }, body: JSON.stringify({ text, lang }) })
    .then(async (r) => {
      if (!r.ok) throw new Error('no voice');
      return URL.createObjectURL(await r.blob());
    })
    .catch(() => { voiceCache.delete(key); voiceOffUntil = Date.now() + 15_000; return null; });
  voiceCache.set(key, job);
  return job;
}
// Ask for sentences ahead of time, one after another, so they are ready when the screen needs them.
async function prewarmVoice(list, lang) { for (const t of list) await voiceFor(t, lang); }

// The browser's own voices differ a lot. Prefer the natural-sounding ones (Google, Microsoft "Natural/Online", Apple "Enhanced").
function bestBrowserVoice(code) {
  const want = code.toLowerCase();
  const list = speechSynthesis.getVoices().filter((v) => v.lang.replace('_', '-').toLowerCase() === want);
  const score = (v) => (/natural|neural|online/i.test(v.name) ? 4 : 0) + (/google/i.test(v.name) ? 3 : 0) + (/enhanced|premium/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1);
  return list.sort((a, b) => score(b) - score(a))[0] || null;
}
function browserSpeak(text, lang, done) {
  if (!window.speechSynthesis) return done();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = I18N.bcp(lang);
  u.voice = bestBrowserVoice(u.lang);
  u.rate = 0.9;
  const timer = setTimeout(done, 3000 + text.length * 120); // some browsers never fire onend
  u.onend = u.onerror = () => { clearTimeout(timer); done(); };
  nativeSpeak(u);
}
const nativeSpeak = (u) => window.speechSynthesis.speak(u);

function speak(text, lang) {
  return new Promise((resolve) => {
    if (!text) return resolve();
    stopSpeaking();
    const run = voiceRun;
    const late = new Promise((r) => setTimeout(() => r(null), 14000)); // a sentence already made plays at once; a new one may take a few seconds
    Promise.race([voiceFor(text, lang), late]).then((url) => {
      if (run !== voiceRun) return resolve(); // stopped, or a newer sentence took over
      if (!url) return browserSpeak(text, lang, resolve);
      const a = new Audio(url);
      a.playbackRate = 0.95;
      voiceAudio = a;
      voiceDone = resolve;
      const end = () => { if (voiceAudio === a) { voiceAudio = null; voiceDone = null; } resolve(); };
      const fallBack = () => { if (voiceAudio === a) { voiceAudio = null; voiceDone = null; } browserSpeak(text, lang, resolve); };
      a.onended = end;
      a.onerror = fallBack;
      a.play().catch(fallBack);
    });
  });
}

// One spoken answer. Returns a function that stops listening.
function listenOnce(lang, { onText, onStart, onEnd }) {
  if (!Recognition) return () => {};
  const r = new Recognition();
  r.lang = I18N.bcp(lang);
  r.onresult = (e) => onText(e.results[0][0].transcript);
  r.onstart = () => onStart?.();
  r.onend = () => onEnd?.();
  r.onerror = () => onEnd?.();
  try { r.start(); } catch { /* already listening */ }
  return () => r.abort();
}


// ---- icons (simple line icons, drawn inline so nothing has to load) ----
const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  pill: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>',
  pulse: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>',
  flask: '<path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2"/><path d="M8.5 2h7"/><path d="M7 16h10"/>',
  activity: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
  bulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
  book: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  clipboard: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  steth: '<path d="M11 2v2"/><path d="M5 2v2"/><path d="M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1"/><path d="M8 15a6 6 0 0 0 12 0v-3"/><circle cx="20" cy="10" r="2"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  sliders: '<path d="M4 21v-7"/><path d="M4 10V3"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M20 21v-5"/><path d="M20 12V3"/><path d="M2 14h4"/><path d="M10 8h4"/><path d="M18 16h4"/>',
  smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><path d="M9 9h.01"/><path d="M15 9h.01"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  layout: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  download: '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  dumbbell: '<path d="M14.4 14.4 9.6 9.6"/><path d="M18.657 21.485a2 2 0 1 1-2.829-2.828l-1.767 1.768a2 2 0 1 1-2.829-2.829l6.364-6.364a2 2 0 1 1 2.829 2.829l-1.768 1.767a2 2 0 1 1 2.828 2.829z"/><path d="m21.5 21.5-1.4-1.4"/><path d="M3.9 3.9 2.5 2.5"/><path d="M6.404 12.768a2 2 0 1 1-2.829-2.829l1.768-1.767a2 2 0 1 1-2.828-2.829l2.828-2.828a2 2 0 1 1 2.829 2.828l1.767-1.768a2 2 0 1 1 2.829 2.829z"/>',
  gamepad: '<path d="M6 12h4"/><path d="M8 10v4"/><path d="M15 13h.01"/><path d="M18 11h.01"/><rect width="20" height="12" x="2" y="6" rx="4"/>',
  chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="m19 9-5 5-4-4-3 3"/>',
  star: '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  checkc: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  printer: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
  camera: '<path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z"/><circle cx="12" cy="13" r="3"/>',
  ext: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  menu: '<path d="M4 12h16"/><path d="M4 6h16"/><path d="M4 18h16"/>',
  calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  walk: '<circle cx="13" cy="4" r="2"/><path d="m9 20 3-6 3 2v6"/><path d="m6 8 6-1 3 4 3 1"/><path d="m12 14-2-3"/>',
  send: '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  key: '<path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
  qr: '<rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M3 12h.01"/><path d="M12 3h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/>',
};
function icon(name, size = 18) {
  const span = document.createElement('span');
  span.className = 'ico';
  span.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  return span;
}
// Replace every <i data-i="pill"></i> in the page with its icon (used in static HTML).
function paintIcons(root = document) {
  root.querySelectorAll('[data-i]').forEach((n) => { n.replaceWith(icon(n.dataset.i, Number(n.dataset.s) || 18)); });
}


// In a demo session, say so on every page and switch off the things that would touch real people.
document.addEventListener('DOMContentLoaded', () => {
  if (sessionStorage.getItem('demo') !== '1' || !getPin()) return;
  const bar = document.querySelector('.topbar');
  if (bar) {
    const chip = document.createElement('span');
    chip.className = 'badge violet demo-chip';
    chip.innerHTML = '<i class="dot"></i>Demo<span class="long">&nbsp;· sample people only</span>';
    chip.title = 'You are in the demo. Nothing here reaches a real person.';
    bar.append(chip);
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'btn ghost sm demo-reset';
    again.textContent = 'Restart sample data';
    again.title = 'Puts the six sample people back to how they started. Your changes to them are lost, for everyone using the demo.';
    again.onclick = async () => {
      if (!confirm(typeof PL !== 'undefined' ? PL.tr('Put the sample people back to how they started? Changes made to them will be lost.') : 'Put the sample people back to how they started? Changes made to them will be lost.')) return;
      try { await post('/api/demo-reset', {}); sessionStorage.removeItem('elder'); location.reload(); } catch (e) { alert(e.message); }
    };
    bar.append(again);
  }
  const who = document.querySelector('.side-foot .who small');
  if (who) who.textContent = 'Demo session';
  for (const id of ['addPerson', 'delPerson', 'loadDemo', 'clearDemo']) { const n = document.getElementById(id); if (n) n.hidden = true; }
  const call = document.getElementById('callNow');
  if (call) { call.disabled = true; call.lastChild.textContent = 'Not in the demo'; }
});

// Medicine purposes are written by the doctor, often in Hindi. Do not put an English "for" in front of those.
const hasDeva = (s) => /[\u0900-\u097F]/.test(s || '');
const forPurpose = (s, prefix = 'for') => (hasDeva(s) ? s : `${prefix} ${s}`);

// A small rating box: 1 to 5 stars and an optional comment, kept with the person it is about.
function feedbackBox(host, getElder) {
  const state = { n: 0 };
  const stars = [1, 2, 3, 4, 5].map((n) => el('button', { type: 'button', className: 'fb-star', title: `${n} star${n > 1 ? 's' : ''}`, textContent: '★', onclick: () => { state.n = n; stars.forEach((b, i) => b.classList.toggle('on', i < n)); } }));
  const note = el('input', { placeholder: 'Anything we should fix? (optional)', maxLength: 300, title: 'Comment' });
  note.setAttribute('aria-label', 'Comment');
  stars.forEach((b, i) => b.setAttribute('aria-label', `${i + 1} star${i ? 's' : ''}`));
  const msg = el('span', { className: 'status', role: 'status' });
  const send = el('button', { type: 'button', className: 'btn ghost sm', textContent: 'Send', onclick: async () => {
    if (!state.n) { msg.className = 'status bad'; msg.textContent = 'Tap the stars first'; return; }
    try { await post('/api/feedback', { rating: state.n, comment: note.value, elder: getElder() }); msg.className = 'status ok'; msg.textContent = 'Thank you'; note.value = ''; } catch (e) { msg.className = 'status bad'; msg.textContent = e.message; }
  } });
  host.replaceChildren(el('div', { className: 'fb-row' }, el('div', { className: 'fb-stars' }, ...stars), note, send, msg));
}
