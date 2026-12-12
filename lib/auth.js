// Who is asking? The family PIN, the doctor PIN, or an elder's own link. Small helpers shared by every route.
import crypto from 'node:crypto';
import { db, elderOf } from './store.js';
import { failed, isLocked } from './guard.js';
import { ensureDemo } from './demo.js';
import { ensureCodes, save } from './store.js';

const env = process.env;

export const same = (a, b) => {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
};

// ---- one-click demo ----
// A demo sign-in gets a temporary key instead of a PIN. It only works on the sample people:
// it can never reach a real person's record, ring a phone or message anyone.
// The key is signed rather than remembered, so it keeps working on every copy of a hosted server. Anyone can get one with a click,
// so the signature only stops a made-up key from claiming a longer life or a different role by accident.
const DEMO_TTL = 12 * 3600_000;
const DEMO_SECRET = env.DEMO_SECRET || 'hello-health-sample-sessions';
const sign = (role, at) => crypto.createHmac('sha256', DEMO_SECRET).update(`${role}.${at}`).digest('hex').slice(0, 24);
export const demoEnabled = () => env.DEMO_LOGIN !== '0';
export function startDemoSession(role) {
  const at = Date.now().toString(36);
  return `demo-${role}.${at}.${sign(role, at)}`;
}
const demoSession = (req) => {
  const [, role, at, sig] = /^demo-(family|doctor)\.([a-z0-9]+)\.([0-9a-f]{24})$/.exec(req.get('x-app-pin') || '') || [];
  if (!role || !same(sig, sign(role, at))) return null;
  const born = parseInt(at, 36);
  return Date.now() - born < DEMO_TTL && born <= Date.now() + 60_000 ? { role, at: born } : null;
};
export const isDemo = (req) => Boolean(demoSession(req));

// Runs before every route. A demo session is fenced in to the sample people and to things that stay on screen.
export function demoScope(req, res, next) {
  if (!isDemo(req)) return next();
  if (ensureDemo()) { ensureCodes(); save(); }
  const no = (error) => res.status(403).json({ error });
  const p = req.path;
  if (p === '/call-now') return no('Calling a real phone is off in the demo. Use “Start a call” to talk in the browser.');
  if (p === '/demo' || (p === '/elders' && req.method === 'POST') || (req.method === 'DELETE' && /^\/elders\/[^/]+$/.test(p))) return no('Adding or removing people is off in the demo.');
  const id = p.match(/^\/elders\/([^/]+)/)?.[1] || req.query.elder || req.body?.elder;
  if (id) {
    const e = elderOf(id);
    if (!e || !e.demo) return no('The demo can only use the sample people.');
  } else if (['/browser/start', '/prescription'].includes(p)) return no('Choose a person first.');
  next();
}

// 'doctor' can do everything family can, plus confirm medical records.
export const roleOf = (req) => {
  const sample = demoSession(req);
  if (sample) return sample.role;
  const pin = req.get('x-app-pin');
  if (env.DOCTOR_PIN && same(pin, env.DOCTOR_PIN)) return 'doctor';
  if (env.APP_PIN && same(pin, env.APP_PIN)) return 'family';
  return null;
};

const staffOnly = (role) => role === 'doctor' || role === 'family';

export const needFamily = (req, res, next) => {
  if (staffOnly(roleOf(req))) return next();
  res.status(401).json({ error: roleOf(req) ? 'This sign-in can only look, not change' : 'Please sign in first' });
};


export const needDoctor = (req, res, next) => {
  if (roleOf(req) === 'doctor') return next();
  res.status(401).json({ error: 'Only the doctor can do this' });
};

// Looking at a dashboard needs a sign-in. OPEN_READ=1 lets anyone with the link look (not recommended on a public link).
export const openRead = (req, res, next) => (env.OPEN_READ === '1' || roleOf(req) ? next() : res.status(401).json({ error: 'Please sign in first' }));

// A page opened on one copy of a hosted server may land on another that has not built the sample people yet.
const lateDemo = (id) => !db.elders.some((x) => x.demo) && String(id || '').startsWith('demo-') && ensureDemo() && (ensureCodes(), save(), true);
export const withElder = (req, res, next) => {
  lateDemo(req.params.id);
  const e = elderOf(req.params.id);
  if (!e) return res.status(404).json({ error: 'Person not found' });
  req.elder = e;
  next();
};

// An elder's own page: the secret link is the key. It can only add their own answers, never change medical records.
export const elderAuth = [
  withElder,
  (req, res, next) => (same(req.query.t || req.get('x-elder-token'), req.elder.token) ? next() : res.status(403).json({ error: 'This link is not valid' })),
];

// Small per-IP limit so a public link cannot drain API credits.
const hits = new Map();
export const limit = (max) => (req, res, next) => {
  const key = `${req.ip}:${req.baseUrl}${req.route.path}`;
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < 10 * 60_000);
  if (recent.length >= max) return res.status(429).json({ error: 'Too many requests, wait a few minutes' });
  hits.set(key, [...recent, now]);
  next();
};

export const text = (v, n = 80) => String(v ?? '').trim().slice(0, n);
export const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Runs on every /api request. A PIN that is not right counts as a wrong try; after too many, the address is locked out.
export function pinGuard(req, res, next) {
  const pin = req.get('x-app-pin');
  if (!pin || isDemo(req)) return next();
  if (isLocked(req.ip)) return res.status(429).json({ error: 'Too many wrong tries. Please wait 15 minutes.' });
  if (!roleOf(req)) failed(req.ip, 'pin');
  next();
}
