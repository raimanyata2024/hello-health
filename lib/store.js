import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// DB_FILE lets tests use a scratch copy instead of the real data.
// A hosted serverless copy cannot write next to its code, only to the temp folder (which it may lose between visits).
const FILE = process.env.DB_FILE ? pathToFileURL(path.resolve(process.env.DB_FILE)) : process.env.VERCEL ? pathToFileURL('/tmp/hellohealth/db.json') : new URL('../data/db.json', import.meta.url);

// Scanned report photos live next to the data file, never in the page folder.
export const uploadsDir = () => new URL('uploads/', new URL('.', FILE));

// ---- Encryption at rest ----
// With DATA_KEY set (64 hex characters), the data file and every uploaded photo are stored as AES-256-GCM.
// Without it they stay readable text. A file that is encrypted can never be opened without the key.
const MAGIC = Buffer.from('HHE1');
const KEY = /^[0-9a-f]{64}$/i.test(process.env.DATA_KEY || '') ? Buffer.from(process.env.DATA_KEY, 'hex') : null;
export const encryptionOn = () => Boolean(KEY);
export function seal(buf) {
  if (!KEY) return buf;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const enc = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), enc]);
}
export function unseal(buf) {
  if (buf.length < 4 || !buf.subarray(0, 4).equals(MAGIC)) return buf; // plain file (before encryption was turned on)
  if (!KEY) throw new Error('This file is encrypted and DATA_KEY is not set');
  const d = crypto.createDecipheriv('aes-256-gcm', KEY, buf.subarray(4, 16));
  d.setAuthTag(buf.subarray(16, 32));
  return Buffer.concat([d.update(buf.subarray(32)), d.final()]);
}

