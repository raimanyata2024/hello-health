paintIcons();
const ROLES = {
  family: { en: { title: 'Family sign-in', label: 'Family PIN', hint: 'The PIN is set in the .env file as APP_PIN.' }, hi: { title: 'परिवार का साइन-इन', label: 'परिवार का PIN', hint: 'यह PIN .env फ़ाइल में APP_PIN नाम से है।' }, to: '/family.html', kind: 'pin' },
  doctor: { en: { title: 'Doctor sign-in', label: 'Doctor PIN', hint: 'The PIN is set in the .env file as DOCTOR_PIN.' }, hi: { title: 'डॉक्टर का साइन-इन', label: 'डॉक्टर का PIN', hint: 'यह PIN .env फ़ाइल में DOCTOR_PIN नाम से है।' }, to: '/doctor.html', kind: 'pin' },
  elder: { en: { title: 'Welcome! Enter your 4-digit code', label: '4-digit code', hint: 'Your family can see your code in their Care plan.' }, hi: { title: 'नमस्ते! अपना 4 अंकों का कोड डालिए', label: '4 अंकों का कोड', hint: 'आपका कोड आपके परिवार को उनके "देखभाल योजना" पेज पर दिखता है।' }, kind: 'code' },
};
let role = '';
let lang = localStorage.getItem('landLang') || 'en';
let info = { ready: {}, hints: null, demo: false };

function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-en]').forEach((n) => { n.textContent = n.dataset[lang] || n.dataset.en; });
  document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  document.getElementById('createNote').textContent = lang === 'hi'
    ? 'खाते परिवार बनाता है: "परिवार" से साइन इन करें और "देखभाल योजना" में नया व्यक्ति जोड़ें। फिर उन्हें 4 अंकों का कोड मिलता है।'
    : 'Accounts are made by the family: sign in as Family and add a person in Care plan. They then get a 4-digit code to sign in.';
  document.getElementById('resumeBtn').textContent = lang === 'hi' ? 'जारी रखें' : 'Continue';
  setResume();
  if (role) fillForm();
}
document.querySelectorAll('[data-lang]').forEach((b) => { b.onclick = () => { lang = b.dataset.lang; localStorage.setItem('landLang', lang); applyLang(); }; });
document.getElementById('createBtn').onclick = () => { const n = document.getElementById('createNote'); n.hidden = !n.hidden; };

// One click, no PIN: a sandbox that only holds the sample people.
document.querySelectorAll('[data-demo]').forEach((b) => {
  b.onclick = async () => {
    const r = b.dataset.demo;
    document.querySelectorAll('[data-demo]').forEach((x) => { x.disabled = true; });
    document.getElementById('demoErr').textContent = '';
    try {
      const out = await api('/api/demo-login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: r }) });
      ['pin', 'role', 'elder', 'demo'].forEach((k) => sessionStorage.removeItem(k));
      if (r === 'elder') { location.href = `/elder.html?e=${out.id}&t=${out.token}`; return; }
      sessionStorage.setItem('pin', out.pin); sessionStorage.setItem('role', r); sessionStorage.setItem('elder', out.elder); sessionStorage.setItem('demo', '1');
      location.href = ROLES[r].to;
    } catch (x) {
      const n = document.getElementById('demoErr'); n.textContent = x.message;
      document.querySelectorAll('[data-demo]').forEach((y) => { y.disabled = false; });
    }
  };
});

const err = (t) => { document.getElementById('err').textContent = t; };

function fillForm() {
  const c = ROLES[role], l = c[lang] || c.en;
  document.getElementById('formTitle').textContent = l.title;
  document.getElementById('fieldLabel').textContent = l.label;
  document.getElementById('secretHint').textContent = !info.ready[role] && c.kind === 'pin' ? (lang === 'hi' ? 'यह साइन-इन अभी तैयार नहीं है। .env फ़ाइल में इसका PIN डालें।' : 'This sign-in is not set up yet. Add its PIN to the .env file.') : l.hint;
}

function pick(r) {
  role = r;
  document.querySelectorAll('.sg-role').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.role === r)));
  const c = ROLES[r];
  document.getElementById('form').hidden = false;
  const s = document.getElementById('secret');
  s.value = '';
  s.maxLength = c.kind === 'code' ? 4 : 24;
  s.type = c.kind === 'code' ? 'text' : 'password';
  s.placeholder = c.kind === 'code' ? '0000' : '••••••';
  fillForm();
  err('');
  history.replaceState(null, '', `?role=${r}`);
  s.focus();
}
document.querySelectorAll('.sg-role').forEach((b) => { b.onclick = () => pick(b.dataset.role); });

document.getElementById('form').onsubmit = async (e) => {
  e.preventDefault();
  const v = document.getElementById('secret').value.trim();
  if (!v) { err(lang === 'hi' ? 'पहले इसे भरें' : 'Please enter it first'); return; }
  const btn = document.getElementById('go');
  btn.disabled = true; err('');
  try {
    if (role === 'elder') {
      const out = await api('/api/elder-login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: v }) });
      ['pin', 'role', 'elder'].forEach((k) => sessionStorage.removeItem(k));
      location.href = `/elder.html?e=${out.id}&t=${out.token}`;
    } else {
      await api('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role, pin: v }) });
      sessionStorage.setItem('pin', v); sessionStorage.setItem('role', role);
      location.href = ROLES[role].to;
    }
  } catch (x) { err(x.message); btn.disabled = false; }
};

// Already signed in on this tab? Offer to carry on.
const saved = getRole();
function setResume() {
  if (!(getPin() && ROLES[saved])) return;
  document.getElementById('resume').hidden = false;
  document.getElementById('resumeTxt').textContent = lang === 'hi' ? 'आप पहले से साइन इन हैं।' : `You are signed in as ${saved}.`;
}
document.getElementById('resumeBtn').onclick = () => { if (ROLES[saved]) location.href = ROLES[saved].to; };

(async () => {
  try { info = await api('/api/login-info'); } catch { /* page still works */ }
  document.getElementById('demoTry').hidden = !info.demo;
  document.getElementById('orLine').hidden = !info.demo;
  if (info.hints) {
    const h = info.hints;
    const box = document.getElementById('demo');
    box.hidden = false;
    box.replaceChildren(el('b', { textContent: 'Demo access' }),
      el('div', {}, 'Family PIN ', el('code', { textContent: h.family }), '  ·  Doctor PIN ', el('code', { textContent: h.doctor })),
      el('div', { className: 'muted' }, 'Patient codes: ', ...h.elders.flatMap((x, i) => [i ? ' · ' : '', `${x.name} `, el('code', { textContent: x.code })])));
  }
  applyLang();
  const want = new URLSearchParams(location.search).get('role');
  if (ROLES[want]) pick(want);
})();
