// A plain record of who did what, kept apart from the content. Used for the "Activity" list and for judging misuse.
import crypto from 'node:crypto';
import { db } from './store.js';
import { roleOf, isDemo } from './auth.js';

const salt = crypto.randomBytes(8).toString('hex');
export const who = (req) => (isDemo(req) ? 'demo' : roleOf(req) || (req.query?.t || req.get('x-elder-token') ? 'elder' : 'nobody'));
// The address is kept only as a short one-way mark, enough to tell two devices apart.
const mark = (req) => crypto.createHash('sha256').update(salt + (req.ip || '')).digest('hex').slice(0, 8);

export function audit(req, action, elder) {
  if (isDemo(req) || elder?.demo) return; // sample people are not real records
  db.audit.push({ at: new Date().toISOString(), elderId: elder?.id || '', name: elder?.name || '', role: who(req), action, device: mark(req) });
}

// Plain words for the writes worth listing. Anything not listed here is left out of the Activity list.
const LABELS = [
  [/^PUT \/elders\/[^/]+\/profile$/, 'changed the details or care circle'],
  [/^PUT \/elders\/[^/]+\/schedule$/, 'changed the medicine schedule'],
  [/^POST \/elders\/[^/]+\/vitals$/, 'added a reading'],
  [/^POST \/elders\/[^/]+\/messages$/, 'sent a message'],
  [/^POST \/elders\/[^/]+\/questions$/, 'asked the doctor a question'],
  [/^POST \/elders\/[^/]+\/appointments$/, 'requested or set an appointment'],
  [/^PATCH \/elders\/[^/]+\/appointments\/[^/]+$/, 'changed an appointment'],
  [/^POST \/elders\/[^/]+\/notes$/, 'wrote a doctor note'],
  [/^POST \/elders\/[^/]+\/instructions$/, 'gave an instruction'],
  [/^PUT \/elders\/[^/]+\/labs\/[^/]+$/, 'confirmed a lab report'],
  [/^POST \/elders\/[^/]+\/labs(\/upload)?$/, 'added a lab report'],
  [/^PUT \/elders\/[^/]+\/ranges$/, 'changed the normal ranges'],
  [/^POST \/elders\/[^/]+\/visits$/, 'closed a visit'],
  [/^POST \/call-now$/, 'started a phone call'],
];
export function auditWrites(req, res, next) {
  res.on('finish', () => {
    if (req.method === 'GET' || res.statusCode >= 400) return;
    const key = `${req.method} ${(req.baseUrl + (req.route?.path || '')).replace(/^\/api/, '')}`;
    const hit = LABELS.find(([re]) => re.test(key));
    if (hit) audit(req, hit[1], req.params?.id ? db.elders.find((e) => e.id === req.params.id) : null);
  });
  next();
}