export function putUpload(name, buf) {
  fs.mkdirSync(uploadsDir(), { recursive: true });
  fs.writeFileSync(new URL(name, uploadsDir()), seal(buf));
}
export const getUpload = (name) => unseal(fs.readFileSync(new URL(name, uploadsDir())));
export function deleteUpload(name) {
  if (!name || /[\\/]/.test(name) || name.startsWith('sample:')) return;
  try { fs.unlinkSync(new URL(name, uploadsDir())); } catch { /* already gone */ }
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const token = () => crypto.randomBytes(12).toString('hex');

export const DEFAULT_RANGES = {
  bp: { sysMax: 140, diaMax: 90, sysMin: 90, diaMin: 60 },
  sugar: { fastingMax: 130, afterMax: 180, min: 70 },
};

// One person being cared for. Everything about them lives here.
export const newElder = (o = {}) => ({
  id: newId(),
  name: 'Kamla',
  phone: '',
  lang: 'hi',
  age: null,
  town: '',
  level: 'seated', // exercise level: seated | standing
  exercisePlan: { add: [], remove: [], at: '', by: '' }, // the doctor's changes to the daily routine: movements put in or taken out
  profile: { bloodGroup: '', allergies: '', conditions: '' },
  contacts: [], // { name, role, phone, onCard, telegramChatId }
  meds: [],
  vitals: [], // { id, at, kind: bp|sugar|weight, sys, dia, value, when, by }
  ranges: structuredClone(DEFAULT_RANGES),
  labs: [], // { id, at, date, title, status: pending|confirmed, tests: [...], note, source: scan|typed, image?, readAt?, confirmedAt? }
  followups: [], // appointments: { id, what, date, time?, type: visit|test|review, status: requested|upcoming|done|missed, by: doctor|family, note? }
  instructions: [], // { id, at, text, ref?, status: active|done, doneAt?, doneBy? } what the doctor asked the family to do
  pains: [], // { id, at, region, level, source }
  moods: [], // { id, at, date, mood 1-5, sleep, lonely, distress }
  memories: [], // { id, at, question, answer, title, chapter }
  brain: [], // { id, at, date, game, score, max }
  exercise: [], // { id, date, minutes, source, stoppedReason }
  sideEffects: [], // { id, at, medicine, question, answer }
  notes: [], // { id, at, text, by }
  questions: [], // { id, text, answer?, answeredAt? } what the family wants to ask the doctor
  reviews: [], // { key, at, note } doctor's inbox items marked reviewed
  medLog: [], // { id, at, by, action: added|removed|changed|renewed, name, detail }
  messages: [], // { id, at, from: doctor|family, text, replyTo?, toPatient? }
  visits: [], // { id, at, note } end-of-visit markers
  code: '', // 4-digit sign-in code for the elder's own screen
  token: token(), // elder's own read-only link
  cardToken: token(), // public emergency card link
  consent: false, // the person (or whoever looks after them) agreed to calls and sharing
  consentAt: '',
  consentBy: '',
  ...o,
});

const seed = () => {
  const e = newElder({
    meds: [
      { id: 'm1', name: 'Metformin 500', dose: '1 tablet', times: ['09:00', '21:00'], food: 'after_food', days: 30, looks: 'white round' },
      { id: 'm2', name: 'Amlodipine 5', dose: '1 tablet', times: ['09:00'], food: 'any', days: 30, looks: 'small yellow' },
    ],
  });
  return { version: 2, elders: [e], calls: [], alerts: [], audit: [], feedback: [] };
};

// Old single-patient file -> elders[0], with its calls attached.
function migrate(raw) {
  if (raw.version === 2 && Array.isArray(raw.elders)) return raw;
  const elder = newElder({ ...(raw.patient || {}), meds: raw.meds || [] });
  const calls = (raw.calls || []).map((c) => ({ ...c, elderId: elder.id }));
  const alerts = (raw.alerts || []).map((a) => ({ ...a, elderId: elder.id }));
  return { version: 2, elders: [elder], calls, alerts };
}

function read() {
  if (!fs.existsSync(FILE)) return seed();
  const raw = fs.readFileSync(FILE);
  try {
    return migrate(JSON.parse(unseal(raw).toString('utf8')));
  } catch (err) {
    // Never start empty over a file we could not read: that would overwrite people's records on the next save.
    const keep = new URL(`${path.basename(FILE.pathname)}.unreadable-${Date.now()}`, new URL('.', FILE));
    fs.writeFileSync(keep, raw);
    console.error(`Could not read the data file (${err.message}). A copy was kept at ${keep.pathname}.`);
    if (raw.subarray(0, 4).equals(MAGIC)) { console.error('It is encrypted: set the same DATA_KEY it was saved with. Stopping so nothing is overwritten.'); process.exit(1); }
    return seed();
  }
}

export const db = read();
db.audit ||= []; // who did what (never the content)
db.feedback ||= []; // ratings and comments from the people using it

// Fill in anything an older file did not have.
for (const e of db.elders) {
  const fresh = newElder();
  for (const [k, v] of Object.entries(fresh)) if (e[k] === undefined) e[k] = v;
  e.ranges = { bp: { ...DEFAULT_RANGES.bp, ...e.ranges?.bp }, sugar: { ...DEFAULT_RANGES.sugar, ...e.ranges?.sugar } };
  e.profile = { ...fresh.profile, ...e.profile };
  for (const c of e.contacts || []) if (c.role === 'asha') { c.role = 'neighbour'; c.name = c.name.replace(/\s*\(ASHA worker\)/i, ' (neighbour)'); }
}

// Every person gets a short, unique 4-digit code so they can sign in to their own screen without a long link.
export function ensureCodes() {
  const taken = new Set();
  for (const e of db.elders) {
    if (/^\d{4}$/.test(e.code || '') && !taken.has(e.code)) taken.add(e.code);
    else e.code = '';
  }
  for (const e of db.elders) {
    if (e.code) continue;
    let c;
    do c = String(1000 + crypto.randomInt(9000)); while (taken.has(c));
    taken.add(c);
    e.code = c;
  }
}
ensureCodes();

export const elderOf = (id) => db.elders.find((e) => e.id === id) || null;
export const firstElder = () => db.elders.find((e) => !e.demo) || db.elders[0];
export const callsOf = (elder) => db.calls.filter((c) => c.elderId === elder.id);

// Calls older than this lose their word-for-word text (the summary stays). The family can ask for it sooner.
export const RETENTION_DAYS = Math.max(7, Number(process.env.RETENTION_DAYS) || 90);
export function pruneOld() {
  const cut = Date.now() - RETENTION_DAYS * 86_400_000;
  let n = 0;
  for (const c of db.calls) if (c.transcript?.length && Date.parse(c.at) < cut) { c.transcript = []; c.purged = true; n++; }
  db.audit = db.audit.filter((a) => Date.parse(a.at) > Date.now() - 365 * 86_400_000);
  return n;
}
pruneOld();

// One safe copy per day (the last 7 are kept), then every save goes to a temporary file first and is swapped in,
// so a crash in the middle of a save can never leave a half-written data file.
const DIR = new URL('.', FILE);
let backedUp = '';
function dailyBackup() {
  const day = new Date().toISOString().slice(0, 10);
  if (backedUp === day || !fs.existsSync(FILE)) return;
  backedUp = day;
  try {
    const dir = new URL('backups/', DIR);
    fs.mkdirSync(dir, { recursive: true });
    const name = path.basename(FILE.pathname);
    fs.writeFileSync(new URL(`${name}.${day}`, dir), seal(unseal(fs.readFileSync(FILE)))); // a backup is as private as the file itself
    const old = fs.readdirSync(dir).filter((f) => f.startsWith(`${name}.`)).sort().slice(0, -7);
    for (const f of old) fs.unlinkSync(new URL(f, dir));
  } catch (err) { console.error('Backup failed:', err.message); }
}

export function save() {
  fs.mkdirSync(DIR, { recursive: true });
  db.calls = db.calls.slice(-600);
  db.alerts = db.alerts.slice(-200);
  db.audit = db.audit.slice(-1500);
  db.feedback = db.feedback.slice(-300);
  dailyBackup();
  const tmp = new URL(`${path.basename(FILE.pathname)}.tmp`, DIR);
  fs.writeFileSync(tmp, seal(Buffer.from(JSON.stringify(db))));
  fs.renameSync(tmp, FILE);
}

// Write everything again in the current format (turns encryption on for files saved before the key was set).
export function reseal() {
  save();
  try { // backups made before encryption was on
    const dir = new URL('backups/', DIR);
    if (KEY && fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) { const b = fs.readFileSync(new URL(f, dir)); if (!b.subarray(0, 4).equals(MAGIC)) fs.writeFileSync(new URL(f, dir), seal(b)); }
  } catch (err) { console.error('Could not encrypt old backups:', err.message); }
  if (!KEY || !fs.existsSync(uploadsDir())) return;
  for (const f of fs.readdirSync(uploadsDir())) {
    const buf = fs.readFileSync(new URL(f, uploadsDir()));
    if (!buf.subarray(0, 4).equals(MAGIC)) fs.writeFileSync(new URL(f, uploadsDir()), seal(buf));
  }
}
